// Makes the packages for the system it runs on, from the program that "bun run build" compiled:
//   Linux    dist/*.deb and dist/*.rpm (needs dpkg-deb and rpmbuild. Without rpmbuild, only the .deb.)
//   Windows  dist/*-setup.exe          (needs Inno Setup)
//   macOS    dist/*.dmg
// The packages are not signed, so Windows and macOS warn the user the first time.
//   bun run package
import { $ } from "bun";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import pkg from "../package.json";
import { placeLinuxFiles } from "./linux-files.js";

const ROOT = join(import.meta.dir, "..");
const DIST = join(ROOT, "dist");
const WORK = join(DIST, "package");
const HOMEPAGE = "https://github.com/HamptonNorth/ssce2";
const PUBLISHER = "HamptonNorth <1650551+HamptonNorth@users.noreply.github.com>";
const version = pkg.version;
const [numbers] = version.split("-");
const name = (system, extension) => `ssce2-${version}-${system}-${process.arch}${extension}`;

/** Every file under a folder, as paths starting with "/" */
const listFiles = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => join(entry.parentPath, entry.name).slice(folder.length))
    .sort();

/** Uses the spec that packageLinux wrote */
async function packageRpm() {
  const rpmArch = { x64: "x86_64", arm64: "aarch64" }[process.arch];
  await $`rpmbuild -bb --quiet --target ${rpmArch} --define ${`_topdir ${WORK}/rpm`} --define ${"_buildhost localhost"} ${join(WORK, "ssce2.spec")}`;
  const [rpm] = [...new Bun.Glob("RPMS/**/*.rpm").scanSync(join(WORK, "rpm"))];
  copyFileSync(join(WORK, "rpm", rpm), join(DIST, name("linux", ".rpm")));
}

async function packageLinux() {
  const files = join(WORK, "files");
  // The menu entry names Chrome's window. The app corrects it for users with another browser.
  placeLinuxFiles("/usr/bin", "/usr/share", "chrome-127.0.0.1__ssce2-Default", files);
  const docs = join(files, "usr/share/doc/ssce2");
  mkdirSync(docs, { recursive: true });
  const licences = await Bun.file(join(ROOT, "src/vendor/LICENCES.txt")).text();
  writeFileSync(join(docs, "copyright"), `SSCE2 is released under the MIT licence.\nSource: ${HOMEPAGE}\n\nIt includes the libraries below, and Bun (https://bun.com/docs/project/license).\n\n${licences}`);

  // "~" sorts before the release: 2.0.0~beta.1 is older than 2.0.0
  const linuxVersion = version.replace("-", "~");
  const list = listFiles(files);

  const spec = await Bun.file(join(ROOT, "packaging/ssce2.spec")).text();
  writeFileSync(join(WORK, "ssce2.spec"), spec.replace("@VERSION@", linuxVersion).replace("@FILES@", files).replace("@LIST@", list.join("\n")));
  if (Bun.which("rpmbuild")) await packageRpm();
  else if (process.env.CI) throw new Error("rpmbuild is missing");
  else console.warn("Skipped the .rpm, because rpmbuild is not installed.");

  const size = Math.ceil(list.reduce((total, file) => total + statSync(join(files, file)).size, 0) / 1024);
  mkdirSync(join(files, "DEBIAN"));
  writeFileSync(
    join(files, "DEBIAN/control"),
    `Package: ssce2
Version: ${linuxVersion}
Architecture: ${{ x64: "amd64", arm64: "arm64" }[process.arch]}
Maintainer: ${PUBLISHER}
Installed-Size: ${size}
Section: graphics
Priority: optional
Homepage: ${HOMEPAGE}
Depends: libc6, kdialog | zenity
Recommends: brave-origin | brave-browser | google-chrome-stable | chromium | microsoft-edge-stable
Suggests: kde-spectacle | gjs
Description: Annotate screenshots and images
 Adds arrows, text, highlights and more to screenshots.
 .
 SSCE2 opens its window with Brave, Chrome, Chromium or Edge, so install one
 of them too.
`,
  );
  // xz rather than the default, which older versions of Debian can't read
  await $`dpkg-deb --root-owner-group -Zxz --build ${files} ${join(DIST, name("linux", ".deb"))}`.quiet();
}

