// The dialogs, with stand-ins for kdialog and zenity that record what they were asked
import { afterAll, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dialogCommands } from "../../../server/dialogs.js";
import { sandbox } from "./helpers.js";

const dir = sandbox();
const saved = { PATH: process.env.PATH, XDG_CURRENT_DESKTOP: process.env.XDG_CURRENT_DESKTOP };
afterAll(() => Object.assign(process.env, saved));

const log = join(dir, "asked");
const filters = [{ name: "PNG Image", extensions: ["png"] }, { name: "All Files", extensions: ["*"] }];

/** Install stand-ins that give each answer in turn. null means cancel. */
function answer(tools, ...answers) {
  const bin = join(dir, "bin");
  rmSync(bin, { recursive: true, force: true });
  mkdirSync(bin);
  answers.forEach((a, i) => a !== null && writeFileSync(join(bin, `answer${i}`), `${a}\n`));
  for (const tool of tools) {
    writeFileSync(
      join(bin, tool),
      `#!/bin/bash
n=0; while [ -e "${bin}/used$n" ]; do n=$((n+1)); done; : > "${bin}/used$n"
printf '%s\\n' "${tool}" "$@" > "${log}$n"
[ -e "${bin}/answer$n" ] && echo "$(<"${bin}/answer$n")"\n`,
      { mode: 0o755 },
    );
  }
  process.env.PATH = bin;
}
const asked = (n = 0) => readFileSync(log + n, "utf8").trimEnd().split("\n");
beforeEach(() => (process.env.XDG_CURRENT_DESKTOP = "KDE"));

test("opens with kdialog on KDE and zenity elsewhere", async () => {
  answer(["kdialog", "zenity"], "/a é.png");
  expect(await dialogCommands.dialog_open({ title: "Open", defaultPath: dir, filters })).toBe("/a é.png");
  expect(asked()).toEqual(["kdialog", "--title", "Open", "--getopenfilename", dir, "PNG Image (*.png)", "All Files (*)"]);

  process.env.XDG_CURRENT_DESKTOP = "GNOME";
  answer(["kdialog", "zenity"], "/b.png");
  expect(await dialogCommands.dialog_open({ title: "Open", defaultPath: dir, filters })).toBe("/b.png");
  expect(asked()).toEqual(["zenity", "--file-selection", "--title=Open", `--filename=${dir}/`, "--file-filter=PNG Image | *.[pP][nN][gG]", "--file-filter=All Files | *"]);

  answer(["kdialog"], "/c.png");
  expect(await dialogCommands.dialog_open({ title: "Open", defaultPath: dir, filters })).toBe("/c.png");
});

test("explains when neither is installed", async () => {
  answer([]);
  expect(dialogCommands.dialog_open({ title: "Open" })).rejects.toThrow("Install kdialog or zenity");
});

test("cancelling gives null", async () => {
  for (const name of ["dialog_open", "dialog_save", "dialog_folder"]) {
    answer(["kdialog"], null);
    expect(await dialogCommands[name]({ title: "T", defaultPath: dir, filters })).toBeNull();
  }
});

test("opens in the nearest folder that exists", async () => {
  answer(["kdialog"], dir);
  await dialogCommands.dialog_folder({ title: "T", defaultPath: join(dir, "not/yet") });
  expect(asked(0).at(-1)).toBe(dir);
});

test("makes the suggested folder for a save, and removes it if cancelled", async () => {
  const defaultPath = join(dir, "library/2026-12/x.png");
  answer(["kdialog"], null, defaultPath);
  await dialogCommands.dialog_save({ title: "T", defaultPath, filters });
  expect(asked()).toContain(defaultPath);
  expect(existsSync(join(dir, "library"))).toBe(false);
  await dialogCommands.dialog_save({ title: "T", defaultPath, filters });
  expect(existsSync(join(dir, "library/2026-12"))).toBe(true);
});

test("adds a missing extension, and asks before replacing a file", async () => {
  const save = (name, ...more) => {
    answer(["kdialog"], join(dir, name), ...more);
    return dialogCommands.dialog_save({ title: "T", defaultPath: dir, filters });
  };
  expect(await save("a.webp")).toBe(join(dir, "a.webp"));
  expect(await save("notes v1.2")).toBe(join(dir, "notes v1.2.png"));
  writeFileSync(join(dir, "old.png"), "");
  expect(await save("old", null)).toBeNull();
  expect(asked(1)).toContain("old.png already exists. Replace it?");
  expect(await save("old", "")).toBe(join(dir, "old.png"));
});
