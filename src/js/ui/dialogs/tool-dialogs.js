/**
 * Tool-Specific Dialogs
 *
 * Dialogs for specific annotation tools: Steps Reset and Symbol Picker.
 * These provide configuration interfaces for the Steps and Symbols tools.
 *
 * Exports:
 * - initToolDialogs() - Initialize tool dialog event handlers
 * - showStepsResetDialog() - Show the steps counter reset dialog
 * - showSymbolPickerDialog() - Show the symbol selection dialog
 * - showEditSymbolsDialog() - Add or remove symbols
 */

import { modules } from "../../state.js";
import { showToast } from "../../utils/toast.js";
import { getSymbols, saveSymbols } from "../../utils/config.js";

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize tool-specific dialog event handlers
 */
export function initToolDialogs() {
  // Steps Reset dialog
  const stepsResetDialog = document.getElementById("dialog-steps-reset");
  const stepsResetInput = document.getElementById("steps-reset-number");

  // Handle Enter key to submit, ESC to cancel (ESC handled automatically by dialog)
  stepsResetInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleStepsResetSubmit(e);
    }
  });

  stepsResetDialog.addEventListener("submit", handleStepsResetSubmit);

  // Symbol Picker dialog - symbols are populated dynamically in showSymbolPickerDialog
  const symbolPickerDialog = document.getElementById("dialog-symbol-picker");
  symbolPickerDialog.addEventListener("submit", (e) => {
    e.preventDefault();
    symbolPickerDialog.close();
  });
}

// ============================================================================
// Steps Reset Dialog
// ============================================================================

/**
 * Show the steps counter reset dialog
 *
 * Allows users to change the current step number for the Steps tool.
 * Displays the current step symbol and updates preview as number changes.
 */
export function showStepsResetDialog() {
  const dialog = document.getElementById("dialog-steps-reset");
  const stepsResetInput = document.getElementById("steps-reset-number");
  const stepsCurrentSymbol = document.getElementById("steps-current-symbol");

  // Set to current step number and symbol
  if (modules.stepsTool) {
    stepsResetInput.value = modules.stepsTool.currentStep;
    stepsResetInput.max = modules.stepsTool.steps.length;
    stepsCurrentSymbol.value = modules.stepsTool.getCurrentStepSymbol();
  } else {
    stepsResetInput.value = 1;
    stepsCurrentSymbol.value = "①";
  }

  // Update symbol preview when number changes
  const updateSymbol = () => {
    if (modules.stepsTool) {
      const stepNum = parseInt(stepsResetInput.value, 10);
      if (stepNum >= 1 && stepNum <= modules.stepsTool.steps.length) {
        stepsCurrentSymbol.value = modules.stepsTool.steps[stepNum - 1];
      }
    }
  };
  stepsResetInput.addEventListener("input", updateSymbol);

  dialog.showModal();

  // Focus and select the number input for easy editing
  setTimeout(() => {
    stepsResetInput.focus();
    stepsResetInput.select();
  }, 100);

  // Clean up event listener when dialog closes
  dialog.addEventListener(
    "close",
    () => {
      stepsResetInput.removeEventListener("input", updateSymbol);
    },
    { once: true },
  );
}

/**
 * Handle steps reset dialog form submission
 * Updates the steps tool counter to the specified number
 */
function handleStepsResetSubmit(e) {
  e.preventDefault();
  const stepNumber = parseInt(document.getElementById("steps-reset-number").value);

  // Access the steps tool and reset its counter
  if (modules.stepsTool) {
    const maxSteps = modules.stepsTool.steps.length;
    // Validate step number
    if (stepNumber >= 1 && stepNumber <= maxSteps) {
      modules.stepsTool.currentStep = stepNumber;

      // Show toast notification with the step symbol
      const symbol = modules.stepsTool.getCurrentStepSymbol();
      showToast(`Step counter set to ${symbol}`, "success");

      console.log(`Step counter reset to ${stepNumber}`);
    }
  }

  document.getElementById("dialog-steps-reset").close();

  // Refocus canvas to keep steps tool active
  setTimeout(() => {
    document.getElementById("main-canvas").focus();
  }, 50);
}

// ============================================================================
// Symbol Picker Dialog
// ============================================================================

