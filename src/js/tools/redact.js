/**
 * SSCE - Redact Tool
 *
 * Hides an area for good, with large pixels or a solid block. It changes every image under the
 * area, even one that lies behind another, and leaves arrows, text and other annotations alone.
 *
 * Drag to hide an area. This takes effect at once, so that it can't be forgotten before saving.
 * The area can still be moved and resized until the next one is drawn, or something else changes.
 */

import { CropTool } from "./crop.js";
import { getToolConfig } from "../utils/config.js";
import { coveredPart, redactImage } from "../utils/redact.js";
import { showToast } from "../utils/toast.js";

export const getRedactMode = () => (getToolConfig("redact", "mode") === "solid" ? "solid" : "pixelate");
export const getRedactColour = () => getToolConfig("redact", "colour") || "#000000";

/** Selects an area as Crop does (this.cropRegion), but starts without one */
export class RedactTool extends CropTool {
  constructor(canvasManager, layerManager, notifyChange) {
    super(canvasManager, layerManager, notifyChange);
    this.minSize = 4;
    this.baseHitArea = 6; // Leaves room to grab the middle of a line of text
    this.forgetArea();
  }

  activate() {
    this.isActive = true;
    this.forgetArea();
    this.canvasManager.getCanvas().addEventListener("mousedown", this.handleMouseDown);
    document.addEventListener("mousemove", this.handleMouseMove); // The whole page, so that a drag can leave the canvas
    document.addEventListener("mouseup", this.handleMouseUp);
    document.addEventListener("keydown", this.handleKeyDown);
  }

  deactivate() {
    this.handleMouseUp(); // In case of a key press during a drag
    super.deactivate();
    document.removeEventListener("mousemove", this.handleMouseMove);
    document.removeEventListener("mouseup", this.handleMouseUp);
    this.forgetArea();
  }

  /** Stop adjusting the area. It stays hidden. */
  forgetArea() {
    this.isDragging = false;
    this.isDrawing = false; // Dragging out a new area
    this.cropRegion = { x: 0, y: 0, width: 0, height: 0 };
    this.before = null; // The entry in the undo history from before the area was hidden, with the original images
    this.canvases = new Map(); // The changed image of each layer
  }

  /** Whether there is an area that can be adjusted. Any other change, or an undo, ends that. */
  hasArea() {
    if (this.before && this.layerManager.undoStack.at(-1) !== this.before) this.forgetArea();
    return this.before !== null;
  }

  /**
   * Whether the pointer is on the area being adjusted. Just outside it doesn't count, even on the
   * edge of a handle: hiding the next line of text must not resize this area and uncover it.
   */
  isOnArea(e) {
    if (!this.hasArea()) return false;
    const { x, y } = this.canvasManager.getMousePos(e);
    const margin = this.getScaledSize(2);
    const r = this.cropRegion;
    return x >= r.x - margin && x <= r.x + r.width + margin && y >= r.y - margin && y <= r.y + r.height + margin;
  }

  handleMouseDown(e) {
    if (e.button !== 0) return;
    if (this.isOnArea(e)) super.handleMouseDown(e); // Starts moving or resizing it
    if (this.isDragging) return;

    this.forgetArea();
    this.canvasManager.render();
    this.isDragging = this.isDrawing = true;
    ({ x: this.dragStartX, y: this.dragStartY } = this.canvasManager.getMousePos(e));
  }

  handleMouseMove(e) {
    if (!this.isDrawing) {
      if (this.isDragging || this.isOnArea(e)) super.handleMouseMove(e);
      else this.canvasManager.getCanvas().style.cursor = "";
      return;
    }

    const pos = this.canvasManager.getMousePos(e);
    const size = this.canvasManager.getSize();
    const clamp = (value, max) => Math.max(0, Math.min(max, value));
    const [left, right] = [this.dragStartX, clamp(pos.x, size.width)].sort((a, b) => a - b);
    const [top, bottom] = [this.dragStartY, clamp(pos.y, size.height)].sort((a, b) => a - b);
    this.cropRegion = { x: left, y: top, width: right - left, height: bottom - top };
    this.render();
  }

  handleMouseUp() {
    if (!this.isDragging) return;
    this.isDragging = this.isDrawing = false;
    this.activeHandle = null;
    if (this.hasArea()) {
      this.render(); // With handles
      this.notifyChange();
      return;
    }
    const { width, height } = this.cropRegion;
    if (width >= this.minSize && height >= this.minSize) showToast("There is no image there to hide", "info");
    this.forgetArea();
    this.canvasManager.render();
  }

  handleKeyDown(e) {
    if (e.key !== "Escape" && (!this.hasArea() || e.target.matches("input, textarea"))) return;
    super.handleKeyDown(e);
    if (e.key.startsWith("Arrow")) this.notifyChange({ skipEditCount: true });
  }

  /** Ctrl+Enter: the area is already hidden, so just stop adjusting it */
  applyCrop() {
    this.forgetArea();
    this.canvasManager.render();
  }

  /** Use a mode or colour that was just chosen for the area being adjusted too */
  handleSettingsChange() {
    if (!this.hasArea()) return;
    this.render();
    this.notifyChange({ skipEditCount: true });
  }

  /** Hide the area where it is now, starting again from the original images, and show its outline */
  render() {
    const adjusting = this.hasArea();
    const area = this.cropRegion; // Empty if an undo has just ended the drag
    if (!adjusting) {
      const big = area.width >= this.minSize && area.height >= this.minSize;
      if (big && this.layerManager.layers.some((layer) => layer.type === "image" && coveredPart(layer, area))) {
        this.layerManager.saveUndoState();
        this.before = this.layerManager.undoStack.at(-1);
      }
    }

    if (this.before) {
      const colour = getRedactMode() === "solid" ? getRedactColour() : null;
      this.layerManager.layers = this.before.layers.map((layer) => {
        if (layer.type !== "image" || !coveredPart(layer, area)) return layer;
        const image = redactImage(layer, area, colour, this.canvases.get(layer));
        this.canvases.set(layer, image);
        return { ...layer, data: { ...layer.data, image } };
      });
    }
    this.canvasManager.render();
    this.renderOutline();
  }

  renderOutline() {
    const { x, y, width, height } = this.cropRegion;
    const ctx = this.canvasManager.selectionCtx; // Not the image itself, which copying and saving read
    const dash = this.getScaledSize(5);
    ctx.save();
    ctx.lineWidth = this.getScaledSize(this.baseLineWidth);
    ctx.setLineDash([dash, dash]);
    ctx.strokeStyle = "#FFFFFF";
    ctx.strokeRect(x, y, width, height);
    ctx.lineDashOffset = dash;
    ctx.strokeStyle = "#000000";
    ctx.strokeRect(x, y, width, height);
    ctx.restore();
    if (this.isDrawing) return;
    this.updateHandlePositions();
    this.handles.render(ctx);
  }
}
