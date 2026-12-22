// Reading and writing images, .ssce files and folders.
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { homedir, platform } from "node:os";
import { dirname, extname, join } from "node:path";

const IMAGE_TYPES = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".bmp": "image/bmp",
};

/** Turn Node's "ENOENT: no such file..." into a message for the user. */
async function readExisting(path, encoding) {
  try {
    return await readFile(path, encoding);
  } catch (err) {
    if (err.code === "ENOENT") throw new Error(`File does not exist: ${path}`);
    throw err;
  }
}

/** Write a file, creating its folder if needed. */
export async function writeInto(path, data) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
}

/** Decode base64, with or without a "data:...;base64," prefix. Throws on bad input. */
export function decodeBase64(data) {
  let bytes;
  try {
    bytes = Uint8Array.fromBase64(data.slice(data.indexOf(",") + 1));
  } catch {
    throw new Error("The image data is not valid base64");
  }
  if (bytes.length === 0) throw new Error("The image data is empty"); // Never replace a file with nothing
  return bytes;
}

/** Files in a folder, with their details. Files that vanish or can't be read are left out. */
export async function listFiles(directory) {
  const entries = await Promise.all(
    (await readdir(directory)).map(async (name) => {
      const path = join(directory, name);
      const info = await stat(path).catch(() => null);
      return info && { name, path, is_dir: info.isDirectory(), size: info.size, mtime: info.mtimeMs };
    }),
  );
  return entries.filter(Boolean);
}

export const isSsce = (name) => name.toLowerCase().endsWith(".ssce");
export const byName = (a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase());

async function readMetadata(path) {
  if (!existsSync(path)) return { thumbnail: null, snapshot_count: 0 };
  const { thumbnail, snapshots } = JSON.parse(await readFile(path, "utf8"));
  return {
    thumbnail: typeof thumbnail === "string" ? thumbnail : null,
    snapshot_count: Array.isArray(snapshots) ? snapshots.length : 0,
  };
}

const saveImage = async ({ path, data }) => writeInto(path, decodeBase64(data));

export const fileCommands = {
  async browse_directory({ dir, filter }) {
    if (!existsSync(dir)) throw new Error(`Directory does not exist: ${dir}`);
    const wanted = (name) => {
      if (filter === "ssce") return isSsce(name);
      if (filter === "images") return extname(name).toLowerCase() in IMAGE_TYPES;
      return true;
    };
    return (await listFiles(dir))
      .filter((f) => !f.name.startsWith(".") && (f.is_dir || wanted(f.name)))
      .sort((a, b) => b.is_dir - a.is_dir || byName(a, b))
      .map(({ name, is_dir, size }) => ({ name, is_dir, size: is_dir ? 0 : size }));
  },

  async load_image({ path }) {
    const type = IMAGE_TYPES[extname(path).toLowerCase()] || "application/octet-stream";
    return `data:${type};base64,${(await readExisting(path)).toString("base64")}`;
  },
  save_image: saveImage,
  save_exported_image: saveImage,

  load_ssce: ({ path }) => readExisting(path, "utf8"),
  save_ssce: ({ path, data }) => writeInto(path, data),
  save_text_file: ({ path, content }) => writeInto(path, content),

  get_ssce_metadata: ({ path }) => readMetadata(path),
  get_ssce_thumbnail: async ({ path }) => (await readMetadata(path)).thumbnail,

  file_exists: ({ path }) => existsSync(path),
  get_home_dir: () => homedir(),

  async get_downloads_dir() {
    if (platform() === "linux") {
      // The folder may be renamed or translated, e.g. XDG_DOWNLOAD_DIR="$HOME/Téléchargements"
      const file = join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "user-dirs.dirs");
      const dirs = await readFile(file, "utf8").catch(() => "");
      const match = dirs.match(/^XDG_DOWNLOAD_DIR="(.+)"$/m);
      if (match) return match[1].replace(/^\$HOME/, () => homedir());
    }
    return join(homedir(), "Downloads");
  },
};
