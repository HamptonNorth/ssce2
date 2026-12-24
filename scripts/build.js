// Compiles SSCE2 to dist/ssce2 (dist/ssce2.exe on Windows), for the system it runs on.
//   bun run build             Extra options go to "bun compile", for example --no-aot
import { join } from "node:path";
import pkg from "../package.json";

const options = ["--trim", "--asset", "src", "--outfile", "dist/ssce2"];
if (process.platform === "win32") {
  const version = `${pkg.version.split("-")[0]}.0`; // Windows wants four numbers
  options.push("--windows-hide-console", "--windows-icon=icons/icon.ico", "--windows-title=SSCE2", `--windows-version=${version}`, `--windows-description=${pkg.description}`);
}

const { exitCode } = Bun.spawnSync([process.execPath, "compile", ...options, ...process.argv.slice(2), "main.js"], {
  cwd: join(import.meta.dir, ".."),
  stdout: "inherit",
  stderr: "inherit",
});
process.exit(exitCode);
