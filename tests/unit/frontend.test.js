// Checks on the frontend as a whole
import { expect, test } from "bun:test";
import { join } from "node:path";
import { buildCss } from "../../scripts/vendor.js";
import { createCommands } from "../../server/commands.js";
import { sandbox, WEB_DIR } from "./server/helpers.js";

sandbox();
const sources = [...new Bun.Glob("**/*.{js,html}").scanSync(WEB_DIR)].filter((f) => !f.startsWith("vendor"));
const read = (file) => Bun.file(join(WEB_DIR, file)).text();

test("tailwind.css is up to date (if not: bun run css)", async () => {
  expect((await read("vendor/tailwind.css")) === (await buildCss())).toBe(true);
});

test("nothing is loaded from the internet", async () => {
  for (const file of sources) {
    expect((await read(file)).match(/(?:src|href)="https?:|from "https?:|import\("https?:|url\(["']?https?:/g), file).toBeNull();
  }
});

test("every command the frontend runs exists", async () => {
  const backend = createCommands(WEB_DIR);
  const used = new Set();
  for (const file of sources) {
    for (const [, name] of (await read(file)).matchAll(/\b(?:run|showDialog)\("(\w+)"/g)) used.add(name);
  }
  backend.close();
  expect(used.size).toBeGreaterThan(25);
  expect([...used].filter((name) => !(name in backend.commands))).toEqual([]);
});

test("every import points to a file that exists, and names something it exports", async () => {
  const wrong = [];
  for (const file of sources.filter((f) => f.endsWith(".js"))) {
    const text = await read(file);
    for (const [, path] of text.matchAll(/(?:from\s+|import\()"(\.[^"]+)"/g)) {
      if (!(await Bun.file(join(WEB_DIR, file, "..", path)).exists())) wrong.push(`${file}: ${path}`);
    }
    // const { name } = await import("./file.js")
    for (const [, names, path] of text.matchAll(/\{([^{}]+)\}\s*=\s*await import\("(\.[^"]+)"\)/g)) {
      const target = Bun.file(join(WEB_DIR, file, "..", path));
      const { exports } = new Bun.Transpiler({ loader: "js" }).scan((await target.exists()) ? await target.text() : "");
      for (const name of names.split(",").map((n) => n.split(":")[0].trim()).filter(Boolean)) {
        if (!exports.includes(name)) wrong.push(`${file}: ${name} from ${path}`);
      }
    }
  }
  expect(wrong).toEqual([]);
});
