// Uses the compiled app in a real window, on Linux, Windows or macOS. CI runs it on all three.
// It opens windows on your desktop. On KDE, tests/desktop/run.js checks more, on an invisible one.
//   bun run test:window            Or give the program to test: window.js <path to ssce2>
import { chromium } from "@playwright/test";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { findBrowser } from "../../server/window.js";

const ROOT = join(import.meta.dir, "../..");
const APP = resolve(process.argv[2] || join(ROOT, `dist/ssce2${process.platform === "win32" ? ".exe" : ""}`));
const PORT = 48400;
const home = mkdtempSync(join(tmpdir(), "ssce2-window-"));
// Keep to the test's own folders. HOME stays, because macOS browsers need the user's keychain.
const folders = { XDG_CONFIG_HOME: "config", XDG_CACHE_HOME: "cache", XDG_DATA_HOME: "data", APPDATA: "config", LOCALAPPDATA: "cache" };
const env = { ...process.env, SSCE2_PORT: String(PORT), SSCE2_BROWSER: findBrowser() };
env.SSCE2_BROWSER_ARGS = [`--remote-debugging-port=${PORT + 1}`, process.env.SSCE2_BROWSER_ARGS].filter(Boolean).join(" ");
for (const [name, folder] of Object.entries(folders)) mkdirSync((env[name] = join(home, folder)), { recursive: true });

async function until(what, fn, ms = 30000) {
  for (const end = Date.now() + ms; Date.now() < end; await Bun.sleep(100)) {
    const value = await Promise.resolve().then(fn).catch(() => null);
    if (value) return value;
  }
  throw new Error(`Timed out waiting for ${what}`);
}
const launch = (...args) => Bun.spawn([APP, ...args], { env, stdout: "ignore", stderr: "inherit" });
const exits = async (app, what) => {
  const code = await Promise.race([app.exited, Bun.sleep(20000)]);
  if (code !== 0) throw new Error(`${what}: ${code === undefined ? "still running" : `exit code ${code}`}`);
  console.log(`ok    ${what}`);
};
const title = (page, name) => until(`${name} to open`, () => page.evaluate((n) => document.getElementById("filename").textContent === n, name));

let app;
try {
  console.log(`${APP}\n${env.SSCE2_BROWSER}`);
  const [first, second] = ["first.png", "a é second.png"].map((name) => join(home, name));
  copyFileSync(join(ROOT, "icons/128x128.png"), first);
  copyFileSync(join(ROOT, "icons/64x64.png"), second);

  app = launch(first);
  const browser = await until("the browser", () => chromium.connectOverCDP(`http://127.0.0.1:${PORT + 1}`));
  const page = await until("the page", async () => {
    for (const p of browser.contexts()[0].pages()) {
      if (p.url().startsWith(`http://127.0.0.1:${PORT}`)) return p;
      const proceed = p.getByText(/Proceed with Origin for free/).first(); // Brave Origin's welcome screen
      if (await proceed.isVisible()) await proceed.click();
    }
  });
  await title(page, "first.png");
  console.log("ok    opens a window with the file it was given");

  await exits(launch(second), "a second launch exits");
  await title(page, "a é second.png");
  console.log("ok    and its file opens in the first window");

  // A dialog that is still open after a while is on screen. A script that fails ends at once.
  for (const command of ["dialog_open", "dialog_save", "dialog_folder"]) {
    await page.evaluate(({ command, defaultPath }) => {
      window.dialogEnded = null;
      const body = JSON.stringify({ title: "Test", defaultPath, filters: [{ name: "PNG Image", extensions: ["png"] }] });
      fetch(`/command/${command}`, { method: "POST", body }).then((r) => r.json()).then((r) => (window.dialogEnded = r));
    }, { command, defaultPath: command === "dialog_save" ? join(home, "é.png") : home });
    await Bun.sleep(4000);
    const ended = await page.evaluate(() => window.dialogEnded);
    if (ended) throw new Error(`${command} ended early: ${JSON.stringify(ended)}`);
    const tool = { win32: "powershell.exe", darwin: "osascript" }[process.platform];
    if (!tool) break; // Linux dialogs have their own tests, and closing SSCE2 closes this one
    Bun.spawnSync(process.platform === "win32" ? ["taskkill", "/F", "/IM", tool] : ["pkill", "-x", tool]);
    await until(`${command} to close`, () => page.evaluate(() => window.dialogEnded));
    console.log(`ok    ${command} shows a dialog`);
  }

  await page.close().catch(() => {}); // As when the user closes the window
  await exits(app, "closing the window ends SSCE2");
} catch (err) {
  console.error(`FAIL  ${err.message}`);
  if (process.env.GITHUB_ACTIONS) console.log(`::error::Window test: ${err.message.replaceAll("\n", "%0A")}`); // Shows it on the pull request
  process.exitCode = 1;
  app?.kill();
  await Bun.sleep(1000);
}
rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
process.exit();
