# CLAUDE.md - SSCE2

## Overview

SSCE2 (Simple Screen Capture Editor) annotates screenshots. It is a fork of `../ssce-tauri` that replaces the Tauri/Rust backend with a single Bun 1.5 executable: a local server plus a Chromium app window.

- **Frontend**: vanilla JavaScript (ES6 modules, no bundler), HTML5 Canvas, Tailwind CSS 4 (settings in `tailwind.css`)
- **Backend**: Bun 1.5 (JavaScript)
- **Platforms**: Linux first (KDE Wayland is the main machine), then Windows and macOS

**Current state: phase 5 written, not released.** The Linux packages are built and checked. The Windows and macOS code, packages and CI workflows have never run on those systems.

## Commands

```bash
bun install          # Also installs the pinned Bun 1.5.0 in node_modules
bun run start        # Open the app from source. Add --no-window to print a link instead.
bun run build        # Compile to dist/ssce2
bun run package      # Compile, then make this system's packages in dist/
bun run install:app  # Compile, then install for this user (menu entry, icons, .ssce file type)
bun run uninstall:app
bun run css          # Rebuild tailwind.css after using a class for the first time
bun run vendor       # Rebuild all of src/vendor after changing a library version
bun run test         # Unit tests
bun run test:e2e     # Browser tests, each with its own server and home folder
bun run test:window  # Uses the app in a real window, on any system. CI runs it on Windows and macOS.
bun run test:desktop # Installs and uses the app on an invisible KDE desktop. Needs KDE; run before a release.
```

Browser tests can use an installed browser, and can test the compiled app:

```bash
E2E_BROWSER=/usr/bin/brave-origin E2E_APP=dist/ssce2 bun run test:e2e
```

The global Bun may be older. `bun run` does not switch to the pinned version, so scripts call `./node_modules/.bin/bun` explicitly. Do the same in new scripts.

## Structure

```
main.js              Entry point: startup, single instance, shutdown
server/              Backend
  http.js            Web server, sign-in and request checks
  commands.js        Collects every command the frontend can call
  window.js          Finds the browser; opens, closes and raises the window
  instance.js        Hands a second launch over to the running copy
  capture.js         Screen capture, and picking a colour from the screen
  dialogs.js         kdialog and zenity; PowerShell on Windows, osascript on macOS
  files.js config.js autosave.js library.js bulk-export.js system.js
  paths.js           Where settings and cache live
src/                 Frontend, served as is
  js/app.js          Coordinator
  js/state.js        Shared state and localStorage
  js/canvas.js       Rendering
  js/layers.js       Layer management
  js/bridge.js       Runs server commands; the only file that talks to the server
  js/tools/ ui/ utils/
  config/defaults.json   Default settings
  vendor/            Generated: Tailwind CSS, Lit, Marked. Do not edit.
desktop/             .desktop file and .ssce file type (scripts/linux-files.js says where they go)
packaging/           Sources for the RPM, Windows and macOS packages, used by scripts/package.js
icons/               App icons
tests/unit, tests/e2e, tests/desktop
```

## Design decisions

