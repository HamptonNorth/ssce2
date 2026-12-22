/**
 * Keyboard Shortcuts
 * Handles keyboard event listeners and shortcuts
 */

import { state, modules } from "./state.js";
import { showToast } from "./utils/toast.js";

// ============================================================================
// Keyboard Shortcuts
// ============================================================================

/**
 * Initialize keyboard shortcuts
 * @param {Object} handlers - Object containing all handler functions
 */
export function initKeyboardShortcuts(handlers) {
  const { newCanvas, openFile, handleSave, handleSaveAs, handlePrint, handleExportPng, handleBulkExport, handleUndo, handleRedo, handleCopyToClipboard, handlePasteFromClipboard, showPastePositionDialog, setActiveTool, loadImageFile, handleSnapshot } = handlers;

  document.addEventListener("keydown", (e) => {
    // Check for modifier keys
    const ctrl = e.ctrlKey || e.metaKey;
    const shift = e.shiftKey;

    // File operations
    if (ctrl && !shift && e.key === "n") {
      e.preventDefault();
      newCanvas();
    }
    if (ctrl && !shift && e.key === "o") {
      e.preventDefault();
      openFile();
    }
    if (ctrl && !shift && e.key === "s") {
      e.preventDefault();
      handleSave();
    }
    if (ctrl && shift && e.key === "S") {
      e.preventDefault();
      handleSaveAs();
    }
    if (ctrl && e.key === "p") {
      e.preventDefault();
      handlePrint();
    }

    // Export as PNG (Ctrl+E)
    if (ctrl && !shift && e.key === "e") {
      e.preventDefault();
      handleExportPng();
    }

    // Bulk Export / Backup (Ctrl+Shift+E)
    if (ctrl && shift && e.key === "E") {
      e.preventDefault();
      handleBulkExport();
    }

    // Take snapshot (Alt+S)
    if (e.altKey && !ctrl && !shift && (e.key === "s" || e.key === "S")) {
      e.preventDefault();
      handleSnapshot();
    }

    // Undo/Redo (only when not in text input - let native undo/redo work there)
    if (ctrl && !shift && e.key === "z" && !e.target.matches("input, textarea")) {
      e.preventDefault();
      handleUndo();
    }
    if (ctrl && (e.key === "y" || (shift && e.key === "Z")) && !e.target.matches("input, textarea")) {
      e.preventDefault();
      handleRedo();
    }

    // Copy to clipboard (only when not in text input)
    if (ctrl && !shift && e.key === "c" && !e.target.matches("input, textarea")) {
      e.preventDefault();
      handleCopyToClipboard();
    }

    // Paste from clipboard: do NOT preventDefault - let the native paste event fire
    // so that the paste handler can read e.clipboardData synchronously

    // Arrow keys for moving selected objects (only when not typing in text input)
    if (!e.target.matches("input, textarea")) {
      const isArrowKey = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key);

      if (isArrowKey && state.currentTool === "select" && modules.selectTool.hasSelection()) {
        e.preventDefault();

        // Ctrl key = 1px movement, no modifier = 10px movement
        const step = ctrl ? 1 : 10;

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

        modules.selectTool.moveSelectedLayer(dx, dy);
      }

      // Tool shortcuts (only when no modifier keys held)
      if (!ctrl && !e.altKey) {
        if (e.key === "v" || e.key === "V") setActiveTool("select");
        if (e.key === "a" || e.key === "A") setActiveTool("arrow");
        if (e.key === "l" || e.key === "L") setActiveTool("line");
        if (e.key === "t" || e.key === "T") setActiveTool("text");
        if (e.key === "c" || e.key === "C") setActiveTool("combine");
        if (e.key === "r" || e.key === "R") setActiveTool("crop");
        if (e.key === "u" || e.key === "U") setActiveTool("cut");
        if (e.key === "f" || e.key === "F") setActiveTool("fill");
      }
    }

    // Escape to deselect tool (only if no dialog is open)
    if (e.key === "Escape") {
      const openDialog = document.querySelector("dialog[open]");
      if (!openDialog) {
        setActiveTool("select");
      }
    }
  });

  // Ctrl+V: the paste event carries the image, so this needs no permission prompt
  document.addEventListener("paste", (e) => {
    // Skip if user is typing in a text input
    if (e.target.matches("input, textarea")) return;

    e.preventDefault();

    const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith("image/"));
    if (item) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        handlePastedImage(ev.target.result, loadImageFile, showPastePositionDialog);
      };
      reader.readAsDataURL(item.getAsFile());
      return;
    }

    showToast("No image found in clipboard", "error");
  });
}

/**
 * Handle a pasted image data URL - load as primary or show position dialog
 * @param {string} dataUrl - Image data URL
 * @param {Function} loadImageFile - Callback to load image file
 * @param {Function} showPastePositionDialog - Callback to show position dialog
 */
function handlePastedImage(dataUrl, loadImageFile, showPastePositionDialog) {
  const img = new Image();
  img.onload = () => {
    if (!modules.layerManager.hasLayers()) {
      // No image loaded - convert to file and load as primary image
      fetch(dataUrl)
        .then((res) => res.blob())
        .then((blob) => {
          const file = new File([blob], "pasted-image.png", { type: "image/png" });
          loadImageFile(file);
        });
    } else {
      // Already have an image - show paste position dialog
      state.pendingPasteImage = img;
      showPastePositionDialog();
    }
  };
  img.onerror = () => {
    showToast("Failed to load pasted image", "error");
  };
  img.src = dataUrl;
}
