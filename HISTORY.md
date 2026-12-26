# SSCE2 Development History

## v0.9.4 (in development, December 2026)

- Text no longer moves up slightly when you finish typing it
- File > Capture > Minimise SSCE2 First can be turned off, to capture SSCE2 itself
- No arrow below the settings button
- Selection boxes also fit symbols on macOS

## v0.9.3 (December 2026, not released)

- The selection box fits text, symbols and steps exactly. It used to reach below symbols and steps.
- Text starts level with the pointer instead of above it
- On a blank canvas, the first item can be selected, moved and deleted
- The palette has 10 colours instead of 6
- Positioning with the arrow keys is one undo and one edit, however long it takes

## v0.9.2 (December 2026, not released)

- Every button and field has a name for screen readers, and clicking a label goes to its field
- Fixed a browser test that failed on macOS because it didn't wait for the Symbols panel

## v0.9.1 (December 2026, not released)

- Redact: hides part of an image for good, with large pixels or a solid block
- Symbols: 40 instead of 15, in 16, 24, 36 or 48 px, with an editor for the list
- Steps: up to 20 instead of 9, in the same sizes. Symbols and steps in older drawings keep their size.
- Fill: one click fills everything transparent, behind all images, and new space as the canvas grows
- Eyedropper: picks a colour from anywhere on the screen
- Pasted and added images are placed below the others without a question, and can be dragged anywhere. The canvas grows and shrinks to fit.
- SSCE2 minimises while you capture more for the open image, and one key can open a menu of all captures (KDE)
- Settings: a user's saved settings now go over the bundled ones, so new settings reach them too
- Delete removes the selected items, and the selection outline is no longer part of copies and exports

## v0.9.0 (December 2026, not released)

SSCE2 is forked from ssce-tauri at commit `d1519eb`, replacing Tauri with a Bun 1.5 executable and a Chromium app window.

### Phase 0: Prototype
- Built in a separate folder (`ssce2-spike`) with the unmodified frontend; all the risky parts worked
- Findings are recorded in `CLAUDE.md`

### Phase 1: Fork
- Removed `src-tauri/`, the Flatpak packaging, the toolbox build script and the Rust release workflow
- Moved the app icons to `icons/`
- Pinned Bun 1.5.0
- Renamed the app to SSCE2

### Phase 2: Server
- Ported 34 Rust commands to Bun in `server/`, plus a local web server with sign-in and request checks
- Fixed bugs found in the Rust version:
  - Library search failed on punctuation, such as `foo-bar`
  - One damaged `.ssce` file stopped the whole library rebuild
  - Updating a library entry could return the wrong ID
  - The recovery prompt showed a date in January 1970
- A failed ZIP export no longer destroys an existing file of the same name

### Phase 3: Frontend
- `bridge.js` replaces `tauri-bridge.js` and all direct Tauri calls; fallbacks for running without a backend are gone
- Tailwind, Lit and Marked are bundled, so the app works offline
- Ctrl+V reads the image straight from the paste event; copy uses the browser clipboard
- Browser tests run the real server and cover opening, drawing, saving, search, export, paste, recovery, settings and backup
- Fixed: the Help page's print preview was saved to the wrong folder
- Fixed: the footer showed v1.0.1 when there was no build time

### Tailwind CSS 4
- Upgraded from 3.4.17 to 4.3.5; `tailwind.css` replaces `tailwind.config.js`
- Classes renamed to match (for example `rounded` is now `rounded-sm`), and the layout is unchanged
- Colours are Tailwind 4's, so blues, reds and yellows are slightly stronger; `app.css` now uses them by name

### Phase 4: Desktop integration
- The app opens in its own window, and ends when that window closes; its size is remembered
- Launching it again passes the file to the open window and brings it to the front
- File dialogs use kdialog or zenity
- `bun run install:app` adds the menu entry, icons and `.ssce` file type for the current user
- "Capture Area" selects part of the screen with Spectacle and opens it in SSCE2
- Desktop tests use the installed app on an invisible KDE desktop, with real keys and mouse

