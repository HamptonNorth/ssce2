// Screen capture, and picking a colour from the screen. The desktop shows its own selector,
// because on Wayland an app can't see the screen or draw over other windows.
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readUserConfig } from "./config.js";
import { showMenu } from "./dialogs.js";
import { cacheDir } from "./paths.js";
import { hideWindow, isKde, raiseWindow } from "./window.js";

const CANCELLED = 3; // Exit code of the script below

// Asks the desktop's screenshot service, through its portal, and prints the answer. The request
// ends if the program that made it exits, so busctl can't do this. GNOME includes gjs.
const portalScript = (method, options = "") => `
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
        print(results.uri ?? results.color);
        status = 0;
      } else if (code !== 1) printerr("The request failed or was cancelled (" + code + ")"); // 1 is cancelled
      loop.quit();
    });
  const options = { handle_token: new GLib.Variant("s", "ssce2"), ${options} };
  bus.call_sync(PORTAL, PATH, "org.freedesktop.portal.Screenshot", "${method}", new GLib.Variant("(sa{sv})", ["", options]), null, Gio.DBusCallFlags.NONE, -1, null);
  loop.run();
  imports.system.exit(status);
`;

const find = (tool) => Bun.which(tool, { PATH: process.env.PATH });

/** Run a program. Returns its exit code and everything it wrote. */
async function ask(...command) {
  const program = Bun.spawn(command, { stdin: "ignore", stdout: "pipe", stderr: "pipe" });
  const [output, problem, code] = await Promise.all([new Response(program.stdout).text(), new Response(program.stderr).text(), program.exited]);
  return { output: output.trim(), problem: problem.trim(), code };
}

/** Ask the portal. Returns null if the user cancelled. */
async function askPortal(what, method, options) {
  const gjs = find("gjs");
  if (!gjs) throw new Error(`To ${what}, install gjs.`);
  const { output, problem, code } = await ask(gjs, "-c", portalScript(method, options));
  if (code === CANCELLED) {
    if (problem) console.error(problem);
    return null;
  }
  if (code !== 0) throw new Error(`This desktop could not ${what}. ${problem.match(/GDBus\.Error:\S+: (.*)/)?.[1] || problem}`);
  return output;
}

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

  if (!find("gjs")) throw new Error("To capture the screen, install Spectacle (KDE) or gjs (other desktops).");
  const address = await askPortal("capture the screen", "Screenshot", 'interactive: new GLib.Variant("b", true)');
  return address && fileURLToPath(address);
}

/**
 * Let the user pick a colour from anywhere on the screen. (The browser's own EyeDropper does
 * this on Windows and macOS, but not on Linux.)
 * @returns {Promise<string|null>} As "#RRGGBB", or null if cancelled
 */
export async function pickColour() {
  if (process.platform !== "linux") throw new Error("Use the browser's own colour picker here.");
  const hex = (n) => `#${n.toString(16).padStart(6, "0").toUpperCase()}`;

  const busctl = isKde() && find("busctl");
  if (busctl) {
    const { output, problem, code } = await ask(busctl, "--user", "--timeout=600", "call", "org.kde.KWin", "/ColorPicker", "org.kde.kwin.ColorPicker", "pick");
    const colour = output.match(/^\(u\) (\d+)$/)?.[1]; // Alpha, red, green, blue
    if (code === 0 && colour) return hex(colour & 0xffffff);
    if (/cancel/i.test(problem)) return null;
    throw new Error(`KDE could not pick a colour. ${problem}`);
  }

  const colour = await askPortal("pick a colour", "PickColor"); // Red, green and blue, from 0 to 1
  if (!colour) return null;
  const [r, g, b] = colour.split(",").map((part) => Math.round(Math.min(1, Math.max(0, part)) * 255));
  return hex(r * 65536 + g * 256 + b);
}

/** Move the window out of the way, unless the user turned that off, for example to capture SSCE2 itself */
async function makeWay() {
  const { capture } = await readUserConfig();
  if (capture?.minimiseFirst !== false) await hideWindow();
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
  if (add) await makeWay(); // The window with the first capture is often on top of the next one
  let file = null;
  try {
    file = await capture(kind);
  } finally {
    if (add && !file) await raiseWindow(); // Otherwise opening the file does this
  }
  return file && { file, add };
}

export const captureCommands = {
  /** @param {{hide: boolean}} options - Whether to move the window out of the way first (only on KDE) */
  async pick_colour({ hide }) {
    if (hide) await hideWindow();
    try {
      return await pickColour();
    } finally {
      if (hide) await raiseWindow();
    }
  },

  /** From the menu in the window, which is in the way */
  async capture_screen({ kind }) {
    await makeWay();
    try {
      return await capture(kind);
    } finally {
      await raiseWindow();
    }
  },
};
