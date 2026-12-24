/**
 * Bridge to the SSCE2 server
 *
 * Everything the browser can't do itself (files, native dialogs, settings, the
 * library) is a command run by the local server. See server/commands.js.
 *
 * Directory priority for dialogs: last used (this session), then settings, then home.
 */

import { showToast } from "./utils/toast.js";

let lastOpenDir = null;
let lastSaveDir = null;
let configOpenDir = null;
let configSaveDir = null;

/**
 * Run a server command
 * @param {string} name - Command name
 * @param {Object} args - Command arguments
 * @param {Object} fetchOptions - Extra fetch options
 * @returns {Promise<any>} The command's result. Rejects with an Error if it fails.
 */
export async function run(name, args = {}, fetchOptions = {}) {
  let response;
  try {
    response = await fetch(`/command/${name}`, { method: "POST", body: JSON.stringify(args), ...fetchOptions });
  } catch {
    throw new Error("SSCE2 has stopped responding. Copy your image to the clipboard, then restart SSCE2.");
  }
  if (!response.ok) throw new Error(await response.text());
  const { value, error } = await response.json();
  if (error) throw new Error(error);
  return value;
}

/**
 * Listen for SSCE2 being launched again, perhaps with a file to open
 * @param {Function} handler - Called with the file path, and whether to add it to the open image
 */
export function onOpenFile(handler) {
  const socket = new WebSocket(`ws://${location.host}/events`);
  socket.onmessage = ({ data }) => {
    const { event, payload } = JSON.parse(data);
    window.focus(); // The server raises the window where this isn't enough
    if (event === "open-file" || event === "add-file") handler(payload, event === "add-file");
  };
  socket.onclose = () => setTimeout(() => onOpenFile(handler), 2000);
}

// ============================================================================
// Directories
// ============================================================================

/**
 * Set the default directories from settings
 * @param {Object} config - { defaultOpenDir, defaultSaveDir }
 */
export function setDirectoryConfig(config) {
  configOpenDir = config?.defaultOpenDir || null;
  configSaveDir = config?.defaultSaveDir || null;
}

export const getHomeDir = () => run("get_home_dir");

/** @returns {Promise<string>} Where Save dialogs start */
export async function getSaveDirectory() {
  return lastSaveDir || configSaveDir || (await getHomeDir());
}

/** Make Save dialogs start in Downloads. Returns that directory. */
export async function useDownloadsDir() {
  lastSaveDir = await run("get_downloads_dir");
  return lastSaveDir;
}

// ============================================================================
// Native dialogs. Each resolves to null if the user cancels.
// ============================================================================

/** Run a command that shows another window, and stop input to the page until it finishes */
async function runCovered(name, options) {
  const cover = document.createElement("dialog");
  cover.className = "dialog-cover";
  cover.addEventListener("cancel", (e) => e.preventDefault());
  document.body.append(cover);
  cover.showModal();
  try {
    return await run(name, options);
  } finally {
    cover.remove();
  }
}

async function showDialog(name, options) {
  try {
    return await runCovered(name, options);
  } catch (error) {
    console.error(`${name} failed:`, error);
    showToast(`Could not show the file dialog: ${error.message}`, "error");
    return null;
  }
}

/**
 * Choose a file to open
 * @param {Object} options
 * @param {string} options.title - Dialog title
 * @param {Array} options.filters - [{name: 'Images', extensions: ['png', 'jpg']}]
 * @returns {Promise<string|null>} File path
 */
export async function showOpenDialog({ title, filters }) {
  const defaultPath = lastOpenDir || configOpenDir || (await getHomeDir());
  const path = await showDialog("dialog_open", { title, defaultPath, filters });
  if (path) lastOpenDir = getParentDirectory(path);
  return path;
}

/**
 * Choose where to save a file
 * @param {Object} options
 * @param {string} options.title - Dialog title
 * @param {string} [options.defaultPath] - Starting directory
 * @param {string} [options.defaultName] - Suggested file name
 * @param {Array} options.filters - As for showOpenDialog
 * @returns {Promise<string|null>} File path
 */
