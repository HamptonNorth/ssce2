/**
 * About SSCE2 Dialog
 *
 * Shows system information useful for support:
 * - App version and build date
 * - Platform, OS, monitor size
 * - Browser version, config paths
 */

import { run } from "../../bridge.js";
import { getEnvConfig } from "../../utils/config.js";

let dialog = null;

/**
 * Initialize the about dialog
 */
export function initAboutDialog() {
  dialog = document.getElementById("dialog-about");
  if (!dialog) return;

  // Close button
  const closeBtn = dialog.querySelector("[data-action='close']");
  if (closeBtn) {
    closeBtn.addEventListener("click", () => dialog.close());
  }

  // Copy button
  const copyBtn = dialog.querySelector("[data-action='copy']");
  if (copyBtn) {
    copyBtn.addEventListener("click", copyInfoToClipboard);
  }

  // ESC to close
  dialog.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      dialog.close();
    }
  });
}

/**
 * Show the about dialog, gathering system info from the server
 */
export async function showAboutDialog() {
  if (!dialog) return;

  const contentEl = dialog.querySelector("#about-content");
  if (!contentEl) return;

  // Show loading state
  contentEl.textContent = "Loading system info...";
  dialog.showModal();

  try {
    const info = await gatherSystemInfo();
    renderInfo(contentEl, info);
  } catch (err) {
    contentEl.textContent = `Failed to load system info: ${err.message || err}`;
  }
}

/**
 * Gather all system information
 */
async function gatherSystemInfo() {
  const info = {};

  try {
    Object.assign(info, await run("get_system_info"));
  } catch (e) {
    console.error("Failed to get system info:", e);
  }

  // Build date from env config
  const envConfig = getEnvConfig();
  if (envConfig?.build_timestamp) {
    info.buildDate = envConfig.build_timestamp;
  }

  info.screenWidth = window.screen.width;
  info.screenHeight = window.screen.height;
  info.scaleFactor = window.devicePixelRatio;
  info.browser = navigator.userAgent.match(/Chrome\/(\d+)/)?.[1];

  return info;
}

/**
 * Render info into the dialog content element
 */
function renderInfo(el, info) {
  const lines = [];

  lines.push(`SSCE2 v${info.appVersion || "unknown"}`);
  if (info.buildDate) {
    lines.push(`Built: ${info.buildDate}`);
  }
  lines.push("");

  lines.push("--- System ---");
  lines.push(`Platform:  ${info.platform || "unknown"} ${info.arch || ""}`);
  if (info.osVersion) {
    lines.push(`OS:        ${info.osVersion}`);
  }
  if (info.kernelVersion) {
    lines.push(`Kernel:    ${info.kernelVersion}`);
  }
  lines.push(`Monitor:   ${info.screenWidth} x ${info.screenHeight}`);
  if (info.scaleFactor !== 1) {
    lines.push(`Scale:     ${info.scaleFactor}x`);
  }
  if (info.browser) {
    lines.push(`Browser:   Chromium ${info.browser}`);
  }
  lines.push("");

  lines.push("--- Paths ---");
  if (info.configPath) {
    lines.push(`Config:    ${info.configPath}`);
  }
  lines.push(`Temp:      ~/.ssce-temp/`);

  el.textContent = lines.join("\n");
}

/**
 * Copy all info to clipboard as plain text
 */
async function copyInfoToClipboard() {
  const contentEl = dialog.querySelector("#about-content");
  if (!contentEl) return;

  try {
    await navigator.clipboard.writeText(contentEl.textContent);

    // Visual feedback
    const copyBtn = dialog.querySelector("[data-action='copy']");
    if (copyBtn) {
      const original = copyBtn.textContent;
      copyBtn.textContent = "Copied!";
      setTimeout(() => { copyBtn.textContent = original; }, 1500);
    }
  } catch (e) {
    console.error("Failed to copy:", e);
  }
}