/**
 * Show the symbol selection dialog
 *
 * Displays a grid of available symbols from config.
 * Clicking a symbol selects it for the Symbols tool.
 */
export function showSymbolPickerDialog() {
  const dialog = document.getElementById("dialog-symbol-picker");
  const grid = document.getElementById("symbol-picker-grid");

  // Get symbols from config
  const symbols = getSymbols();

  // Handle empty symbols array
  if (symbols.length === 0) {
    showToast("No symbols configured", "error");
    return;
  }

  // Clear existing buttons
  grid.innerHTML = "";

  // Adjust grid columns based on number of symbols
  const cols = Math.min(10, Math.ceil(Math.sqrt(symbols.length)));
  grid.className = `grid gap-2`;
  grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;

  // Create button for each symbol
  symbols.forEach((symbol) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "w-16 h-16 text-3xl rounded-sm bg-gray-700 hover:bg-gray-600 transition-colors flex items-center justify-center";
    button.textContent = symbol;
    button.addEventListener("click", () => {
      // Set the symbol on the tool
      if (modules.symbolsTool) {
        modules.symbolsTool.currentSymbol = symbol;
        console.log("Symbol selected:", symbol);

        // Show toast notification
        showToast(`Symbol set to ${symbol}`, "success");
      }
      dialog.close();
    });
    grid.appendChild(button);
  });

  dialog.showModal();
}

// ============================================================================
// Edit Symbols Dialog
// ============================================================================

/**
 * The symbols in some text, each once. Leaves out spaces, letters and digits, which often come
 * along when copying from a web page.
 * @param {string} text
 * @returns {string[]}
 */
export function splitSymbols(text) {
  const parts = Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment); // Some symbols are several characters
  return [...new Set(parts.filter((part) => !/^[\s\p{L}\p{Nd}]+$/u.test(part)))];
}

/** How to get the system's own list of emoji */
function emojiKeys() {
  if (/Mac/.test(navigator.platform)) return "Ctrl+Cmd+Space opens a list of them.";
  if (/Win/.test(navigator.platform)) return "Windows+. (full stop) opens a list of them.";
  return "On KDE, Meta+. (full stop) opens a list of them.";
}

/**
 * Let the user add and remove symbols
 * @returns {Promise<boolean>} Whether the list was changed
 */
export function showEditSymbolsDialog() {
  const dialog = document.getElementById("dialog-edit-symbols");
  const grid = document.getElementById("edit-symbols-grid");
  const input = document.getElementById("edit-symbols-input");
  const save = document.getElementById("edit-symbols-save");
  let symbols = [...getSymbols()];
  document.getElementById("edit-symbols-keys").textContent = emojiKeys();
  input.value = "";

  const show = () => {
    grid.replaceChildren(...symbols.map((symbol) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "w-9 h-9 text-xl rounded-sm bg-gray-700 hover:bg-red-700 transition-colors flex items-center justify-center";
      button.textContent = symbol;
      button.title = "Remove";
      button.addEventListener("click", () => {
        symbols = symbols.filter((other) => other !== symbol);
        show();
      });
      return button;
    }));
    save.disabled = symbols.length === 0;
  };

  const add = () => {
    const added = splitSymbols(input.value);
    if (input.value.trim() && added.length === 0) return showToast("There are no symbols in that", "error");
    symbols = [...new Set([...symbols, ...added])];
    input.value = "";
    show();
    grid.scrollTop = grid.scrollHeight; // To the new ones
  };

  return new Promise((resolve) => {
    let changed = false;
    const finish = async (list) => {
      try {
        await saveSymbols(list);
        modules.symbolsTool.setSymbols(getSymbols());
        changed = true;
        dialog.close();
      } catch (err) {
        showToast(`Could not save the symbols: ${err.message}`, "error");
      }
    };
    document.getElementById("edit-symbols-add").onclick = add;
    input.onkeydown = (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault(); // Would close the dialog
      add();
    };
    save.onclick = () => {
      add(); // In case something is still in the box
      if (!input.value) finish(symbols);
    };
    document.getElementById("edit-symbols-standard").onclick = () => finish(null);
    document.getElementById("edit-symbols-cancel").onclick = () => dialog.close();
    dialog.onclose = () => resolve(changed);
    show();
    dialog.showModal();
    input.focus();
  });
}
