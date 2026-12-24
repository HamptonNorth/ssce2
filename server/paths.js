// Where SSCE2 keeps its own files. Functions, so tests can change the environment.
import { homedir, platform } from "node:os";
import { join } from "node:path";

export function configDir() {
  if (platform() === "win32") return join(process.env.APPDATA || join(homedir(), "AppData/Roaming"), "ssce2");
  if (platform() === "darwin") return join(process.env.HOME || homedir(), "Library/Application Support/ssce2");
  return join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "ssce2");
}

export function cacheDir() {
  if (platform() === "win32") return join(process.env.LOCALAPPDATA || join(homedir(), "AppData/Local"), "ssce2");
  if (platform() === "darwin") return join(process.env.HOME || homedir(), "Library/Caches/ssce2");
  return join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "ssce2");
}

/** Holds the browser profile */
export function dataDir() {
  if (platform() !== "linux") return configDir();
  return join(process.env.XDG_DATA_HOME || join(homedir(), ".local/share"), "ssce2");
}

/** For files that only matter while SSCE2 runs, readable only by this user */
export const runtimeDir = () => process.env.XDG_RUNTIME_DIR || cacheDir();

export function expandHome(path) {
  return /^~(?=$|[/\\])/.test(path) ? join(homedir(), path.slice(1)) : path;
}
