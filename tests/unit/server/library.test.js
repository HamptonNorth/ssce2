import { afterAll, beforeEach, expect, test } from "bun:test";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openLibrary } from "../../../server/library.js";
import { sandbox } from "./helpers.js";

let library, db;
afterAll(() => library.close()); // Before sandbox() deletes the folder: Windows can't delete open files
const dir = sandbox();
let n = 0;
beforeEach(() => {
  library?.close();
  library = openLibrary(join(dir, `db/${n++}.db`));
  db = library.commands;
});

const file = (name, extra = {}) => ({ path: `/x/${name}.ssce`, filename: `${name}.ssce`, thumbnail: null, title: null, summary: null, keywords: null, modified: "2026-01-01T00:00:00Z", last_opened: "2026-01-01T00:00:00Z", snapshot_count: 0, ...extra });
const search = (params) => db.db_search_files({ params: { query: null, from_date: null, to_date: null, limit: 50, ...params } }).map((f) => f.filename.replace(".ssce", ""));

test("updating a file keeps its ID, even after others are added", () => {
  const a = db.db_upsert_file({ file: file("a") });
  const b = db.db_upsert_file({ file: file("b") });
  expect(b).not.toBe(a);
  expect(db.db_upsert_file({ file: file("a", { title: "Changed" }) })).toBe(a);
  expect(db.db_get_recent_files({ limit: 10 })).toHaveLength(2);
});

test("recent files: latest first, limited, all fields present", () => {
  db.db_upsert_file({ file: file("a", { snapshot_count: 3 }) });
  db.db_upsert_file({ file: file("b") });
  db.db_update_last_opened({ path: "/x/a.ssce", timestamp: "2026-05-01T00:00:00Z" });
  const recent = db.db_get_recent_files({ limit: 1 });
  expect(recent).toEqual([{ id: 1, ...file("a", { snapshot_count: 3, last_opened: "2026-05-01T00:00:00Z" }) }]);
});

test("search: any field, by prefix, all words needed", () => {
  db.db_upsert_file({ file: file("a", { title: "Login screenshot", keywords: "auth" }) });
  db.db_upsert_file({ file: file("b", { summary: "Login error" }) });
  expect(search({ query: "scr" })).toEqual(["a"]);
  expect(search({ query: "login" }).sort()).toEqual(["a", "b"]);
  expect(search({ query: "login auth" })).toEqual(["a"]);
  expect(search({ query: "  " }).sort()).toEqual(["a", "b"]);
});

test("search: punctuation is safe", () => {
  db.db_upsert_file({ file: file("foo-bar_2026-01-02", { title: `The "big" one` }) });
  for (const query of ["foo-bar", "2026-01", '"big', "big*", "(one", "title:", "AND", "-", "'", '"']) search({ query });
  expect(search({ query: "2026-01" })).toHaveLength(1);
  expect(search({ query: '"big' })).toHaveLength(1);
  expect(search({ query: "-" })).toEqual([]);
});

test("search: date range, with and without text", () => {
  for (const m of ["01", "02", "03"]) db.db_upsert_file({ file: file(`m${m}`, { modified: `2026-${m}-10T00:00:00Z` }) });
  expect(search({ from_date: "2026-02-01" })).toEqual(["m03", "m02"]);
  expect(search({ to_date: "2026-02-28" })).toEqual(["m02", "m01"]);
  expect(search({ query: "m0", from_date: "2026-02-01", to_date: "2026-02-28" })).toEqual(["m02"]);
});

test("search index follows updates and removals", () => {
  db.db_upsert_file({ file: file("a", { title: "before" }) });
  db.db_upsert_file({ file: file("a", { title: "after" }) });
  expect(search({ query: "before" })).toEqual([]);
  expect(search({ query: "after" })).toEqual(["a"]);
  db.db_remove_file({ path: "/x/a.ssce" });
  expect(search({ query: "after" })).toEqual([]);
});

test("rebuild: subfolders, damaged files skipped, missing files forgotten", async () => {
  const lib = join(dir, "lib");
  mkdirSync(join(lib, "sub"), { recursive: true });
  const doc = { thumbnail: "t", keywords: ["red", "blue"], frontMatter: { title: "Hello", modified: "2026-03-01T00:00:00Z" }, snapshots: [1] };
  writeFileSync(join(lib, "one.ssce"), JSON.stringify(doc));
  writeFileSync(join(lib, "sub/two.ssce"), "{}");
  writeFileSync(join(lib, "bad.ssce"), "{broken");
  writeFileSync(join(lib, "notes.txt"), "x");
  db.db_upsert_file({ file: file("gone") });
  db.db_upsert_file({ file: { ...file("one"), path: join(lib, "one.ssce"), last_opened: "2026-06-01T00:00:00Z" } });

  expect(await db.db_rebuild_from_library({ libraryPath: lib })).toBe(2);
  expect(search({}).sort()).toEqual(["one", "two"]);
  expect(search({ query: "blue" })).toEqual(["one"]);
  // Keeps when it was really last opened
  expect(db.db_get_recent_files({ limit: 9 })).toMatchObject([{ title: "Hello", snapshot_count: 1, last_opened: "2026-06-01T00:00:00Z" }]);
  await expect(db.db_rebuild_from_library({ libraryPath: "/no/such" })).rejects.toThrow("does not exist");
  rmSync(lib, { recursive: true });
});
