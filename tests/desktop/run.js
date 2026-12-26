// Installs the compiled app and uses it on a real but invisible desktop: its own KWin, D-Bus,
// home folder and clipboard, so nothing here touches your session. Needs KDE and a browser.
//   bun run test:desktop            KEEP=1 keeps the logs and screenshots
import { chromium } from "@playwright/test";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findBrowser, windowId } from "../../server/window.js";
import { connectInput } from "./input.js";

const ROOT = join(import.meta.dir, "../..");
const PARTS = ["window", "maximised", "dialogs", "captureArea", "captureWindow", "colour"]; // Independent, so they run at the same time

async function until(what, fn, ms = 10000) {
  for (const end = Date.now() + ms; Date.now() < end; await Bun.sleep(100)) {
    const value = await Promise.resolve().then(fn).catch(() => null);
    if (value) return value;
  }
  throw new Error(`Timed out waiting for ${what}`);
}

/** Stop everything started inside a test's home folder. The app and its browser outlive the desktop. */
function stopAll(home) {
  for (const pid of readdirSync("/proc").filter((name) => /^\d+$/.test(name))) {
    try {
      if (readFileSync(`/proc/${pid}/environ`, "utf8").split("\0").includes(`HOME=${home}`)) process.kill(Number(pid));
    } catch {} // Another user's, or already gone
  }
}

/** Start a desktop and run one part of this file inside it */
async function runPart(part) {
  const home = mkdtempSync(join(tmpdir(), "ssce2-desktop-"));
  mkdirSync(join(home, "run"), { mode: 0o700 });
  const env = {
    ...process.env, HOME: home, XDG_RUNTIME_DIR: join(home, "run"), XDG_CONFIG_HOME: join(home, ".config"),
    XDG_DATA_HOME: join(home, ".local/share"), XDG_CACHE_HOME: join(home, ".cache"), XDG_CURRENT_DESKTOP: "KDE",
    KWIN_WAYLAND_NO_PERMISSION_CHECKS: "1", KWIN_SCREENSHOT_NO_PERMISSION_CHECKS: "1", PART: part,
  };
  for (const key of ["DISPLAY", "WAYLAND_DISPLAY", "DBUS_SESSION_BUS_ADDRESS", "XAUTHORITY", "XDG_ACTIVATION_TOKEN"]) delete env[key];
  const log = join(home, "test.log");
  const started = performance.now();
  const desktop = Bun.spawn(
    ["dbus-run-session", "--", "kwin_wayland", "--virtual", "--no-lockscreen", "--no-global-shortcuts", "--width", "1600", "--height", "1000",
      "--socket", "wayland-test", "--exit-with-session", `${process.execPath} ${import.meta.path}`],
    { env, stdout: "ignore", stderr: Bun.file(join(home, "kwin.log")), timeout: 60000 },
  );
  const text = () => (existsSync(log) ? readFileSync(log, "utf8") : "");
  while (desktop.exitCode === null && !/^(DONE|FAIL)/m.test(text())) await Bun.sleep(100);
  desktop.kill();
  await desktop.exited;
  stopAll(home);
  await Bun.sleep(500);
  const passed = /^DONE/m.test(text());
  console.log(`== ${part} (${((performance.now() - started) / 1000).toFixed(1)}s)\n${text()}${/^(DONE|FAIL)/m.test(text()) ? "" : "FAIL  did not finish\n"}`);
  if (process.env.KEEP) console.log(`Kept ${home}\n`);
  else rmSync(home, { recursive: true, force: true, maxRetries: 5 });
  return passed;
}

if (!process.env.PART) {
  const passed = await Promise.all(PARTS.map(runPart));
  process.exit(passed.every(Boolean) ? 0 : 1);
}

