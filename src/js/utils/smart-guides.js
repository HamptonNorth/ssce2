/**
 * Smart Guides - Alignment detection and snap guides for dragging objects
 *
 * Pure logic + rendering. No state management — caller passes everything needed.
 */

import { getSymbolPixels, getTextSize, getTextLineHeight } from "./config.js";

const glyphBoxes = new Map();

/**
 * Where a step or symbol has pixels, relative to where it is drawn. The browser's own measurements
 * can't be used: on macOS they are several pixels off. Each one is drawn and measured only once.
 * @returns {number[]|null} left, top, right, bottom; null if nothing is drawn
 */
function getGlyphBox(symbol, font, scale, pixels, ctx) {
  const key = [symbol, font, scale].join("|");
  if (glyphBoxes.has(key)) return glyphBoxes.get(key);

  const canvas = ctx.canvas?.ownerDocument.createElement("canvas");
  if (!canvas) return null; // Unit tests have no page
  ctx.font = font;
  const margin = Math.ceil(pixels);
  const width = (canvas.width = Math.ceil(ctx.measureText(symbol).width * scale) + 2 * margin);
  const height = (canvas.height = 3 * margin);
  const own = canvas.getContext("2d", { willReadFrequently: true });
  own.font = font;
  own.textBaseline = "top";
  own.translate(margin, margin);
  own.scale(scale, scale);
  own.fillText(symbol, 0, 0);

  const { data } = own.getImageData(0, 0, width, height);
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < width * height; i++) {
    if (data[i * 4 + 3] < 40) continue; // Nearly invisible edges don't count
    const x = (i % width) - margin;
    const y = Math.floor(i / width) - margin;
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x + 1);
    box[3] = Math.max(box[3], y + 1);
  }
  const result = box[0] === Infinity ? null : box;
  glyphBoxes.set(key, result);
  return result;
}

/**
 * Get bounding box for a layer in canvas coordinates
 * @param {Object} layer - Layer object
 * @param {CanvasRenderingContext2D} ctx - Canvas context (needed for font metrics)
 * @returns {{ left: number, top: number, right: number, bottom: number, centerX: number, centerY: number }}
 */
export function getLayerBounds(layer, ctx) {
  let left, top, right, bottom;

  if (layer.type === "arrow" || layer.type === "line") {
    left = Math.min(layer.data.startX, layer.data.endX);
    top = Math.min(layer.data.startY, layer.data.endY);
    right = Math.max(layer.data.startX, layer.data.endX);
    bottom = Math.max(layer.data.startY, layer.data.endY);
  } else if (layer.type === "text" || layer.type === "step" || layer.type === "symbol") {
    // Measure as canvas.js draws it, so that this is where the pixels are
    const isText = layer.type === "text";
    const { fontSize, fontWeight } = getTextSize(layer.data.size);
    const pixels = isText ? fontSize : getSymbolPixels(layer.data);
    const drawnAt = layer.type === "symbol" ? 20 : pixels; // Symbols are drawn at 20px and scaled
    const scale = pixels / drawnAt;
    ctx.font = `${fontWeight} ${drawnAt}px system-ui, -apple-system, sans-serif`;
    ctx.textBaseline = "top";

    const box = isText ? null : getGlyphBox(layer.data.symbol, ctx.font, scale, pixels, ctx);
    if (box) {
      left = layer.data.x + box[0];
      top = layer.data.y + box[1];
      right = layer.data.x + box[2];
      bottom = layer.data.y + box[3];
    } else {
      left = top = Infinity;
      right = bottom = -Infinity;
      (isText ? layer.data.text.split("\n") : [layer.data.symbol]).forEach((line, i) => {
        const metrics = ctx.measureText(line || "X");
        const y = layer.data.y + i * fontSize * getTextLineHeight();
        left = Math.min(left, layer.data.x - metrics.actualBoundingBoxLeft * scale);
        right = Math.max(right, layer.data.x + metrics.actualBoundingBoxRight * scale);
        top = Math.min(top, y - metrics.actualBoundingBoxAscent * scale);
        bottom = Math.max(bottom, y + metrics.actualBoundingBoxDescent * scale);
      });
    }
  } else if (layer.type === "shape" || layer.type === "highlight") {
    left = layer.data.x;
    top = layer.data.y;
    right = left + layer.data.width;
    bottom = top + layer.data.height;
  } else if (layer.type === "image") {
    left = layer.data.x || 0;
    top = layer.data.y || 0;
    right = left + (layer.data.width || layer.data.image?.width || 0);
    bottom = top + (layer.data.height || layer.data.image?.height || 0);
  } else {
    return null;
  }

  return {
    left,
    top,
    right,
    bottom,
    centerX: (left + right) / 2,
    centerY: (top + bottom) / 2,
  };
}

/** Whether this is the fill behind everything, made by the Fill tool. It is always the bottom layer. */
export const isBackground = (layer) => !!layer?.data.background;

/**
 * How many layers at the bottom can't be selected or moved: the image that was opened, and any
 * fill behind it. None on a blank canvas, even if an image is added later.
 */
export function countFixedLayers(layers) {
  const fill = isBackground(layers[0]) ? 1 : 0;
  const base = layers[fill];
  const opened = base?.type === "image" && !base.data.added && (!fill || layers[0].data.hasBase);
  return fill + (opened ? 1 : 0);
}

/**
 * Combine multiple bounding boxes into one
 * @param {Array} boundsList - Array of bounds objects
 * @returns {{ left, top, right, bottom, centerX, centerY }}
 */
