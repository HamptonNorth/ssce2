// Crash recovery files, normally in ~/.ssce-temp
import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { isSsce, listFiles, writeInto } from "./files.js";

export const autosaveCommands = {
  async save_autosave({ data, filename, directory }) {
    const path = join(directory, filename);
    await writeInto(path, data);
    return path;
  },

  delete_autosave: ({ path }) => rm(path, { force: true }),

  /** Newest first. mtime is in milliseconds, ready for new Date(). */
  async list_autosave_files({ directory }) {
    if (!existsSync(directory)) return [];
    return (await listFiles(directory))
      .filter((f) => !f.is_dir && isSsce(f.name))
      .sort((a, b) => b.mtime - a.mtime)
      .map(({ name, path, mtime }) => ({ name, path, mtime: Math.floor(mtime) }));
  },
};
