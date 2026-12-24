/**
 * SSCE - Redact
 *
 * Hides part of an image by changing its pixels, so that nothing of the original is left in it.
 */

/** Pixelate with blocks of at least this many pixels, or a sixth of the area if that is more. Small blocks can leave text readable. */
const MIN_BLOCK = 16;

/** Where to divide a length into equal blocks, none smaller than size (unless the length is) */
function divide(length, size) {
  const count = Math.max(1, Math.floor(length / size));
  return Array.from({ length: count + 1 }, (_, i) => Math.round((i * length) / count));
}

/**
 * Give each block of pixels its average colour
 * @param {{data: Uint8ClampedArray, width: number, height: number}} imageData - Changed in place
 * @param {number} blockWidth
 * @param {number} blockHeight
 */
export function pixelate({ data, width, height }, blockWidth, blockHeight) {
  const columns = divide(width, blockWidth);
  const rows = divide(height, blockHeight);
  for (let r = 1; r < rows.length; r++) {
    for (let c = 1; c < columns.length; c++) {
      const [top, bottom, left, right] = [rows[r - 1], rows[r], columns[c - 1], columns[c]];
      let [red, green, blue, alpha] = [0, 0, 0, 0];
      for (let y = top; y < bottom; y++) {
        for (let i = (y * width + left) * 4, end = i + (right - left) * 4; i < end; i += 4) {
          const a = data[i + 3]; // The colour of a transparent pixel must not count
          red += data[i] * a;
          green += data[i + 1] * a;
          blue += data[i + 2] * a;
          alpha += a;
        }
      }
      if (alpha) {
        red /= alpha;
        green /= alpha;
        blue /= alpha;
        alpha /= (bottom - top) * (right - left);
      }
      for (let y = top; y < bottom; y++) {
        for (let i = (y * width + left) * 4, end = i + (right - left) * 4; i < end; i += 4) {
          data[i] = red;
          data[i + 1] = green;
          data[i + 2] = blue;
          data[i + 3] = alpha;
        }
      }
    }
  }
}

/**
 * The part of an image layer that an area of the canvas covers, in the image's own pixels
 * @param {Object} layer
 * @param {{x: number, y: number, width: number, height: number}} area - On the canvas
 * @returns {{x: number, y: number, width: number, height: number, scaleX: number, scaleY: number}|null}
 *   Null if it covers none of it
 */
export function coveredPart({ data }, area) {
  const imageWidth = data.image.naturalWidth || data.image.width;
  const imageHeight = data.image.naturalHeight || data.image.height;
  const scaleX = imageWidth / (data.width || imageWidth);
  const scaleY = imageHeight / (data.height || imageHeight);
  // Include pixels that are only partly covered
  const left = Math.max(0, Math.floor((area.x - data.x) * scaleX));
  const top = Math.max(0, Math.floor((area.y - data.y) * scaleY));
  const right = Math.min(imageWidth, Math.ceil((area.x + area.width - data.x) * scaleX));
  const bottom = Math.min(imageHeight, Math.ceil((area.y + area.height - data.y) * scaleY));
  return left < right && top < bottom ? { x: left, y: top, width: right - left, height: bottom - top, scaleX, scaleY } : null;
}

/**
 * Draw a layer's image with an area of the canvas hidden
 * @param {Object} layer - An image layer, which stays as it is
 * @param {{x: number, y: number, width: number, height: number}} area - On the canvas
 * @param {string|null} colour - Cover the area with this, or null to pixelate it
 * @param {HTMLCanvasElement} [canvas] - Draw here instead of on a new canvas
 * @returns {HTMLCanvasElement}
 */
export function redactImage(layer, area, colour, canvas = document.createElement("canvas")) {
  const { image } = layer.data;
  canvas.width = image.naturalWidth || image.width; // This also clears it
  canvas.height = image.naturalHeight || image.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true }); // Kept in main memory, so a graphics problem can't lose the image
  ctx.drawImage(image, 0, 0);

  const part = coveredPart(layer, area);
  if (!part) return canvas;
  const { x, y, width, height, scaleX, scaleY } = part;
  if (colour) {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, width, height);
  } else {
    const block = Math.max(MIN_BLOCK, Math.min(area.width, area.height) / 6);
    const pixels = ctx.getImageData(x, y, width, height);
    pixelate(pixels, block * scaleX, block * scaleY);
    ctx.putImageData(pixels, x, y);
  }
  return canvas;
}
