// Native dialogs, shown by kdialog (KDE) or zenity (GNOME and others).
// Windows and macOS come with their packages in phase 5.
import { existsSync, mkdirSync, rmdirSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, extname, join } from "node:path";

let open = null; // The dialog on screen

async function show(tool, args) {
  open = Bun.spawn([tool, ...args], { env: process.env, stdin: "ignore", stdout: "pipe", stderr: "ignore" });
  const output = await new Response(open.stdout).text();
  const accepted = (await open.exited) === 0;
  return { accepted, output: output.replace(/\n$/, "") };
}

/** Close the dialog on screen, if any. For when SSCE2 quits. */
export const closeDialog = () => open?.kill();

const anyCase = (ext) => ext.replace(/[a-z]/gi, (c) => `[${c.toLowerCase()}${c.toUpperCase()}]`);
const patterns = ({ extensions }, format = (ext) => ext) => extensions.map((e) => (e === "*" ? "*" : `*.${format(e)}`)).join(" ");

const TOOLS = {
  kdialog: {
    open: (title, start, filters) => ["--title", title, "--getopenfilename", start, kdeFilter(filters)],
    save: (title, start, filters) => ["--title", title, "--getsavefilename", start, kdeFilter(filters)],
    folder: (title, start) => ["--title", title, "--getexistingdirectory", start],
    ask: (title, text) => ["--title", title, "--warningyesno", text],
    error: (text) => ["--title", "SSCE2", "--error", text],
  },
  zenity: {
    open: (title, start, filters) => ["--file-selection", `--title=${title}`, `--filename=${asFolder(start)}`, ...gtkFilters(filters)],
    save: (title, start, filters) => ["--file-selection", "--save", "--confirm-overwrite", `--title=${title}`, `--filename=${asFolder(start)}`, ...gtkFilters(filters)],
    folder: (title, start) => ["--file-selection", "--directory", `--title=${title}`, `--filename=${asFolder(start)}`],
    ask: (title, text) => ["--question", "--no-markup", `--title=${title}`, `--text=${text}`],
    error: (text) => ["--error", "--no-markup", "--title=SSCE2", `--text=${text}`],
  },
};
const kdeFilter = (filters = []) => filters.map((f) => `${f.name} (${patterns(f)})`).join("\n");
const gtkFilters = (filters = []) => filters.map((f) => `--file-filter=${f.name} | ${patterns(f, anyCase)}`); // Zenity's patterns are case-sensitive
/** Zenity opens a folder only if its path ends with a slash */
const asFolder = (path) => (existsSync(path) && !extname(path) ? `${path}/` : path);

function findTool() {
  const names = /KDE/.test(process.env.XDG_CURRENT_DESKTOP) ? ["kdialog", "zenity"] : ["zenity", "kdialog"];
  const tool = names.find((name) => Bun.which(name, { PATH: process.env.PATH }));
  if (!tool) throw new Error("Install kdialog or zenity to choose files.");
  return tool;
}

/** The nearest folder that exists, because the one in settings may not yet */
function existingFolder(path) {
  while (!existsSync(path) && dirname(path) !== path) path = dirname(path);
  return path;
}

async function choose(kind, title, start, filters) {
  const tool = findTool();
  const { accepted, output } = await show(tool, TOOLS[tool][kind](title, start, filters));
  return accepted && output ? output : null;
}

/**
 * Make sure a folder exists, so that a dialog can start in it.
 * Returns the folder to use, and a function to undo this if nothing was saved there.
 */
function prepareFolder(folder) {
  let made;
  try {
    made = mkdirSync(folder, { recursive: true }); // The first folder that had to be made, if any
  } catch {
    return [existingFolder(folder), () => {}];
  }
  const undo = () => {
    try {
      for (let path = folder; made && path.startsWith(made); path = dirname(path)) rmdirSync(path);
    } catch {} // Something else is using it
  };
  return [folder, undo];
}

/** Each resolves to a path, or null if the user cancels. */
export const dialogCommands = {
  dialog_open: ({ title, defaultPath, filters }) => choose("open", title, existingFolder(defaultPath || homedir()), filters),

  dialog_folder: ({ title, defaultPath }) => choose("folder", title, existingFolder(defaultPath || homedir())),

  async dialog_save({ title, defaultPath, filters }) {
    const suggested = defaultPath || homedir();
    const [folder, undo] = prepareFolder(dirname(suggested));
    const path = await choose("save", title, join(folder, basename(suggested)), filters);
    if (!path) undo();

    // Add the extension if it was left off. "Notes v1.2" has none, whatever extname says.
    const extension = filters?.[0]?.extensions[0];
    if (!path || !extension || extension === "*" || /^\.[a-z][a-z0-9]*$/i.test(extname(path))) return path;
    const full = `${path}.${extension}`;
    if (!existsSync(full)) return full;
    // The dialog only checked the name without the extension
    const tool = findTool();
    const { accepted } = await show(tool, TOOLS[tool].ask(title, `${basename(full)} already exists. Replace it?`));
    return accepted ? full : null;
  },
};

/** Show an error when there is no window or terminal to show it in */
export async function showError(text) {
  const tool = findTool();
  await show(tool, TOOLS[tool].error(text));
}
