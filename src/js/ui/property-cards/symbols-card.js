/**
 * Symbols Tool Property Card
 *
 * Properties:
 * - Symbol selector (grid of available symbols from config), with a button to change the list
 * - Size
 *
 * Note: No colour picker - emoji symbols have their own built-in colours
 */

import { BasePropertyCard } from "./base-card.js";
import { createButtonGroup } from "../components/button-group.js";
import { showEditSymbolsDialog } from "../dialogs/index.js";
import { modules } from "../../state.js";
import { getToolConfig, setToolConfig, getSymbols, getSymbolSizes } from "../../utils/config.js";

export class SymbolsCard extends BasePropertyCard {
  constructor() {
    super("symbols", "Symbols");

    // Component references
    this.sizeGroup = null;
    this.symbolButtons = [];
  }

  /**
   * Render the card content
   * @returns {HTMLElement}
   */
  renderContent() {
    const content = document.createElement("div");
    content.className = "flex flex-wrap gap-10 items-end";


    // === Symbol Selector Section ===
    const symbolSection = document.createElement("div");
    symbolSection.appendChild(this.createSymbolSelector(modules.symbolsTool.currentSymbol));
    content.appendChild(symbolSection);

    const edit = document.createElement("button");
    edit.type = "button";
    edit.id = "symbols-edit";
    edit.className = "px-2 py-1 text-xs rounded-sm border border-gray-600 hover:border-gray-400 bg-gray-700 text-gray-300";
    edit.textContent = "Edit Symbols";
    edit.title = "Add or remove symbols";
    edit.addEventListener("click", async () => {
      if (!(await showEditSymbolsDialog())) return;
      this.symbolButtons = [];
      symbolSection.replaceChildren(this.createSymbolSelector(modules.symbolsTool.currentSymbol));
    });

    // === Size Section ===
    const sizeSection = document.createElement("div");
    this.sizeGroup = createButtonGroup({
      label: "Size (px)",
      buttons: Object.entries(getSymbolSizes()).map(([value, pixels]) => ({ value, label: pixels, title: value.toUpperCase() })),
      value: getToolConfig("symbols", "size") || "md",
      onChange: (size) => setToolConfig("symbols", "size", size),
    });
    sizeSection.appendChild(this.sizeGroup.element);
    this.registerComponent(this.sizeGroup);
    content.appendChild(sizeSection);
    content.appendChild(edit);

    return content;
  }

  /**
   * Create the symbol selector grid
   * @param {string} currentSymbol - Currently selected symbol
   * @returns {HTMLElement}
   */
  createSymbolSelector(currentSymbol) {
    const container = document.createElement("div");

    // Label
    const label = document.createElement("div");
    label.className = "text-xs text-gray-400 mb-1";
    label.textContent = "Symbol";
    container.appendChild(label);

    // Symbol grid - max 20 per row (20 * 36px button + 19 * 4px gap = 796px)
    const grid = document.createElement("div");
    grid.className = "flex flex-wrap gap-1";
    grid.style.maxWidth = "796px";

    // Get symbols from defaults config
    const symbols = getSymbols();

    if (symbols.length === 0) {
      const noSymbols = document.createElement("span");
      noSymbols.className = "text-gray-500 text-sm";
      noSymbols.textContent = "No symbols configured";
      grid.appendChild(noSymbols);
    } else {
      symbols.forEach((symbol) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "w-9 h-9 text-xl rounded-sm bg-gray-600 hover:bg-gray-500 transition-colors flex items-center justify-center";
        button.textContent = symbol;
        button.title = symbol;

        // Highlight current symbol
        if (symbol === currentSymbol) {
          button.classList.add("ring-2", "ring-blue-500", "bg-gray-500");
        }

        button.addEventListener("click", () => this.handleSymbolChange(symbol, button));
        this.symbolButtons.push(button);
        grid.appendChild(button);
      });
    }

    container.appendChild(grid);
    return container;
  }

  /**
   * Handle symbol change
   * @param {string} symbol
   * @param {HTMLElement} button
   */
  handleSymbolChange(symbol, button) {
    // Update tool
    if (modules.symbolsTool) {
      modules.symbolsTool.currentSymbol = symbol;
    }

    // Update button states
    this.symbolButtons.forEach((btn) => {
      btn.classList.remove("ring-2", "ring-blue-500", "bg-gray-500");
      btn.classList.add("bg-gray-600");
    });
    button.classList.remove("bg-gray-600");
    button.classList.add("ring-2", "ring-blue-500", "bg-gray-500");

    // Save to tool-specific config
    setToolConfig("symbols", "symbol", symbol);
  }

  /**
   * Cleanup
   */
  destroy() {
    this.symbolButtons = [];
    super.destroy();
  }
}
