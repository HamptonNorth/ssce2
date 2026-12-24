/**
 * SSCE - Eyedropper
 *
 * Picks a colour from anywhere on the screen. Chromium's EyeDropper does this, except on Linux
 * (Chromium bug 1348921), where the desktop has a picker of its own.
 */

import { modules } from "../state.js";
import { pickScreenColour } from "../bridge.js";
import { showToast } from "./toast.js";

const isLinux = navigator.platform.includes("Linux");

/** For the buttons */
export const EYEDROPPER_TITLE = `Pick a colour from anywhere on the screen${isLinux ? " (Shift+click: minimise SSCE2 first)" : ""}`;

let picking = false;

/**
 * Let the user pick a colour
 * @param {MouseEvent} [e] - The click on the button. With Shift, SSCE2 gets out of the way first.
 * @returns {Promise<string|null>} As "#RRGGBB", or null if cancelled
 */
export async function pickColour(e) {
  if (picking) return null;
  picking = true;
  try {
    if (isLinux) return await pickScreenColour(!!e?.shiftKey);
    if ("EyeDropper" in window) return (await new EyeDropper().open()).sRGBHex.toUpperCase();
    throw new Error("This browser can't pick colours from the screen.");
  } catch (err) {
    if (err.name === "AbortError") return null; // Cancelled
    showToast(`${err.message} Click a colour in the image instead.`, "warning");
    return await pickFromCanvas();
  } finally {
    picking = false;
  }
}

/** The next click picks a colour from the canvas. Anywhere else, or Escape, cancels. */
function pickFromCanvas() {
  const { canvas, ctx } = modules.canvasManager;
  canvas.style.cursor = "crosshair";
  return new Promise((resolve) => {
    const finish = (e, colour) => {
      e.preventDefault();
      e.stopPropagation(); // Keep the click from the current tool
      canvas.style.cursor = "";
      document.removeEventListener("mousedown", onMouseDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
      resolve(colour);
    };
    const onMouseDown = (e) => {
      if (e.target !== canvas) return finish(e, null);
      const { x, y } = modules.canvasManager.getMousePos(e);
      const [r, g, b] = ctx.getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
      finish(e, `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`.toUpperCase());
    };
    const onKeyDown = (e) => e.key === "Escape" && finish(e, null);
    document.addEventListener("mousedown", onMouseDown, true);
    document.addEventListener("keydown", onKeyDown, true);
  });
}
