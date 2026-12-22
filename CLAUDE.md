# CLAUDE.md - SSCE2

## Overview

SSCE2 (Simple Screen Capture Editor) annotates screenshots. It is a fork of `../ssce-tauri` that replaces the Tauri/Rust backend with a single Bun 1.5 executable: a local server plus a Chromium app window.

- **Frontend**: vanilla JavaScript (ES6 modules, no bundler), HTML5 Canvas, Tailwind CSS
- **Backend**: Bun 1.5 (JavaScript)
- **Platforms**: Linux first (KDE Wayland is the main machine), then Windows and macOS

**Current state: phase 2 done.** The server and all its commands work, but the frontend does not call them yet: it still uses `window.__TAURI__` through `src/js/tauri-bridge.js`.

## Commands

```bash
bun install          # Also installs the pinned Bun 1.5.0 in node_modules
bun run start        # Start the server and print a link that works once
bun run build        # Compile to dist/ssce2
bun run test         # Unit tests
bun run test:e2e     # Playwright
```

The global Bun may be older. `bun run` does not switch to the pinned version, so scripts call `./node_modules/.bin/bun` explicitly. Do the same in new scripts.

## Structure

```
main.js              Entry point
server/              Backend
  http.js            Web server, sign-in and request checks
  commands.js        Collects every command the frontend can call
  files.js config.js autosave.js library.js bulk-export.js system.js
  paths.js           Where settings and cache live
src/                 Frontend, served as is
  js/app.js          Coordinator
  js/state.js        Shared state and localStorage
  js/canvas.js       Rendering
  js/layers.js       Layer management
  js/tauri-bridge.js Native calls (becomes bridge.js in phase 3)
  js/tools/ ui/ utils/
  config/defaults.json   Default settings
icons/               App icons
tests/unit, tests/e2e
```

## Design decisions

- **Commands**: the frontend sends `POST /command/<name>` with JSON arguments and gets `{ value }` or `{ error }`. Names and arguments match the old Rust commands, so phase 3 only changes how they are called.
- **Window**: start an installed Chromium browser with `--app=` and its own `--user-data-dir`. The app exits when that browser process exits, not when a WebSocket drops.
- **Fixed port on 127.0.0.1** (47616; `SSCE2_PORT` overrides it for testing): `localStorage` belongs to the origin, so a changing port would lose preferences.
- **Single instance**: a second launch sends its file to the running copy, authorised by a secret in a user-only (0600) file in `$XDG_RUNTIME_DIR`.
- **Security**: the server can read and write the user's files, so every request must pass a Host check, an Origin check and a session cookie. The cookie is set by a one-time launch token.
- **File dialogs**: `kdialog` or `zenity` on Linux, PowerShell on Windows, `osascript` on macOS.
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
- Not checked: whether a second launch brings the window to the front on Wayland, and printing to paper.

## Phases

0. **Prototype** - done
1. **Fork** - done: Tauri removed, Bun pinned, renamed
2. **Server** - done: 34 of the 37 Rust commands ported. `clamp_window_size`, `read_clipboard_image_gtk` and `get_cli_from_clipboard` are dropped, so phase 3 must remove their callers.
3. **Frontend**: replace `tauri-bridge.js` with `bridge.js` (same functions), remove direct `window.__TAURI__` use, and bundle Tailwind, which `index.html` loads from a CDN.
4. **Desktop integration**: window launcher, single instance, dialogs, `.desktop` file, and `ssce-capture.sh` (still calls the Tauri Flatpak).
5. **Package and release**: Linux, then Windows and macOS on their own CI runners. Write the installation section of the user guide.
6. **Switch over** from ssce-tauri.
