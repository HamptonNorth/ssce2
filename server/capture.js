// Screen capture. The desktop shows its own selector, because on Wayland an app can't see the
// screen or draw over other windows.
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { showMenu } from "./dialogs.js";
import { cacheDir } from "./paths.js";
import { hideWindow, isKde, raiseWindow } from "./window.js";

const CANCELLED = 3; // Exit code of the script below

// Asks the desktop's screenshot service, through its portal, and prints the address of the image.
// The request ends if the program that made it exits, so busctl can't do this. GNOME includes gjs.
const PORTAL_SCRIPT = `
  const { Gio, GLib } = imports.gi;
  const PORTAL = "org.freedesktop.portal.Desktop";
  const PATH = "/org/freedesktop/portal/desktop";
  const bus = Gio.bus_get_sync(Gio.BusType.SESSION, null);
  const loop = new GLib.MainLoop(null, false);
  const sender = bus.get_unique_name().slice(1).replaceAll(".", "_");
  let status = ${CANCELLED};
  bus.signal_subscribe(PORTAL, "org.freedesktop.portal.Request", "Response", PATH + "/request/" + sender + "/ssce2", null, Gio.DBusSignalFlags.NONE,
    (_bus, _sender, _path, _interface, _signal, response) => {
      const [code, results] = response.recursiveUnpack();
      if (code === 0) {
        print(results.uri);
        status = 0;
      } else if (code !== 1) printerr("The capture failed or was cancelled (" + code + ")"); // 1 is cancelled
      loop.quit();
    });
  const options = { handle_token: new GLib.Variant("s", "ssce2"), interactive: new GLib.Variant("b", true) };
  bus.call_sync(PORTAL, PATH, "org.freedesktop.portal.Screenshot", "Screenshot", new GLib.Variant("(sa{sv})", ["", options]), null, Gio.DBusCallFlags.NONE, -1, null);
  loop.run();
  imports.system.exit(status);
`;

/** A name for a new capture. SSCE2 copies the image when it opens it, so old ones are deleted. */
function newFile() {
  const folder = join(cacheDir(), "captures");
  mkdirSync(folder, { recursive: true });
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);
    if (/^capture_.*\.png$/.test(name) && Date.now() - statSync(path).mtimeMs > 7 * 24 * 3600 * 1000) rmSync(path);
  }
  const now = new Date();
  const local = new Date(now - now.getTimezoneOffset() * 60000).toISOString();
  return join(folder, `capture_${local.slice(0, 19).replace("T", "_").replaceAll(":", "-")}.png`);
}

/**
 * Let the user select part of the screen
 * @param {string} kind - "area" or "window". GNOME's selector offers both, whichever is asked for.
 * @returns {Promise<string|null>} Path of the image, or null if cancelled
 */
export async function capture(kind) {
  const find = (tool) => Bun.which(tool, { PATH: process.env.PATH });
  if (kind !== "area" && kind !== "window") throw new Error(`Capture "area" or "window", not "${kind}"`);
  if (process.platform !== "linux") throw new Error("Screen capture from SSCE2 only works on Linux so far.");

  const spectacle = isKde() && find("spectacle");
  if (spectacle) {
    const file = newFile();
    // "Window under cursor" waits for a click on a window
    const mode = { area: "--region", window: "--windowundercursor" }[kind];
    await Bun.spawn([spectacle, mode, "--background", "--nonotify", "--output", file], { stdin: "ignore", stdout: "ignore", stderr: "ignore" }).exited;
    return existsSync(file) ? file : null; // There is no file if it was cancelled
  }

  const gjs = find("gjs");
  if (!gjs) throw new Error("To capture the screen, install Spectacle (KDE) or gjs (other desktops).");
  const script = Bun.spawn([gjs, "-c", PORTAL_SCRIPT], { stdin: "ignore", stdout: "pipe", stderr: "pipe" });
  const [output, problem, code] = await Promise.all([new Response(script.stdout).text(), new Response(script.stderr).text(), script.exited]);
  if (code === CANCELLED) {
    if (problem) console.error(problem.trim());
    return null;
  }
  if (code !== 0) throw new Error(`This desktop could not capture the screen. ${problem.match(/GDBus\.Error:\S+: (.*)/)?.[1] || problem.trim()}`);
  return fileURLToPath(output.trim());
}

// As in the .desktop file and the File menu
const MENU = {
  "Capture Area": { kind: "area", add: false },
  "Capture Window": { kind: "window", add: false },
  "Add Area to Image": { kind: "area", add: true },
  "Add Window to Image": { kind: "window", add: true },
};

/**
 * Capture for "ssce2 --capture", which the .desktop file runs
 * @param {string} kind - "area", "window", or "menu" to let the user choose from all four
 * @param {boolean} add - Whether it is for the image open in the running copy
 * @returns {Promise<{file: string, add: boolean}|null>} Null if cancelled
 */
export async function captureFromDesktop(kind, add) {
  if (kind === "menu") {
    const choice = await showMenu("Capture the screen", Object.keys(MENU));
    if (!choice) return null;
    ({ kind, add } = MENU[choice]);
    await Bun.sleep(300); // While the menu fades out, so that it isn't in the picture
  }
  if (add) await hideWindow(); // The window with the first capture is often on top of the next one
  let file = null;
  try {
    file = await capture(kind);
  } finally {
    if (add && !file) await raiseWindow(); // Otherwise opening the file does this
  }
  return file && { file, add };
}

export const captureCommands = {
  /** From the menu in the window, which is in the way */
  async capture_screen({ kind }) {
    await hideWindow();
    try {
      return await capture(kind);
    } finally {
      await raiseWindow();
    }
  },
};
