/**
 * Redact Tool Property Card
 *
 * Properties:
 * - Pixelate or solid block
 * - Colour of the block (palette + custom + eyedropper)
 */

import { BasePropertyCard } from "./base-card.js";
import { createButtonGroup } from "../components/button-group.js";
import { createColourPicker } from "../components/colour-picker.js";
import { modules } from "../../state.js";
import { getRedactColour, getRedactMode } from "../../tools/redact.js";
import { setToolConfig } from "../../utils/config.js";
import { getPaletteColours } from "../../utils/colours.js";

export class RedactCard extends BasePropertyCard {
  constructor() {
    super("redact", "Redact");
  }

  /**
   * Render the card content
   * @returns {HTMLElement}
   */
  renderContent() {
    const content = document.createElement("div");
    content.className = "flex flex-wrap gap-10 items-end";

    const mode = createButtonGroup({
      label: "Hide with",
      buttons: [
        { value: "pixelate", label: "Pixelate", title: "Large pixels, for faces and general detail" },
        { value: "solid", label: "Solid Block", title: "Leaves nothing to guess from. Use it for passwords and account numbers." },
      ],
      value: getRedactMode(),
      onChange: (value) => {
        this.change("mode", value);
        this.colourPicker.element.classList.toggle("hidden", value !== "solid");
        this.handleHeightChange();
      },
    });
    content.appendChild(mode.element);
    this.registerComponent(mode);

    this.colourPicker = createColourPicker({
      palette: getPaletteColours(),
      allowTransparent: false,
      allowCustom: true,
      allowEyedropper: true,
      value: getRedactColour(),
      storageKey: "ssce_lastCustomColour",
      onChange: (colour) => this.change("colour", colour),
      onHeightChange: () => this.handleHeightChange(),
    });
    this.colourPicker.element.classList.toggle("hidden", getRedactMode() !== "solid");
    content.appendChild(this.colourPicker.element);
    this.registerComponent(this.colourPicker);

    return content;
  }

  /** Keep a setting, and use it for the area being adjusted */
  change(property, value) {
    setToolConfig("redact", property, value);
    modules.redactTool.handleSettingsChange();
  }

  /**
   * Handle height change (e.g., the colours shown or hidden)
   */
  handleHeightChange() {
    setTimeout(() => {
      import("../../utils/zoom.js").then((zoom) => zoom.recalculateZoom(true));
    }, 50);
  }
}
