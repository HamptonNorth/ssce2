// Settings: the bundled defaults.json, with anything in the user's own defaults.json instead.
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import pkg from "../package.json";
import { writeInto } from "./files.js";
import { configDir, expandHome } from "./paths.js";

/** The standard lists before they were longer. Saving any setting used to save these too. */
const OLD_LISTS = {
  symbols: ["⛔", "🚫", "🔑", "🔒", "🔓", "❌", "✔", "🟢", "⚫", "🇦🇽", "🇬🇧", "🙂", "🚹", "🚺", "🚻"],
  steps: ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨"],
  palette: { colours: ["#FFFFFF", "#000000", "#FF0000", "#00FF00", "#0000FF", "#FFFF00"] },
};

const userConfigPath = () => join(configDir(), "defaults.json");

async function readJson(path) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (err) {
    throw new Error(`Failed to read ${path}: ${err.message}`);
  }
}

export const readUserConfig = async () => (existsSync(userConfigPath()) ? readJson(userConfigPath()) : {});

export function configCommands(webDir) {
  return {
    /** Returns JSON text with "~" expanded in the paths section. */
    async get_defaults_config() {
      const user = await readUserConfig();
      for (const [name, old] of Object.entries(OLD_LISTS)) {
        if (JSON.stringify(user[name]) === JSON.stringify(old)) delete user[name];
      }
      const config = { ...(await readJson(join(webDir, "config/defaults.json"))), ...user };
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

    /** Change one setting in the user's file, or go back to the bundled one if the value is null. */
    async save_setting({ name, value }) {
      const user = await readUserConfig();
      if (value === null) delete user[name];
      else user[name] = value;
      await writeInto(userConfigPath(), JSON.stringify(user, null, 2));
    },

    get_user_config_path: () => userConfigPath(),

    async get_env_config() {
      const show = process.env.SHOW_BUILD_TIMESTAMP?.toLowerCase() !== "false";
      const time = show ? await readFile(join(webDir, "config/build-time.txt"), "utf8").catch(() => "") : "";
      return { version: pkg.version, build_timestamp: time.trim() || null };
    },
  };
}
