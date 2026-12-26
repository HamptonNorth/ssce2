import { getDefaultCanvasSize } from "./utils/config.js";
import { countFixedLayers, getCombinedBounds, getLayerBounds, isBackground } from "./utils/smart-guides.js";

/**
 * SSCE - Layer Manager
 *
 * Manages the layer stack for non-destructive editing.
 * Each edit creates a new layer, enabling undo/redo functionality.
 *
 * Layer Structure:
 * {
 *   type: 'image' | 'arrow' | 'text',
 *   data: { ... type-specific data ... },
 *   id: unique identifier
 * }
 */

export class LayerManager {
  /**
   * Create a new LayerManager
   * @param {CanvasManager} canvasManager
   */
  constructor(canvasManager) {
    this.canvasManager = canvasManager;

    // Set bidirectional reference
    canvasManager.setLayerManager(this);

    // Layer stack - array of layer objects
    this.layers = [];

    // Undo/redo stacks
    this.undoStack = [];
    this.redoStack = [];

    // Counter for unique layer IDs
    this.nextId = 1;
  }

  /**
   * Generate a unique layer ID
   * @returns {number}
   */
  generateId() {
    return this.nextId++;
  }

  /**
   * Get all layers
   * @returns {Array}
   */
  getLayers() {
    return this.layers;
  }

  /**
   * Check if there are any layers
   * @returns {boolean}
   */
  hasLayers() {
    return this.layers.length > 0;
  }

  /**
   * Clear all layers
   */
  clear() {
    this.layers = [];
    this.undoStack = [];
    this.redoStack = [];
    const defaultSize = getDefaultCanvasSize();
    this.canvasManager.setSize(defaultSize.width, defaultSize.height);
    this.canvasManager.clear();
  }

  /**
   * Add an image layer (typically the base screenshot)
   * @param {HTMLImageElement} image
   * @param {number} x - X position (default 0)
   * @param {number} y - Y position (default 0)
   */
  addImageLayer(image, x = 0, y = 0) {
    const layer = {
      type: "image",
      id: this.generateId(),
      data: {
        image: image,
        x: x,
        y: y,
        width: image.width,
        height: image.height,
      },
    };

    // If this is the first image, resize canvas to fit
    if (this.layers.length === 0) {
      this.canvasManager.setSize(image.width, image.height);
    }

    this.addLayer(layer);
  }

  /**
   * Add an arrow layer
   * @param {number} startX
   * @param {number} startY
   * @param {number} endX
   * @param {number} endY
   * @param {string} colour - Hex colour
   * @param {string} lineStyle - Line style: solid, dashed, dotted
   * @param {number} lineWidth - Line width in pixels
   */
  addArrowLayer(startX, startY, endX, endY, colour, lineStyle = "solid", lineWidth = 3) {
    const layer = {
      type: "arrow",
      id: this.generateId(),
      data: {
        startX,
        startY,
        endX,
        endY,
        colour,
        lineWidth,
        lineStyle,
      },
    };

    this.addLayer(layer);
  }

  /**
   * Add a line layer (line without arrowhead)
   * @param {number} startX
   * @param {number} startY
   * @param {number} endX
   * @param {number} endY
   * @param {string} colour
   * @param {string} lineStyle - Line style: solid, dashed, dotted
   * @param {number} lineWidth - Line width in pixels
   */
  addLineLayer(startX, startY, endX, endY, colour, lineStyle = "solid", lineWidth = 3) {
    const layer = {
      type: "line",
      id: this.generateId(),
      data: {
        startX,
        startY,
        endX,
        endY,
        colour,
        lineWidth,
        lineStyle,
      },
    };

    this.addLayer(layer);
  }

  /**
   * Add a text layer
   * @param {string} text
   * @param {number} x
   * @param {number} y
   * @param {string} colour - Hex colour
   * @param {string} size - Size name: xs, sm, md, lg
   */
  addTextLayer(text, x, y, colour, size) {
    const layer = {
      type: "text",
      id: this.generateId(),
      data: {
        text,
        x,
        y,
        colour,
        size,
      },
    };

    this.addLayer(layer);
  }

