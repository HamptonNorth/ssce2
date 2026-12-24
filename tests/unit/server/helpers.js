import { afterAll, beforeAll } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const WEB_DIR = join(import.meta.dir, "../../../src");
export const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

/** A temporary folder for one test file, with all of SSCE2's own folders moved inside it. */
export function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), "ssce2-unit-"));
  const changed = { XDG_CONFIG_HOME: join(dir, "config"), XDG_CACHE_HOME: join(dir, "cache"), XDG_RUNTIME_DIR: join(dir, "run"), XDG_DATA_HOME: join(dir, "data"), XDG_DATA_DIRS: join(dir, "shared"), APPDATA: join(dir, "config"), LOCALAPPDATA: join(dir, "cache") };
  if (process.platform === "darwin") changed.HOME = join(dir, "home"); // Settings are always in the home folder there
  const saved = {};
  beforeAll(() => {
    for (const key in changed) {
      saved[key] = process.env[key];
      process.env[key] = changed[key];
    }
  });
  afterAll(() => {
    for (const key in saved) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}