export async function showSaveDialog({ title, defaultPath, defaultName, filters }) {
  const dir = defaultPath || (await getSaveDirectory());
  const path = await showDialog("dialog_save", { title, defaultPath: defaultName ? `${dir}/${defaultName}` : dir, filters });
  if (path) lastSaveDir = getParentDirectory(path);
  return path;
}

/**
 * Choose a folder
 * @param {Object} options
 * @param {string} [options.title] - Dialog title
 * @param {string} [options.defaultPath] - Starting directory
 * @returns {Promise<string|null>} Folder path
 */
export async function showFolderDialog({ title = "Select Folder", defaultPath } = {}) {
  return showDialog("dialog_folder", { title, defaultPath: defaultPath || (await getHomeDir()) });
}

/**
 * Let the user capture part of the screen
 * @param {string} kind - "area" or "window"
 * @returns {Promise<string|null>} Path of the image, or null if cancelled
 */
export const captureScreen = (kind) => runCovered("capture_screen", { kind });

/**
 * Let the user pick a colour from the screen, on Linux
 * @param {boolean} hide - Move SSCE2 out of the way first
 * @returns {Promise<string|null>} As "#RRGGBB", or null if cancelled
 */
export const pickScreenColour = (hide) => run("pick_colour", { hide }); // Not covered: that would change the colours

// ============================================================================
// Files
// ============================================================================

/** @returns {Promise<string>} Base64 data URL */
export const loadImage = (path) => run("load_image", { path });

/** @param {string} data - Base64 data URL */
export const saveImage = (path, data) => run("save_image", { path, data });

/** @returns {Promise<string>} JSON text */
export const loadSsce = (path) => run("load_ssce", { path });

/** @param {string} data - JSON text */
export const saveSsce = (path, data) => run("save_ssce", { path, data });

export const saveTextFile = (path, content) => run("save_text_file", { path, content });
export const fileExists = (path) => run("file_exists", { path });

/**
 * Save an HTML page in the temp folder and open it in the default browser
 * @param {string} filename
 * @param {string} html
 */
export async function openHtmlInBrowser(filename, html) {
  const directory = `${await getHomeDir()}/.ssce-temp`;
  const path = await run("save_autosave", { data: html, filename, directory });
  await run("open_in_default_app", { path });
}

/** @returns {string|null} */
export function getParentDirectory(path) {
  const lastSlash = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  return lastSlash === -1 ? null : path.substring(0, lastSlash) || "/";
}

export function getFilename(path) {
  return path ? path.substring(Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")) + 1) : "";
}

export function isSsceFile(path) {
  return path.toLowerCase().endsWith(".ssce");
}

// ============================================================================
// Autosave
// ============================================================================

/** @returns {Promise<string>} Full path of the saved file */
export const saveAutosave = (data, filename, directory) => run("save_autosave", { data, filename, directory });

/** Uses keepalive because this also runs while the window is closing */
export const deleteAutosave = (path) => run("delete_autosave", { path }, { keepalive: true });

/** @returns {Promise<Array<{name: string, path: string, mtime: number}>>} Newest first, mtime in milliseconds */
export const listAutosaveFiles = (directory) => run("list_autosave_files", { directory });

// ============================================================================
// Bulk export
// ============================================================================

/** @returns {Promise<Array<{name: string, path: string, date: string|null, size: number}>>} */
export const listSsceFiles = (directory) => run("list_ssce_files", { directory });

/** @returns {Promise<Array<{month: string, count: number}>>} */
export const getMonthlySummary = (directory) => run("get_monthly_summary", { directory });

/** @param {string} data - Base64 data URL */
export const saveExportedImage = (path, data) => run("save_exported_image", { path, data });

/** @returns {Promise<string>} ID to pass to the other zip functions */
export const zipCreate = (outputPath) => run("zip_create", { outputPath });

/** Add base64 data to a ZIP */
export const zipAddFile = (zipId, entryName, base64Data) => run("zip_add_file", { zipId, entryName, base64Data });

/** Add a file on disk to a ZIP */
export const zipAddPath = (zipId, entryName, filePath) => run("zip_add_path", { zipId, entryName, filePath });

/** Write the ZIP to disk */
export const zipFinalize = (zipId) => run("zip_finalize", { zipId });
