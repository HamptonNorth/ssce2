// The files that make up SSCE2 on Linux, for the installer and the packages.
import { chmodSync, copyFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const ICON_SIZES = [32, 64, 128, 256];

/**
 * Where each file goes, and its source
 * @param {string} bin - Folder for programs
 * @param {string} data - Folder for shared data, such as /usr/share
 */
export const linuxFiles = (bin, data) => ({
  [join(bin, "ssce2")]: "dist/ssce2",
  [join(bin, "ssce2-capture")]: "desktop/ssce2-capture",
  [join(data, "applications/ssce2.desktop")]: "desktop/ssce2.desktop",
  [join(data, "mime/packages/ssce2.xml")]: "desktop/ssce2-mime.xml",
  ...Object.fromEntries(ICON_SIZES.map((n) => [join(data, `icons/hicolor/${n}x${n}/apps/ssce2.png`), `icons/${n}x${n}.png`])),
});

/**
 * Copy the files into place
 * @param {string} window - ID of the app window, for the menu entry
 * @param {string} [root] - Put everything under this folder, to make a package
 */
export function placeLinuxFiles(bin, data, window, root = "/") {
  for (const [target, source] of Object.entries(linuxFiles(bin, data))) {
    const path = join(root, target);
    mkdirSync(dirname(path), { recursive: true });
    const temporary = `${path}.new`; // Then renamed, because a running program can't be overwritten
    copyFileSync(join(ROOT, source), temporary);
    if (path.endsWith(".desktop")) {
      writeFileSync(temporary, readFileSync(temporary, "utf8").replaceAll("@BIN@", bin).replace("@WINDOW@", window));
    }
    chmodSync(temporary, target.startsWith(bin) ? 0o755 : 0o644);
    renameSync(temporary, path);
  }
}