  /**
   * Add a step layer (circled number)
   * @param {number} x
   * @param {number} y
   * @param {number} stepNumber - The step number
   * @param {string} symbol - The circled number
   * @param {string} colour - Hex colour
   * @param {string} size - Size name: xs, sm, md, lg. Older versions use this.
   * @param {number} pixels - The size
   */
  addStepLayer(x, y, stepNumber, symbol, colour, size, pixels) {
    const layer = {
      type: "step",
      id: this.generateId(),
      data: {
        stepNumber,
        symbol,
        x,
        y,
        colour,
        size,
        pixels,
      },
    };

    this.addLayer(layer);
  }

  /**
   * Add a symbol layer
   * @param {number} x
   * @param {number} y
   * @param {string} symbol - The symbol character
   * @param {string} colour - Hex colour
   * @param {string} size - Size name: xs, sm, md, lg. Older versions use this.
   * @param {number} pixels - The size
   */
  addSymbolLayer(x, y, symbol, colour, size, pixels) {
    const layer = {
      type: "symbol",
      id: this.generateId(),
      data: {
        symbol,
        x,
        y,
        colour,
        size,
        pixels,
      },
    };

    this.addLayer(layer);
  }

  /**
   * Add a shape (rectangle) layer
   * @param {number} x - Top-left X coordinate
   * @param {number} y - Top-left Y coordinate
   * @param {number} width - Rectangle width
   * @param {number} height - Rectangle height
   * @param {string} borderColour - Border color
   * @param {string} fillColour - Fill color (or "transparent")
   * @param {number} borderWidth - Border width in pixels
   * @param {string} lineStyle - Line style (solid, dashed, dotted)
   * @param {string} cornerStyle - Corner style (square, rounded)
   */
  addShapeLayer(x, y, width, height, borderColour, fillColour, borderWidth, lineStyle, cornerStyle) {
    const layer = {
      type: "shape",
      id: this.generateId(),
      data: {
        x,
        y,
        width,
        height,
        borderColour,
        fillColour,
        borderWidth,
        lineStyle,
        cornerStyle,
      },
    };

    this.addLayer(layer);
  }

  /**
   * Add a highlight layer
   * @param {number} x - X position
   * @param {number} y - Y position
   * @param {number} width - Width
   * @param {number} height - Height
   * @param {string} colour - Fill colour (rendered at 30% opacity)
   */
  addHighlightLayer(x, y, width, height, colour) {
    const layer = {
      type: "highlight",
      id: this.generateId(),
      data: {
        x,
        y,
        width,
        height,
        colour,
      },
    };

    this.addLayer(layer);
  }

  /**
   * Save current state to undo stack (layers + canvas size)
   */
  saveUndoState() {
    this.undoStack.push(this.currentState());
    // Clear redo stack (new action invalidates redo history)
    this.redoStack = [];
  }

  /**
   * Save undo state before changing layers in place. Swaps those layers for copies,
   * because the undo history holds the originals.
   * @param {Array<number>} indices - Layers about to change
   */
  saveUndoStateForEdit(indices) {
    this.saveUndoState();
    for (const i of indices) this.layers[i] = { ...this.layers[i], data: { ...this.layers[i].data } };
  }

  /**
   * Add a layer and manage undo stack
   * @param {Object} layer
   */
  addLayer(layer) {
    // Save current state for undo (includes canvas size)
    this.saveUndoState();

    // Add the layer
    this.layers.push(layer);

    // Trigger re-render
    this.canvasManager.render();
  }

  /**
   * Add an image layer without saving undo state
   * Use when undo state was already saved before canvas expansion
   * @param {HTMLImageElement} image
   * @param {number} x - X position
   * @param {number} y - Y position
   */
  addLayerDirect(image, x = 0, y = 0) {
    const layer = {
      type: "image",
      id: this.generateId(),
      data: {
        image: image,
        x: x,
        y: y,
        width: image.width,
        height: image.height,
        added: true, // Not the image that was opened, so it can be moved
      },
    };

    // Add the layer without saving undo (caller already saved it)
    this.layers.push(layer);

    // Trigger re-render
    this.canvasManager.render();
  }