export function getCombinedBounds(boundsList) {
  if (boundsList.length === 0) return null;

  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const b of boundsList) {
    if (b.left < left) left = b.left;
    if (b.top < top) top = b.top;
    if (b.right > right) right = b.right;
    if (b.bottom > bottom) bottom = b.bottom;
  }

  return {
    left,
    top,
    right,
    bottom,
    centerX: (left + right) / 2,
    centerY: (top + bottom) / 2,
  };
}

/**
 * Build alignment candidate lines from all non-selected layers + canvas centre
 * @param {Array} layers - All layers
 * @param {number[]} excludeIndices - Indices to exclude (selected layers)
 * @param {CanvasRenderingContext2D} ctx - Canvas context
 * @param {number} canvasWidth - Canvas width
 * @param {number} canvasHeight - Canvas height
 * @returns {{ horizontals: Array<{value: number, type: string}>, verticals: Array<{value: number, type: string}> }}
 */
export function getAlignmentCandidates(layers, excludeIndices, ctx, canvasWidth, canvasHeight) {
  const horizontals = []; // y-axis values (top, bottom, centerY)
  const verticals = [];   // x-axis values (left, right, centerX)

  const excludeSet = new Set(excludeIndices);

  for (let i = countFixedLayers(layers); i < layers.length; i++) {
    if (excludeSet.has(i)) continue;

    const bounds = getLayerBounds(layers[i], ctx);
    if (!bounds) continue;

    verticals.push({ value: bounds.left, type: "edge" });
    verticals.push({ value: bounds.right, type: "edge" });
    verticals.push({ value: bounds.centerX, type: "center" });
    horizontals.push({ value: bounds.top, type: "edge" });
    horizontals.push({ value: bounds.bottom, type: "edge" });
    horizontals.push({ value: bounds.centerY, type: "center" });
  }

  // Canvas centre
  verticals.push({ value: canvasWidth / 2, type: "canvas-center" });
  horizontals.push({ value: canvasHeight / 2, type: "canvas-center" });

  return { horizontals, verticals };
}

/**
 * Detect alignments and compute snap deltas
 * @param {{ left, top, right, bottom, centerX, centerY }} draggingBounds - Current bounds of dragged selection
 * @param {{ horizontals: Array, verticals: Array }} candidates - Alignment candidates
 * @param {number} threshold - Snap threshold in canvas pixels
 * @returns {{ snapDx: number, snapDy: number, guides: Array<{axis: string, position: number, type: string}> }}
 */
export function detectAlignments(draggingBounds, candidates, threshold) {
  let snapDx = 0;
  let snapDy = 0;
  const guides = [];

  // Check vertical alignments (x-axis): left, right, centerX of dragging bounds
  const dragXEdges = [
    { value: draggingBounds.left, label: "left" },
    { value: draggingBounds.right, label: "right" },
    { value: draggingBounds.centerX, label: "centerX" },
  ];

  let bestVDist = Infinity;
  for (const edge of dragXEdges) {
    for (const cand of candidates.verticals) {
      const dist = Math.abs(edge.value - cand.value);
      if (dist <= threshold && dist < bestVDist) {
        bestVDist = dist;
        snapDx = cand.value - edge.value;
      }
    }
  }

  // Collect all guides at the snapped position
  if (bestVDist <= threshold) {
    for (const edge of dragXEdges) {
      for (const cand of candidates.verticals) {
        if (Math.abs((edge.value + snapDx) - cand.value) < 0.5) {
          // Avoid duplicate guide positions
          if (!guides.some((g) => g.axis === "vertical" && Math.abs(g.position - cand.value) < 0.5)) {
            guides.push({ axis: "vertical", position: cand.value, type: cand.type });
          }
        }
      }
    }
  }

  // Check horizontal alignments (y-axis): top, bottom, centerY
  const dragYEdges = [
    { value: draggingBounds.top, label: "top" },
    { value: draggingBounds.bottom, label: "bottom" },
    { value: draggingBounds.centerY, label: "centerY" },
  ];

  let bestHDist = Infinity;
  for (const edge of dragYEdges) {
    for (const cand of candidates.horizontals) {
      const dist = Math.abs(edge.value - cand.value);
      if (dist <= threshold && dist < bestHDist) {
        bestHDist = dist;
        snapDy = cand.value - edge.value;
      }
    }
  }

  if (bestHDist <= threshold) {
    for (const edge of dragYEdges) {
      for (const cand of candidates.horizontals) {
        if (Math.abs((edge.value + snapDy) - cand.value) < 0.5) {
          if (!guides.some((g) => g.axis === "horizontal" && Math.abs(g.position - cand.value) < 0.5)) {
            guides.push({ axis: "horizontal", position: cand.value, type: cand.type });
          }
        }
      }
    }
  }

  return { snapDx, snapDy, guides };
}

/**
 * Render guide lines on the canvas
 * Draws in screen space after the canvas transform so lines stay 1px crisp at any zoom
 * @param {CanvasRenderingContext2D} ctx - Canvas context
 * @param {Array<{axis: string, position: number, type: string}>} guides - Guide definitions in canvas coords
 * @param {number} canvasWidth - Canvas width (canvas coords)
 * @param {number} canvasHeight - Canvas height (canvas coords)
 */
export function renderGuides(ctx, guides, canvasWidth, canvasHeight) {
  if (!guides || guides.length === 0) return;

  ctx.save();
  ctx.strokeStyle = "#FF00FF";
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);

  for (const guide of guides) {
    ctx.beginPath();
    if (guide.axis === "vertical") {
      ctx.moveTo(guide.position, 0);
      ctx.lineTo(guide.position, canvasHeight);
    } else {
      ctx.moveTo(0, guide.position);
      ctx.lineTo(canvasWidth, guide.position);
    }
    ctx.stroke();
  }

  ctx.restore();
}
