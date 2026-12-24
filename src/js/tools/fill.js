/**
 * SSCE - Fill Tool
 *
 * A click fills everything transparent with the current colour, using a layer behind all images.
 */

import { showToast } from "../utils/toast.js";

export class FillTool {
  /**
   * @param {import('../canvas.js').CanvasManager} canvasManager
   * @param {import('../layers.js').LayerManager} layerManager
   * @param {Function} getColour - Returns current colour
   * @param {Function} onLayerChange - Called after fill is applied
   */
  constructor(canvasManager, layerManager, getColour, onLayerChange) {
    this.canvasManager = canvasManager;
    this.layerManager = layerManager;
    this.getColour = getColour;
    this.onLayerChange = onLayerChange;
    this.handleMouseDown = this.handleMouseDown.bind(this);
  }

  activate() {
    this.canvasManager.canvas.addEventListener("mousedown", this.handleMouseDown);
  }

  deactivate() {
    this.canvasManager.canvas.removeEventListener("mousedown", this.handleMouseDown);
  }

  handleMouseDown(e) {
    if (e.button !== 0) return; // Left click only
    this.layerManager.setBackground(this.getColour());
    this.onLayerChange?.();
  }

  /** Remove the fill behind everything */
  removeBackground() {
    if (!this.layerManager.hasBackground()) return showToast("There is no fill to remove", "info");
    this.layerManager.setBackground(null);
    this.onLayerChange?.();
  }
}
