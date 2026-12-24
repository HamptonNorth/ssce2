/**
 * SSCE - Combine Tool
 *
 * Handles combining multiple screenshots into one image.
 * Allows positioning second image relative to first (above, below, left, right)
 * and fine-tuning with arrow keys.
 */

import { imageFromFile } from "../utils/image-ops.js";
import { showToast } from "../utils/toast.js";

export class CombineTool {
  /**
   * Create a new CombineTool
   * @param {CanvasManager} canvasManager
   * @param {LayerManager} layerManager
   */
  constructor(canvasManager, layerManager) {
    this.canvasManager = canvasManager;
    this.layerManager = layerManager;

    // Second image being combined
    this.secondImage = null;
    this.secondImageLayer = null;

    this.isLoading = false;

    // Position adjustment state
    this.isAdjusting = false;

    // Bind event handlers
    this.handleKeyDown = this.handleKeyDown.bind(this);
  }

  /**
   * Activate the combine tool
   */
  activate() {
    if (this.isLoading) return; // The second image is already on its way
    if (this.layerManager.hasLayers()) showToast("Press Ctrl+V to paste the second image, or drop it here.", "info", 6000);
    else showToast("Open the first image, then choose Combine again.", "info", 6000);
  }

  /**
   * Deactivate the combine tool
   */
  deactivate() {
    if (this.isAdjusting) {
      this.cancelAdjustment();
    }
    this.secondImage = null;
  }

  /**
   * Load a second image, then ask where to put it
   * @param {File} file - Image file
   */
  async loadSecondImage(file) {
    this.isLoading = true;
    try {
      this.secondImage = await imageFromFile(file);
      const { showCombineDialog } = await import("../ui/dialogs/image-dialogs.js");
      showCombineDialog();
    } catch (err) {
      console.error("Combine error:", err);
      showToast("Failed to load the second image", "error");
    } finally {
      this.isLoading = false;
    }
  }

  /**
   * Position the second image relative to the first
   * @param {string} position - 'above', 'below', 'left', 'right'
   */
  positionSecondImage(position) {
    if (!this.secondImage) {
      console.error("No second image loaded");
      return;
    }

    // Save state before making changes, for cancel and undo
    this.layerManager.saveUndoState();

    // Add the image beside the canvas, then make room for it
    const { width, height } = this.canvasManager.getSize();
    const [x, y] = {
      above: [0, -this.secondImage.height],
      below: [0, height],
      left: [-this.secondImage.width, 0],
      right: [width, 0],
    }[position];
    this.layerManager.addLayerDirect(this.secondImage, x, y);
    this.layerManager.fitCanvas([this.layerManager.getLayers().length - 1]);

    // Start adjustment mode
    this.startAdjustment();

    // Notify app of layer change
    import("../app.js").then((app) => {
      if (app.notifyLayerChange) {
        app.notifyLayerChange();
      }
    });

    // Show all of the larger image
    import("../utils/zoom.js").then((zoom) => zoom.recalculateZoom(true));
  }

  /**
   * Start adjustment mode for fine-tuning position
   */
  startAdjustment() {
    this.isAdjusting = true;
    document.addEventListener("keydown", this.handleKeyDown);

    showToast("Arrow keys to adjust, Shift for 10px. Enter to confirm, Escape to cancel.", "info", 4000);
  }

  /**
   * Handle keyboard input for position adjustment
   * @param {KeyboardEvent} e
   */
  handleKeyDown(e) {
    if (!this.isAdjusting) return;

    // Check for arrow keys
    const isArrow = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key);

    if (isArrow) {
      e.preventDefault();

      // Determine step size
      const step = e.shiftKey ? 10 : 1;

      // Calculate offset
      let dx = 0;
      let dy = 0;

      switch (e.key) {
        case "ArrowUp":
          dy = -step;
          break;
        case "ArrowDown":
          dy = step;
          break;
        case "ArrowLeft":
          dx = -step;
          break;
        case "ArrowRight":
          dx = step;
          break;
      }

      // Move the last layer (the combined image)
      this.moveLastLayer(dx, dy);
    }

    // Enter confirms, Escape cancels
    if (e.key === "Enter") {
      e.preventDefault();
      this.confirmAdjustment();
    } else if (e.key === "Escape") {
      e.preventDefault();
      this.cancelAdjustment();
    }
  }

  /**
   * Move the last added layer by an offset
   * @param {number} dx
   * @param {number} dy
   */
  moveLastLayer(dx, dy) {
    const layers = this.layerManager.getLayers();
    if (layers.length === 0) return;

    const lastLayer = layers[layers.length - 1];

    if (lastLayer.type === "image") {
      lastLayer.data.x += dx;
      lastLayer.data.y += dy;
      this.layerManager.fitCanvas([layers.length - 1]);
    }
  }

  /**
   * Confirm the combine operation (Enter key)
   */
  confirmAdjustment() {
    this.isAdjusting = false;
    document.removeEventListener("keydown", this.handleKeyDown);
    this.secondImage = null;

    showToast("Images combined", "success");

    // Notify app of confirmed change
    import("../app.js").then((app) => {
      if (app.notifyLayerChange) {
        app.notifyLayerChange();
      }
    });
  }

  /**
   * Cancel the combine operation (Escape key)
   * Restores canvas to original state before combine was initiated
   */
  cancelAdjustment() {
    this.isAdjusting = false;
    document.removeEventListener("keydown", this.handleKeyDown);

    this.layerManager.undo();
    this.layerManager.redoStack = []; // A cancelled combine can't be redone

    import("../utils/zoom.js").then((zoom) => zoom.updateZoomButton());
    import("../app.js").then((app) => app.notifyLayerChange());

    this.secondImage = null;

    showToast("Combine cancelled", "info");
  }
}
