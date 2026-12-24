/**
 * Image Operation Dialogs
 *
 * Dialogs for image manipulation: Resize, Print, and Combine.
 *
 * Exports:
 * - initImageDialogs(callbacks) - Initialize image dialog event handlers
 * - showResizeDialog() - Show the canvas resize dialog
 * - showPrintDialog() - Show the print options dialog
 * - showCombineDialog() - Show image combine position dialog
 */

import { state, modules } from "../../state.js";
import { printImage, exportPrintDebugHtml } from "../../utils/export.js";
import { showToast } from "../../utils/toast.js";
import { showConfirmModal } from "./alert-confirm.js";
import { getPrintConfig, savePrintConfig } from "../../utils/config.js";

// Callback storage for image dialogs
let callbacks = {
  updateStatusBar: null,
  updateUndoRedoButtons: null,
};

// Track which dimension was last edited for aspect ratio calculations
let resizeLastEdited = null;

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize image dialog event handlers
 *
 * @param {Object} options - Callback functions
 * @param {Function} options.updateStatusBar - Update the status bar display
 * @param {Function} options.updateUndoRedoButtons - Update undo/redo button states
 */
export function initImageDialogs(options) {
  callbacks = { ...callbacks, ...options };

  // Resize dialog
  const resizeDialog = document.getElementById("dialog-resize");
  document.getElementById("resize-cancel").addEventListener("click", () => resizeDialog.close());
  resizeDialog.addEventListener("submit", handleResizeSubmit);
  // ESC key to close resize dialog
  resizeDialog.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      resizeDialog.close();
    }
  });
  initResizeAddMode();

  // Anchor buttons for resize
  document.querySelectorAll(".anchor-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".anchor-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
    });
  });

  // Print dialog
  const printDialog = document.getElementById("dialog-print");
  document.getElementById("print-cancel").addEventListener("click", () => printDialog.close());
  document.getElementById("print-debug").addEventListener("click", handlePrintDebug);
  printDialog.addEventListener("submit", handlePrintSubmit);

  // Combine dialog
  const combineDialog = document.getElementById("dialog-combine");
  document.getElementById("combine-cancel").addEventListener("click", () => combineDialog.close());
  document.querySelectorAll(".position-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      combineDialog.close();
      modules.combineTool.positionSecondImage(btn.dataset.position);
    });
  });
}

// ============================================================================
// Resize Dialog
// ============================================================================

/**
 * Show the canvas resize dialog
 * Pre-populates with current canvas dimensions
 */
export function showResizeDialog() {
  const dialog = document.getElementById("dialog-resize");
  const size = modules.canvasManager.getSize();
  const addModeCheckbox = document.getElementById("resize-add-mode");
  const keepRatioCheckbox = document.getElementById("resize-keep-ratio");
  const widthInput = document.getElementById("resize-width");
  const heightInput = document.getElementById("resize-height");

  // Reset last edited tracker
  resizeLastEdited = null;

  // Set initial values based on add mode
  if (addModeCheckbox.checked) {
    widthInput.value = 0;
    heightInput.value = 0;
  } else {
    widthInput.value = size.width;
    heightInput.value = size.height;
  }

  // Disable keep ratio if add mode is active (doesn't make sense together)
  keepRatioCheckbox.disabled = addModeCheckbox.checked;
  if (addModeCheckbox.checked) {
    keepRatioCheckbox.checked = false;
  }

  dialog.showModal();
}

/**
 * Initialize resize dialog checkbox behaviors and input listeners
 * Sets up the "add mode" and "keep ratio" checkbox interactions
 */
