/**
 * Configuration Management
 *
 * Loads defaults.json from the server and merges with localStorage overrides.
 * All tool options are defined in defaults.js; property cards expose user-editable subset.
 *
 * Future enhancements (arrowhead styles, double-ended arrows, etc.) should:
 * 1. Add defaults to config/defaults.js (with documentation comments)
 * 2. Add getter/setter here if needed
 * 3. Add UI controls to relevant property card
 */

import { run } from "../bridge.js";

const STORAGE_PREFIX = "ssce_tool_";

let defaults = null;
let envConfig = null;
let loaded = false;

/**
 * Load defaults.json (the user's own, or the bundled one) from the server
 * Call this once during app initialization
 * @returns {Promise<Object>} The loaded config
 */
export async function loadConfig() {
  if (loaded) return defaults;

  try {
    defaults = JSON.parse(await run("get_defaults_config"));
    envConfig = await run("get_env_config");
    loaded = true;
    return defaults;
  } catch (error) {
    console.error("Failed to load defaults.js, using fallback:", error);
    defaults = getFallbackDefaults();
    loaded = true;
    return defaults;
  }
}

/**
 * Get environment configuration (build info)
 * @returns {Object|null} Environment config or null if not loaded
 */
export function getEnvConfig() {
  return envConfig;
}

/**
 * Get the default image load path from config
 * @returns {string|null} Path or null if not set
 */
export function getDefaultImageLoadPath() {
  return defaults?.paths?.defaultImageLoad || null;
}

/**
 * Show the version, or the build time if there is one, in the footer
 * Call after loadConfig()
 */
export function showVersion() {
  if (!envConfig) return;
  const { build_timestamp, version } = envConfig;
  document.getElementById("app-version").textContent = build_timestamp ? `Built: ${build_timestamp}` : `v${version}`;
  if (build_timestamp) document.title = `SSCE2 [${build_timestamp}]`;
}

/**
 * Get the default image save path from config
 * @returns {string|null} Path or null if not set
 */
export function getDefaultImageSavePath() {
  return defaults?.paths?.defaultImageSave || null;
}

/**
 * Get the library path from config
 * @returns {string|null} Path or null if not set
 */
export function getLibraryPath() {
  return defaults?.paths?.library || null;
}

/**
 * Get autosave configuration
 * @returns {Object} Autosave config with enabled, inactivitySeconds, tempDirectory, snapshotReminderEdits
 */
export function getAutosaveConfig() {
  return (
    defaults?.autosave ?? {
      enabled: true,
      inactivitySeconds: 30,
      tempDirectory: ".ssce-temp",
      snapshotReminderEdits: 20,
    }
  );
}

/**
 * Get a tool configuration value
 * Checks localStorage first, falls back to defaults.js
 * @param {string} tool - Tool name (arrow, line, text, etc.)
 * @param {string} property - Property name
 * @returns {*} The config value
 */
export function getToolConfig(tool, property) {
  const storageKey = `${STORAGE_PREFIX}${tool}_${property}`;
  const stored = localStorage.getItem(storageKey);

  if (stored !== null) {
    try {
      return JSON.parse(stored);
    } catch {
      // If JSON parse fails, return raw string (for simple values)
      return stored;
    }
  }

  // Fall back to defaults
  return defaults?.tools?.[tool]?.[property] ?? null;
}

/**
 * Set a tool configuration value
 * Saves to localStorage (overrides defaults.js)
 * @param {string} tool - Tool name
 * @param {string} property - Property name
 * @param {*} value - Value to store
 */
export function setToolConfig(tool, property, value) {
  const storageKey = `${STORAGE_PREFIX}${tool}_${property}`;
  localStorage.setItem(storageKey, JSON.stringify(value));
}

/**
 * Reset a tool property to default (removes localStorage override)
 * @param {string} tool - Tool name
 * @param {string} property - Property name (optional, if omitted resets all for tool)
 */
export function resetToolConfig(tool, property = null) {
  if (property) {
    const storageKey = `${STORAGE_PREFIX}${tool}_${property}`;
    localStorage.removeItem(storageKey);
  } else {
    // Reset all properties for this tool
    const toolDefaults = defaults?.tools?.[tool];
    if (toolDefaults) {
      Object.keys(toolDefaults).forEach((key) => {
        localStorage.removeItem(`${STORAGE_PREFIX}${tool}_${key}`);
      });
    }
  }
}

/**
 * Get the full defaults object
 * Useful for accessing non-tool config (palette, presets, etc.)
 * @returns {Object} The full defaults object
 */
export function getDefaults() {
  return defaults;
}

/**
 * Get palette colours from config
 * @returns {string[]} Array of hex colour strings
 */
