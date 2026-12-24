/**
 * Steps Tool Property Card
 *
 * Properties:
 * - Colour (palette + custom + eyedropper)
 * - Size, the same choice as for symbols
 */

import { BasePropertyCard } from "./base-card.js";
import { createColourPicker } from "../components/colour-picker.js";
import { createSymbolSizeGroup } from "../components/button-group.js";
import { state, persistState } from "../../state.js";
import { setToolConfig } from "../../utils/config.js";
import { getPaletteColours } from "../../utils/colours.js";

export class StepsCard extends BasePropertyCard {
  constructor() {
    super("steps", "Steps");

    // Component references
    this.colourPicker = null;
    this.sizeGroup = null;
  }

  /**
   * Render the card content
   * @returns {HTMLElement}
   */
  renderContent() {
    const content = document.createElement("div");
    content.className = "flex flex-wrap gap-10 items-end";

    // Get current values from state or config
    const currentColour = state.currentColour;

    // === Colour Section ===
    const colourSection = document.createElement("div");
    const paletteColours = getPaletteColours();
    this.colourPicker = createColourPicker({
      palette: paletteColours,
      allowTransparent: false,
      allowCustom: true,
      allowEyedropper: true,
      value: currentColour,
      storageKey: "ssce_lastCustomColour",
      onChange: (colour) => this.handleColourChange(colour),
      onHeightChange: () => this.handleHeightChange(),
    });
    colourSection.appendChild(this.colourPicker.element);
    this.registerComponent(this.colourPicker);
    content.appendChild(colourSection);

    // === Size Section ===
    const sizeSection = document.createElement("div");
    this.sizeGroup = createSymbolSizeGroup("steps");
    sizeSection.appendChild(this.sizeGroup.element);
    this.registerComponent(this.sizeGroup);
    content.appendChild(sizeSection);

    return content;
  }

  /**
   * Handle colour change
   * @param {string} colour
   */
  handleColourChange(colour) {
    // Update global state (syncs with toolbar)
    state.currentColour = colour;
    persistState("currentColour", colour);

    // Update toolbar colour indicator
    const indicator = document.getElementById("current-colour-indicator");
    if (indicator) {
      indicator.style.backgroundColor = colour;
    }

    // Save to tool-specific config
    setToolConfig("steps", "colour", colour);
  }

  /**
   * Handle height change (e.g., custom colour panel toggled)
   */
  handleHeightChange() {
    setTimeout(() => {
      import("../../utils/zoom.js").then((zoom) => zoom.recalculateZoom(true));
    }, 50);
  }
}