function initResizeAddMode() {
  const addModeCheckbox = document.getElementById("resize-add-mode");
  const keepRatioCheckbox = document.getElementById("resize-keep-ratio");
  const widthInput = document.getElementById("resize-width");
  const heightInput = document.getElementById("resize-height");

  // Helper to set/remove min attribute based on add mode
  const updateInputConstraints = (isAddMode) => {
    if (isAddMode) {
      widthInput.min = "0";
      heightInput.min = "0";
    } else {
      widthInput.removeAttribute("min");
      heightInput.removeAttribute("min");
    }
  };

  // Set initial constraints based on current add mode state
  updateInputConstraints(addModeCheckbox.checked);

  // Add mode checkbox change
  addModeCheckbox.addEventListener("change", () => {
    const size = modules.canvasManager.getSize();
    if (addModeCheckbox.checked) {
      // Switch to add mode: zero out fields, disable keep ratio, enforce min=0
      widthInput.value = 0;
      heightInput.value = 0;
      keepRatioCheckbox.disabled = true;
      keepRatioCheckbox.checked = false;
      updateInputConstraints(true);
    } else {
      // Switch to absolute mode: show current dimensions, enable keep ratio, remove min
      widthInput.value = size.width;
      heightInput.value = size.height;
      keepRatioCheckbox.disabled = false;
      updateInputConstraints(false);
    }
    resizeLastEdited = null;
  });

  // Width input change - update height if keep ratio is checked
  widthInput.addEventListener("input", () => {
    resizeLastEdited = "width";
    if (keepRatioCheckbox.checked && !addModeCheckbox.checked) {
      const size = modules.canvasManager.getSize();
      const aspectRatio = size.width / size.height;
      const newWidth = parseInt(widthInput.value) || 0;
      if (newWidth > 0) {
        heightInput.value = Math.round(newWidth / aspectRatio);
      }
    }
  });

  // Height input change - update width if keep ratio is checked
  heightInput.addEventListener("input", () => {
    resizeLastEdited = "height";
    if (keepRatioCheckbox.checked && !addModeCheckbox.checked) {
      const size = modules.canvasManager.getSize();
      const aspectRatio = size.width / size.height;
      const newHeight = parseInt(heightInput.value) || 0;
      if (newHeight > 0) {
        widthInput.value = Math.round(newHeight * aspectRatio);
      }
    }
  });

  // Keep ratio checkbox change - recalculate based on last edited field
  keepRatioCheckbox.addEventListener("change", () => {
    if (keepRatioCheckbox.checked && !addModeCheckbox.checked) {
      const size = modules.canvasManager.getSize();
      const aspectRatio = size.width / size.height;

      if (resizeLastEdited === "width") {
        const newWidth = parseInt(widthInput.value) || 0;
        if (newWidth > 0) {
          heightInput.value = Math.round(newWidth / aspectRatio);
        }
      } else if (resizeLastEdited === "height") {
        const newHeight = parseInt(heightInput.value) || 0;
        if (newHeight > 0) {
          widthInput.value = Math.round(newHeight * aspectRatio);
        }
      }
      // If neither was edited, leave both as-is
    }
  });
}

/**
 * Handle resize dialog form submission
 * Validates dimensions, warns about scaling down, and performs resize
 */
async function handleResizeSubmit(e) {
  e.preventDefault();

  const addMode = document.getElementById("resize-add-mode").checked;
  let width = parseInt(document.getElementById("resize-width").value) || 0;
  let height = parseInt(document.getElementById("resize-height").value) || 0;

  // In add mode, clamp negative values to 0 and add to current dimensions
  if (addMode) {
    width = Math.max(0, width);
    height = Math.max(0, height);
    const currentSize = modules.canvasManager.getSize();
    width = currentSize.width + width;
    height = currentSize.height + height;
  }

  if (width > 0 && height > 0) {
    // Get resize limits from config
    const warningLimit = state.config?.resizeWarningTrigger || 1920;
    const errorLimit = state.config?.resizeErrorTrigger || 3840;

    // Hard error if exceeds 4K
    if (width > errorLimit || height > errorLimit) {
      showToast(`Canvas size cannot exceed ${errorLimit}px in either dimension`, "error");
      return;
    }

    // Warning if exceeds Full HD
    if (width > warningLimit || height > warningLimit) {
      const proceed = await showConfirmModal("Large Canvas Warning", `Canvas size exceeds ${warningLimit}px which may affect performance.\n\nAre you sure you want to continue?`, { confirmText: "Continue Anyway", cancelText: "Cancel", type: "warning" });
      if (!proceed) return;
    }

    // Warn about scaling down (loses detail)
    const currentSize = modules.canvasManager.getSize();
    if (width < currentSize.width || height < currentSize.height) {
      const proceed = await showConfirmModal("Scale Down", `This will scale the image from ${currentSize.width}×${currentSize.height} to ${width}×${height}.\n\nScaling down will reduce image detail.`, { confirmText: "Resize", cancelText: "Cancel", type: "warning" });
      if (!proceed) return;
    }

    // Flatten and scale image
    const { flattenToImage, replaceWithImage } = await import("../../utils/image-ops.js");

    // Flatten all layers to single image
    const flatImage = await flattenToImage(modules.canvasManager, modules.layerManager);

    // Create scaled canvas
    const scaledCanvas = document.createElement("canvas");
    scaledCanvas.width = width;
    scaledCanvas.height = height;
    const scaledCtx = scaledCanvas.getContext("2d");

    // Draw scaled image
    scaledCtx.drawImage(flatImage, 0, 0, width, height);

    // Convert to image
    const scaledImage = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = scaledCanvas.toDataURL("image/png");
    });

    // Replace all layers with scaled image
    replaceWithImage(modules.layerManager, modules.canvasManager, scaledImage);

    state.hasUnsavedChanges = true;
    callbacks.updateStatusBar();

    // Recalculate zoom after canvas resize (zoom to fit new size)
    import("../../utils/zoom.js").then((zoom) => {
      zoom.recalculateZoom();
    });

    showToast(`Resized to ${width} × ${height}`, "success");
  }

  document.getElementById("dialog-resize").close();
}