// ---------------------------------------------------------------------------
// From here on, inside the invisible desktop
// ---------------------------------------------------------------------------
const { HOME, PART, XDG_RUNTIME_DIR, XDG_DATA_HOME } = process.env;
const PORT = 48300 + PARTS.indexOf(PART) * 2;
const DEBUG_PORT = PORT + 1;
const APP = join(HOME, ".local/bin/ssce2");
const secretFile = join(XDG_RUNTIME_DIR, `ssce2-${PORT}.secret`);
const env = { ...process.env, SSCE2_PORT: String(PORT), SSCE2_BROWSER_ARGS: `--remote-debugging-port=${DEBUG_PORT} --ozone-platform=wayland` };
const write = (line) => writeFileSync(join(HOME, "test.log"), `${line}\n`, { flag: "a" });
const check = (name, ok, details = "") => {
  if (!ok) throw new Error(`${name} ${details}`);
  write(`ok    ${name}`);
};
const launch = (...args) => Bun.spawn([APP, ...args], { env, stdout: Bun.file(join(HOME, `app-${Date.now()}.log`)), stderr: Bun.file(join(HOME, `app-${Date.now()}.err`)) });
const screenshot = (name) => process.env.KEEP && Bun.spawn(["spectacle", "-bnfo", join(HOME, `${name}.png`)], { stdout: "ignore", stderr: "ignore", timeout: 5000 }).exited;

/** Run code in KWin and return what it passes to answer() */
async function kwin(code) {
  const name = `test${Math.random()}`;
  const file = join(HOME, `${name}.js`);
  writeFileSync(file, `const answer = (v) => console.warn("${name}=" + JSON.stringify(v));\n${code}`);
  const call = (path, iface, ...args) => Bun.spawnSync(["busctl", "--user", "call", "org.kde.KWin", path, `org.kde.kwin.${iface}`, ...args]).stdout.toString();
  const id = call("/Scripting", "Scripting", "loadScript", "ss", file, name).trim().split(" ")[1];
  call(`/Scripting/Script${id}`, "Script", "run");
  const line = await until("KWin's answer", () => readFileSync(join(HOME, "kwin.log"), "utf8").match(new RegExp(`${name}=(.*)`)));
  call("/Scripting", "Scripting", "unloadScript", "s", name);
  return JSON.parse(line[1]);
}
const windows = () => kwin(`answer(workspace.windowList().map((w) => ({ id: w.desktopFileName, active: w === workspace.activeWindow, minimized: w.minimized, width: w.width, height: w.height })));`);
const active = async () => (await windows()).find((w) => w.active)?.id;

/** Wait for the app's page, getting past the browser's own welcome screen */
async function openPage() {
  const browser = await until("the browser", () => chromium.connectOverCDP(`http://127.0.0.1:${DEBUG_PORT}`), 20000);
  const page = await until("the app's page", async () => {
    for (const p of browser.contexts()[0].pages()) {
      if (p.url().startsWith(`http://127.0.0.1:${PORT}`)) return p;
      const proceed = p.getByText(/Proceed with Origin for free/).first();
      if (await proceed.isVisible()) await proceed.click();
    }
  }, 20000);
  await until("the app to start", () => page.evaluate(() => import("/js/state.js").then((m) => !!m.modules.selectTool)));
  return { browser, page };
}
const title = (page, name) => until(`${name} to open`, () => page.evaluate((n) => document.getElementById("filename").textContent === n, name));