- **Commands**: the frontend sends `POST /command/<name>` with JSON arguments and gets `{ value }` or `{ error }`. Names and arguments match the old Rust commands. The page also opens a WebSocket at `/events`, on which the server sends `open-file`.
- **No internet access**: everything the app loads is in `src/`. Unit tests check this, and that `tailwind.css` is up to date.
- **Window**: start an installed Chromium browser with `--app=` and its own `--user-data-dir`. The app exits when that browser process exits, not when a WebSocket drops (except on macOS, below).
- **Fixed port on 127.0.0.1** (47616; `SSCE2_PORT` overrides it for testing): `localStorage` belongs to the origin, so a changing port would lose preferences.
- **Single instance**: a second launch sends its file to the running copy, authorised by a secret in a user-only (0600) file in `$XDG_RUNTIME_DIR`.
- **Security**: the server can read and write the user's files, so every request must pass a Host check, an Origin check and a session cookie. The cookie is set by a one-time launch token.
- **Window ID**: Chromium ignores `--class` for app windows and builds the ID from the URL, as in `brave-127.0.0.1__ssce2-Default`. It must be in the `.desktop` file as `StartupWMClass`. A package can't know the user's browser, so at each start the app corrects it, in a copy in the user's own folder. Only the Brave prefix has been checked.
- **Raising the window**: Wayland ignores `window.focus()` from the background, so on KDE a short KWin script raises it. On GNOME the user may only get a "ready" notification.
- **Window size**: Chromium saves it but does not restore it for `127.0.0.1`, so `window.js` reads it from the browser profile.
- **File dialogs**: `kdialog` or `zenity` on Linux. On Windows and macOS, a script in `dialogs.js`, which exits with 3 for "cancelled" so that a broken script is reported.
- **macOS**: a browser keeps running after its last window closes, so there the app does exit when the page's WebSocket has been gone for 5 seconds. macOS sends files to open as events, so `SSCE2.app` is a small AppleScript that passes them to the program as arguments.
- **Windows focus**: only the program the user just started may raise a window, so a second launch passes that right on (`instance.js`).
- **Snap browsers** can't use hidden folders, so their profile is in `~/snap/<name>/common/ssce2`. Written from the documentation, not tested. Flatpak browsers are not supported.
- **Releases**: pushing a `v*` tag runs `release.yml`, which makes a draft release. Packages are not signed: that needs a paid Apple developer account and a Windows certificate.
- **Screen capture** (`capture.js`, Linux only): the desktop shows its own selector, because on Wayland an app can't. Spectacle on KDE, where `--windowundercursor` waits for a click on a window. Elsewhere the desktop portal, asked through `gjs`, which GNOME always has. File > Capture and `ssce2 --capture=area|window` both use it. A capture replaces the open image, or with `--add` goes below it as a new layer. `--capture=menu` asks which, for a single shortcut key. The `.desktop` file offers the latter as actions, so KDE can assign shortcuts. SSCE2 minimises first, except for `--capture` without `--add`, or if the user turned off `capture.minimiseFirst`. Never run on a real GNOME desktop yet, only against a stand-in for its portal.
- **Added images** (pasted, or captured with `--add`): `addImage` in `app.js` puts them below the rest, selected, without a question. Only the Combine tool asks for a position. `LayerManager.fitCanvas()` resizes the canvas when images are added, moved or deleted. `canvasManager.ownArea` is the part that was not added to make room, so that the room goes away again when nothing is in it.
- **Fill**: one click fills everything transparent, with a `shape` layer at the bottom that has `background: true`. `LayerManager.stretchBackground()` keeps it the size of the canvas. The first image is then layer 1, so never assume it is layer 0: use `countFixedLayers()`. On a blank canvas nothing is fixed. Images that were not opened but added have `added: true`, so that they are never mistaken for the first image.
- **Symbols and steps**: a layer has its size in `pixels`. Older drawings don't, and use the text sizes: `getSymbolPixels()`. The user's own list is saved in their `defaults.json` with `save_setting`.
- **Settings**: the user's `defaults.json` goes over the bundled one, one top-level key at a time. So a new setting reaches users who have saved theirs before.
- **Redact** (`tools/redact.js`): changes the pixels of every image under the area, also hidden ones, because a layer on top would leave the original in the `.ssce` file. It takes effect during the drag, so there is nothing to forget to apply. A changed image is a `<canvas>`, not an `<img>`, so `data.image` can be either. Snapshots taken earlier still show the original (the user chose no warning; Help says so).
- **Eyedropper** (`utils/eyedropper.js`): Chromium's `EyeDropper` doesn't work on Linux, so there the server asks KWin's colour picker, or the portal's `PickColor` through `gjs`. If that fails, the user picks from the canvas.
- **Selection**: drawn on `#selection-canvas`, which lies over the image. Never draw it on the main canvas, because copy, save and export read that.
- **Clipboard**: browser APIs. Ctrl+V reads the paste event, which needs no permission prompt; the menu item uses `navigator.clipboard.read()`, which prompts once.
- **Build**: `bun compile --trim`, with `--no-aot` as the fallback. `bun compile` is experimental and only builds for the platform it runs on.
- **User data**: settings and library in `~/.config/ssce2/`, separate from ssce-tauri. The `.ssce` format is unchanged.

## Lessons from the prototype (`../ssce2-spike`)

- Call `server.timeout(req, 0)` for commands. Bun closes idle requests after 10 seconds, and a file dialog can stay open much longer.
- `kdialog` needs a starting folder that exists. The default paths (`~/Pictures/ssce`) may not.
- `kdialog` is a separate window, so block input in the page while it is open.
- `delete_autosave` runs while the window closes, so its `fetch` needs `keepalive: true`.
- Brave Origin shows a welcome screen once per new profile; the app window opens after it.
- An app window receives Ctrl+N; an ordinary tab does not. Playwright's simulated keys do not show this difference. The prototype's `test/keys.js` sends real key presses.
- `Bun.spawn` finds programs with the `PATH` SSCE2 started with. To let tests use stand-ins, pass the full path from `Bun.which(name, { PATH: process.env.PATH })`.
- Bun's `subprocess.killed` is true for any process that has exited, not only a killed one.
- Playwright runs under Bun here and under Node in CI. So no `import.meta` in `tests/e2e`, and no `"type": "module"` in `package.json`.
- Not checked: printing to paper.

## Phases

0. **Prototype** - done
1. **Fork** - done: Tauri removed, Bun pinned, renamed
2. **Server** - done: 34 of the 37 Rust commands ported. `clamp_window_size`, `read_clipboard_image_gtk` and `get_cli_from_clipboard` are dropped.
3. **Frontend** - done: `bridge.js` replaces the Tauri API, and Tailwind, Lit and Marked are bundled.
4. **Desktop integration** - done for Linux: app window, single instance, file dialogs, installer, `.desktop` file and Spectacle capture.
5. **Package and release** - written, not released. Still to do: run the workflows, fix what they find on Windows and macOS, try both by hand, and publish.
6. **Switch over** from ssce-tauri.
