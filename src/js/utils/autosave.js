/**
 * Auto-save Module
 * Automatically saves session state to temp .ssce file after inactivity
 * Provides crash recovery by detecting orphaned temp files on startup
 *
 * Each session uses a single temp file (overwritten on each auto-save).
 * The temp file is deleted on normal save/exit.
 * Orphaned temp files from crashes are detected on next startup.
 *
 */

import { state, modules } from "../state.js";
import { serialize } from "./ssce-format.js";
import * as bridge from "../bridge.js";

// ============================================================================
// Configuration
// ============================================================================

const DEFAULT_CONFIG = {
  enabled: true,
  inactivitySeconds: 30,
  tempDirectory: ".ssce-temp",
};

let config = { ...DEFAULT_CONFIG };
let lastActivityTime = Date.now();
let autoSaveTimer = null;
let currentTempFile = null;
let sessionId = null; // Unique ID for this session's temp file
let tempDirectoryPath = null; // Full path to temp directory

// ============================================================================
// Activity Tracking
// ============================================================================

/**
 * Record user activity (call on any user interaction)
 */
export function recordActivity() {
  lastActivityTime = Date.now();
}

/**
 * Check if enough time has passed since last activity
 */
function isInactive() {
  const elapsed = (Date.now() - lastActivityTime) / 1000;
  return elapsed >= config.inactivitySeconds;
}

// ============================================================================
// Auto-save Logic
// ============================================================================

/**
 * Initialize auto-save system
 * @param {Object} options - Configuration options
 */
export async function initAutoSave(options = {}) {
  config = { ...DEFAULT_CONFIG, ...options };

  if (!config.enabled) {
    console.log("SSCE AutoSave: Disabled by config");
    return;
  }

  // Generate a unique session ID for this session's temp file
  sessionId = Date.now().toString(36) + Math.random().toString(36).substr(2, 5);

  // Determine the full path to the temp directory
  tempDirectoryPath = `${await bridge.getHomeDir()}/${config.tempDirectory}`;

  // Start the auto-save check timer
  startAutoSaveTimer();

  // Track activity on user interactions
  setupActivityTracking();

  console.log(`SSCE AutoSave: Initialized (${config.inactivitySeconds}s inactivity threshold, session: ${sessionId})`);
}

/**
 * Start the periodic auto-save check
 */
function startAutoSaveTimer() {
  // Check every 10 seconds if we should auto-save
  const checkInterval = 10000;

  autoSaveTimer = setInterval(async () => {
    if (!config.enabled) {
      console.log("SSCE AutoSave: Skipped - disabled");
      return;
    }
    if (!state.hasUnsavedChanges) {
      // Don't log this one - too noisy
      return;
    }
    if (!modules.layerManager?.hasLayers()) {
      console.log("SSCE AutoSave: Skipped - no layers");
      return;
    }

    const inactive = isInactive();
    const elapsed = (Date.now() - lastActivityTime) / 1000;
    console.log(`SSCE AutoSave: Check - hasChanges=${state.hasUnsavedChanges}, inactive=${inactive}, elapsed=${elapsed.toFixed(1)}s`);

    if (inactive) {
      await performAutoSave();
    }
  }, checkInterval);
}

/**
 * Stop the auto-save timer
 */
export function stopAutoSave() {
  if (autoSaveTimer) {
    clearInterval(autoSaveTimer);
    autoSaveTimer = null;
  }
}

/**
 * Set up activity tracking on user interactions
 */
function setupActivityTracking() {
  // Track mouse and keyboard activity
  const events = ["mousedown", "mousemove", "keydown", "wheel", "touchstart"];

  events.forEach((event) => {
    document.addEventListener(event, recordActivity, { passive: true });
  });
}

/**
 * Perform the auto-save operation
 * Uses a single temp file per session (overwrites on each save)
 */
async function performAutoSave() {
  try {
    const layers = modules.layerManager.getLayers();
    const canvasSize = modules.canvasManager.getSize();

    // Generate temp filename using session ID (same file each time)
    const baseName = state.filename ? state.filename.replace(/\.[^.]+$/, "") : "untitled";
    const tempFilename = `autosave_${sessionId}_${baseName}.ssce`;

    // Serialize current state
    const ssceData = serialize({
      layers,
      canvasSize,
      frontMatter: state.frontMatter || {},
      snapshots: state.snapshots || [],
    });

    currentTempFile = await bridge.saveAutosave(ssceData, tempFilename, tempDirectoryPath);
    console.log(`SSCE AutoSave: Saved to ${currentTempFile}`);
  } catch (err) {
    console.error("SSCE AutoSave: Error -", err.message);
  }
}

// ============================================================================
// Cleanup
// ============================================================================

/**
 * Delete the current temp file (call on successful save or clean exit)
 */
export async function cleanupTempFile() {
  if (!currentTempFile) return;

  try {
    await bridge.deleteAutosave(currentTempFile);
    currentTempFile = null;
    console.log("SSCE AutoSave: Cleaned up temp file");
  } catch (err) {
    console.error("SSCE AutoSave: Cleanup failed -", err.message);
  }
}

// ============================================================================
// Recovery
// ============================================================================

/**
 * Get the temp directory path for recovery checks
 * @returns {Promise<string>} The temp directory path
 */
export async function getTempDirectory() {
  tempDirectoryPath ||= `${await bridge.getHomeDir()}/${config.tempDirectory}`;
  return tempDirectoryPath;
}

/**
 * Check for orphaned temp files from previous sessions
 * @returns {Promise<Array>} List of recoverable files
 */
export async function checkForRecovery() {
  try {
    return await bridge.listAutosaveFiles(await getTempDirectory());
  } catch (err) {
    console.error("SSCE AutoSave: Recovery check failed -", err.message);
  }

  return [];
}

/**
 * Load a recovery file
 * @param {string} filePath - Path to the temp file
 * @returns {Promise<Object>} The loaded data with success flag
 */
export async function loadRecoveryFile(filePath) {
  try {
    return { success: true, data: await bridge.loadSsce(filePath) };
  } catch (err) {
    console.error("SSCE AutoSave: Recovery load failed -", err.message);
    throw err;
  }
}

/**
 * Delete a recovery file (after user dismisses it)
 * @param {string} filePath - Path to delete
 */
export async function deleteRecoveryFile(filePath) {
  try {
    await bridge.deleteAutosave(filePath);
  } catch (err) {
    console.error("SSCE AutoSave: Delete recovery file failed -", err.message);
  }
}