### Fixes after first use
- Combine: dropping an image and choosing "Combine Images" did nothing. This never worked in the Tauri version either.
- Combine: the tool now says what to do, and an image pasted while it is active goes to it
- Combine: cancel and undo put annotations back after combining above or to the left
- Undo now updates the zoom button
- Paste in the File menu suggests Ctrl+V if the browser blocks the clipboard
- Undo in a reopened `.ssce` file removes one layer at a time. It used to jump to the last snapshot, which replaced the layers with a flat image.
- View Snapshots has a Restore button, which warns first and can be undone
- Moving and resizing layers can be undone
- Opening an image or a new canvas no longer keeps the last drawing's snapshots, title and notes, which were then saved with the next one

---

*Everything below is the history of the Tauri version.*

# SSCE Desktop (Tauri) Development History

## Session Overview
This document chronicles the development sessions for SSCE Desktop, the Tauri-wrapped version of SSCE (Simple Screen Capture Editor).

---

## v1.4.0 Release (February 2026)

### New Features

#### Default Starting Canvas Size in Config
- Canvas starting size is now configurable via `defaults.json` (`canvas.defaultWidth`, `canvas.defaultHeight`)
- Previously hardcoded to 800x600

#### Canvas Resize via Drag Handles
- 8 drag handles (4 corners + 4 edges) appear around the canvas when the select tool is active
- Drag any handle to resize the canvas interactively
- Preview outline shown during drag
- New area is transparent, existing content preserved via anchor system
- Minimum canvas size enforced (100x100)
- Fully undoable

#### Fill Tool
- New tool (shortcut: F) that fills transparent rectangular areas with the selected colour
- Click on a transparent area to detect and preview the largest contiguous transparent rectangle
- Ctrl+click or Enter to confirm fill (creates an editable shape layer)
- Escape to cancel preview
- Available in the "More Tools" dropdown

#### Open with File Argument
- App now supports `Exec=/usr/bin/ssce-desktop %f` for file association in .desktop files
- CLI args are captured in the Rust setup hook and emitted to the frontend
- Prompts to save unsaved changes before opening a new file
- Known limitation: does not signal an existing tray instance (single-instance plugin disabled)

#### About Dialog & Gear Dropdown
- Gear icon converted to dropdown menu with "Edit Settings" and "About SSCE Desktop"
- About dialog shows: app version, build date, platform, OS, architecture, monitor resolution, WebView info, config path, temp directory
- "Copy to Clipboard" button for easy support reporting

### Files Created
- `src/js/utils/canvas-resize-handles.js` - Interactive resize handle system
- `src/js/utils/rect-detect.js` - Transparent rectangle detection algorithm
- `src/js/tools/fill.js` - Fill tool implementation
- `src/js/ui/dialogs/about-dialog.js` - About dialog with system info
- `tests/unit/config.test.js` - Config default tests
- `tests/unit/canvas-resize.test.js` - Resize handle tests
- `tests/unit/rect-detect.test.js` - Rectangle detection tests

### Files Modified
- `src/config/defaults.json`, `src/js/utils/config.js`, `src/js/canvas.js` - Default canvas size
- `src/js/app.js` - Initialize new modules, open-file event listener
- `src/js/ui/toolbar.js` - Fill tool and resize handles integration
- `src/js/keyboard.js` - Fill tool shortcut
- `src/index.html` - Fill tool button, gear dropdown, about dialog
- `src/css/app.css` - Canvas wrapper overflow for handles
- `src/js/ui/dialogs/settings-dialog.js` - Gear dropdown toggle
- `src/js/ui/dialogs/index.js` - About dialog init
- `src-tauri/src/main.rs` - CLI arg handling, get_system_info command
- `src-tauri/Cargo.toml` - Version bump to 1.4.0
- `src-tauri/tauri.conf.json` - Version bump to 1.4.0
- `CLAUDE.md` - v1.4.0 plan and documentation updates

---

## 1. Initial Project Setup

### Context:
Migration of SSCE from Bun-based web application to Tauri desktop application.

### Implementation Summary:
- Created Tauri v2 project structure
- Copied frontend assets from SSCE (src/ directory)
- Configured tauri.conf.json for desktop application
- Set up Rust backend with basic file operations

**Files Created:**
- `src-tauri/` - Tauri backend directory
- `src-tauri/src/main.rs` - Rust entry point with initial commands
- `src-tauri/Cargo.toml` - Rust dependencies
- `src-tauri/tauri.conf.json` - Tauri configuration
- `CLAUDE.md` - Project documentation
- `MIGRATION_TO_TAURI.md` - Migration guide
- `CHEAT_SHEET.md` - Command reference

