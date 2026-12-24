import { afterAll, expect, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { expandHome } from "../../../server/paths.js";
import { findBrowser, matchMenuEntry, profileDir, windowId } from "../../../server/window.js";
import { sandbox } from "./helpers.js";

const dir = sandbox();
const { platform } = process;
const saved = { ...process.env };
afterAll(() => {
  Object.defineProperty(process, "platform", { value: platform });
  for (const key of ["LOCALAPPDATA", "ProgramFiles"]) saved[key] === undefined ? delete process.env[key] : (process.env[key] = saved[key]);
});

test.skipIf(platform !== "linux")("a package's menu entry is corrected for the user's browser", () => {
  const shared = join(dir, "shared/applications/ssce2.desktop");
  const own = join(dir, "data/applications/ssce2.desktop");
  matchMenuEntry("brave-x"); // Not installed: nothing to correct
  expect(existsSync(own)).toBe(false);

  mkdirSync(join(dir, "shared/applications"), { recursive: true });
  writeFileSync(shared, "[Desktop Entry]\nName=SSCE2\nStartupWMClass=chrome-x\nActions=capture;\n");
  matchMenuEntry("chrome-x");
  expect(existsSync(own)).toBe(false);
  matchMenuEntry("brave-x");
  expect(readFileSync(own, "utf8")).toBe("[Desktop Entry]\nName=SSCE2\nStartupWMClass=brave-x\nActions=capture;\n");
  matchMenuEntry("chrome-x"); // The user's own copy is now the one in use
  expect(readFileSync(own, "utf8")).toContain("StartupWMClass=chrome-x\n");
  expect(readFileSync(shared, "utf8")).toContain("StartupWMClass=chrome-x\n");
});

test.skipIf(platform !== "linux")("a snap keeps its profile in the snap's own folder", () => {
  expect(profileDir("/usr/bin/brave-origin")).toBe(join(dir, "data/ssce2/browser"));
  expect(profileDir("/snap/bin/chromium")).toBe(join(homedir(), "snap/chromium/common/ssce2"));
  expect(windowId("/snap/bin/brave")).toBe("brave-127.0.0.1__ssce2-Default");
});

test("finds browsers on Windows in order of preference", () => {
  Object.defineProperty(process, "platform", { value: "win32" });
  process.env.ProgramFiles = join(dir, "programs");
  process.env.LOCALAPPDATA = join(dir, "local");
  const install = (path) => {
    mkdirSync(join(path, ".."), { recursive: true });
    writeFileSync(path, "");
    return path;
  };
  const chrome = install(join(dir, "programs/Google/Chrome/Application/chrome.exe"));
  if (!process.env.SSCE2_BROWSER) expect(findBrowser()).toBe(chrome);
  const brave = install(join(dir, "local/BraveSoftware/Brave-Browser/Application/brave.exe"));
  if (!process.env.SSCE2_BROWSER) expect(findBrowser()).toBe(brave);
});

test("~ is the home folder", () => {
  expect(expandHome("~/Pictures")).toBe(join(homedir(), "Pictures"));
  expect(expandHome("~")).toBe(homedir());
  expect(expandHome("~other/x")).toBe("~other/x");
});
