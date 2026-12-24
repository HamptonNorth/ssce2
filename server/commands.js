// Every command the frontend can call, by name.
import { join } from "node:path";
import { autosaveCommands } from "./autosave.js";
import { bulkExportCommands } from "./bulk-export.js";
import { captureCommands } from "./capture.js";
import { configCommands } from "./config.js";
import { dialogCommands } from "./dialogs.js";
import { fileCommands } from "./files.js";
import { openLibrary } from "./library.js";
import { cacheDir, configDir } from "./paths.js";
import { systemCommands } from "./system.js";

/**
 * @param {string} webDir - Folder holding the frontend
 * @param {string|null} fileArg - File given on the command line
 */
export function createCommands(webDir, fileArg = null) {
  const library = openLibrary(join(configDir(), "library.db"));
  const commands = {
    ...fileCommands,
    ...dialogCommands,
    ...autosaveCommands,
    ...configCommands(webDir),
    ...library.commands,
    ...bulkExportCommands(cacheDir()),
    ...systemCommands,
    ...captureCommands,

    /** The file to open. Handed out once, so that reloading the page doesn't open it again. */
    get_cli_file_arg() {
      const path = fileArg;
      fileArg = null;
      return path;
    },
  };
  return {
    commands,
    /** Set the file to open once the page is ready */
    queueFile: (path) => void (fileArg = path),
    close: library.close,
  };
}