---

## 2. File Operations Commands

### Implementation Summary:
Added Tauri commands for file system operations:

- `browse_directory` - List files/directories with filtering (all, ssce, images)
- `load_image` - Load image file as base64 data URL
- `save_image` - Save base64 image data to file
- `load_ssce` - Load .ssce JSON file
- `save_ssce` - Save .ssce JSON file
- `file_exists` - Check if file exists
- `get_home_dir` - Get user's home directory
- `get_downloads_dir` - Get user's downloads directory

**Files Modified:**
- `src-tauri/src/main.rs` - Added all file operation commands
- `src-tauri/Cargo.toml` - Added dependencies (base64, dirs, serde_json)

---

## 3. Tauri Bridge Module

### Implementation Summary:
Created JavaScript bridge module to abstract Tauri API calls from the frontend.

**Files Created:**
- `src/js/tauri-bridge.js` - Bridge module for Tauri commands

---

## 4. GitHub Actions CI/CD

### Implementation Summary:
Added multi-platform build workflow for automated releases.

**Files Created:**
- `.github/workflows/release.yml` - Build workflow for Linux, Windows, macOS
- `docs/CI_CD.md` - CI/CD documentation

---

## 5. Application Icons

### Implementation Summary:
Added platform-specific icon files for application branding.

**Files Created:**
- `src-tauri/icons/` - Icon files for all platforms (PNG, ICO, ICNS)

---

## 6. Configuration Architecture Refactoring

### User Prompt:
> "Review the code and output all possible .env settings... create a .env and .env.sample files"
> "During the course of the original ssce project there was a task to move relevant settings from env to config.js... redo this separation"

### Implementation Summary:

**Problem:** Configuration was not properly separated between environment settings and UI defaults.

**Solution:** Implemented proper separation following SSCE patterns:

1. **Created `.env` and `.env.sample`** for environment-specific settings:
   - `DEFAULT_PATH_IMAGE_LOAD` - Default directory for Open dialog
   - `DEFAULT_PATH_IMAGE_SAVE` - Default directory for Save dialog

2. **Created `src/config/defaults.js`** for UI configuration:
   - Tool defaults (colours, line styles, sizes)
   - Colour palette (6 swatches)
   - Line width presets (xs, sm, md, lg, xl)
   - Text size presets
   - Arrowhead styles
   - Symbols and Steps characters
   - Canvas settings (background, transparency grid)
   - Resize limits
   - Auto-save settings
   - User defaults (initials)

3. **Added Tauri commands** to serve configuration:
   - `get_defaults_config` - Reads and parses defaults.js, returns JSON
   - `get_env_config` - Reads .env file, returns expanded paths

4. **Updated frontend `config.js`**:
   - Uses Tauri invoke to load config in desktop mode
   - Falls back to fetch API for browser development
   - Added `getEnvConfig()`, `getDefaultImageLoadPath()`, `getDefaultImageSavePath()`

**Rust Implementation Details:**
- Added `dotenvy` crate for .env parsing
- Implemented `parse_js_config()` to extract JS object from `export default { ... }`
- Implemented `convert_js_to_json()` to convert JS object notation to valid JSON
- Home directory expansion (~/) in environment paths

**Files Created:**
- `.env` - Environment configuration (git-ignored)
- `.env.sample` - Environment configuration template
- `src/config/defaults.js` - UI configuration defaults

**Files Modified:**
- `src-tauri/src/main.rs` - Added get_defaults_config, get_env_config commands
- `src-tauri/Cargo.toml` - Added dotenvy dependency
- `src/js/utils/config.js` - Updated to use Tauri commands
- `.gitignore` - Added .env
- `CLAUDE.md` - Added Configuration Architecture section, updated project structure

---

---

## 7. Production Build Fixes and Bun Migration Cleanup

### User Prompt:
> "App now shows smaller default canvas, file dropdown fails. App inoperable."
> "Still showing version 1.0.0 and no git hash"
> "Are there other redundant/incorrect Bun/JS file handling left within the project?"

### Problems Identified:
1. **Config not loading in production** - `@tauri-apps/api/core` dynamic import fails without bundler
2. **Bun HTTP endpoints still referenced** - colours.js, autosave.js using `/api/*` endpoints
3. **showSaveAsDialog export missing** - function never existed, causing JS error
4. **Git hash not showing** - compile-time embedding not working
5. **Version hardcoded** - HTML showed v1.0.0

