/**
 * SSCE - Text Tool
 *
 * Handles adding text annotations to the canvas.
 * Click to position, type to enter text (supports multi-line with Enter key).
 * Press Ctrl+Enter or click elsewhere to confirm, Escape to cancel.
 * Font weight scales with size: xs=400, sm=500, md=600, lg=700 for better readability.
 */

import { getTextSize, getTextLineHeight } from "../utils/config.js";
import { state } from "../state.js";

export class TextTool {
  /**
   * Create a new TextTool
   * @param {CanvasManager} canvasManager
   * @param {LayerManager} layerManager
   * @param {Function} getColour - Function that returns current colour
   * @param {Function} getSize - Function that returns current text size
   */
  constructor(canvasManager, layerManager, getColour, getSize) {
    this.canvasManager = canvasManager;
    this.layerManager = layerManager;
    this.getColour = getColour;
    this.getSize = getSize;

    // Text input element reference
    this.textInput = document.getElementById("text-input");

    // Current text position
    this.textX = 0;
    this.textY = 0;
    this.isEditing = false;

    // Bind event handlers
    this.handleCanvasClick = this.handleCanvasClick.bind(this);
    this.handleInputKeyDown = this.handleInputKeyDown.bind(this);
    this.handleInputBlur = this.handleInputBlur.bind(this);
  }

  /**
   * Activate the text tool
   */
  activate() {
    const canvas = this.canvasManager.getCanvas();
    canvas.addEventListener("click", this.handleCanvasClick);
  }

  /**
   * Deactivate the text tool
   */
  deactivate() {
    const canvas = this.canvasManager.getCanvas();
    canvas.removeEventListener("click", this.handleCanvasClick);

    // Finish any current text editing
    this.finishEditing();
  }

  /**
   * Handle canvas click - position text input
   * @param {MouseEvent} e
   */
  handleCanvasClick(e) {
    // If already editing, finish that first
    if (this.isEditing) {
      this.finishEditing();
      return;
    }

    const pos = this.canvasManager.getMousePos(e);
    this.startEditing(pos.x, pos.y);
  }

  /**
   * Start editing text at a position
   * @param {number} x - Canvas X coordinate
   * @param {number} y - Canvas Y coordinate
   */
  startEditing(x, y) {
    this.isEditing = true;

    // Get zoom scale for converting canvas coords to screen coords
    const zoomScale = state.zoomScale || 1.0;

    // Get font size and weight from centralized config
    const sizeConfig = getTextSize(this.getSize());
    const lineHeight = sizeConfig.fontSize * getTextLineHeight();

    // Store canvas coordinates for the layer (unscaled)
    this.textX = x;

    // Convert canvas coordinates to screen coordinates for DOM positioning
    // The textarea is positioned inside canvas-wrapper which has screen dimensions
    const screenX = x * zoomScale;
    const screenY = (y - lineHeight / 2) * zoomScale; // The middle of the first line is where the user clicked
    const screenFontSize = sizeConfig.fontSize * zoomScale;
    const screenLineHeight = lineHeight * zoomScale;

    // The finished text goes exactly where it is typed. The browser centres a line's text in the
    // line, in whole pixels, rounding the space above it down; the canvas measures from the top of the letters.
    const typed = this.measure(screenFontSize, sizeConfig.fontWeight);
    const baseline = Math.round(screenY + Math.floor((screenLineHeight - typed.ascent - typed.descent) / 2) + typed.ascent);
    this.textY = baseline / zoomScale - this.measure(sizeConfig.fontSize, sizeConfig.fontWeight).topToBaseline;

    // Position textarea to match where text will appear on screen
    this.textInput.style.left = `${screenX}px`;
    this.textInput.style.top = `${screenY}px`;
    this.textInput.style.fontSize = `${screenFontSize}px`;
    this.textInput.style.fontWeight = `${sizeConfig.fontWeight}`;
    this.textInput.style.lineHeight = `${screenLineHeight}px`;
    this.textInput.style.color = this.getColour();
    this.textInput.style.fontFamily = "system-ui, -apple-system, sans-serif";
    this.textInput.style.minWidth = "200px"; // Minimum width for usability
    this.textInput.style.maxWidth = "800px"; // Maximum width to prevent overflow

    // Show and focus
    this.textInput.classList.remove("hidden");
    this.textInput.value = "";
    this.textInput.rows = 1; // Start with single row
    this.textInput.focus();

    // Add event listeners for input
    this.textInput.addEventListener("keydown", this.handleInputKeyDown);
    this.textInput.addEventListener("blur", this.handleInputBlur);
    this.textInput.addEventListener("input", this.handleInputChange.bind(this));
  }

  /** Heights of the font. topToBaseline is for text drawn on the canvas with textBaseline "top". */
  measure(fontSize, fontWeight) {
    const { ctx } = this.canvasManager;
    ctx.save();
    ctx.font = `${fontWeight} ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textBaseline = "alphabetic";
    const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = ctx.measureText("X");
    ctx.textBaseline = "top";
    const topToBaseline = ascent - ctx.measureText("X").fontBoundingBoxAscent;
    ctx.restore();
    return { ascent, descent, topToBaseline };
  }

  /**
   * Handle keydown in text input
   * @param {KeyboardEvent} e
   */
  handleInputKeyDown(e) {
    if (e.key === "Enter" && e.ctrlKey) {
      // Ctrl+Enter to finish editing
      e.preventDefault();
      this.finishEditing();
    } else if (e.key === "Escape") {
      // Escape to cancel
      e.preventDefault();
      this.cancelEditing();
    }
    // Regular Enter key now adds a new line (default textarea behavior)
  }

  /**
   * Handle input changes - auto-expand textarea as user types
   */
  handleInputChange() {
    // Auto-expand textarea to fit content
    this.textInput.style.height = "auto"; // Reset height
    this.textInput.style.height = this.textInput.scrollHeight + "px"; // Set to scroll height
  }

  /**
   * Handle input blur (clicking outside)
   */
  handleInputBlur() {
    // Small delay to allow for intentional clicks
    setTimeout(() => {
      if (this.isEditing) {
        this.finishEditing();
      }
    }, 100);
  }

  /**
   * Finish editing and add text layer
   */
  finishEditing() {
    if (!this.isEditing) return;

    const text = this.textInput.value.trim();

    if (text) {
      // Add text layer
      this.layerManager.addTextLayer(text, this.textX, this.textY, this.getColour(), this.getSize());

      // Notify app of layer change
      import("../app.js").then((app) => {
        if (app.notifyLayerChange) {
          app.notifyLayerChange();
        }
      });
    }

    this.hideInput();
  }

  /**
   * Cancel editing without saving
   */
  cancelEditing() {
    this.hideInput();
  }

  /**
   * Hide the text input
   */
  hideInput() {
    this.isEditing = false;
    this.textInput.classList.add("hidden");
    this.textInput.value = "";
    this.textInput.rows = 1; // Reset to single row
    this.textInput.style.height = "auto"; // Reset height
    this.textInput.removeEventListener("keydown", this.handleInputKeyDown);
    this.textInput.removeEventListener("blur", this.handleInputBlur);
    this.textInput.removeEventListener("input", this.handleInputChange);
  }
}
