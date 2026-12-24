/**
 * Colour Picker Dialogs
 *
 * Dialogs for colour selection: main colour picker and shape fill colour picker.
 * Both include palette swatches, custom hex input, and eyedropper functionality.
 *
 * Exports:
 * - initColourDialogs() - Initialize colour dialog event handlers
 * - showColourPickerDialog() - Show the main colour picker dialog
 * - showShapeFillPickerDialog() - Show the shape fill colour picker dialog
 */

import { state, persistState } from "../../state.js";
import { showToast } from "../../utils/toast.js";
import { EYEDROPPER_TITLE, pickColour } from "../../utils/eyedropper.js";
import { initColourPalette, selectColour } from "../colour-palette.js";
import { getPaletteColours } from "../../utils/colours.js";

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize colour dialog event handlers
 */
export function initColourDialogs() {
  // Main Colour Picker dialog
  const colourPickerDialog = document.getElementById("dialog-colour-picker");
  const colourPickerInput = document.getElementById("colour-picker-input");
  const colourHexInput = document.getElementById("colour-hex-input");

  document.getElementById("colour-picker-cancel").addEventListener("click", () => colourPickerDialog.close());

  // Sync color picker and hex input
  colourPickerInput.addEventListener("input", (e) => {
    colourHexInput.value = e.target.value.toUpperCase();
  });

  colourHexInput.addEventListener("input", (e) => {
    const hex = e.target.value;
    if (/^#[0-9A-Fa-f]{6}$/.test(hex)) {
      colourPickerInput.value = hex;
    }
  });

  // Eyedropper button
  addEyedropper("eyedropper-btn", colourPickerDialog, colourPickerInput, colourHexInput);

  colourPickerDialog.addEventListener("submit", handleColourPickerSubmit);

  // Shape Fill Colour Picker dialog
  const shapeFillPickerDialog = document.getElementById("dialog-shape-fill-picker");
  const shapeFillPickerInput = document.getElementById("shape-fill-picker-input");
  const shapeFillHexInput = document.getElementById("shape-fill-hex-input");

  document.getElementById("shape-fill-picker-cancel").addEventListener("click", () => shapeFillPickerDialog.close());

  // Sync color picker and hex input
  shapeFillPickerInput.addEventListener("input", (e) => {
    shapeFillHexInput.value = e.target.value.toUpperCase();
  });

  shapeFillHexInput.addEventListener("input", (e) => {
    const value = e.target.value.toLowerCase();
    if (value === "transparent") {
      // Allow "transparent" text
      return;
    }
    const hex = e.target.value;
    if (/^#[0-9A-Fa-f]{6}$/.test(hex)) {
      shapeFillPickerInput.value = hex;
    }
  });

  // Eyedropper button for shape fill
  addEyedropper("shape-fill-eyedropper-btn", shapeFillPickerDialog, shapeFillPickerInput, shapeFillHexInput);

  shapeFillPickerDialog.addEventListener("submit", handleShapeFillPickerSubmit);
}

/** Make a dialog's eyedropper button put the picked colour in the dialog, which steps aside meanwhile */
function addEyedropper(id, dialog, colourInput, hexInput) {
  const button = document.getElementById(id);
  button.title = EYEDROPPER_TITLE;
  button.addEventListener("click", async (e) => {
    dialog.close();
    const colour = await pickColour(e);
    if (colour) {
      colourInput.value = colour;
      hexInput.value = colour;
    }
    dialog.showModal();
  });
}

// ============================================================================
// Main Colour Picker Dialog
// ============================================================================

/**
 * Show the main colour picker dialog
 * Used for selecting annotation colours (arrows, text, etc.)
 */
export function showColourPickerDialog() {
  const dialog = document.getElementById("dialog-colour-picker");
  const colourPickerInput = document.getElementById("colour-picker-input");
  const colourHexInput = document.getElementById("colour-hex-input");

  // Set to current colour
  colourPickerInput.value = state.currentColour;
  colourHexInput.value = state.currentColour.toUpperCase();

  dialog.showModal();
}

/**
 * Handle main colour picker dialog form submission
 */
function handleColourPickerSubmit(e) {
  e.preventDefault();
  const colourHexInput = document.getElementById("colour-hex-input");
  const hex = colourHexInput.value.toUpperCase();

  // Validate hex colour
  if (/^#[0-9A-Fa-f]{6}$/.test(hex)) {
    // Save as last custom colour and persist to localStorage
    state.lastCustomColour = hex;
    persistState("lastCustomColour", hex);

    // Refresh palette to show the new custom color
    initColourPalette(showColourPickerDialog);

    // Select the color
    selectColour(hex);
  }

  document.getElementById("dialog-colour-picker").close();
}

// ============================================================================
// Shape Fill Colour Picker Dialog
// ============================================================================

/**
 * Show the shape fill colour picker dialog
 * Includes palette swatches, custom picker, and transparent option
 */
