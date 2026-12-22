// The app window: an installed Chromium browser, without tabs or an address bar.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { dataDir, runtimeDir } from "./paths.js";

// In order of preference, with the prefix each gives its window IDs
const BROWSERS = {
  "brave-origin": "brave",
  "brave-browser": "brave",
  "google-chrome": "chrome",
  "google-chrome-stable": "chrome",
  chromium: "chrome",
  "chromium-browser": "chrome",
  "microsoft-edge": "msedge",
};

/** Path of the page that opens the window. Browsers build the window's ID from it. */
export const LAUNCH_PATH = "/ssce2";
const ID = "127.0.0.1__ssce2";

/** @returns {string|undefined} SSCE2_BROWSER, or the first browser installed */
export function findBrowser() {
  if (process.env.SSCE2_BROWSER) return process.env.SSCE2_BROWSER;
  return Object.keys(BROWSERS).map((name) => Bun.which(name, { PATH: process.env.PATH })).find(Boolean);
}

/** The ID the desktop sees, which ties the window to its .desktop file and icon */
export const windowId = (browser) => `${BROWSERS[basename(browser)] || "chrome"}-${ID}-Default`;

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
  const profile = join(dataDir(), "browser");
  mkdirSync(profile, { recursive: true, mode: 0o700 });

  const args = [`--app=${url}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-background-mode", ...sizeArgs(profile)];
  if (process.env.SSCE2_BROWSER_ARGS) args.push(...process.env.SSCE2_BROWSER_ARGS.split(" ")); // For testing
  const env = { ...process.env };
  // Lets the new window take the focus. It works once, so dialogs opened later must not inherit it.
  delete process.env.XDG_ACTIVATION_TOKEN;
  // Detached puts the browser in its own process group, so that closeWindow reaches all of it
  return Bun.spawn([browser, ...args], { env, detached: true, stdin: "ignore", stdout: "ignore", stderr: "ignore" });
}

export function closeWindow(browser) {
  try {
    process.kill(-browser.pid);
  } catch {} // Already closed
}

/**
 * Bring the window to the front. Wayland does not let a window do this itself, but KWin's
 * scripts can. On other desktops the page's window.focus() has to do.
 */
export async function raiseWindow() {
  if (!/KDE/.test(process.env.XDG_CURRENT_DESKTOP) || !Bun.which("busctl")) return;
  const call = async (path, name, method, ...args) => {
    const command = ["busctl", "--user", "--timeout=2", "call", "org.kde.KWin", path, `org.kde.kwin.${name}`, method, ...args];
    return (await new Response(Bun.spawn(command, { stdout: "pipe", stderr: "ignore" }).stdout).text()).trim();
  };
  const name = `ssce2-raise-${process.pid}`;
  const file = join(runtimeDir(), `${name}.js`);
  writeFileSync(
    file,
    `for (const w of workspace.windowList())
      if ([w.desktopFileName, w.resourceClass, w.resourceName].join().includes("${ID}")) workspace.activeWindow = w;`,
  );
  const id = (await call("/Scripting", "Scripting", "loadScript", "ss", file, name)).match(/^i (\d+)$/)?.[1];
  if (id) await call(`/Scripting/Script${id}`, "Script", "run");
  await call("/Scripting", "Scripting", "unloadScript", "s", name);
  rmSync(file, { force: true });
}
