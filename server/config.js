// Settings: the user's defaults.json if there is one, otherwise the bundled one.
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import pkg from "../package.json";
import { writeInto } from "./files.js";
import { configDir, expandHome } from "./paths.js";

const userConfigPath = () => join(configDir(), "defaults.json");

export function configCommands(webDir) {
  return {
    /** Returns JSON text with "~" expanded in the paths section. */
    async get_defaults_config() {
      const userPath = userConfigPath();
      const path = existsSync(userPath) ? userPath : join(webDir, "config/defaults.json");
      let config;
      try {
        config = JSON.parse(await readFile(path, "utf8"));
      } catch (err) {
        throw new Error(`Failed to read ${path}: ${err.message}`);
      }
      for (const [key, value] of Object.entries(config.paths || {})) {
        if (typeof value === "string") config.paths[key] = expandHome(value);
      }
      return JSON.stringify(config);
    },

    async save_defaults_config({ data }) {
      try {
        JSON.parse(data);
      } catch (err) {
        throw new Error(`Invalid JSON: ${err.message}`);
      }
      await writeInto(userConfigPath(), data);
      return userConfigPath();
    },

    get_user_config_path: () => userConfigPath(),

    async get_env_config() {
      const show = process.env.SHOW_BUILD_TIMESTAMP?.toLowerCase() !== "false";
      const time = show ? await readFile(join(webDir, "config/build-time.txt"), "utf8").catch(() => "") : "";
      return { version: pkg.version, build_timestamp: time.trim() || null };
    },
  };
}
