import { expect, test } from "bun:test";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bulkExportCommands, dateFromFilename } from "../../../server/bulk-export.js";
import { decodeBase64 } from "../../../server/files.js";
import { PNG, sandbox } from "./helpers.js";

const dir = sandbox();
const cache = join(dir, "zipcache");
mkdirSync(join(cache, "zip-left-by-crash"), { recursive: true });
const cmd = bulkExportCommands(cache);
const readZip = (path) => new Bun.Archive(Bun.file(path)).files();

test("dates in filenames", () => {
  expect(dateFromFilename("shot_2026-02-03.ssce")).toBe("2026-02-03");
  expect(dateFromFilename("2026-13-01 then 2026-12-31")).toBe("2026-12-31");
  expect(dateFromFilename("12025-01-02")).toBe("2025-01-02");
  expect(dateFromFilename("é-2026-01-02.ssce")).toBe("2026-01-02");
  expect(dateFromFilename("no date 2026-1-2")).toBeNull();
});

test("lists .ssce files and counts them by month", async () => {
  const at = join(dir, "files");
  mkdirSync(join(at, "folder.ssce"), { recursive: true });
  for (const name of ["b_2026-01-05.ssce", "A_2026-01-09.ssce", "c_2025-12-01.ssce", "plain.ssce", "x.png"]) writeFileSync(join(at, name), "abc");
  const list = await cmd.list_ssce_files({ directory: at });
  expect(list.map((f) => f.name)).toEqual(["A_2026-01-09.ssce", "b_2026-01-05.ssce", "c_2025-12-01.ssce", "plain.ssce"]);
  expect(list[0]).toEqual({ name: "A_2026-01-09.ssce", path: join(at, "A_2026-01-09.ssce"), date: "2026-01-09", size: 3 });
  expect(await cmd.get_monthly_summary({ directory: at })).toEqual([{ month: "2026-01", count: 2 }, { month: "2025-12", count: 1 }]);
  expect(await cmd.list_ssce_files({ directory: "/no/such" })).toEqual([]);
});

test("ZIP: images and files on disk, compressed, temp files removed", async () => {
  expect(readdirSync(cache)).toEqual([]); // The crash leftover was cleaned up
  const big = join(dir, "big.ssce");
  writeFileSync(big, "a".repeat(200_000));
  const outputPath = join(dir, "out/new/backup.zip");
  const zipId = await cmd.zip_create({ outputPath });
  await cmd.zip_add_file({ zipId, entryName: "2026-01/é one.png", base64Data: PNG });
  await cmd.zip_add_path({ zipId, entryName: "big.ssce", filePath: big });
  await cmd.zip_finalize({ zipId });

  const files = await readZip(outputPath);
  expect([...files.keys()].sort()).toEqual(["2026-01/é one.png", "big.ssce"]);
  expect(await files.get("2026-01/é one.png").bytes()).toEqual(decodeBase64(PNG));
  expect((await files.get("big.ssce").text()).length).toBe(200_000);
  expect(statSync(outputPath).size).toBeLessThan(10_000);
  expect(readdirSync(cache)).toEqual([]);
});

test("ZIP: a bad entry is reported and the rest still works", async () => {
  const outputPath = join(dir, "partial.zip");
  const zipId = await cmd.zip_create({ outputPath });
  await cmd.zip_add_file({ zipId, entryName: "a.png", base64Data: PNG });
  await expect(cmd.zip_add_file({ zipId, entryName: "a.png", base64Data: PNG })).rejects.toThrow("Already in the ZIP");
  await expect(cmd.zip_add_file({ zipId, entryName: "b.png", base64Data: "data:,%%" })).rejects.toThrow("not valid base64");
  await expect(cmd.zip_add_path({ zipId, entryName: "c", filePath: "/no/such" })).rejects.toThrow("Failed to read file");
  await cmd.zip_finalize({ zipId });
  expect([...(await readZip(outputPath)).keys()]).toEqual(["a.png"]);
  await expect(cmd.zip_finalize({ zipId })).rejects.toThrow("not found");
});

test("ZIP: if finishing fails, an existing backup survives", async () => {
  const outputPath = join(dir, "existing.zip");
  const source = join(dir, "vanishes.ssce");
  writeFileSync(outputPath, "old backup");
  writeFileSync(source, "x");
  const zipId = await cmd.zip_create({ outputPath });
  await cmd.zip_add_path({ zipId, entryName: "v", filePath: source });
  await Bun.file(source).delete();
  await expect(cmd.zip_finalize({ zipId })).rejects.toThrow();
  expect(existsSync(outputPath) && readFileSync(outputPath, "utf8")).toBe("old backup");
  expect(readdirSync(cache)).toEqual([]);
});
