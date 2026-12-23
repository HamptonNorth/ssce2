/**
 * Clipboard Operations
 * Handles paste from clipboard, copy to clipboard, and flatten layers
 */

import { state, modules } from "./state.js";
import { imageFromFile } from "./utils/image-ops.js";
import { showToast } from "./utils/toast.js";
import { getTextSize } from "./utils/config.js";

// ============================================================================
// Clipboard Operations
// ============================================================================

/**
 * Use a pasted image: open it if the canvas is empty, combine it if the Combine tool
 * is active, and otherwise ask where to put it.
 * @param {File} file
 * @param {Function} loadImageFile - Callback to load an image file
 * @param {Function} showPastePositionDialog - Callback to show paste position dialog
 */
export async function handlePastedImage(file, loadImageFile, showPastePositionDialog) {
  if (!modules.layerManager.hasLayers()) return loadImageFile(file);
  if (state.currentTool === "combine") return modules.combineTool.loadSecondImage(file);

  try {
    state.pendingPasteImage = await imageFromFile(file);
    showPastePositionDialog();
  } catch {
    showToast("Failed to load pasted image", "error");
  }
}

/**
 * Handle paste from the File menu. The browser asks for permission the first time.
 * (Ctrl+V is handled by the paste event in keyboard.js.)
 * @param {Function} loadImageFile - Callback to load an image file
 * @param {Function} showPastePositionDialog - Callback to show paste position dialog
 */
export async function handlePasteFromClipboard(loadImageFile, showPastePositionDialog) {
  try {
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find((t) => t.startsWith("image/"));
      if (!type) continue;
      const file = new File([await item.getType(type)], "pasted-image.png", { type });
      return await handlePastedImage(file, loadImageFile, showPastePositionDialog);
    }
    showToast("No image found in clipboard", "error");
  } catch (err) {
    const blocked = err.name === "NotAllowedError";
    if (!blocked) console.error("Paste error:", err);
    showToast(blocked ? "Clipboard access is blocked for this menu. Press Ctrl+V instead." : `Failed to paste: ${err.message}`, "error");
  }
}

/**
 * Handle copy to clipboard via menu or keyboard shortcut
 */
export async function handleCopyToClipboard() {
  if (!modules.layerManager.hasLayers()) {
    showToast("Nothing to copy", "error");
    return;
  }

  try {
    const canvas = modules.canvasManager.getCanvas();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    showToast("Image copied to clipboard", "success");
  } catch (err) {
    console.error("Copy error:", err);
    showToast("Failed to copy: " + err.message, "error");
  }
}

/**
 * Handle flatten layers - merge all layers into a single base image
 * @param {Function} updateStatusBar - Callback to update status bar
 * @param {Function} updateUndoRedoButtons - Callback to update undo/redo buttons
 */
export async function handleFlatten(updateStatusBar, updateUndoRedoButtons) {
  if (!modules.layerManager.hasLayers()) {
    showToast("Nothing to flatten", "error");
    return;
  }

  const layers = modules.layerManager.getLayers();

  // If only one layer (base image), nothing to flatten
  if (layers.length <= 1) {
    showToast("Only one layer - nothing to flatten", "error");
    return;
  }

  // Get current canvas as data URL
  const flattenedDataURL = modules.canvasManager.toDataURL();

  // Create new image from flattened canvas
  const img = new Image();
  img.onload = () => {
    // Clear all layers and replace with single flattened image
    modules.layerManager.clear();
    modules.layerManager.addImageLayer(img);

    // Mark as having unsaved changes
    state.hasUnsavedChanges = true;
    updateStatusBar();
    updateUndoRedoButtons();

    // Render
    modules.canvasManager.render();

    // Update zoom button after flattening
    import("./utils/zoom.js").then((zoom) => {
      zoom.updateZoomButton();
    });

    showToast("Layers flattened successfully", "success");
  };
  img.src = flattenedDataURL;
}

/**
 * Helper: Get text font size from size name
 */
function getTextFontSize(size) {
  return getTextSize(size).fontSize;
}

/**
 * Helper: Get step font size from size name
 */
function getStepFontSize(size) {
  return getTextSize(size).fontSize;
}

/**
 * Helper: Get symbol font size from size name
 */
function getSymbolFontSize(size) {
  return getTextSize(size).fontSize;
}

/**
 * Handle flatten selected layers - merge selected layers into a single image layer
 * @param {Function} updateStatusBar - Callback to update status bar
 * @param {Function} updateUndoRedoButtons - Callback to update undo/redo buttons
 */
