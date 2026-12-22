// SSCE2 entry point. Usage: ssce2 [file]
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { createCommands } from "./server/commands.js";
import { startServer } from "./server/http.js";
import { expandHome } from "./server/paths.js";

// Fixed, because saved preferences (localStorage) belong to the port. The override is for testing.
const PORT = Number(process.env.SSCE2_PORT) || 47616;
const webDir = join(import.meta.dir, "src");

const arg = process.argv.slice(2).find((a) => !a.startsWith("-"));
const file = arg ? resolve(expandHome(arg)) : null;
if (file && !existsSync(file)) {
  console.error(`File not found: ${file}`);
  process.exit(1);
}

// Take the port first: it proves no other copy is running before we touch the library or cache
const commands = {};
let server;
try {
  server = startServer({ port: PORT, webDir, commands });
} catch (err) {
  console.error(`Could not start on port ${PORT}. Is SSCE2 already running? (${err.message})`);
  process.exit(1);
}
const backend = createCommands(webDir, file);
Object.assign(commands, backend.commands);

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.stop();
    backend.close();
    process.exit(0);
  });
}

// Until phase 4 adds the app window, open this link in a browser
console.log(`SSCE2 is running. Open (works once): ${server.launchUrl}`);
