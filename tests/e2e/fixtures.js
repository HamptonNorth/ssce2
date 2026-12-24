import { test as base, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = join(__dirname, "../.."); // Not import.meta, which Playwright cannot load under Node
// Set E2E_APP=dist/ssce2 to test the compiled app instead of the source
const APP = process.env.E2E_APP ? [resolve(process.env.E2E_APP)] : [join(ROOT, "node_modules/.bin/bun"), join(ROOT, "main.js")];

export { expect };

export const test = base.extend({
  /** A temporary home folder with one image in it */
  home: async ({}, use) => {
    const home = mkdtempSync(join(tmpdir(), "ssce2-e2e-"));
    mkdirSync(join(home, ".ssce-temp"));
    copyFileSync(join(ROOT, "icons/128x128.png"), join(home, "pic.png"));
    await use(home);
    rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); // Windows can take a moment to let go of files
  },

  /**
   * launch(...args) starts SSCE2 and opens it. Fails the test on any page error,
   * and on any request that would leave this computer.
   */
  launch: async ({ page, home }, use, info) => {
    const servers = [];
    const problems = [];
    page.on("pageerror", (e) => problems.push(`Page error: ${e.message}`));
    page.on("console", (m) => m.type() === "error" && problems.push(`Console: ${m.text()}`));
    await page.route(
      (url) => /^http/.test(url.protocol) && url.hostname !== "127.0.0.1",
      (route) => {
        problems.push(`Internet request: ${route.request().url()}`);
        return route.abort();
      },
    );

    await use(async (...args) => {
      const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: join(home, "AppData/Roaming"), LOCALAPPDATA: join(home, "AppData/Local"), SSCE2_PORT: String(48100 + info.parallelIndex) };
      delete env.XDG_CONFIG_HOME;
      delete env.XDG_CACHE_HOME;
      const server = spawn(APP[0], [...APP.slice(1), "--no-window", ...args], { env });
      servers.push(server);
      const link = await new Promise((resolve, reject) => {
        let output = "";
        const read = (data) => {
          output += data;
          const match = output.match(/http:\S+token=\S+/);
          if (match) resolve(match[0]);
        };
        server.stdout.on("data", read);
        server.stderr.on("data", read);
        server.on("exit", () => reject(new Error(`SSCE2 stopped: ${output}`)));
      });
      const ready = page.waitForEvent("console", (m) => m.text().includes("Initialization complete"));
      await page.goto(link);
      await ready;
    });

    // Stopping the server can cause errors of its own, if the page is still using it. So collect
    // the errors first, after a round trip to the page, which brings in any still on their way.
    if (!page.isClosed()) await page.evaluate(() => {});
    const found = [...problems];
    for (const server of servers) {
      if (server.exitCode !== null) continue;
      server.kill();
      await new Promise((resolve) => server.on("exit", resolve));
    }
    expect(found).toEqual([]);
  },

  /** Stands in for the native dialogs: choose(path) sets what the next one returns. */
  choose: async ({ page }, use) => {
    let answer = null;
    const asked = [];
    await page.route("**/command/dialog_*", (route) => {
      asked.push(route.request().postDataJSON());
      return route.fulfill({ json: { value: answer } });
    });
    await use((path) => {
      answer = path;
      return asked;
    });
  },
});