export async function handleFlattenSelected(updateStatusBar, updateUndoRedoButtons) {
  // Check if select tool is active and has selection
  if (state.currentTool !== "select" || !modules.selectTool.hasSelection()) {
    showToast("No layers selected. Switch to Select tool and select layers first.", "warning");
    return;
  }

  const selectedIndices = modules.selectTool.selectedLayerIndices;

  // Need at least 2 layers to flatten
  if (selectedIndices.length < 2) {
    showToast("Select at least 2 layers to flatten", "warning");
    return;
  }

  const layers = modules.layerManager.getLayers();
  const canvasSize = modules.canvasManager.getSize();

  // Calculate bounding box of selected layers first
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  selectedIndices.forEach((idx) => {
    const layer = layers[idx];

    // Update bounding box based on layer type
    if (layer.type === "arrow" || layer.type === "line") {
      minX = Math.min(minX, layer.data.startX, layer.data.endX);
      minY = Math.min(minY, layer.data.startY, layer.data.endY);
      maxX = Math.max(maxX, layer.data.startX, layer.data.endX);
      maxY = Math.max(maxY, layer.data.startY, layer.data.endY);
    } else if (layer.type === "image") {
      const imgX = layer.data.x || 0;
      const imgY = layer.data.y || 0;
      minX = Math.min(minX, imgX);
      minY = Math.min(minY, imgY);
      maxX = Math.max(maxX, imgX + layer.data.width);
      maxY = Math.max(maxY, imgY + layer.data.height);
    } else if (layer.type === "shape") {
      minX = Math.min(minX, layer.data.x);
      minY = Math.min(minY, layer.data.y);
      maxX = Math.max(maxX, layer.data.x + layer.data.width);
      maxY = Math.max(maxY, layer.data.y + layer.data.height);
    } else if (layer.type === "text") {
      // Calculate actual text bounds using canvas measureText
      const ctx = modules.canvasManager.ctx;
      const fontSize = getTextFontSize(layer.data.size);
      ctx.font = `${fontSize}px sans-serif`;

      const lines = layer.data.text.split("\n");
      const lineHeight = fontSize * 1.2;
      let maxWidth = 0;

      for (const line of lines) {
        const metrics = ctx.measureText(line);
        if (metrics.width > maxWidth) {
          maxWidth = metrics.width;
        }
      }

      minX = Math.min(minX, layer.data.x);
      minY = Math.min(minY, layer.data.y);
      maxX = Math.max(maxX, layer.data.x + maxWidth);
      maxY = Math.max(maxY, layer.data.y + lines.length * lineHeight);
    } else if (layer.type === "step" || layer.type === "symbol") {
      // For step/symbol, measure the single character
      const ctx = modules.canvasManager.ctx;
      const fontSize = layer.type === "step" ? getStepFontSize(layer.data.size) : getSymbolFontSize(layer.data.size);
      ctx.font = `${fontSize}px sans-serif`;
      const metrics = ctx.measureText(layer.data.symbol);

      minX = Math.min(minX, layer.data.x);
      minY = Math.min(minY, layer.data.y);
      maxX = Math.max(maxX, layer.data.x + metrics.width);
      maxY = Math.max(maxY, layer.data.y + fontSize);
    }
  });

  // Add padding to bounding box
  const padding = 5;
  minX = Math.max(0, minX - padding);
  minY = Math.max(0, minY - padding);
  maxX = Math.min(canvasSize.width, maxX + padding);
  maxY = Math.min(canvasSize.height, maxY + padding);

  const boundWidth = Math.ceil(maxX - minX);
  const boundHeight = Math.ceil(maxY - minY);

  // Create temporary canvas sized to bounding box
  const tempCanvas = document.createElement("canvas");
  tempCanvas.width = boundWidth;
  tempCanvas.height = boundHeight;
  const tempCtx = tempCanvas.getContext("2d");

  // Translate context to account for offset, then render layers
  tempCtx.save();
  tempCtx.translate(-minX, -minY);

  // Render layers in z-order (lowest index first = bottom, highest index last = top)
  const sortedIndices = [...selectedIndices].sort((a, b) => a - b);
  sortedIndices.forEach((idx) => {
    const layer = layers[idx];
    modules.canvasManager.renderLayerToContext(tempCtx, layer);
  });

  tempCtx.restore();

  // Get flattened image as data URL
  const flattenedDataURL = tempCanvas.toDataURL();

  // Create new image from flattened selected layers
  const img = new Image();
  img.onload = () => {
    // Remove selected layers (in reverse order to maintain indices)
    const sortedIndices = [...selectedIndices].sort((a, b) => b - a);
    sortedIndices.forEach((idx) => {
      layers.splice(idx, 1);
    });

    // Add flattened image as new layer at position of lowest selected index
    const insertPosition = Math.min(...selectedIndices);
    const flattenedLayer = {
      type: "image",
      id: modules.layerManager.generateId(),
      data: {
        image: img,
        x: minX,
        y: minY,
        width: img.width,
        height: img.height,
      },
    };

    // Insert at the position of the first selected layer
    layers.splice(insertPosition, 0, flattenedLayer);

    // Clear selection
    modules.selectTool.selectedLayerIndices = [];

    // Mark as having unsaved changes
    state.hasUnsavedChanges = true;
    updateStatusBar();
    updateUndoRedoButtons();

    // Render
    modules.canvasManager.render();

    showToast(`${selectedIndices.length} layers flattened successfully`, "success");
  };
  img.src = flattenedDataURL;
}
