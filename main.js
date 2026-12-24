// SSCE2 entry point. Usage: ssce2 [--no-window] [file | --capture=area|window|menu] [--add]
//   --no-window   Print a link to open in a browser instead of opening the app window
//   --capture     Select part of the screen, and open that. The .desktop file uses this.
//                 "menu" asks which kind of capture first.
//   --add         Combine it with the image that is open, instead of replacing that
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { captureFromDesktop } from "./server/capture.js";
import { createCommands } from "./server/commands.js";
import { closeDialog, showError } from "./server/dialogs.js";
import { startServer } from "./server/http.js";
import { announce, handOver, retire } from "./server/instance.js";
import { expandHome } from "./server/paths.js";
import { closeWindow, openWindow, raiseWindow } from "./server/window.js";

// Fixed, because saved preferences (localStorage) belong to the port. The override is for testing.
const PORT = Number(process.env.SSCE2_PORT) || 47616;
const webDir = join(import.meta.dir, "src");
const isMac = process.platform === "darwin";
const noWindow = process.argv.includes("--no-window");

/** Report an error, in a dialog if SSCE2 was not started from a terminal */
async function report(message) {
  console.error(message);
  if (!noWindow && !process.stderr.isTTY) await showError(message).catch(() => {});
}

const arg = process.argv.slice(2).find((a) => !a.startsWith("-"));
let file = arg ? resolve(expandHome(arg)) : null;
if (file && !existsSync(file)) {
  await report(`File not found: ${file}`);
  process.exit(1);
}

let add = process.argv.includes("--add");
const captureKind = process.argv.find((a) => a.startsWith("--capture="))?.split("=")[1];
if (captureKind !== undefined) {
  try {
    const captured = await captureFromDesktop(captureKind, add);
    if (!captured) process.exit(0); // Cancelled
    ({ file, add } = captured);
  } catch (err) {
    await report(err.message);
    process.exit(1);
  }
}

// Take the port first: it proves no other copy is running before we touch the library or cache
const commands = {};
let server;
try {
  server = startServer({ port: PORT, webDir, commands, onPage, onOpen });
} catch (err) {
  if (await handOver(PORT, file, add)) process.exit(0);
  await report(`SSCE2 could not start, because another program is using port ${PORT}. (${err.message})`);
  process.exit(1);
}
const backend = createCommands(webDir, file);
Object.assign(commands, backend.commands);
announce(PORT, server.instanceSecret);

let browser = null;
const browsers = []; // Every one opened, in case an earlier one is still running at the end
let pageSeen = false; // Whether the page has loaded in the current window

/** The page has connected. Send it any file that arrived while it was loading. */
function onPage() {
  pageSeen = true;
  const waiting = commands.get_cli_file_arg();
  if (waiting) server.send("open-file", waiting);
}

/** SSCE2 was launched again */
function onOpen(path, add) {
  if (server.hasPage()) {
    server.send(!path ? "focus" : add ? "add-file" : "open-file", path);
    raiseWindow(browser).catch((err) => console.error("Could not raise the window:", err.message));
    return;
  }
  if (path) backend.queueFile(path);
  const loading = browser?.exitCode === null && !pageSeen;
  if (!noWindow && !loading) showWindow();
}

async function showWindow() {
  pageSeen = false;
  let current;
  try {
    current = browser = openWindow(server.newLaunchUrl());
    browsers.push(current);
  } catch (err) {
    await report(err.message);
    return quit(1);
  }
  // On macOS a browser keeps running after its last window closes, so watch the page as well
  await (isMac ? Promise.race([current.exited, pageGone()]) : current.exited);

  // The browser has its own profile, so it normally lives exactly as long as the window. But if
  // an earlier browser process still had the profile open, that one has taken over the window.
  // On macOS, allow longer than the page takes to reconnect.
  for (let last = Date.now(); Date.now() - last < (pageSeen && !isMac ? 2000 : 5000); await Bun.sleep(200)) {
    if (server.hasPage()) last = Date.now();
  }
  if (current !== browser) return; // Launched again meanwhile
  if (!pageSeen) await report("The browser closed before SSCE2 could open.");
  quit(pageSeen ? 0 : 1);
}

/** Wait until the page has loaded and then disconnected */
async function pageGone() {
  while (!pageSeen || server.hasPage()) await Bun.sleep(500);
}

function quit(code = 0) {
  for (const b of browsers) if (b.exitCode === null && b.signalCode === null) closeWindow(b);
  closeDialog();
  retire(PORT);
  server.stop();
  backend.close();
  process.exit(code);
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => quit());
}

if (noWindow) console.log(`SSCE2 is running. Open (works once): ${server.newLaunchUrl()}`);
else showWindow();