// ============================================================================
// Print Dialog
// ============================================================================

/**
 * Show the print options dialog
 * Pre-populates with saved config values
 */
export function showPrintDialog() {
  const printConfig = getPrintConfig();

  // Set paper size radio
  const paperSizeRadio = document.querySelector(`input[name="paperSize"][value="${printConfig.paperSize}"]`);
  if (paperSizeRadio) paperSizeRadio.checked = true;

  // Set padding values
  const paddingVertical = document.querySelector('input[name="paddingVertical"]');
  const paddingHorizontal = document.querySelector('input[name="paddingHorizontal"]');
  if (paddingVertical) paddingVertical.value = printConfig.paddingVertical ?? 10;
  if (paddingHorizontal) paddingHorizontal.value = printConfig.paddingHorizontal ?? 10;

  // Set image position radio
  const imagePositionRadio = document.querySelector(`input[name="imagePosition"][value="${printConfig.imagePosition || "center"}"]`);
  if (imagePositionRadio) imagePositionRadio.checked = true;

  document.getElementById("dialog-print").showModal();
}

/**
 * Handle print dialog form submission
 */
async function handlePrintSubmit(e) {
  e.preventDefault();

  const orientation = document.querySelector('input[name="orientation"]:checked').value;
  const paperSize = document.querySelector('input[name="paperSize"]:checked').value;
  const paddingVertical = parseInt(document.querySelector('input[name="paddingVertical"]').value) || 10;
  const paddingHorizontal = parseInt(document.querySelector('input[name="paddingHorizontal"]').value) || 10;
  const imagePosition = document.querySelector('input[name="imagePosition"]:checked').value;

  // Save print config (persists across sessions)
  await savePrintConfig({ paperSize, paddingVertical, paddingHorizontal, imagePosition });

  // Get filename from state
  const filename = state.filename || "";

  printImage(modules.canvasManager, {
    orientation,
    paperSize,
    paddingVertical,
    paddingHorizontal,
    imagePosition,
    filename,
  });

  document.getElementById("dialog-print").close();
}

/**
 * Handle print debug button - exports HTML and opens in browser
 */
async function handlePrintDebug() {
  const orientation = document.querySelector('input[name="orientation"]:checked').value;
  const paperSize = document.querySelector('input[name="paperSize"]:checked').value;
  const paddingVertical = parseInt(document.querySelector('input[name="paddingVertical"]').value) || 10;
  const paddingHorizontal = parseInt(document.querySelector('input[name="paddingHorizontal"]').value) || 10;
  const imagePosition = document.querySelector('input[name="imagePosition"]:checked').value;
  const filename = state.filename || "";

  document.getElementById("dialog-print").close();

  await exportPrintDebugHtml(modules.canvasManager, {
    orientation,
    paperSize,
    paddingVertical,
    paddingHorizontal,
    imagePosition,
    filename,
  });
}

// ============================================================================
// Combine Dialog
// ============================================================================

/**
 * Show the image combine position dialog
 * Used when combining two images to choose relative positioning
 */
export function showCombineDialog() {
  document.getElementById("dialog-combine").showModal();
}
