# SSCE2 - Simple Screen Capture Editor

A lightweight editor for annotating screenshots. SSCE2 is a single executable built with Bun: a small local server that opens the editor in a Chromium app window (no tabs or address bar).

> **Status:** works on Linux, and is tested on KDE. There is no release yet. Packages for Windows and macOS are written but have not been tested. SSCE2 replaces the Tauri version, [ssce-tauri](https://github.com/HamptonNorth/ssce-tauri), and opens the same `.ssce` files.

## Features

### Annotation Tools
- **Arrows & Lines** - Click and drag to draw with customizable colors and styles (solid, dashed, dotted)
- **Rectangles** - Draw rectangles with borders and fills, square or rounded corners, corner resize handles
- **Text** - Click to place text with size options (XS, SM, MD, LG)
- **Steps** - Numbered circles from 1 to 20 for tutorials, in four sizes
- **Symbols** - Insert emoji symbols in four sizes, from a list you can change
- **Highlight** - Semi-transparent overlays for emphasis
- **Redact** - Hide part of an image for good, with large pixels or a solid block
- **Fill** - Fill everything transparent behind your images
- **Eyedropper** - Pick a colour from anywhere on the screen
- **Fade Edges** - Fade edges to transparent for seamless document embedding
- **Borders** - Add borders with customizable width, colour, and corner radius
- **Selection** - Move, resize, and edit existing annotations

### Property Cards
Each tool displays a slide-down settings panel with tool-specific options:
- **Arrow/Line** - Colour, line style, line width
- **Text/Steps** - Colour, size
- **Symbols** - Symbol grid selector, size
- **Rectangle** - Border/fill colour, line style, border width, corner style
- **Highlight** - Colour
- **Borders** - H/V width, colour (with transparent option), corner radius

### Layer Management
- **Multi-select** - Ctrl+click to select multiple layers
- **Layer ordering** - Send to front/back via right-click context menu
- **Flatten selected** - Merge multiple layers into single image
- **Visual feedback** - Blue bounding boxes show selected layers

### .ssce File Format (Non-Destructive Editing)
- **Save as .ssce** - Projects with layers preserved for later editing
- **Export as PNG/JPG** - Flatten and export when sharing
- **Edit File Info** - Add title, summary, initials, and dates
- **Snapshots** - Capture annotated states with notes for versioning (Alt+S)
- **Snapshot reminder** - Prompts to take snapshot after configurable number of edits
- **Undo after reopening** - In a reopened .ssce file, Undo removes one layer at a time
- **View Snapshots** - Browse saved snapshots, or restore one
- **Export Snapshot Viewer** - Generate shareable HTML with all snapshots

### Library & Search (v1.2.0)
- **Recent Files** - Quick access to recently opened .ssce files with thumbnails (Ctrl+R)
- **Search Library** - Full-text search across all .ssce files (Ctrl+Shift+F)
- **FTS5 indexing** - Search by filename, title, summary, keywords with prefix matching
- **Date filtering** - Find files modified within a date range
- **Locale-aware dates** - Auto-detects UK (dd/mm) vs US (mm/dd) date format
- **Rebuild from Library** - Re-index all files if library is incomplete
- **SQLite database** - Persistent library stored in user config directory

### Bulk Export & Backup
- **Export as images** - Batch convert .ssce files to PNG/JPEG with date filtering, auto format detection, optional snapshot export, output to folder or ZIP archive
- **Backup .ssce files** - Bundle raw .ssce files into a ZIP archive for portable backup
- **Date filtering** - Filter by all files, this month, last month, custom date range, or selected months
- **ZIP archives** - Timestamped filenames, optional organize-by-month subfolders
- **Progress tracking** - Progress bar with file-by-file status during export/backup
- **Keyboard shortcut** - Ctrl+Shift+E opens the Bulk Export / Backup dialog

### Image Operations
- **Native file dialogs** - OS-native open/save dialogs
- **Combine images** - Paste or capture more images into the open one and drag them into place. The canvas grows to fit.
- **Canvas resize** - Expand or shrink via drag handles (8 handles: corners + edges) or anchor point dialog
- **Undo/Redo** - Full history via layer system
- **Drag and drop** - Drop images directly onto the canvas
- **Print** - A4 output with portrait/landscape selection

### Desktop Integration
- **Single instance** - Opening a file reuses the running instance instead of launching a new one
- **Open with file** - Supports file association (`ssce2 /path/to/file.png`)
- **About dialog** - System info with copy to clipboard (via gear dropdown menu)
- **Screen capture** - Capture an area or a window and open it (Linux)
- **Loading spinner** - Visual feedback during file operations
- **Native clipboard** - Copy/paste images to system clipboard
- **Canvas background toggle** - Right-click background to switch light/dark for better contrast with dark images

## Requirements

- To run: a Chromium-based browser (Brave, Chrome, Chromium or Edge), but not from Flatpak. On Linux, `kdialog` (KDE) or `zenity` (GNOME) for file dialogs.
- To develop: any recent [Bun](https://bun.com). `bun install` fetches the exact version the project uses.

```bash
git clone git@github.com:HamptonNorth/ssce2.git
cd ssce2
bun install
bun run test
```

## Install

Packages will be on the [Releases page](https://github.com/HamptonNorth/ssce2/releases): `.deb` and `.rpm` for Linux, an installer for Windows, and a `.dmg` for macOS (Apple silicon). The [user guide](src/USER_DOCUMENTATION.md#installation) has the steps.

To install from source on Linux:

```bash
bun run install:app
```

This puts SSCE2 in the application menu and in "Open With" for images, and makes it the default for `.ssce` files. Your default image viewer stays the same. `bun run uninstall:app` removes it and keeps your settings and drawings.

**Capture Area** and **Capture Window** open part of the screen in SSCE2. **Add Area to Image** and **Add Window to Image** put another capture below the image that is open, ready to drag into place. They are all under File > Capture, and in the menu you get by right-clicking SSCE2 in the application menu. To give them keys on KDE, open System Settings > Keyboard > Shortcuts, add the application SSCE2, and set a shortcut for each, or one for "Choose What to Capture", which shows a menu of them. KDE needs Spectacle for this. Other desktops use their own screenshot screen.

## Configuration

All settings are configured via the Settings UI (gear icon in toolbar) or by editing `defaults.json`.

### Application Settings (defaults.json)

All settings are in `src/config/defaults.json`, which is bundled with the application:
- **File paths** - Default directories for Open/Save dialogs (supports `~` for home)
- **Tool defaults** - Colours, line styles, sizes for each tool
- **Colour palette** - The 10 swatch colours
- **Symbols/Steps** - Emoji characters for annotation tools
- **Auto-save** - Timing, temp directory, snapshot reminder threshold

User customizations are saved to `~/.config/ssce2/defaults.json` (Linux), `%APPDATA%\ssce2` (Windows) or `~/Library/Application Support/ssce2` (macOS) and take priority over bundled defaults. Click "Reset to Defaults" in Settings to restore original values.

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| **File Operations** | |
| Ctrl+O | Open image |
| Ctrl+S | Save |
| Ctrl+Shift+S | Save As |
| Ctrl+R | Recent Files |
| Ctrl+Shift+F | Search Library |
| Ctrl+V | Paste from clipboard |
| Ctrl+C | Copy to clipboard |
| Ctrl+P | Print |
| Ctrl+Z | Undo |
| Ctrl+Y | Redo |
| Alt+S | Take Snapshot |
| Ctrl+Shift+E | Bulk Export / Backup |
| **Tool Selection** | |
| V | Select tool |
| A | Arrow tool |
| L | Line tool |
| R | Rectangle tool |
| T | Text tool |
| N | Steps tool |
| Y | Symbols tool |
| H | Highlight tool |
| C | Combine tool |
| F | Fill tool |
| Escape | Deselect tool |
| **Layer Operations** | |
| Ctrl+Click | Add/remove layer from selection |
| Delete | Delete selected layer(s) |
| Right-click | Show context menu |
| **Movement** | |
| Arrow keys | Move selected 10px |
| Ctrl+Arrow | Move selected 1px |
| Shift (while drawing) | Snap to horizontal/vertical |

## Project Structure

```
ssce2/
├── main.js            # Entry point
├── server/            # Backend (Bun)
├── src/               # Frontend (vanilla JS + HTML5 Canvas)
│   ├── index.html     # Main application
│   ├── config/        # defaults.json: default settings
│   ├── js/            # app.js, canvas.js, layers.js, tools/, ui/, utils/
│   └── css/
├── desktop/           # Menu entry and file type
├── icons/             # Application icons
├── packaging/         # Sources for the RPM, Windows and macOS packages
├── scripts/           # Compiles, packages and installs. Also builds src/vendor (Tailwind CSS and libraries)
├── tests/             # unit/ (bun test), e2e/ (Playwright) and desktop/ (needs KDE)
├── CLAUDE.md          # Design, phases and development guidance
└── HISTORY.md         # Development history
```

## Testing

```bash
bun run test       # Unit tests
bun run test:e2e   # Browser tests (first time: bunx playwright install chromium)
bun run test:desktop   # The installed app on an invisible KDE desktop
bun run test:window    # The app in a real window, on any system
```

Use `bun run test` rather than `bun test`: it runs the project's pinned Bun instead of your global one.

## Releasing

`bun run package` makes the packages for the system it runs on, in `dist/`. Linux needs `dpkg-deb`, and `rpmbuild` for the `.rpm`. Windows needs [Inno Setup 6](https://jrsoftware.org/isinfo.php).

GitHub Actions builds them all. Set the version in `package.json` and commit it, run `bun run test:desktop` on KDE, then push a tag such as `v0.9.3`. This tests and packages SSCE2 on each system, and makes a draft release for you to check and publish. To build packages without a release, run the Release workflow by hand.

## Licence

[MIT](Licence.md)

## Credits

Based on [SSCE (Simple Screen Capture Editor)](https://github.com/HamptonNorth/ssce) - the web-based version running on Bun.