  /**
   * Remove the last layer
   */
  removeLastLayer() {
    if (this.layers.length === 0) return;

    this.saveUndoState();
    this.layers.pop();
    this.canvasManager.render();
  }

  /**
   * Remove a specific layer by index
   * @param {number} index - Index of layer to remove
   * @returns {boolean} True if layer was removed, false otherwise
   */
  removeLayerByIndex(index) {
    // Don't allow removing the base image layer
    if (index < countFixedLayers(this.layers) || index >= this.layers.length) {
      return false;
    }

    this.saveUndoState();

    // Remove the layer
    this.layers.splice(index, 1);

    // Re-render
    this.canvasManager.render();

    return true;
  }

  /**
   * Remove multiple layers by their indices
   * @param {Array<number>} indices - Array of layer indices to remove
   * @returns {boolean} True if layers were removed, false otherwise
   */
  removeLayersByIndices(indices) {
    // Filter out invalid indices (base layer, out of bounds)
    const validIndices = indices.filter((idx) => idx >= countFixedLayers(this.layers) && idx < this.layers.length);

    if (validIndices.length === 0) {
      return false;
    }

    this.saveUndoState();

    // Sort indices in descending order to maintain correct positions during deletion
    const sortedIndices = [...validIndices].sort((a, b) => b - a);

    // Remove layers from highest index to lowest
    for (const index of sortedIndices) {
      this.layers.splice(index, 1);
    }

    // Take back the room that deleted images needed
    this.fitCanvas();

    return true;
  }

  /**
   * Replace everything with the layers of a saved file. The file has no undo history, so
   * build one from the layers: each undo removes the top layer, down to the first image.
   * @param {Array} layers
   * @param {{width: number, height: number}} canvasSize
   */
  restoreLayers(layers, canvasSize) {
    this.canvasManager.setSize(canvasSize.width, canvasSize.height);
    this.layers = layers;
    this.nextId = Math.max(...layers.map((l) => l.id), 0) + 1;
    const fixed = countFixedLayers(layers);
    for (const { type, data } of layers.slice(fixed)) {
      if (type === "image") data.added = true; // Older files don't say so
    }
    this.undoStack = layers.slice(fixed).map((_, i) => ({
      layers: layers.slice(0, i + fixed),
      canvasWidth: canvasSize.width,
      canvasHeight: canvasSize.height,
    }));
    this.redoStack = [];
  }

  /**
   * The layers and canvas as they are now, for the undo history
   */
  currentState() {
    const { width, height } = this.canvasManager.getSize();
    return { layers: [...this.layers], canvasWidth: width, canvasHeight: height, ownArea: this.canvasManager.ownArea };
  }

  /**
   * Go back to a state from the undo history
   */
  restoreState({ layers, canvasWidth, canvasHeight, ownArea = null }) {
    this.layers = layers;
    const size = this.canvasManager.getSize();
    if (size.width !== canvasWidth || size.height !== canvasHeight) {
      this.canvasManager.setSize(canvasWidth, canvasHeight);
      // Update zoom button since canvas size changed
      import("./utils/zoom.js").then((zoom) => zoom.updateZoomButton());
    }
    this.canvasManager.ownArea = ownArea;
    this.canvasManager.render();
  }

  /**
   * Undo the last action
   */
  undo() {
    if (!this.canUndo()) return;
    this.redoStack.push(this.currentState());
    this.restoreState(this.undoStack.pop());
  }

  /**
   * Redo the last undone action
   */
  redo() {
    if (!this.canRedo()) return;
    this.undoStack.push(this.currentState());
    this.restoreState(this.redoStack.pop());
  }

  /**
   * Check if undo is available
   * @returns {boolean}
   */
  canUndo() {
    return this.undoStack.length > 0;
  }

