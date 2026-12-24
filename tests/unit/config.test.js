import { describe, expect, test } from "bun:test";
import bundled from "../../src/config/defaults.json";
import { getDefaultCanvasSize, getSymbolPixels } from "../../src/js/utils/config.js";

describe("getDefaultCanvasSize", () => {
  test("returns default canvas size with fallback values when config not loaded", () => {
    const size = getDefaultCanvasSize();
    expect(size).toEqual({ width: 800, height: 600 });
  });

  test("returns object with width and height properties", () => {
    const size = getDefaultCanvasSize();
    expect(typeof size.width).toBe("number");
    expect(typeof size.height).toBe("number");
    expect(size.width).toBeGreaterThan(0);
    expect(size.height).toBeGreaterThan(0);
  });
});

describe("symbols", () => {
  test("there are 40 standard ones, all different", () => {
    expect(new Set(bundled.symbols).size).toBe(40);
  });

  test("steps go to 20", () => {
    expect(bundled.steps.join("")).toBe("①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳");
  });

  test("have their own sizes, except in older drawings", () => {
    expect(bundled.symbolSizes).toEqual({ xs: 16, sm: 24, md: 36, lg: 48 });
    expect(getSymbolPixels({ size: "md", pixels: 36 })).toBe(36);
    expect(getSymbolPixels({ size: "md" })).toBe(20); // The text size, when no settings are loaded
  });
});
