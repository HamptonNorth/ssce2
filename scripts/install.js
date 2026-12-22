// Installs dist/ssce2 for the current user on Linux: the app, its menu entry, icons and file type.
//   bun run install:app      Build, then install or update
//   bun run uninstall:app    Remove it, but keep settings and drawings
import { chmodSync, copyFileSync, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { findBrowser, windowId } from "../server/window.js";

const ROOT = join(import.meta.dir, "..");
const BIN = join(homedir(), ".local/bin");
const DATA = process.env.XDG_DATA_HOME || join(homedir(), ".local/share");
const ICON_SIZES = [32, 64, 128, 256];

const files = {
  [join(BIN, "ssce2")]: "dist/ssce2",
  [join(BIN, "ssce2-capture")]: "desktop/ssce2-capture",
  [join(DATA, "applications/ssce2.desktop")]: "desktop/ssce2.desktop",
  [join(DATA, "mime/packages/ssce2.xml")]: "desktop/ssce2-mime.xml",
  ...Object.fromEntries(ICON_SIZES.map((n) => [join(DATA, `icons/hicolor/${n}x${n}/apps/ssce2.png`), `icons/${n}x${n}.png`])),
};

if (process.argv.includes("--uninstall")) {
  for (const path in files) rmSync(path, { force: true });
} else {
  const browser = findBrowser();
  if (!browser) {
    console.error("SSCE2 needs Brave, Chrome, Chromium or Edge. Install one of them first.");
    process.exit(1);
  }
  for (const [path, source] of Object.entries(files)) {
    mkdirSync(dirname(path), { recursive: true });
    const temporary = `${path}.new`; // Then renamed, because a running program can't be overwritten
    copyFileSync(join(ROOT, source), temporary);
    if (path.endsWith(".desktop")) {
      const text = await Bun.file(temporary).text();
      writeFileSync(temporary, text.replaceAll("@BIN@", BIN).replace("@WINDOW@", windowId(browser)));
    }
    if (path.startsWith(BIN)) chmodSync(temporary, 0o755);
    renameSync(temporary, path);
  }
}

// Tell the desktop. Each tool may be missing, depending on the desktop.
const refresh = [["update-mime-database", join(DATA, "mime")], ["update-desktop-database", join(DATA, "applications")], ["kbuildsycoca6"]];
for (const [tool, ...args] of refresh) {
  if (Bun.which(tool)) Bun.spawnSync([tool, ...args], { stdout: "ignore", stderr: "ignore" });
}

if (existsSync(join(BIN, "ssce2"))) console.log(`Installed ${join(BIN, "ssce2")}. SSCE2 is in the application menu, under Graphics.`);
else console.log("Removed SSCE2. Settings and drawings are kept.");
