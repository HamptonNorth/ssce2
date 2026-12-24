// Native dialogs. On Linux, shown by kdialog (KDE) or zenity (GNOME and others).
// On Windows and macOS, by scripts for the PowerShell and osascript that come with the system.
import { existsSync, mkdirSync, rmdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";

let open = null; // The dialog on screen

const CANCELLED = 3; // Exit code of our own scripts. Any other means they went wrong.

async function show(tool, { args, request }) {
  const dialog = (open = Bun.spawn([tool, ...args], {
    env: request ? { ...process.env, SSCE2_DIALOG: JSON.stringify(request) } : process.env,
    stdin: "ignore",
    stdout: "pipe",
    stderr: request ? "pipe" : "ignore",
    windowsHide: true, // Hides PowerShell's console, not the dialog
  }));
  const [output, problem] = await Promise.all([new Response(dialog.stdout).text(), request ? new Response(dialog.stderr).text() : ""]);
  const code = await dialog.exited;
  if (request && code !== 0 && code !== CANCELLED) throw new Error(problem.trim() || `${tool} failed (${code})`);
  return { accepted: code === 0, output: output.replace(/\r?\n$/, "") };
}

/** Close the dialog on screen, if any. For when SSCE2 quits. */
export const closeDialog = () => open?.kill();

const anyCase = (ext) => ext.replace(/[a-z]/gi, (c) => `[${c.toLowerCase()}${c.toUpperCase()}]`);
const patterns = ({ extensions }, format = (ext) => ext) => extensions.map((e) => (e === "*" ? "*" : `*.${format(e)}`)).join(" ");

// What to run for each kind of dialog
const TOOLS = {
  kdialog: {
    open: (title, start, filters) => ({ args: ["--title", title, "--getopenfilename", start, kdeFilter(filters)] }),
    save: (title, start, filters) => ({ args: ["--title", title, "--getsavefilename", start, kdeFilter(filters)] }),
    folder: (title, start) => ({ args: ["--title", title, "--getexistingdirectory", start] }),
    ask: (title, text) => ({ args: ["--title", title, "--warningyesno", text] }),
    error: (text) => ({ args: ["--title", "SSCE2", "--error", text] }),
    menu: (text, items) => ({ args: ["--title", "SSCE2", "--default", items[0], "--menu", text, ...items.flatMap((item) => [item, item])] }),
  },
  zenity: {
    open: (title, start, filters) => ({ args: ["--file-selection", `--title=${title}`, `--filename=${asFolder(start)}`, ...gtkFilters(filters)] }),
    save: (title, start, filters) => ({ args: ["--file-selection", "--save", "--confirm-overwrite", `--title=${title}`, `--filename=${asFolder(start)}`, ...gtkFilters(filters)] }),
    folder: (title, start) => ({ args: ["--file-selection", "--directory", `--title=${title}`, `--filename=${asFolder(start)}`] }),
    ask: (title, text) => ({ args: ["--question", "--no-markup", `--title=${title}`, `--text=${text}`] }),
    error: (text) => ({ args: ["--error", "--no-markup", "--title=SSCE2", `--text=${text}`] }),
    menu: (text, items) => ({ args: ["--list", "--title=SSCE2", `--text=${text}`, "--column=", "--hide-header", "--height=320", ...items] }),
  },
  // No double quotes in this script, because it is passed as an argument
  powershell: scripted(["-NoProfile", "-NonInteractive", "-Command", `
    $ErrorActionPreference = 'Stop'
    [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
    Add-Type -AssemblyName System.Windows.Forms
    [System.Windows.Forms.Application]::EnableVisualStyles()
    $ask = $env:SSCE2_DIALOG | ConvertFrom-Json

    # An invisible window that stays on top, so that the dialog opens in front of the browser
    $owner = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false; Opacity = 0; StartPosition = 'CenterScreen' }
    $owner.Show()
    $owner.Activate()

    if ($ask.kind -eq 'ask') {
      if ([System.Windows.Forms.MessageBox]::Show($owner, $ask.text, $ask.title, 'YesNo', 'Warning', 'Button2') -ne 'Yes') { exit ${CANCELLED} }
      exit 0
    }
    if ($ask.kind -eq 'error') {
      [void][System.Windows.Forms.MessageBox]::Show($owner, $ask.text, $ask.title, 'OK', 'Error')
      exit 0
    }
    if ($ask.kind -eq 'folder') {
      $dialog = New-Object System.Windows.Forms.FolderBrowserDialog -Property @{ Description = $ask.title; SelectedPath = $ask.folder }
    } else {
      if ($ask.kind -eq 'open') { $dialog = New-Object System.Windows.Forms.OpenFileDialog } else { $dialog = New-Object System.Windows.Forms.SaveFileDialog }
      $dialog.Title = $ask.title
      $dialog.InitialDirectory = $ask.folder
      $dialog.FileName = $ask.name
      $dialog.Filter = $ask.filter
    }
    if ($dialog.ShowDialog($owner) -ne 'OK') { exit ${CANCELLED} }
    if ($ask.kind -eq 'folder') { $path = $dialog.SelectedPath } else { $path = $dialog.FileName }
    [Console]::Out.Write($path)
    exit 0
  `]),
  osascript: scripted(["-l", "JavaScript", "-e", `
    ObjC.import("Foundation");
    ObjC.import("stdlib");
    const app = Application.currentApplication();
    app.includeStandardAdditions = true;
    const ask = JSON.parse($.NSProcessInfo.processInfo.environment.objectForKey("SSCE2_DIALOG").js);

    function show() {
      app.activate();
      const start = { withPrompt: ask.title, defaultLocation: ask.folder && Path(ask.folder) };
      switch (ask.kind) {
        case "open": return app.chooseFile(ask.extensions.length ? { ...start, ofType: ask.extensions } : start);
        case "save": return app.chooseFileName({ ...start, defaultName: ask.name });
        case "folder": return app.chooseFolder(start);
        case "ask": app.displayDialog(ask.text, { withTitle: ask.title, buttons: ["Cancel", "Replace"], defaultButton: "Cancel", cancelButton: "Cancel", withIcon: "caution" }); break;
        case "error": app.displayDialog(ask.text, { withTitle: ask.title, buttons: ["OK"], defaultButton: "OK", withIcon: "stop" });
      }
      return "";
    }

    function run() {
      try {
        return show().toString();
      } catch (err) {
        if (err.errorNumber === -128) $.exit(${CANCELLED}); // Cancel
        throw err;
      }
    }
  `]),
};

/** Dialogs shown by a script, which reads what to show from an environment variable */
function scripted(args) {
  const file = (kind) => (title, start, filters = []) => {
    const isFolder = kind === "folder" || (existsSync(start) && statSync(start).isDirectory());
    const extensions = filters.flatMap((f) => f.extensions);
    return {
      args,
      request: {
        kind,
        title,
        folder: resolve(isFolder ? start : dirname(start)), // Windows needs backslashes here
        name: isFolder ? "" : basename(start),
        filter: filters.map((f) => `${f.name}|${f.extensions.map((e) => (e === "*" ? "*.*" : `*.${e}`)).join(";")}`).join("|"),
        extensions: extensions.includes("*") ? [] : extensions,
      },
    };
  };
  return {
    open: file("open"),
    save: file("save"),
    folder: file("folder"),
    ask: (title, text) => ({ args, request: { kind: "ask", title, text } }),
    error: (text) => ({ args, request: { kind: "error", title: "SSCE2", text } }),
  };
}

const kdeFilter = (filters = []) => filters.map((f) => `${f.name} (${patterns(f)})`).join("\n");
const gtkFilters = (filters = []) => filters.map((f) => `--file-filter=${f.name} | ${patterns(f, anyCase)}`); // Zenity's patterns are case-sensitive
/** Zenity opens a folder only if its path ends with a slash */
const asFolder = (path) => (existsSync(path) && !extname(path) ? `${path}/` : path);

function findTool() {
  if (process.platform === "win32") return "powershell";
  if (process.platform === "darwin") return "osascript";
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

/**
 * Let the user pick from a list. Linux only.
 * @returns {Promise<string|null>} The item, or null if cancelled
 */
export async function showMenu(text, items) {
  const tool = findTool();
  const { accepted, output } = await show(tool, TOOLS[tool].menu(text, items));
  return accepted && items.includes(output) ? output : null;
}

/** Show an error when there is no window or terminal to show it in */
export async function showError(text) {
  const tool = findTool();
  await show(tool, TOOLS[tool].error(text));
}