### Implementation Summary:

**Tauri API Access Fix:**
- Added `withGlobalTauri: true` to tauri.conf.json
- Changed config.js to use `window.__TAURI__.core.invoke` instead of dynamic import
- This is required for vanilla JS without a bundler (Vite, etc.)

**Bun Migration - colours.js:**
- Removed HTTP fetch to `/api/config`
- Now uses `getDefaults()` and `getEnvConfig()` from config.js
- Builds config object from already-loaded configuration

**Bun Migration - autosave.js:**
- Disabled autosave system in Tauri builds (`if (!tauriBridge.isTauri())`)
- Documented required Tauri commands in CLAUDE.md for future implementation

**JS Export Fix:**
- Removed non-existent `showSaveAsDialog` from dialogs/index.js
- Updated app.js to use `handleSaveAs` for PNG export

**Version/Git Hash:**
- Updated index.html version element with id for dynamic update
- config.js updates footer with git hash when loaded
- build.rs embeds git hash at compile time

**Production Path Fix (Cross-Platform):**
- Use Tauri `resource_dir()` for cross-platform config loading (Windows/macOS/Linux)
- Added Linux-specific `/usr/lib/` fallback with `#[cfg(target_os = "linux")]`
- defaults.json bundled as Tauri resource

**Other Fixes:**
- Enabled `devtools` feature in Cargo.toml for release builds
- Set `authors` in Cargo.toml to fix dpkg maintainer warning
- Reordered app.js init to load config before colours

**Files Modified:**
- `src-tauri/tauri.conf.json` - withGlobalTauri, resources bundle
- `src-tauri/Cargo.toml` - devtools feature, authors field
- `src-tauri/build.rs` - git hash with rerun-if-changed
- `src-tauri/src/main.rs` - cross-platform config path handling
- `src/js/utils/config.js` - global Tauri API, debug logging
- `src/js/utils/colours.js` - removed HTTP dependency
- `src/js/app.js` - init order, disable autosave in Tauri
- `src/js/ui/dialogs/index.js` - removed bad export
- `src/index.html` - version element with id

---

## 8. Build Timestamp, Loading Spinner, and System Tray

### Session Date: January 2026

### Implementation Summary:

**Build Timestamp (replacing Git Hash):**
The git hash approach had issues with incremental builds not triggering rebuilds. Replaced with build timestamp for easier identification of production builds.

- `build-and-install.sh` generates `build-time.txt` before building
- Removed git hash logic from `build.rs`
- `main.rs` reads `build-time.txt` from multiple locations (dev, bundled, Linux production)
- Improved `.env` loading with priority order: user config > dev > bundled > fallback
- Renamed `SHOW_GIT_HASH` to `SHOW_BUILD_TIMESTAMP` in `.env`
- Footer displays "Built: YYYY-MM-DD HH:MM:SS" format

**Loading Spinner:**
Visual feedback during file operations (open/save).

- Created `src/js/utils/spinner.js` with `showSpinner()`, `hideSpinner()`, `withSpinner()` utilities
- Added CSS overlay and spinner animation to `src/css/app.css`
- Added `#loading-overlay` element to `src/index.html`
- Integrated into `file-operations.js` for load, save, save-as, and save-as-ssce flows
- Canvas clears immediately on load for better perceived responsiveness
- Refactored image loading to use Promise-based approach

**System Tray:**
App runs in system tray for quick access throughout the day.

- Enabled `tray-icon` feature in Tauri dependencies
- Created tray setup in `main.rs` with context menu (Show SSCE, Quit)
- Left-click tray icon restores window
- Closing window minimizes to tray instead of exiting (via `on_window_event`)
- "Quit" menu item actually exits the application
- Generated tray icons using ImageMagick from source logo
- Added `tray-icon.png` (32x32) and `tray-icon.ico` (multi-size) to `src-tauri/icons/`

**Files Created:**
- `src/js/utils/spinner.js` - Spinner utility module
- `src/config/build-time.txt` - Build timestamp (generated at build time)
- `src-tauri/icons/tray-icon.png` - Linux tray icon
- `src-tauri/icons/tray-icon.ico` - Windows tray icon

