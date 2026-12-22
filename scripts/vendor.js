// Builds src/vendor, so that the app needs no internet access and no build step to run.
//   bun run css      after using a Tailwind class for the first time
//   bun run vendor   after changing the version of a library
import { join } from "node:path";
import postcss from "postcss";
import tailwind from "tailwindcss";
import config from "../tailwind.config.js";

const ROOT = join(import.meta.dir, "..");
const VENDOR = join(ROOT, "src/vendor");

/** Tailwind CSS for the classes used in src */
export async function buildCss() {
  const content = config.content.map((glob) => join(ROOT, glob));
  const input = "@tailwind base; @tailwind components; @tailwind utilities;";
  return (await postcss([tailwind({ ...config, content })]).process(input, { from: undefined })).css;
}

async function buildLibraries() {
  const entry = join(ROOT, "node_modules/lit/index.js");
  const { outputs } = await Bun.build({ entrypoints: [entry], minify: true, target: "browser", format: "esm" });
  await Bun.write(join(VENDOR, "lit.js"), outputs[0]);
  await Bun.write(join(VENDOR, "marked.js"), Bun.file(join(ROOT, "node_modules/marked/marked.min.js")));

  let licences = "";
  for (const [name, file] of [["lit", "LICENSE"], ["marked", "LICENSE.md"], ["tailwindcss", "LICENSE"]]) {
    const { version } = await Bun.file(join(ROOT, "node_modules", name, "package.json")).json();
    licences += `=== ${name} ${version} ===\n\n${await Bun.file(join(ROOT, "node_modules", name, file)).text()}\n\n`;
  }
  await Bun.write(join(VENDOR, "LICENCES.txt"), licences);
}

if (import.meta.main) {
  await Bun.write(join(VENDOR, "tailwind.css"), await buildCss());
  if (!process.argv.includes("--css")) await buildLibraries();
}
