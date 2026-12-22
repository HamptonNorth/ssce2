// Checks on the frontend as a whole
import { expect, test } from "bun:test";
import { join } from "node:path";
import { buildCss } from "../../scripts/vendor.js";
import { createCommands } from "../../server/commands.js";
import { sandbox, WEB_DIR } from "./server/helpers.js";

sandbox();
const sources = [...new Bun.Glob("**/*.{js,html}").scanSync(WEB_DIR)].filter((f) => !f.startsWith("vendor"));
const read = (file) => Bun.file(join(WEB_DIR, file)).text();

test("tailwind.css is up to date (if not: bun run css)", async () => {
  expect((await read("vendor/tailwind.css")) === (await buildCss())).toBe(true);
});

test("nothing is loaded from the internet", async () => {
  for (const file of sources) {
    expect((await read(file)).match(/(?:src|href)="https?:|from "https?:|import\("https?:|url\(["']?https?:/g), file).toBeNull();
  }
});

test("every command the frontend runs exists", async () => {
  const backend = createCommands(WEB_DIR);
  const phase4 = ["dialog_open", "dialog_save", "dialog_folder"]; // Added with the native dialogs
  const used = new Set();
  for (const file of sources) {
    for (const [, name] of (await read(file)).matchAll(/\b(?:run|showDialog)\("(\w+)"/g)) used.add(name);
  }
  backend.close();
  expect(used.size).toBeGreaterThan(25);
  expect([...used].filter((name) => !(name in backend.commands) && !phase4.includes(name))).toEqual([]);
});
