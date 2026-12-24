// The dialogs, with stand-ins for kdialog and zenity that record what they were asked
import { afterAll, beforeEach, expect, test as anyTest } from "bun:test";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dialogCommands, showMenu } from "../../../server/dialogs.js";
import { sandbox } from "./helpers.js";

const test = anyTest.skipIf(process.platform === "win32"); // The stand-ins are shell scripts
const dir = sandbox();
const { platform } = process;
const pretend = (value) => Object.defineProperty(process, "platform", { value });
const saved = { PATH: process.env.PATH, XDG_CURRENT_DESKTOP: process.env.XDG_CURRENT_DESKTOP };
afterAll(() => {
  Object.assign(process.env, saved);
  pretend(platform);
});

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
beforeEach(() => {
  process.env.XDG_CURRENT_DESKTOP = "KDE";
  pretend("linux");
});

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

test("a menu gives the item chosen", async () => {
  answer(["kdialog"], "Two", null);
  expect(await showMenu("Pick", ["One", "Two"])).toBe("Two");
  expect(asked()).toEqual(["kdialog", "--title", "SSCE2", "--default", "One", "--menu", "Pick", "One", "One", "Two", "Two"]);
  expect(await showMenu("Pick", ["One", "Two"])).toBeNull();
  answer(["zenity"], "One");
  expect(await showMenu("Pick", ["One", "Two"])).toBe("One");
  expect(asked().slice(-2)).toEqual(["One", "Two"]);
});

// Whether the scripts work is tested on Windows and macOS themselves, by tests/desktop/window.js
test("asks PowerShell on Windows and osascript on macOS", async () => {
  const bin = join(dir, "bin");
  for (const [system, tool] of [["win32", "powershell"], ["darwin", "osascript"]]) {
    pretend(system);
    const reply = async (script, command, options) => {
      rmSync(bin, { recursive: true, force: true });
      mkdirSync(bin);
      writeFileSync(join(bin, tool), `#!/bin/bash\nprintf '%s' "$SSCE2_DIALOG" > "${log}"\n${script}\n`, { mode: 0o755 });
      process.env.PATH = bin;
      return dialogCommands[command](options);
    };
    const request = () => JSON.parse(readFileSync(log, "utf8"));

    expect(await reply(`printf '/a é.png\\r\\n'`, "dialog_open", { title: "It\u2019s \"open\"", defaultPath: dir, filters: [filters[0]] })).toBe("/a é.png");
    expect(request()).toEqual({ kind: "open", title: "It\u2019s \"open\"", folder: dir, name: "", filter: "PNG Image|*.png", extensions: ["png"] });

    expect(await reply("exit 3", "dialog_save", { title: "Save", defaultPath: join(dir, "x.png"), filters })).toBeNull();
    expect(request()).toEqual({ kind: "save", title: "Save", folder: dir, name: "x.png", filter: "PNG Image|*.png|All Files|*.*", extensions: [] });

    // A broken script must not look like the user cancelling
    await expect(reply("echo Broken >&2; exit 1", "dialog_folder", { title: "T", defaultPath: dir })).rejects.toThrow("Broken");
  }
});
