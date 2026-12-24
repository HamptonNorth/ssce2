// Installs dist/ssce2 for the current user on Linux: the app, its menu entry, icons and file type.
//   bun run install:app      Build, then install or update
//   bun run uninstall:app    Remove it, but keep settings and drawings
import { existsSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { findBrowser, windowId } from "../server/window.js";
import { linuxFiles, placeLinuxFiles } from "./linux-files.js";

if (process.platform !== "linux") {
  console.error("This installer is for Linux. On Windows and macOS, use: bun run package");
  process.exit(1);
}

const BIN = join(homedir(), ".local/bin");
const DATA = process.env.XDG_DATA_HOME || join(homedir(), ".local/share");

if (process.argv.includes("--uninstall")) {
  for (const path in linuxFiles(BIN, DATA)) rmSync(path, { force: true });
} else {
  const browser = findBrowser();
  if (!browser) {
    console.error("SSCE2 needs Brave, Chrome, Chromium or Edge. Install one of them first.");
    process.exit(1);
  }
  placeLinuxFiles(BIN, DATA, windowId(browser));
}

rmSync(join(BIN, "ssce2-capture"), { force: true }); // Part of earlier versions

// Tell the desktop. Each tool may be missing, depending on the desktop.
const refresh = [["update-mime-database", join(DATA, "mime")], ["update-desktop-database", join(DATA, "applications")], ["kbuildsycoca6"]];
for (const [tool, ...args] of refresh) {
  if (Bun.which(tool)) Bun.spawnSync([tool, ...args], { stdout: "ignore", stderr: "ignore" });
}

if (existsSync(join(BIN, "ssce2"))) console.log(`Installed ${join(BIN, "ssce2")}. SSCE2 is in the application menu, under Graphics.`);
else console.log("Removed SSCE2. Settings and drawings are kept.");
