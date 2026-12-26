import { expect, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import pkg from "../../../package.json";
import { autosaveCommands as autosave } from "../../../server/autosave.js";
import { configCommands } from "../../../server/config.js";
import { fileCommands as files } from "../../../server/files.js";
import { systemCommands as system } from "../../../server/system.js";
import { PNG, sandbox, WEB_DIR } from "./helpers.js";

const dir = sandbox();
const config = configCommands(WEB_DIR);

test("image: saves into a new folder and loads back unchanged", async () => {
  const path = join(dir, "new/folder/a.png");
  await files.save_image({ path, data: PNG });
  expect(readFileSync(path).subarray(1, 4).toString()).toBe("PNG");
  expect(await files.load_image({ path })).toBe(PNG);
});

test("image: type follows the extension", async () => {
  await files.save_exported_image({ path: join(dir, "b.JPG"), data: PNG });
  expect(await files.load_image({ path: join(dir, "b.JPG") })).toStartWith("data:image/jpeg;base64,");
});

test("image: bad or empty data never replaces an existing file", async () => {
  const path = join(dir, "keep.png");
  writeFileSync(path, "original");
  for (const data of ["data:image/png;base64,", "data:image/png;base64,!!!", "data:,"]) {
    await expect(files.save_image({ path, data })).rejects.toThrow();
  }
  expect(readFileSync(path, "utf8")).toBe("original");
});

test("missing files give a clear message", async () => {
  await expect(files.load_image({ path: "/no/such.png" })).rejects.toThrow("File does not exist: /no/such.png");
  await expect(files.load_ssce({ path: "/no/such.ssce" })).rejects.toThrow("File does not exist");
  expect(files.file_exists({ path: "/no/such.png" })).toBe(false);
});

test(".ssce: round trip and metadata", async () => {
  const path = join(dir, "doc é.ssce");
  const data = JSON.stringify({ thumbnail: PNG, snapshots: [1, 2], title: "é" });
  await files.save_ssce({ path, data });
  expect(await files.load_ssce({ path })).toBe(data);
  expect(await files.get_ssce_metadata({ path })).toEqual({ thumbnail: PNG, snapshot_count: 2 });
  expect(await files.get_ssce_thumbnail({ path })).toBe(PNG);
  expect(await files.get_ssce_metadata({ path: "/no/such" })).toEqual({ thumbnail: null, snapshot_count: 0 });
});

test("browse: folders first, filtered, hidden files left out", async () => {
  const at = join(dir, "browse");
  mkdirSync(join(at, "zdir"), { recursive: true });
  for (const name of ["b.png", "A.ssce", "c.txt", ".hidden.png"]) await files.save_text_file({ path: join(at, name), content: "x" });
  const names = async (filter) => (await files.browse_directory({ dir: at, filter })).map((f) => f.name);
  expect(await names("all")).toEqual(["zdir", "A.ssce", "b.png", "c.txt"]);
  expect(await names("images")).toEqual(["zdir", "b.png"]);
  expect(await names("ssce")).toEqual(["zdir", "A.ssce"]);
  await expect(files.browse_directory({ dir: "/no/such", filter: "all" })).rejects.toThrow("Directory does not exist");
});

test("downloads folder follows the desktop's setting", async () => {
  expect(await files.get_downloads_dir()).toBe(join(homedir(), "Downloads"));
  if (process.platform !== "linux") return;
  await files.save_text_file({ path: join(dir, "config/user-dirs.dirs"), content: 'XDG_DOWNLOAD_DIR="$HOME/Bajadas"\n' });
  expect(await files.get_downloads_dir()).toBe(join(homedir(), "Bajadas"));
});

test("autosave: newest first, with times that new Date() understands", async () => {
  const directory = join(dir, "autosave");
  expect(await autosave.list_autosave_files({ directory })).toEqual([]);
  const old = await autosave.save_autosave({ data: "{}", filename: "old.ssce", directory });
  await autosave.save_autosave({ data: "{}", filename: "new.ssce", directory });
  await autosave.save_autosave({ data: "x", filename: "print-preview.html", directory });
  utimesSync(old, new Date("2026-01-02"), new Date("2026-01-02"));
  const list = await autosave.list_autosave_files({ directory });
  expect(list.map((f) => f.name)).toEqual(["new.ssce", "old.ssce"]);
  expect(new Date(list[1].mtime).toISOString()).toStartWith("2026-01-02");
  await autosave.delete_autosave({ path: old });
  await autosave.delete_autosave({ path: old }); // Already gone is fine
  expect(existsSync(old)).toBe(false);
});

test("settings: bundled, then the user's own, with ~ expanded", async () => {
  const bundled = JSON.parse(await config.get_defaults_config());
  expect(bundled.paths.library).toBe(join(homedir(), "Pictures/ssce-library"));
  await expect(config.save_defaults_config({ data: "{oops" })).rejects.toThrow("Invalid JSON");

  const path = await config.save_defaults_config({ data: '{"paths":{"library":"~/x"},"mine":true}' });
  expect(path).toBe(config.get_user_config_path());
  expect(path).toStartWith(dir);
  expect(JSON.parse(await config.get_defaults_config())).toEqual({ ...bundled, paths: { library: join(homedir(), "x") }, mine: true }); // Settings the user's file doesn't have are the bundled ones

  // One setting at a time, which leaves the rest of the file as it is
  await config.save_setting({ name: "symbols", value: ["🙂"] });
  expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({ paths: { library: "~/x" }, mine: true, symbols: ["🙂"] });
  expect(JSON.parse(await config.get_defaults_config()).symbols).toEqual(["🙂"]);
  await config.save_setting({ name: "symbols", value: null });
  expect(JSON.parse(await config.get_defaults_config()).symbols).toEqual(bundled.symbols);

  await config.save_setting({ name: "palette", value: { colours: ["#FFFFFF", "#000000", "#FF0000", "#00FF00", "#0000FF", "#FFFF00"] } });
  expect(JSON.parse(await config.get_defaults_config()).palette.colours).toHaveLength(10);

  // Settings saved when there were 15 standard symbols and 9 steps still get the new ones
  await config.save_setting({ name: "steps", value: bundled.steps.slice(0, 9) });
  expect(JSON.parse(await config.get_defaults_config()).steps).toHaveLength(20);
  await config.save_setting({ name: "symbols", value: bundled.symbols.slice(0, 15) });
  expect(JSON.parse(await config.get_defaults_config()).symbols).toHaveLength(40);


  await autosave.delete_autosave({ path }); // How the frontend resets to defaults
  expect(JSON.parse(await config.get_defaults_config()).mine).toBeUndefined();
});

test("system info has what the About dialog shows", async () => {
  const info = await system.get_system_info();
  expect(info.appVersion).toBe(pkg.version);
  for (const key of ["platform", "arch", "osVersion", "kernelVersion", "configPath"]) expect(info[key]).toBeTruthy();
  expect(() => system.open_in_default_app({ path: "/no/such.html" })).toThrow("File does not exist");
});