**Files Modified:**
- `build-and-install.sh` - Generate build timestamp
- `src-tauri/build.rs` - Simplified (removed git hash logic)
- `src-tauri/Cargo.toml` - Added `tray-icon` feature
- `src-tauri/src/main.rs` - Build timestamp loading, system tray setup, close-to-tray
- `src/js/utils/config.js` - Renamed to `updateWindowTitleWithBuildTime()`
- `src/js/app.js` - Updated function call
- `src/js/file-operations.js` - Spinner integration, Promise-based image loading
- `src/css/app.css` - Spinner and overlay styles
- `src/index.html` - Loading overlay element
- `.env.sample` - Renamed setting to `SHOW_BUILD_TIMESTAMP`

---

## 9. Application Icon Replacement

### Session Date: January 2026

### User Prompt:
> "Use redmug-starter-icon-rh.svg and redmug-starter-icon-rh.png... Produce the icons needed for the ssce-tauri app"
> "Replace all icons used in ssce-tauri with this new icon set"

### Implementation Summary:

**Icon Generation:**
Replaced all application icons with new red mug design (#d01212) from `redmug-starter-icon-rh.png` source.

**Icons Updated:**
- Desktop app icons: 32x32, 64x64, 128x128, 128x128@2x, icon.png
- Windows: icon.ico (multi-size: 16-256px)
- Windows Store: Square30x30 through Square310x310Logo.png, StoreLogo.png
- Tray: tray-icon.png (32x32), tray-icon.ico (16+32)
- Android: All mipmap densities (mdpi through xxxhdpi) - ic_launcher, ic_launcher_round, ic_launcher_foreground
- iOS: All AppIcon sizes (20x20 through 512@2x)
- Web: favicon.svg, logo.svg

**Critical Fix - PNG32 Format:**
Initial icon generation caused build failures and dock icon flickering. Root cause: ImageMagick optimized PNGs to palette format instead of true RGBA.

**Solution:** Use `PNG32:` output prefix with ImageMagick to force 8-bit RGBA format:
```bash
convert source.png -resize 32x32 PNG32:output.png
```

**Symptoms of incorrect format:**
- Build error: "icon is not RGBA"
- Misleading error: "Can't detect any appindicator library"
- Dock icon flickering/animation on Ubuntu/GNOME

**Left-handed variant:**
Created flipped versions (`*-lh.png`, `*-lh.svg`) by applying 180° x-axis flip for alternative icon orientation.

**Note:** macOS icon.icns not updated (requires macOS-specific tools like `iconutil`).

**Files Modified:**
- `src-tauri/icons/` - All PNG, ICO files
- `src-tauri/icons/android/` - All mipmap directories
- `src-tauri/icons/ios/` - All AppIcon files
- `src/favicon.svg` - Web favicon
- `src/images/logo.svg` - Application logo

**Files Created (in project root, not committed):**
- `redmug-starter-icon-rh.png` - Source icon (512x512)
- `redmug-starter-icon-rh.svg` - Source SVG
- `redmug-starter-icon-lh.png` - Flipped variant
- `redmug-starter-icon-lh.svg` - Flipped SVG

**External Files Created:**
- `~/icons/tray-icon2/` - Icon set with all sizes and documentation
- `~/icons/tray-icon2/icon-usage.md` - Usage summary

---

## 10. v1.2.0 Phases 1-3: Bug Fixes, Snapshots, and Configuration

### Session Date: January 2026

### Implementation Summary:

**Phase 1: Core Bug Fixes**

Save/Save As improvements:
- Added `suggestedFilename` parameter to pass filename to native dialog
- Reordered JPEG/PNG filters based on file extension
- Fixed cancel flow when saving with keepSsce option (returns boolean)
- Fixed JPEG transparency by compositing onto white background before export
- Added `saveUndoState()` after crash recovery to enable undo

**Phase 2: Snapshot & Undo Enhancements**

Snapshot reminder system:
- Added `snapshotReminderEdits` config (default 10, 0 to disable)
- Prompts user to take snapshot after N edits
- Counter resets on manual snapshot or when reminder dismissed

Undo-to-snapshot navigation:
- When undo stack empty, Undo steps backwards through snapshots
- Redo steps forward through snapshots
- Saves loaded state before first snapshot restore for redo back
- Added `currentSnapshotIndex` and `savedLoadedState` to state
- Updated `updateUndoRedoButtons()` to consider snapshot availability

Additional snapshot improvements:
- Alt+S keyboard shortcut for Take Snapshot
- Auto-tick keepSsce checkbox when snapshots exist
- File Information dialog defaults title from filename
- Subtitle explains .ssce save when triggered by keepSsce
- "Auto snapshot step N" title for auto-prompted snapshots

**Phase 3: Settings & Persistence**

Moved file paths from .env to defaults.json:
- Added `paths.defaultImageLoad` and `paths.defaultImageSave` to defaults.json
- Rust `expand_paths_in_config()` expands `~` to home directory
- Removed `dotenvy` dependency from Cargo.toml
- Updated .env to only contain `SHOW_BUILD_TIMESTAMP`
- Users can now configure paths via Settings UI (gear icon)

**Files Created:**
- None

**Files Modified:**
- `src/config/defaults.json` - Added paths section
- `src-tauri/src/main.rs` - Path expansion, simplified get_env_config
- `src-tauri/Cargo.toml` - Removed dotenvy dependency
- `src/js/file-operations.js` - Undo-to-snapshot, suggestedFilename, cancel flow
- `src/js/state.js` - Added currentSnapshotIndex, savedLoadedState
- `src/js/app.js` - Snapshot reminder, handleSnapshot improvements
- `src/js/keyboard.js` - Alt+S shortcut
- `src/js/utils/config.js` - Read paths from defaults
- `src/js/utils/colours.js` - Read paths from defaults
- `src/js/canvas.js` - JPEG white background compositing
- `src/js/ui/dialogs/ssce-dialogs.js` - Subtitle support
- `src/index.html` - Alt+S hint, subtitle element
- `.env` - Removed path settings
- `.env.sample` - Removed path settings
- `CLAUDE.md` - Updated config architecture, marked phases complete

---

## 11. v1.2.0: Library Search, SQLite Migration, and Polish

### Session Date: January 2026

### Implementation Summary:

**SQLite Library Database:**
Migrated recent files from localStorage to SQLite with FTS5 full-text search.

- Added `rusqlite` crate with bundled SQLite
- Created `library.db` in user config directory
- Tables: `files` (metadata), `files_fts` (FTS5 virtual table)
- Triggers keep FTS index in sync automatically
- New Tauri commands: `db_upsert_file`, `db_get_recent_files`, `db_search_files`, `db_remove_file`, `db_update_last_opened`, `db_rebuild_from_library`

**Search Library Dialog:**
New dialog for searching .ssce files across the library.

- Full-text search by filename, title, summary, keywords
- Date range filtering (From/To dates)
- Locale-aware date parsing (auto-detects UK dd/mm/yyyy vs US mm/dd/yyyy)
- Dynamic placeholder examples based on browser locale
- Thumbnail grid results display

**Recent Files Updates:**
- Converted to async database queries
- "Clear" button replaced with "Rebuild from Library" for reindexing
- Loading state during data fetch

**Canvas Background Toggle:**
Better contrast when editing dark screenshots.

- Right-click on background area toggles light/dark mode
- Auto-detection: shows toast tip when dark image loaded on dark background
- Samples canvas edge pixels to calculate luminance
- Tip shown once per session (not annoying)

**Code Review & Documentation:**
Pre-release code quality pass.

- Removed deprecated functions from `recent-files.js`
- Added comprehensive comments to `main.rs` for JS developers
- Enhanced module headers in key JS files
- Updated USER_DOCUMENTATION.md with new features

**Files Created:**
- `src/js/ui/dialogs/search-library-dialog.js` - Search dialog
- `src/js/utils/canvas-background.js` - Background toggle

**Files Modified:**
- `src-tauri/Cargo.toml` - Added rusqlite dependency
- `src-tauri/src/main.rs` - Database commands, extensive comments
- `src/js/utils/recent-files.js` - SQLite backend, removed deprecated code
- `src/js/ui/dialogs/recent-files-dialog.js` - Async queries, rebuild button
- `src/js/file-operations.js` - Contrast check on image load
- `src/js/app.js` - Init search dialog, background toggle
- `src/css/app.css` - Light/dark background styles
- `src/index.html` - Search library dialog markup
- `src/USER_DOCUMENTATION.md` - New sections for library & search

---

## 12. v1.3.0: Bulk Export, Smart Guides, Print Positioning, macOS Build

### Session Date: January 2026

### Implementation Summary:

**Phase 1: Testing Foundation**
Established testing infrastructure with Bun unit tests and Playwright E2E tests.

- Created `bunfig.toml` with test configuration
- Unit tests for colours, ssce-format, export utilities
- Playwright smoke tests (app loads, canvas renders)
- GitHub Actions test workflow

**Phase 2: Print Positioning**
Added image positioning options to print output.

- Added `imagePosition` to print settings (`top`, `center`, `bottom`)
- Position selector in print dialog
- CSS flexbox alignment based on position setting

**Phase 3: macOS Platform Build**
Added macOS to GitHub Actions release workflow.

- `macos-latest` runner in release.yml
- Builds `.dmg` and `.app` artifacts
- Code signing documentation

**Phase 4: Bulk Export & Backup**
Two-mode dialog for exporting and backing up .ssce files.

- **Export mode**: Renders .ssce files to PNG/JPEG images, packages into ZIP
- **Backup mode**: Copies raw .ssce files into ZIP archive for portable backup
- Date-based filtering (this month, last month, custom range, month selector)
- Auto format detection (PNG if transparent, JPEG otherwise)
- Timestamped ZIP filenames
- Progress bar during export
- Rust backend: `zip` crate for archive creation, `zip_add_file`/`zip_add_path` commands
- Keyboard shortcut: Ctrl+Shift+E

**Phase 5: Smart Guides**
Automatic alignment guides when dragging objects.

- Dashed magenta lines appear when edges or centres align with other objects
- Canvas centre alignment guides
- Snap threshold: 6px (configurable via Settings JSON)
- Hold Ctrl during drag to disable snapping
- Multi-select uses combined bounding box
- Candidates cached per drag start for performance
- Move operations excluded from snapshot reminder counter

**Files Created:**
- `src/js/utils/smart-guides.js` - Alignment detection and guide rendering
- `src/js/utils/bulk-export.js` - Date parsing, filtering, format detection
- `src/js/ui/dialogs/bulk-export-dialog.js` - Two-mode export/backup dialog
- `tests/unit/smart-guides.test.js` - 14 unit tests
- `tests/unit/bulk-export.test.js` - 26 unit tests

**Files Modified:**
- `src-tauri/Cargo.toml` - Version 1.3.0, added `zip` crate
- `src-tauri/tauri.conf.json` - Version 1.3.0
- `src-tauri/src/main.rs` - ZIP commands, bulk export commands, window clamp
- `src/js/tools/select.js` - Smart guides integration
- `src/js/utils/config.js` - `getSmartGuidesConfig()` getter
- `src/js/tauri-bridge.js` - ZIP and export bridge functions
- `src/js/app.js` - Bulk export wiring, `notifyLayerChange` skip edit count
- `src/js/keyboard.js` - Ctrl+Shift+E shortcut
- `src/config/defaults.json` - Smart guides config, print position
- `src/index.html` - Bulk export dialog markup
- `CLAUDE.md` - Version 1.3.0, all phases marked complete

---

## Project Statistics

**Rust Backend:**
- `main.rs`: ~950 lines (with comments)
- 22 Tauri commands implemented
- SQLite database with FTS5 search
- System tray with context menu

**JavaScript Frontend:**
- Vanilla JS, ES6 modules (no bundler)
- `tauri-bridge.js`: Bridge module for Tauri API
- `recent-files.js`: SQLite-backed library management
- `search-library-dialog.js`: Full-text search UI
- `canvas-background.js`: Contrast detection and toggle

**Configuration:**
- `.env`: 1 environment variable (SHOW_BUILD_TIMESTAMP for development)
- `defaults.json`: ~100 lines of UI configuration including file paths (JSON format)
- `library.db`: SQLite database for file library (user config directory)

**Documentation:**
- `CLAUDE.md`: Project overview and guidance
- `HISTORY.md`: Development history (this file)
- `USER_DOCUMENTATION.md`: End-user guide
- `README.md`: Project overview
- `MIGRATION_TO_TAURI.md`: Migration guide
- `CHEAT_SHEET.md`: Command reference

---

*Version: 1.4.0*
*Last Updated: February 2026*
