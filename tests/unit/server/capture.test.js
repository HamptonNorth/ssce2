// Which tool captures the screen, with stand-ins. Real captures are in tests/desktop/run.js.
import { afterAll, expect, test as anyTest } from "bun:test";
import { existsSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { capture, pickColour } from "../../../server/capture.js";
import { cacheDir } from "../../../server/paths.js";
import { sandbox } from "./helpers.js";

const test = anyTest.skipIf(process.platform !== "linux");
const dir = sandbox();
const saved = { PATH: process.env.PATH, XDG_CURRENT_DESKTOP: process.env.XDG_CURRENT_DESKTOP };
afterAll(() => Object.assign(process.env, saved));

function desktop(name, tools) {
  const bin = join(dir, "bin");
  rmSync(bin, { recursive: true, force: true });
  mkdirSync(bin);
  for (const tool in tools) writeFileSync(join(bin, tool), `#!/bin/bash\n${tools[tool]}\n`, { mode: 0o755 });
  Object.assign(process.env, { PATH: bin, XDG_CURRENT_DESKTOP: name });
}

test("Spectacle on KDE", async () => {
  const log = join(dir, "asked");
  desktop("KDE", { spectacle: `echo "$@" > "${log}"; echo image > "\${@: -1}"`, gjs: "exit 1" });
  const old = join(cacheDir(), "captures/capture_old.png");
  mkdirSync(join(old, ".."), { recursive: true });
  writeFileSync(old, "");
  utimesSync(old, new Date("2026-01-01"), new Date("2026-01-01"));

  const path = await capture("area");
  expect(path).toMatch(/captures\/capture_\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d\.png$/);
  expect(readFileSync(log, "utf8")).toStartWith("--region ");
  expect(existsSync(old)).toBe(false);
  await capture("window");
  expect(readFileSync(log, "utf8")).toStartWith("--windowundercursor ");

  rmSync(path, { force: true });
  desktop("KDE", { spectacle: "exit 0" });
  rmSync(join(cacheDir(), "captures"), { recursive: true });
  expect(await capture("area")).toBeNull(); // Cancelled
});

test("the desktop's own service elsewhere", async () => {
  desktop("ubuntu:GNOME", { spectacle: "exit 1", gjs: "echo file:///home/x/a%20%C3%A9.png" });
  expect(await capture("window")).toBe("/home/x/a é.png");
  desktop("ubuntu:GNOME", { gjs: "exit 3" });
  expect(await capture("area")).toBeNull();
  desktop("ubuntu:GNOME", { gjs: "echo No such service >&2; exit 1" });
  await expect(capture("area")).rejects.toThrow("No such service");
  desktop("ubuntu:GNOME", {});
  await expect(capture("area")).rejects.toThrow("install Spectacle (KDE) or gjs");
  await expect(capture("toString")).rejects.toThrow("not \"toString\"");
});

test("a colour from the screen", async () => {
  const log = join(dir, "asked");
  desktop("KDE", { busctl: `echo "$@" > "${log}"; echo "(u) 4279413556"` }); // 0xFF12AB34
  expect(await pickColour()).toBe("#12AB34");
  expect(readFileSync(log, "utf8")).toEndWith("org.kde.kwin.ColorPicker pick\n");
  desktop("KDE", { busctl: "echo '(u) 4278190080'" });
  expect(await pickColour()).toBe("#000000");
  desktop("KDE", { busctl: "echo 'Call failed: Color picking got cancelled' >&2; exit 1" });
  expect(await pickColour()).toBeNull();
  desktop("KDE", { busctl: "echo 'Call failed: No such object' >&2; exit 1" });
  await expect(pickColour()).rejects.toThrow("No such object");

  desktop("ubuntu:GNOME", { gjs: "echo 0,0.5019607843137255,1" });
  expect(await pickColour()).toBe("#0080FF");
  desktop("ubuntu:GNOME", { gjs: "exit 3" });
  expect(await pickColour()).toBeNull();
  desktop("ubuntu:GNOME", {});
  await expect(pickColour()).rejects.toThrow("install gjs");
});
