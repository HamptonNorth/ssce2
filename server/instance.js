// Single instance: a second launch passes its file to the copy already running.
// The two share a secret, in a file only this user can read (on Windows, because of the folder it is in).
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runtimeDir } from "./paths.js";

const secretFile = (port) => join(runtimeDir(), `ssce2-${port}.secret`);

/** Save the secret that later launches must present */
export function announce(port, secret) {
  mkdirSync(runtimeDir(), { recursive: true, mode: 0o700 });
  rmSync(secretFile(port), { force: true }); // An existing file would keep its old permissions
  writeFileSync(secretFile(port), secret, { mode: 0o600, flag: "wx" });
}

export const retire = (port) => rmSync(secretFile(port), { force: true });

/**
 * Pass a file to the running copy and bring its window to the front
 * @param {string|null} path - null only brings the window to the front
 * @param {boolean} add - Add the file to the open image, instead of replacing that
 * @param {number} wait - How long to keep trying, because the other copy may still be starting
 * @returns {Promise<boolean>} False if no copy answered
 */
export async function handOver(port, path, add = false, wait = 3000) {
  if (process.platform === "win32") {
    // Only the program the user just started may bring a window to the front. Pass that on.
    try {
      const { dlopen } = await import("bun:ffi");
      const { symbols } = dlopen("user32.dll", { AllowSetForegroundWindow: { args: ["u32"], returns: "i32" } });
      symbols.AllowSetForegroundWindow(0xffffffff); // To any program
    } catch (err) {
      console.error("The window may stay behind others:", err.message);
    }
  }
  for (const end = Date.now() + wait; Date.now() < end; await Bun.sleep(100)) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/instance/open`, {
        method: "POST",
        headers: { authorization: `Bearer ${readFileSync(secretFile(port), "utf8")}` },
        body: JSON.stringify({ path, add }),
        signal: AbortSignal.timeout(2000),
      });
      if (response.ok) return true;
    } catch {}
  }
  return false;
}