const parts = {
  async window() {
    const first = join(HOME, "first.png");
    const second = join(HOME, "a é second.png");
    copyFileSync(join(ROOT, "icons/128x128.png"), first);
    copyFileSync(join(ROOT, "icons/64x64.png"), second);

    let app = launch(first);
    let { browser, page } = await openPage();
    await title(page, "first.png");
    check("opens a window with the file it was given", true);

    const id = windowId(findBrowser());
    const mine = (await windows()).find((w) => w.id === id);
    const entry = readFileSync(join(XDG_DATA_HOME, "applications/ssce2.desktop"), "utf8");
    check("the window belongs to the menu entry", mine && entry.includes(`StartupWMClass=${id}\n`), JSON.stringify(await windows()));
    check("the window has a sensible size", mine.width === 1400 && mine.height >= 850, `${mine.width}x${mine.height}`);
    await screenshot("window");

    const other = Bun.spawn(["kdialog", "--msgbox", "Another window"], { stdout: "ignore", stderr: "ignore" });
    await until("the other window", async () => (await active()) === "org.kde.kdialog");
    let again = launch(second);
    check("a second launch exits", (await again.exited) === 0);
    await title(page, "a é second.png");
    await until("the window to come to the front", async () => (await active()) === id);
    check("its file opens in the first window, which comes to the front", (await windows()).filter((w) => w.id === id).length === 1);

    await kwin(`workspace.activeWindow = workspace.windowList().find((w) => w.desktopFileName === "org.kde.kdialog"); answer(1);`);
    await until("the other window", async () => (await active()) === "org.kde.kdialog");
    again = launch();
    await again.exited;
    await until("the window to come to the front", async () => (await active()) === id);
    check("launching without a file also brings it to the front", true);
    other.kill();

    await kwin(`const w = workspace.windowList().find((w) => w.desktopFileName === "${id}"); w.frameGeometry = { x: 50, y: 40, width: 1210, height: 777 }; answer(1);`);
    await until("the new size", () => page.evaluate(() => innerWidth === 1210 || outerWidth === 1210));
    await page.evaluate(() => localStorage.setItem("test", "kept"));
    await Bun.sleep(500);
    await kwin(`workspace.windowList().find((w) => w.desktopFileName === "${id}").closeWindow(); answer(1);`);
    check("closing the window ends SSCE2", (await Promise.race([app.exited, Bun.sleep(8000)])) === 0);
    check("and removes its secret", !existsSync(secretFile));
    await browser.close().catch(() => {});

    app = launch();
    ({ browser, page } = await openPage());
    const reopened = (await windows()).find((w) => w.id === id);
    check("the size and preferences are remembered", reopened.width === 1210 && (await page.evaluate(() => localStorage.getItem("test"))) === "kept", `${reopened.width}x${reopened.height}`);

    app.kill();
    await app.exited;
    await until("the window to close", async () => !(await windows()).some((w) => w.id === id));
    check("stopping SSCE2 closes the window", true);
  },

  async maximised() {
    const id = windowId(findBrowser());
    const fillsScreen = () => until("the window to fill the screen", async () => (await windows()).find((w) => w.id === id)?.width === 1600);
    let app = launch();
    const { browser } = await openPage();
    await kwin(`workspace.windowList().find((w) => w.desktopFileName === "${id}").setMaximize(true, true); answer(1);`);
    await fillsScreen();
    await Bun.sleep(500);
    await kwin(`workspace.windowList().find((w) => w.desktopFileName === "${id}").closeWindow(); answer(1);`);
    await app.exited;
    await browser.close().catch(() => {});
    app = launch();
    await openPage();
    await fillsScreen();
    check("a maximised window is remembered", true);
    app.kill();
    await app.exited;
  },

  async dialogs() {
    const { press } = await connectInput(join(XDG_RUNTIME_DIR, "wayland-test"));
    const app = launch(join(ROOT, "icons/128x128.png"));
    const { page } = await openPage();
    await title(page, "128x128.png");
    const covered = () => page.evaluate(() => !!document.querySelector(".dialog-cover"));
    const dialogOpen = () => until("the file dialog", async () => (await covered()) && (await active()) === "org.kde.kdialog");
    const dialogClosed = () => until("the file dialog to close", async () => !(await covered()));

    await press("ctrl", "o");
    await dialogOpen();
    await Bun.sleep(500);
    await screenshot("open");
    await press("esc");
    await dialogClosed();
    check("Ctrl+O shows a file dialog in front, and Escape cancels it", true);

    await press("ctrl", "s");
    await dialogOpen();
    await Bun.sleep(1000);
    await screenshot("save");
    await press("enter");
    await dialogClosed();
    await title(page, "128x128.ssce");
    const saved = [...new Bun.Glob("Pictures/**/128x128.ssce").scanSync(HOME)];
    check("Ctrl+S saves under the suggested name", saved.length === 1, saved.join());

    await press("ctrl", "o");
    await dialogOpen();
    await kwin(`workspace.windowList().find((w) => w.desktopFileName === "${windowId(findBrowser())}").closeWindow(); answer(1);`);
    check("closing the window ends SSCE2", (await Promise.race([app.exited, Bun.sleep(8000)])) === 0);
    await until("the file dialog to close", async () => !(await windows()).some((w) => w.id === "org.kde.kdialog"));
    check("and closes an open file dialog", true);
  },

  async colour() {
    const { press, drag } = await connectInput(join(XDG_RUNTIME_DIR, "wayland-test"));
    const app = launch(join(ROOT, "icons/128x128.png"));
    const { page } = await openPage();
    await title(page, "128x128.png");
    const id = windowId(findBrowser());
    // The desktop behind the window is one colour, so an exact answer can be expected from the page
    await page.evaluate(() => {
      const box = document.createElement("div");
      box.style.cssText = "position:fixed;inset:0;z-index:9999;background:#12ab34";
      document.body.append(box);
    });
    const pick = (hide) => page.evaluate((hide) => {
      window.picked = undefined;
      import("/js/utils/eyedropper.js").then((m) => m.pickColour({ shiftKey: hide })).then((c) => (window.picked = c));
    }, hide);
    const picked = () => until("the colour", async () => { const c = await page.evaluate(() => (window.picked === undefined ? "" : JSON.stringify(window.picked))); return c && { c: JSON.parse(c) }; });

    await pick(false);
    await Bun.sleep(1000); // KWin shows nothing to wait for
    await drag([800, 500], [800, 500]);
    let { c } = await picked();
    check("picks a colour from the screen exactly", c === "#12AB34", c);

    await pick(false);
    await Bun.sleep(1000);
    await press("esc");
    ({ c } = await picked());
    check("Escape cancels", c === null, c);

    await pick(true);
    await until("SSCE2 to get out of the way", async () => (await windows()).find((w) => w.id === id).minimized);
    await Bun.sleep(1200);
    await drag([800, 500], [800, 500]);
    ({ c } = await picked());
    check("with Shift, picks from behind SSCE2", /^#[0-9A-F]{6}$/.test(c) && c !== "#12AB34", c);
    await until("SSCE2 to come back", async () => { const w = (await windows()).find((w) => w.id === id); return !w.minimized && w.active; });
    check("which comes back", true);
    app.kill();
    await app.exited;
  },

  async captureArea() {
    const { press, drag } = await connectInput(join(XDG_RUNTIME_DIR, "wayland-test"));
    const captures = join(HOME, ".cache/ssce2/captures");
    const app = launch();
    const { page } = await openPage();

    const capture = () => Bun.spawn([APP, "--capture=area"], { env, stdout: "ignore", stderr: Bun.file(join(HOME, "capture.err")) });
    const selecting = () => until("the capture screen", async () => /spectacle/.test(await active()), 15000);
    let script = capture();
    await selecting();
    await Bun.sleep(700);
    await press("esc");
    await Promise.race([script.exited, Bun.sleep(8000)]);
    check("Escape cancels a capture", script.exitCode !== null && readdirSync(captures).length === 0);

    script = capture();
    await selecting();
    await Bun.sleep(700);
    await drag([200, 200], [500, 400]);
    await Bun.sleep(300);
    await press("enter");
    check("a capture finishes", (await Promise.race([script.exited, Bun.sleep(10000)])) === 0);
    const [name] = readdirSync(captures);
    await title(page, name);
    const size = await page.evaluate(() => { const c = document.getElementById("main-canvas"); return [c.width, c.height]; });
    check("and opens in SSCE2 at the size selected", Math.abs(size[0] - 300) < 5 && Math.abs(size[1] - 200) < 5, size.join("x"));
    await until("the window to come to the front", async () => (await active()) === windowId(findBrowser()));
    check("which comes to the front", true);
    app.kill();
    await app.exited;
  },

  async captureWindow() {
    const { press, drag } = await connectInput(join(XDG_RUNTIME_DIR, "wayland-test"));
    const app = launch();
    const { page } = await openPage();
    const id = windowId(findBrowser());
    const target = Bun.spawn(["kdialog", "--msgbox", "A window to capture"], { stdout: "ignore", stderr: "ignore" });
    const find = async (name) => (await windows()).find((w) => w.id === name);
    const { width, height } = await until("the window to capture", () => find("org.kde.kdialog"));
    const choose = async () => {
      await page.evaluate(() => document.getElementById("menu-capture-window").click());
      await until("SSCE2 to get out of the way", async () => (await find(id)).minimized);
      await Bun.sleep(2000); // KWin shows nothing to wait for
    };
    const restored = () => until("SSCE2 to come back", async () => { const w = await find(id); return !w.minimized && w.active; });

    await choose();
    await press("esc");
    await restored();
    check("Escape cancels, and SSCE2 comes back", await page.evaluate(() => document.getElementById("main-canvas") && !document.querySelector(".dialog-cover")));

    await choose();
    await drag([800, 500], [800, 500]); // A click, in the middle of the screen
    await restored();
    const size = await until("the capture to open", () => page.evaluate(() => {
      const c = document.getElementById("main-canvas");
      return /^capture_/.test(document.getElementById("filename").textContent) && [c.width, c.height];
    }));
    check("captures the window that is clicked", size[0] >= width && size[0] < width + 200 && size[1] >= height && size[1] < height + 200, `${size.join("x")}, window ${width}x${height}`);

    // From a shortcut, by way of the menu. SSCE2 has just come to the front, so it is in the way.
    const minimised = () => until("SSCE2 to get out of the way", async () => (await find(id)).minimized);
    const shortcut = (...args) => Bun.spawn([APP, ...args], { env, stdout: "ignore", stderr: "ignore" });
    let added = shortcut("--capture=window", "--add");
    await minimised();
    await Bun.sleep(2000);
    await press("esc");
    await added.exited;
    await restored();
    check("a shortcut to add also minimises SSCE2, and cancelling brings it back", true);

    added = shortcut("--capture=menu");
    await until("the menu", async () => (await windows()).filter((w) => w.id === "org.kde.kdialog").length === 2);
    await Bun.sleep(700);
    await screenshot("menu");
    for (let i = 0; i < 3; i++) await press("down"); // To the last one: Add Window to Image
    await press("enter");
    await minimised();
    await Bun.sleep(2000);
    await drag([800, 500], [800, 500]);
    check("the capture menu works with the keyboard", (await Promise.race([added.exited, Bun.sleep(8000)])) === 0);
    await restored();
    check("a second capture goes below the first", await until("one image with both", () => page.evaluate((h) => document.getElementById("main-canvas").height === 2 * h, size[1])));

    // With "Minimise SSCE2 First" off, SSCE2 can be captured
    target.kill();
    await page.evaluate(() => document.getElementById("menu-capture-minimise").click());
    await until("the setting", () => page.evaluate(() => document.getElementById("menu-capture-minimise").getAttribute("aria-checked") === "false"));
    const own = await find(id);
    await page.evaluate(() => document.getElementById("menu-add-window").click()); // Adding asks no question
    await Bun.sleep(2500);
    const stayed = !(await find(id)).minimized;
    await drag([800, 500], [800, 500]);
    const ownSize = await until("the capture of SSCE2", () => page.evaluate((h) => { const c = document.getElementById("main-canvas"); return c.height !== h && [c.width, c.height - h]; }, 2 * size[1]));
    check("SSCE2 can capture its own window", stayed && ownSize[0] >= own.width && ownSize[1] >= own.height, `${ownSize.join("x")}, window ${own.width}x${own.height}`);
    app.kill();
    await app.exited;
  },
};

try {
  const install = Bun.spawnSync([process.execPath, join(ROOT, "scripts/install.js")], { env: process.env });
  check("installs", install.exitCode === 0, install.stderr.toString());
  await parts[PART]();
  write("DONE");
} catch (err) {
  await screenshot("failure");
  write(`FAIL  ${err.message}`);
}
