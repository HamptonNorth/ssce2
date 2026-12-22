// Bulk Export / Backup: finding files by month and building ZIP archives.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { byName, decodeBase64, isSsce, listFiles } from "./files.js";

/** First valid YYYY-MM-DD in a filename, or null. */
export function dateFromFilename(name) {
  // The lookahead lets matches overlap, so "12025-01-02" still finds 2025-01-02
  for (const [, date, month, day] of name.matchAll(/(?=(\d{4}-(\d\d)-(\d\d)))/g)) {
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return date;
  }
  return null;
}

async function listSsce(directory) {
  if (!existsSync(directory)) return [];
  return (await listFiles(directory))
    .filter((f) => !f.is_dir && isSsce(f.name))
    .sort(byName)
    .map(({ name, path, size }) => ({ name, path, date: dateFromFilename(name), size }));
}

export function bulkExportCommands(cacheDir) {
  // Entries wait on disk rather than in memory: a backup can hold hundreds of images
  if (existsSync(cacheDir)) {
    for (const name of readdirSync(cacheDir)) {
      if (name.startsWith("zip-")) rmSync(join(cacheDir, name), { recursive: true, force: true }); // Left by a crash
    }
  }

  const archives = new Map();
  const get = (id) => {
    const archive = archives.get(id);
    if (!archive) throw new Error(`ZIP archive not found: ${id}`);
    return archive;
  };
  const add = (archive, name, file) => {
    if (archive.entries.has(name)) throw new Error(`Already in the ZIP: ${name}`);
    archive.entries.set(name, file);
  };

  return {
    list_ssce_files: ({ directory }) => listSsce(directory),

    async get_monthly_summary({ directory }) {
      const counts = {};
      for (const { date } of await listSsce(directory)) {
        if (date) counts[date.slice(0, 7)] = (counts[date.slice(0, 7)] || 0) + 1;
      }
      return Object.entries(counts)
        .map(([month, count]) => ({ month, count }))
        .sort((a, b) => b.month.localeCompare(a.month));
    },

    async zip_create({ outputPath }) {
      await mkdir(dirname(outputPath), { recursive: true });
      mkdirSync(cacheDir, { recursive: true });
      const id = crypto.randomUUID();
      archives.set(id, { outputPath, temp: mkdtempSync(join(cacheDir, "zip-")), entries: new Map(), files: 0 });
      return id;
    },

    async zip_add_file({ zipId, entryName, base64Data }) {
      const archive = get(zipId);
      const path = join(archive.temp, String(archive.files++));
      add(archive, entryName, path);
      try {
        await writeFile(path, decodeBase64(base64Data));
      } catch (err) {
        archive.entries.delete(entryName);
        throw err;
      }
    },

    async zip_add_path({ zipId, entryName, filePath }) {
      const info = await stat(filePath).catch(() => null);
      if (!info?.isFile()) throw new Error(`Failed to read file: ${filePath}`);
      add(get(zipId), entryName, filePath);
    },

    /** Writes the archive. An existing file is only replaced once the new one is complete. */
    async zip_finalize({ zipId }) {
      const { outputPath, temp, entries } = get(zipId);
      archives.delete(zipId);
      try {
        const files = Object.fromEntries([...entries].map(([name, path]) => [name, Bun.file(path)]));
        await Bun.Archive.write(outputPath, files, { format: "zip" });
      } finally {
        rmSync(temp, { recursive: true, force: true });
      }
    },
  };
}