export function getPaletteColours() {
  return defaults?.palette?.colours ?? ["#FF0000", "#00FF00", "#0000FF"];
}

/**
 * Get line width for a preset
 * @param {string} preset - xs, sm, md, or lg
 * @returns {number} Width in pixels
 */
export function getLineWidthForPreset(preset) {
  return defaults?.lineWidthPresets?.[preset] ?? 2;
}

/**
 * Get preset name for a line width (finds closest match)
 * @param {number} width - Width in pixels
 * @returns {string} Preset name (xs, sm, md, lg) or null if no close match
 */
export function getPresetForLineWidth(width) {
  const presets = defaults?.lineWidthPresets;
  if (!presets) return null;

  for (const [name, value] of Object.entries(presets)) {
    if (value === width) return name;
  }
  return null;
}

/**
 * Get gap multiplier for dash/dot patterns based on line width
 * Larger line widths get proportionally smaller gaps for visual balance
 * @param {number} lineWidth - Line width in pixels
 * @returns {number} Gap multiplier (1.0 = full gap, lower = smaller gap)
 */
export function getDashGapMultiplier(lineWidth) {
  const presets = defaults?.lineWidthPresets;
  const multipliers = defaults?.dashGapMultipliers;
  if (!presets || !multipliers) return 1.0;

  // Find which preset this width matches or is closest to
  if (lineWidth <= presets.xs) return multipliers.xs ?? 1.0;
  if (lineWidth <= presets.sm) return multipliers.sm ?? 1.0;
  if (lineWidth <= presets.md) return multipliers.md ?? 0.8;
  if (lineWidth <= presets.lg) return multipliers.lg ?? 0.6;
  return multipliers.xl ?? 0.4;
}

/**
 * Get text size configuration for a preset
 * @param {string} size - Size preset (xs, sm, md, lg)
 * @returns {Object} Size config {fontSize, fontWeight}
 */
export function getTextSize(size) {
  const fallback = { fontSize: 20, fontWeight: 600 }; // md default
  return defaults?.textSizes?.[size] ?? fallback;
}

/**
 * Get text line height multiplier
 * @returns {number} Line height multiplier (e.g., 1.2 = 120%)
 */
export function getTextLineHeight() {
  return defaults?.textLineHeight ?? 1.2;
}

/**
 * Get arrowhead style configuration
 * @param {string} styleName - Style name (standard, wide, narrow)
 * @returns {Object} Style config {name, angle, lengthRatio}
 */
export function getArrowheadStyle(styleName) {
  return defaults?.arrowheadStyles?.[styleName] ?? defaults?.arrowheadStyles?.standard;
}

/**
 * Get all available arrowhead styles
 * @returns {Object} Map of style name to config
 */
export function getArrowheadStyles() {
  return defaults?.arrowheadStyles ?? {};
}

/**
 * Get available symbols for the Symbols tool
 * @returns {string[]} Array of symbol characters
 */
export function getSymbols() {
  return defaults?.symbols ?? ["✔", "❌", "⚫"];
}

/**
 * Keep the user's own list of symbols
 * @param {string[]|null} symbols - Null for the standard ones
 */
export async function saveSymbols(symbols) {
  await run("save_setting", { name: "symbols", value: symbols });
  defaults.symbols = JSON.parse(await run("get_defaults_config")).symbols;
}

/** Whether SSCE2 gets out of the way of a screen capture */
export const getMinimiseFirst = () => defaults?.capture?.minimiseFirst !== false;

export async function saveMinimiseFirst(minimiseFirst) {
  const value = { ...defaults.capture, minimiseFirst };
  await run("save_setting", { name: "capture", value });
  defaults.capture = value;
}

/**
 * Get the sizes of new symbols and steps
 * @returns {Object} Pixels for each size name
 */
export function getSymbolSizes() {
  return defaults?.symbolSizes ?? { xs: 16, sm: 24, md: 36, lg: 48 };
}

/**
 * Get the size of a symbol or step layer in pixels
 * @param {Object} data - The layer's data. Older drawings have no pixels, and used the text sizes.
 * @returns {number}
 */
export function getSymbolPixels({ pixels, size }) {
  return pixels ?? getTextSize(size).fontSize;
}

/**
 * Get step symbols for the Steps tool
 * @returns {string[]} Array of step number characters (①②③...)
 */
export function getSteps() {
  return defaults?.steps ?? ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩", "⑪", "⑫", "⑬", "⑭", "⑮", "⑯", "⑰", "⑱", "⑲", "⑳"];
}

/**
 * Get default user initials from config
 * @returns {string} Default initials (e.g., "RNC") or empty string if not set
 */