  /**
   * Check if redo is available
   * @returns {boolean}
   */
  canRedo() {
    return this.redoStack.length > 0;
  }

  /**
   * Offset all layer positions (used when canvas is resized)
   * @param {number} dx - X offset
   * @param {number} dy - Y offset
   */
  offsetAllLayers(dx, dy) {
    // Move copies, because the undo history holds the originals
    this.layers = this.layers.map((layer) => ({ ...layer, data: { ...layer.data } }));
    for (const layer of this.layers) {
      switch (layer.type) {
        case "image":
          layer.data.x += dx;
          layer.data.y += dy;
          break;
        case "arrow":
        case "line":
          layer.data.startX += dx;
          layer.data.startY += dy;
          layer.data.endX += dx;
          layer.data.endY += dy;
          break;
        case "text":
        case "step":
        case "symbol":
        case "shape":
        case "highlight":
          layer.data.x += dx;
          layer.data.y += dy;
          break;
      }
    }
  }

  /**
   * Add an image below everything else, and make room for it. One undo removes both.
   * @param {HTMLImageElement} image
   * @returns {number} Index of the new layer
   */
  addImageBelow(image) {
    this.saveUndoState();
    this.addLayerDirect(image, 0, this.canvasManager.getSize().height);
    const index = this.layers.length - 1;
    this.fitCanvas([index]);
    return index;
  }

  /**
   * Resize the canvas to hold images that were just added or moved, wherever they are, and take
   * back room that nothing needs any more. Everything already visible stays visible.
   * @param {Array<number>} indices - Image layers to show in full. Others that reach past the
   *   edge stay cut off there.
   */
  fitCanvas(indices = []) {
    const { width, height } = this.canvasManager.getSize();
    const own = this.canvasManager.ownArea || { left: 0, top: 0, right: width, bottom: height };
    const areas = [own];

    for (let i = countFixedLayers(this.layers); i < this.layers.length; i++) {
      const bounds = getLayerBounds(this.layers[i], this.canvasManager.ctx);
      if (!bounds) continue;
      if (indices.includes(i)) {
        areas.push(bounds);
        continue;
      }
      if (bounds.left >= own.left && bounds.top >= own.top && bounds.right <= own.right && bounds.bottom <= own.bottom) continue;
      const margin = this.layers[i].type === "image" ? 0 : 20; // Bounds leave out line widths and arrowheads
      const visible = {
        left: Math.max(0, bounds.left - margin),
        top: Math.max(0, bounds.top - margin),
        right: Math.min(width, bounds.right + margin),
        bottom: Math.min(height, bounds.bottom + margin),
      };
      if (visible.left < visible.right && visible.top < visible.bottom) areas.push(visible);
    }

    const all = getCombinedBounds(areas);
    const left = Math.floor(all.left);
    const top = Math.floor(all.top);
    const newWidth = Math.ceil(all.right) - left;
    const newHeight = Math.ceil(all.bottom) - top;

    if (left !== 0 || top !== 0) this.offsetAllLayers(-left, -top);
    if (newWidth !== width || newHeight !== height) this.canvasManager.setSize(newWidth, newHeight);
    this.canvasManager.ownArea = { left: own.left - left, top: own.top - top, right: own.right - left, bottom: own.bottom - top };
    this.stretchBackground();
    this.canvasManager.render();
  }

  /**
   * Fill everything transparent, with a layer behind all others. It also shows through images
   * that are partly transparent, and grows with the canvas.
   * @param {string|null} colour - Hex colour, or null to remove the fill
   */
  setBackground(colour) {
    this.saveUndoState();
    const old = isBackground(this.layers[0]) ? this.layers[0] : null;
    const layers = old ? this.layers.slice(1) : this.layers;
    const { width, height } = this.canvasManager.getSize();
    const layer = {
      type: "shape", // So that older versions can show it too
      id: this.generateId(),
      data: {
        x: 0, y: 0, width, height, fillColour: colour, borderColour: colour, borderWidth: 0, lineStyle: "solid", cornerStyle: "square",
        background: true,
        hasBase: old ? old.data.hasBase : layers.length > 0,
      },
    };
    this.layers = colour ? [layer, ...layers] : layers;
    this.canvasManager.render();
  }