export function showShapeFillPickerDialog() {
  const dialog = document.getElementById("dialog-shape-fill-picker");
  const shapeFillPickerInput = document.getElementById("shape-fill-picker-input");
  const shapeFillHexInput = document.getElementById("shape-fill-hex-input");
  const palette = document.getElementById("shape-fill-palette");

  // Populate colour palette (6 base colours + last custom + transparent)
  palette.innerHTML = "";

  // Get base colours from config/defaults.js
  const colours = getPaletteColours();
  const colourNames = ["White", "Black", "Red", "Green", "Blue", "Yellow"];

  // Add 6 base colour swatches
  colours.forEach((hex, index) => {
    const name = colourNames[index] || `Colour ${index + 1}`;
    const swatch = document.createElement("button");
    swatch.type = "button";
    swatch.className = "w-12 h-12 rounded-sm border-2 border-gray-600 hover:border-blue-400 transition-colors";
    swatch.style.backgroundColor = hex;
    swatch.title = name;
    swatch.addEventListener("click", () => {
      selectShapeFillColour(hex);
    });
    palette.appendChild(swatch);
  });

  // Add last custom colour swatch (if exists)
  if (state.lastCustomColour) {
    const customSwatch = document.createElement("button");
    customSwatch.type = "button";
    customSwatch.className = "w-12 h-12 rounded-sm border-2 border-gray-600 hover:border-blue-400 transition-colors";
    customSwatch.style.backgroundColor = state.lastCustomColour;
    customSwatch.title = "Last Custom Colour";
    customSwatch.addEventListener("click", () => {
      selectShapeFillColour(state.lastCustomColour);
    });
    palette.appendChild(customSwatch);
  }

  // Add transparent swatch (checkerboard pattern)
  const transparentSwatch = document.createElement("button");
  transparentSwatch.type = "button";
  transparentSwatch.className = "w-12 h-12 rounded-sm border-2 border-gray-600 hover:border-blue-400 transition-colors";
  transparentSwatch.style.background = "transparent";
  transparentSwatch.style.backgroundImage = "linear-gradient(45deg, #555 25%, transparent 25%), linear-gradient(-45deg, #555 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #555 75%), linear-gradient(-45deg, transparent 75%, #555 75%)";
  transparentSwatch.style.backgroundSize = "8px 8px";
  transparentSwatch.style.backgroundPosition = "0 0, 0 4px, 4px -4px, -4px 0px";
  transparentSwatch.title = "Transparent (No Fill)";
  transparentSwatch.addEventListener("click", () => {
    selectShapeFillColour("transparent");
  });
  palette.appendChild(transparentSwatch);

  // Set to current fill colour in custom picker
  if (state.shapeFillColour === "transparent") {
    shapeFillHexInput.value = "";
    shapeFillPickerInput.value = "#FFFFFF"; // Default color picker value
  } else {
    shapeFillPickerInput.value = state.shapeFillColour;
    shapeFillHexInput.value = state.shapeFillColour.toUpperCase();
  }

  dialog.showModal();
}

/**
 * Select a shape fill colour and close the dialog
 * @param {string} colour - Hex colour or "transparent"
 */
function selectShapeFillColour(colour) {
  state.shapeFillColour = colour;
  persistState("shapeFillColour", colour);
  updateShapeFillIndicator(colour);

  // Close dialog
  document.getElementById("dialog-shape-fill-picker").close();

  // Show toast
  if (colour === "transparent") {
    showToast("Fill set to transparent", "success");
  } else {
    showToast(`Fill colour set to ${colour}`, "success");
  }
}

/**
 * Handle shape fill picker dialog form submission
 */
function handleShapeFillPickerSubmit(e) {
  e.preventDefault();
  const shapeFillHexInput = document.getElementById("shape-fill-hex-input");
  const value = shapeFillHexInput.value.trim();

  // Only process if user entered something
  if (value) {
    const hex = value.toUpperCase();
    if (/^#[0-9A-Fa-f]{6}$/.test(hex)) {
      state.shapeFillColour = hex;
      persistState("shapeFillColour", hex);
      updateShapeFillIndicator(hex);

      // Save as last custom colour
      state.lastCustomColour = hex;
      persistState("lastCustomColour", hex);

      showToast(`Fill colour set to ${hex}`, "success");
    } else {
      showToast("Invalid hex colour format", "error");
      return;
    }
  }

  document.getElementById("dialog-shape-fill-picker").close();
}

/**
 * Update the shape fill indicator in the UI
 * Shows solid colour or checkerboard pattern for transparent
 * @param {string} colour - Hex colour or "transparent"
 */
function updateShapeFillIndicator(colour) {
  const indicator = document.getElementById("shape-fill-indicator");
  if (!indicator) return;

  if (colour === "transparent") {
    // Show checkerboard pattern for transparent
    indicator.style.background = "transparent";
    indicator.style.backgroundImage = "linear-gradient(45deg, #ccc 25%, transparent 25%), linear-gradient(-45deg, #ccc 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #ccc 75%), linear-gradient(-45deg, transparent 75%, #ccc 75%)";
    indicator.style.backgroundSize = "8px 8px";
    indicator.style.backgroundPosition = "0 0, 0 4px, 4px -4px, -4px 0px";
  } else {
    // Show solid color
    indicator.style.background = colour;
    indicator.style.backgroundImage = "none";
  }
}