export function getDefaultInitials() {
  return defaults?.user?.initials ?? "";
}

/**
 * Get print settings from config
 * @returns {Object} Print config {paperSize, paddingVertical, paddingHorizontal}
 */
export function getPrintConfig() {
  return (
    defaults?.print ?? {
      paperSize: "a4",
      paddingVertical: 10,
      paddingHorizontal: 10,
    }
  );
}

/**
 * Save print settings to config file
 * Updates the defaults object and saves to the user's config
 * @param {Object} printSettings - Print settings to save
 * @returns {Promise<void>}
 */
export async function savePrintConfig(printSettings) {
  if (!defaults) return;

  // Update local defaults
  defaults.print = { ...defaults.print, ...printSettings };

  try {
    await run("save_defaults_config", { data: JSON.stringify(defaults, null, 2) });
  } catch (error) {
    console.error("Failed to save print config:", error);
  }
}

/**
 * Get default canvas size from config
 * @returns {Object} Canvas size {width, height}
 */
export function getDefaultCanvasSize() {
  return {
    width: defaults?.canvas?.defaultWidth ?? 800,
    height: defaults?.canvas?.defaultHeight ?? 600,
  };
}

/**
 * Get smart guides configuration
 * @returns {Object} Smart guides config {enabled, snapThreshold, guideColor}
 */
export function getSmartGuidesConfig() {
  return (
    defaults?.smartGuides ?? {
      enabled: true,
      snapThreshold: 6,
      guideColor: "#FF00FF",
    }
  );
}

/**
 * Get toast duration for non-error messages
 * @returns {number} Duration in milliseconds
 */
export function getToastDuration() {
  return defaults?.toast?.durationMs ?? 3000;
}

/**
 * Get toast duration for error messages
 * @returns {number} Duration in milliseconds
 */
export function getToastErrorDuration() {
  return defaults?.toast?.errorDurationMs ?? 5000;
}

/**
 * Fallback defaults if server request fails
 * Matches structure of defaults.js
 */
function getFallbackDefaults() {
  return {
    tools: {
      arrow: {
        colour: "#FF0000",
        lineStyle: "solid",
        lineWidth: 2,
        lineWidthPreset: "sm",
        arrowheadStyle: "standard",
        arrowheadSize: 1.0,
        doubleEnded: false,
      },
      line: {
        colour: "#FF0000",
        lineStyle: "solid",
        lineWidth: 2,
        lineWidthPreset: "sm",
      },
      text: {
        colour: "#FF0000",
        size: "md",
      },
      shape: {
        borderColour: "#FF0000",
        fillColour: "transparent",
        borderWidthPreset: "md",
        cornerStyle: "square",
      },
      steps: {
        colour: "#FF0000",
        size: "md",
      },
      symbols: {
        size: "md",
      },
      highlight: {
        colour: "#FFFF00",
        opacity: 0.4,
      },
    },
    palette: {
      colours: ["#FFFFFF", "#000000", "#6B7280", "#FF0000", "#EA580C", "#FFFF00", "#16A34A", "#2563EB", "#9333EA", "#DB2777"],
    },
    lineWidthPresets: {
      xs: 1,
      sm: 2,
      md: 4,
      lg: 8,
      xl: 11,
    },
    dashGapMultipliers: {
      xs: 1.0,
      sm: 1.0,
      md: 0.8,
      lg: 0.6,
      xl: 0.4,
    },
    textSizes: {
      xs: { fontSize: 8, fontWeight: 400 },
      sm: { fontSize: 11, fontWeight: 500 },
      md: { fontSize: 14, fontWeight: 600 },
      lg: { fontSize: 20, fontWeight: 700 },
    },
    textLineHeight: 1.2,
    arrowheadStyles: {
      standard: { name: "Standard", angle: 22.5, lengthRatio: 0.15 },
      wide: { name: "Wide", angle: 35, lengthRatio: 0.12 },
      narrow: { name: "Narrow", angle: 15, lengthRatio: 0.18 },
    },
    symbols: ["⛔", "🚫", "🔑", "🔒", "🔓", "❌", "✔", "🟢", "⚫"],
    steps: ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩", "⑪", "⑫", "⑬", "⑭", "⑮", "⑯", "⑰", "⑱", "⑲", "⑳"],
    canvas: {
      defaultWidth: 800,
      defaultHeight: 600,
    },
    toast: {
      durationMs: 3000,
      errorDurationMs: 5000,
    },
    user: {
      initials: "",
    },
    print: {
      paperSize: "a4",
      paddingVertical: 10,
      paddingHorizontal: 10,
    },
  };
}