  hasBackground() {
    return isBackground(this.layers[0]);
  }

  /** Make the fill cover the whole canvas again, after a change of size */
  stretchBackground() {
    if (!this.hasBackground()) return;
    const [{ data, ...layer }, ...others] = this.layers; // A copy, because the undo history holds the original
    const { width, height } = this.canvasManager.getSize();
    this.layers = [{ ...layer, data: { ...data, x: 0, y: 0, width, height } }, ...others];
  }

  /**
   * Move a layer to the front (top of z-order)
   * @param {number} layerIndex - Index of layer to move
   * @returns {boolean} True if layer was moved, false otherwise
   */
  moveLayerToFront(layerIndex) {
    // Don't allow moving the base image layer
    if (layerIndex < countFixedLayers(this.layers) || layerIndex >= this.layers.length) {
      return false;
    }

    // Already at the front?
    if (layerIndex === this.layers.length - 1) {
      return false;
    }

    this.saveUndoState();

    // Move layer to end of array (top of z-order)
    const layer = this.layers.splice(layerIndex, 1)[0];
    this.layers.push(layer);

    // Re-render
    this.canvasManager.render();

    return true;
  }

  /**
   * Move a layer forward one position (up in z-order)
   * @param {number} layerIndex - Index of layer to move
   * @returns {boolean} True if layer was moved, false otherwise
   */
  moveLayerForward(layerIndex) {
    // Don't allow moving the base image layer
    if (layerIndex < countFixedLayers(this.layers) || layerIndex >= this.layers.length) {
      return false;
    }

    // Already at the front?
    if (layerIndex === this.layers.length - 1) {
      return false;
    }

    this.saveUndoState();

    // Swap with next layer
    const temp = this.layers[layerIndex];
    this.layers[layerIndex] = this.layers[layerIndex + 1];
    this.layers[layerIndex + 1] = temp;

    // Re-render
    this.canvasManager.render();

    return true;
  }

  /**
   * Move a layer backward one position (down in z-order)
   * @param {number} layerIndex - Index of layer to move
   * @returns {boolean} True if layer was moved, false otherwise
   */
  moveLayerBackward(layerIndex) {
    // Don't allow moving the base image layer, nor anything behind it
    if (layerIndex <= countFixedLayers(this.layers) || layerIndex >= this.layers.length) {
      return false;
    }

    this.saveUndoState();

    // Swap with previous layer
    const temp = this.layers[layerIndex];
    this.layers[layerIndex] = this.layers[layerIndex - 1];
    this.layers[layerIndex - 1] = temp;

    // Re-render
    this.canvasManager.render();

    return true;
  }

  /**
   * Move a layer to the back (just above base image in z-order)
   * @param {number} layerIndex - Index of layer to move
   * @returns {boolean} True if layer was moved, false otherwise
   */
  moveLayerToBack(layerIndex) {
    // Don't allow moving the base image layer, or the one just above it, which is at the back already
    const back = countFixedLayers(this.layers);
    if (layerIndex <= back || layerIndex >= this.layers.length) {
      return false;
    }

    this.saveUndoState();

    // Move layer to just after the base image
    const layer = this.layers.splice(layerIndex, 1)[0];
    this.layers.splice(back, 0, layer);

    // Re-render
    this.canvasManager.render();

    return true;
  }

  /**
   * Get the current state as a serializable object
   * (for potential future save/load functionality)
   * @returns {Object}
   */
  getState() {
    return {
      layers: this.layers.map((layer) => ({
        ...layer,
        // Images need special handling for serialization
        data: layer.type === "image" ? { ...layer.data, image: layer.data.image.src } : layer.data,
      })),
      canvasSize: this.canvasManager.getSize(),
    };
  }
}
