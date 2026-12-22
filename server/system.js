// System details for the About dialog, and opening files in other apps.
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { arch, platform, release } from "node:os";
import pkg from "../package.json";
import { configDir } from "./paths.js";

const OPENERS = { linux: "xdg-open", darwin: "open", win32: "explorer.exe" };
const NAMES = { win32: "windows", darwin: "macos" };

export const systemCommands = {
  /** Screen size and browser version come from the page itself. */
  async get_system_info() {
    const osRelease = platform() === "linux" ? await readFile("/etc/os-release", "utf8").catch(() => "") : "";
    return {
      platform: NAMES[platform()] || platform(),
      arch: arch(),
      appVersion: pkg.version,
      osVersion: osRelease.match(/^PRETTY_NAME="?(.+?)"?$/m)?.[1] || NAMES[platform()] || platform(),
      kernelVersion: release(),
      configPath: configDir(),
    };
  },

  open_in_default_app({ path }) {
    if (!existsSync(path)) throw new Error(`File does not exist: ${path}`);
    Bun.spawn([OPENERS[platform()] || "xdg-open", path], { stdin: "ignore", stdout: "ignore", stderr: "ignore" }).unref();
  },
};
