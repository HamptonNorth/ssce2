import { describe, expect, test } from "bun:test";
import { coveredPart, pixelate } from "../../src/js/utils/redact.js";

/** Pixels from a function that returns [red, green, blue, alpha] */
function makeImage(width, height, colour) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set(colour(i % width, Math.floor(i / width)), i * 4);
  return { data, width, height };
}
const pixel = ({ data, width }, x, y) => [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 4)];
const colours = (image) => new Set(Array.from({ length: image.width * image.height }, (_, i) => pixel(image, i % image.width, Math.floor(i / image.width)).join()));

describe("pixelate", () => {
  test("replaces each block by its average", () => {
    const image = makeImage(32, 16, (x) => (x < 16 ? (x % 2 ? [0, 0, 0, 255] : [200, 100, 50, 255]) : [10, 20, 30, 255]));
    pixelate(image, 16, 16);
    expect(colours(image)).toEqual(new Set(["100,50,25,255", "10,20,30,255"]));
  });

  test("leaves no thin blocks at the edge, which would show more", () => {
    const image = makeImage(33, 20, (x, y) => [x * 7, y * 12, 0, 255]);
    pixelate(image, 16, 16);
    expect(colours(image).size).toBe(2);
  });

  test("an area smaller than a block becomes one colour", () => {
    const image = makeImage(5, 3, (x, y) => [x * 50, y * 80, 0, 255]);
    pixelate(image, 16, 16);
    expect(colours(image).size).toBe(1);
  });

  test("ignores the colour of transparent pixels", () => {
    const image = makeImage(16, 16, (x) => (x % 2 ? [255, 0, 0, 0] : [0, 0, 200, 255]));
    pixelate(image, 16, 16);
    expect(pixel(image, 0, 0)).toEqual([0, 0, 200, 128]);
    const empty = makeImage(16, 16, () => [90, 90, 90, 0]);
    pixelate(empty, 16, 16);
    expect(pixel(empty, 0, 0)).toEqual([0, 0, 0, 0]);
  });
});

describe("coveredPart", () => {
  const layer = { data: { image: { width: 200, height: 100 }, x: 50, y: 10, width: 100, height: 50 } }; // Shown at half size

  test("converts to the image's own pixels", () => {
    expect(coveredPart(layer, { x: 60, y: 20, width: 10, height: 5 })).toEqual({ x: 20, y: 20, width: 20, height: 10, scaleX: 2, scaleY: 2 });
  });
  test("includes pixels that are partly covered", () => {
    expect(coveredPart(layer, { x: 60.3, y: 20.3, width: 1, height: 1 })).toMatchObject({ x: 20, y: 20, width: 3, height: 3 });
  });
  test("stops at the edges of the image", () => {
    expect(coveredPart(layer, { x: 0, y: 0, width: 500, height: 500 })).toMatchObject({ x: 0, y: 0, width: 200, height: 100 });
    expect(coveredPart(layer, { x: 0, y: 0, width: 50, height: 500 })).toBeNull();
  });
});
