// The app window: an installed Chromium browser, without tabs or an address bar.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { dataDir, runtimeDir } from "./paths.js";

// In order of preference. On Linux, with the prefix each gives its window IDs.
const LINUX = {
  "brave-origin": "brave",
  "brave-browser": "brave",
  brave: "brave",
  "google-chrome": "chrome",
  "google-chrome-stable": "chrome",
  chromium: "chrome",
  "chromium-browser": "chrome",
  "microsoft-edge": "msedge",
};
const MACOS = ["Brave Origin", "Brave Browser", "Google Chrome", "Chromium", "Microsoft Edge"];
const WINDOWS = [
  "BraveSoftware/Brave-Origin/Application/brave.exe",
  "BraveSoftware/Brave-Browser/Application/brave.exe",
  "Google/Chrome/Application/chrome.exe",
  "Chromium/Application/chrome.exe",
  "Microsoft/Edge/Application/msedge.exe",
];

/** Path of the page that opens the window. Browsers build the window's ID from it. */
export const LAUNCH_PATH = "/ssce2";
const ID = "127.0.0.1__ssce2";

/** @returns {string|undefined} SSCE2_BROWSER, or the first browser installed */
export function findBrowser() {
  if (process.env.SSCE2_BROWSER) return process.env.SSCE2_BROWSER;
  if (process.platform === "win32") {
    const folders = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA].filter(Boolean);
    return WINDOWS.flatMap((path) => folders.map((folder) => join(folder, path))).find(existsSync);
  }
  if (process.platform === "darwin") {
    const folders = ["/Applications", join(homedir(), "Applications")];
    return MACOS.flatMap((name) => folders.map((folder) => `${folder}/${name}.app/Contents/MacOS/${name}`)).find(existsSync);
  }
  return Object.keys(LINUX).map((name) => Bun.which(name, { PATH: process.env.PATH })).find(Boolean);
}

/** The ID the desktop sees, which ties the window to its .desktop file and icon */
export const windowId = (browser) => `${LINUX[basename(browser)] || "chrome"}-${ID}-Default`;

/**
 * Put the window's ID in the menu entry in use, so that the window gets its name and icon. A package
 * can't know which browser each user has, and the user may change it. A corrected copy goes in the
 * user's own folder, which takes priority over the package's.
 */
export function matchMenuEntry(id) {
  const own = join(process.env.XDG_DATA_HOME || join(homedir(), ".local/share"), "applications/ssce2.desktop");
  const shared = (process.env.XDG_DATA_DIRS || "/usr/local/share:/usr/share").split(":").map((dir) => join(dir, "applications/ssce2.desktop"));
  const entry = [own, ...shared].find(existsSync);
  if (!entry) return; // Not installed
  const text = readFileSync(entry, "utf8");
  const corrected = text.replace(/^StartupWMClass=.*$/m, `StartupWMClass=${id}`);
  if (corrected === text) return;
  mkdirSync(dirname(own), { recursive: true });
  writeFileSync(own, corrected);
}

/** Folder for the browser profile, which only SSCE2 uses */
export function profileDir(browser) {
  // A browser installed as a snap can't use hidden folders, only its own
  let snap = browser.match(/^\/snap\/bin\/([^/.]+)$/)?.[1];
  if (basename(browser) === "chromium-browser" && existsSync("/snap/bin/chromium")) snap = "chromium"; // Ubuntu's stand-in for the snap
  return snap ? join(homedir(), "snap", snap, "common/ssce2") : join(dataDir(), "browser");
}

/**
 * The browser saves the window's size, but does not restore it: the dots in the
 * address split up the name it is saved under. So read it, and ask for that size.
 */
function sizeArgs(profile) {
  try {
    const saved = JSON.parse(readFileSync(join(profile, "Default/Preferences"), "utf8")).browser.app_window_placement;
    const { left, right, top, bottom, maximized } = `127.0.0.1_${LAUNCH_PATH}`.split(".").reduce((part, key) => part[key], saved);
    if (maximized) return ["--start-maximized"];
    if (right - left > 300 && bottom - top > 300) return [`--window-size=${right - left},${bottom - top}`];
  } catch {} // Not saved yet
  return ["--window-size=1400,900"];
}

/** Open the window, in a browser profile used only by SSCE2. Returns the browser process. */
export function openWindow(url) {
  const browser = findBrowser();
  if (!browser) throw new Error("SSCE2 needs Brave, Chrome, Chromium or Edge. Install one of them, then try again.");
  const profile = profileDir(browser);
  mkdirSync(profile, { recursive: true, mode: 0o700 });

  if (process.platform === "linux") {
    try {
      matchMenuEntry(windowId(browser));
    } catch (err) {
      console.error("Could not update the menu entry:", err.message); // The window still works
    }
  }

  const args = [`--app=${url}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-background-mode", ...sizeArgs(profile)];
  if (process.env.SSCE2_BROWSER_ARGS) args.push(...process.env.SSCE2_BROWSER_ARGS.split(" ")); // For testing
  const env = { ...process.env };
  // Lets the new window take the focus. It works once, so dialogs opened later must not inherit it.
  delete process.env.XDG_ACTIVATION_TOKEN;
  // Detached puts the browser in its own process group, for closeWindow
  return Bun.spawn([browser, ...args], { env, detached: true, stdin: "ignore", stdout: "ignore", stderr: "ignore" });
}

export function closeWindow(browser) {
  if (process.platform !== "linux") return browser.kill();
  try {
    process.kill(-browser.pid); // On Linux the browser is often started by a script, so stop them both
  } catch {} // Already closed
}

export const isKde = () => /KDE/.test(process.env.XDG_CURRENT_DESKTOP);

/**
 * Bring the window to the front. Wayland does not let a window do this itself, but KWin's
 * scripts can. On Windows and other Linux desktops the page's window.focus() has to do.
 */
export async function raiseWindow(browser) {
  if (process.platform === "darwin") {
    const script = `ObjC.import("AppKit"); $.NSRunningApplication.runningApplicationWithProcessIdentifier(${browser?.pid}).activateWithOptions(2)`;
    await Bun.spawn(["osascript", "-l", "JavaScript", "-e", script], { stdout: "ignore", stderr: "ignore" }).exited;
    return;
  }
  await changeWindow("w.minimized = false; workspace.activeWindow = w;");
}

/** Minimise the window. Only possible on KDE. */
export async function hideWindow() {
  if (await changeWindow("w.minimized = true;")) await Bun.sleep(400); // While it shrinks
}

/** Run code in KWin on SSCE2's window, w. Returns false on other desktops. */
async function changeWindow(code) {
  if (!isKde() || !Bun.which("busctl")) return false;
  const call = async (path, name, method, ...args) => {
    const command = ["busctl", "--user", "--timeout=2", "call", "org.kde.KWin", path, `org.kde.kwin.${name}`, method, ...args];
    return (await new Response(Bun.spawn(command, { stdout: "pipe", stderr: "ignore" }).stdout).text()).trim();
  };
  const name = `ssce2-window-${process.pid}`;
  const file = join(runtimeDir(), `${name}.js`);
  writeFileSync(
    file,
    `for (const w of workspace.windowList())
      if ([w.desktopFileName, w.resourceClass, w.resourceName].join().includes("${ID}")) { ${code} }`,
  );
  const id = (await call("/Scripting", "Scripting", "loadScript", "ss", file, name)).match(/^i (\d+)$/)?.[1];
  if (id) await call(`/Scripting/Script${id}`, "Script", "run");
  await call("/Scripting", "Scripting", "unloadScript", "s", name);
  rmSync(file, { force: true });
  return true;
}