async function packageWindows() {
  const compiler = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles, `${process.env.LOCALAPPDATA}\\Programs`]
    .map((folder) => join(folder, "Inno Setup 6/ISCC.exe"))
    .find(existsSync);
  if (!compiler) throw new Error("Install Inno Setup 6 first: https://jrsoftware.org/isinfo.php");
  await $`${compiler} /Qp ${`/DVersion=${version}`} ${`/DOutputName=${name("windows", "-setup")}`} ${join(ROOT, "packaging/windows.iss")}`;
}

async function packageMac() {
  const folder = join(WORK, "SSCE2");
  const app = join(folder, "SSCE2.app");
  mkdirSync(folder, { recursive: true });
  await $`osacompile -o ${app} ${join(ROOT, "packaging/macos.applescript")}`;
  copyFileSync(join(DIST, "ssce2"), join(app, "Contents/MacOS/ssce2"));
  chmodSync(join(app, "Contents/MacOS/ssce2"), 0o755);

  // Replace the script's own icon
  const resources = join(app, "Contents/Resources");
  for (const file of readdirSync(resources)) if (/\.(icns|car)$/.test(file)) rmSync(join(resources, file));
  copyFileSync(join(ROOT, "icons/icon.icns"), join(resources, "ssce2.icns"));

  const id = "io.github.hamptonnorth.ssce2";
  const plist = join(app, "Contents/Info.plist");
  await $`plutil -remove CFBundleIconName ${plist}`.quiet().nothrow(); // Only some versions of macOS add it
  const settings = {
    CFBundleIdentifier: id,
    CFBundleName: "SSCE2",
    CFBundleShortVersionString: numbers,
    CFBundleVersion: numbers,
    CFBundleIconFile: "ssce2",
    LSUIElement: true, // The script itself needs no Dock icon. The browser window has one.
    CFBundleDocumentTypes: [
      { CFBundleTypeName: "SSCE image", CFBundleTypeRole: "Editor", LSHandlerRank: "Owner", LSItemContentTypes: [`${id}.drawing`] },
      // Offered under "Open With", without changing the default app
      { CFBundleTypeName: "Image", CFBundleTypeRole: "Editor", LSHandlerRank: "Alternate", LSItemContentTypes: ["public.png", "public.jpeg", "com.compuserve.gif", "org.webmproject.webp", "com.microsoft.bmp"] },
    ],
    UTExportedTypeDeclarations: [
      { UTTypeIdentifier: `${id}.drawing`, UTTypeDescription: "SSCE image", UTTypeConformsTo: ["public.json"], UTTypeTagSpecification: { "public.filename-extension": ["ssce"] } },
    ],
  };
  for (const [key, value] of Object.entries(settings)) await $`plutil -replace ${key} -json ${JSON.stringify(value)} ${plist}`;

  // "-" signs without an identity. Apple silicon runs nothing unsigned.
  await $`codesign --force --sign - ${join(app, "Contents/MacOS/ssce2")}`;
  await $`codesign --force --sign - ${app}`;
  await $`codesign --verify --deep --strict ${app}`;
  symlinkSync("/Applications", join(folder, "Applications")); // To drag the app onto
  await $`hdiutil create -quiet -ov -volname SSCE2 -srcfolder ${folder} -format UDZO ${join(DIST, name("macos", ".dmg"))}`;
}

process.umask(0o022); // So that packages don't depend on the settings of whoever builds them
rmSync(WORK, { recursive: true, force: true });
for (const file of readdirSync(DIST)) if (/^ssce2-.*\.(deb|rpm|exe|dmg)$/.test(file)) rmSync(join(DIST, file)); // From earlier versions
mkdirSync(WORK, { recursive: true });
await { linux: packageLinux, win32: packageWindows, darwin: packageMac }[process.platform]();
rmSync(WORK, { recursive: true, force: true });
for (const file of readdirSync(DIST)) if (file.startsWith(`ssce2-${version}`)) console.log(`dist/${file}  ${(statSync(join(DIST, file)).size / 1e6).toFixed(1)} MB`);
