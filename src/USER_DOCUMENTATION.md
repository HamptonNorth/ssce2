# SSCE2 - User Guide

**Version:** 0.9.4 (in development)  
**Last Updated:** December 2026

A simple, powerful screen capture editor for annotating screenshots and images. Add arrows, text, highlights, and more with an intuitive interface.

---

## Table of Contents

1. [Installation](#installation)
2. [Getting Started](#getting-started)
3. [The Interface](#the-interface)
4. [Annotation Tools](#annotation-tools)
5. [Working with Layers](#working-with-layers)
6. [Auto-Save and Recovery](#auto-save-and-recovery)
7. [Saving Your Work](#saving-your-work)
8. [Library & Search](#library--search)
9. [Bulk Export & Backup](#bulk-export--backup)
10. [Keyboard Shortcuts](#keyboard-shortcuts)
11. [Tips & Tricks](#tips--tricks)
12. [Troubleshooting](#troubleshooting)
13. [Appendix: Technical Details](#appendix-technical-details)

---

## Installation

SSCE2 needs one of these browsers, which it uses to show its window: **Brave, Chrome, Chromium or Edge**. Your own tabs, bookmarks and history in that browser are not affected.

Download the file for your system from https://github.com/HamptonNorth/ssce2/releases

### Linux

**Debian, Ubuntu, Mint and similar** - download the `.deb` file, then:

```
cd ~/Downloads
sudo apt install ./ssce2-*.deb
```

**Fedora** - download the `.rpm` file, then:

```
cd ~/Downloads
sudo dnf install ./ssce2-*.rpm
```

**openSUSE** - download the `.rpm` file, then:

```
cd ~/Downloads
sudo zypper install --allow-unsigned-rpm ./ssce2-*.rpm
```

SSCE2 is then in the application menu, under Graphics. To remove it, use `sudo apt remove ssce2`, `sudo dnf remove ssce2` or `sudo zypper remove ssce2`.

If you installed SSCE2 from source before, run `bun run uninstall:app` first. Otherwise your own copy is used instead of the package.

### Windows

1. Download the file ending in `-setup.exe`, and open it.
2. The installer is not signed, so Windows may say "Windows protected your PC". Click **More info**, then **Run anyway**.
3. SSCE2 is then in the Start menu.

It installs for your user only and needs no administrator. To remove it, go to **Settings > Apps > Installed apps**.

### macOS

This needs a Mac with Apple silicon (M1 or later).

1. Download the `.dmg` file, open it, and drag SSCE2 to Applications.
2. Open SSCE2. It is not signed by a registered Apple developer, so macOS refuses the first time. Click **Done**.
3. Go to **System Settings > Privacy & Security**, scroll down to the message about SSCE2, and click **Open Anyway**.

While SSCE2 is open, the Dock shows your browser's icon rather than SSCE2's. To remove SSCE2, drag it from Applications to the Bin.

### Updating

Install the new version the same way, after closing SSCE2. Your settings and drawings are kept, as they are when you remove SSCE2.

### Capturing the Screen

- **Linux:** in SSCE2, choose **File > Capture > Capture Area** or **Capture Window**. See [Capture from the Screen](#opening-an-image).
- **Windows:** press Win+Shift+S and select an area, then press Ctrl+V in SSCE2.
- **macOS:** press Ctrl+Cmd+Shift+4 and select an area, then press Cmd+V in SSCE2.

---

## Getting Started

### Opening an Image

**Method 1: File Menu**
1. Click **File > Open** (or press Ctrl+O)
2. Navigate to your image in the file browser
3. Select the file and click "Open"

**Method 2: Drag and Drop**
- Simply drag an image file from your file manager and drop it onto SSCE2

**Method 3: Paste from Clipboard**
1. Copy an image in another application (screenshot tool, web browser, etc.)
2. In SSCE2, press Ctrl+V
3. If an image is already open, the new one goes below it. See [Several Images in One](#several-images-in-one).

**Method 4: Capture from the Screen (Linux)**
1. Click **File > Capture > Capture Area** or **Capture Window**. Or, without opening SSCE2 first, right-click SSCE2 in the application menu.
2. Select the area, or click the window. Press Escape to cancel.
3. The capture opens as a new image. If you have unsaved changes, SSCE2 asks before replacing them.

*KDE:* this uses Spectacle. SSCE2 minimises while you select. To capture SSCE2 itself, turn off **File > Capture > Minimise SSCE2 First**. This also applies to the keys for adding to the image. See [One key for captures](#one-key-for-captures-kde) to use a key.

#### One Key for Captures (KDE)

SSCE2 can show a small menu of all four kinds of capture when you press a key, such as Print Screen or the camera key on a Logitech keyboard:

1. Open **System Settings > Keyboard > Shortcuts**, click **Add New > Application**, and choose SSCE2.
2. Under SSCE2, find **Choose What to Capture**, click **Add**, and press the key.
3. If KDE says that Spectacle uses the key, choose to reassign it.

Then press the key, choose with the arrow keys, and press Enter. Each kind of capture is also in the list, so you can give it a key of its own.

*GNOME (standard Ubuntu):* every kind of capture opens the desktop's own screenshot screen, where you choose an area, a window or the whole screen. SSCE2 can't move out of the way there, so minimise it first, or start from the application menu. GNOME also keeps a copy in your Screenshots folder.

#### Several Images in One

Open or capture the first image. Then, for each of the others, press Ctrl+V to paste it, or choose **File > Capture > Add Area to Image** or **Add Window to Image** to capture it (Linux).

- Each new image goes below the rest, and the canvas grows to fit it.
- It is already selected, so you can drag it somewhere else straight away, even past the edge: the canvas grows or shrinks to match. The arrow keys move it too.
- Press Delete to remove it, or Ctrl+Z to undo.
- Each image is a layer of its own, and your annotations stay editable.

To put an image exactly beside another, use the [Combine Tool](#combine-tool-c).

The two Add choices are also in the application menu, and can have their own keys on KDE.

### Supported Image Formats

- **Open:** PNG, JPG, JPEG, GIF, WebP, BMP
- **Save:** PNG, JPG
- **Project files:** .ssce (preserves layers for later editing)

---

## The Interface

```
┌─────────────────────────────────────────────────────────────┐
│  File   [Tools]   [Colours]   [Line Style]   [Text Size]    │  Toolbar
├─────────────────────────────────────────────────────────────┤
│  [Tool Settings Panel - appears when tool selected]         │  Property Card
├─────────────────────────────────────────────────────────────┤
│                                                             │
│                                                             │
│                    Your Image Canvas                        │
│                                                             │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│  • filename.png                    800 × 600      Undo Redo │  Status Bar
└─────────────────────────────────────────────────────────────┘
```

### Status Bar Indicators

- **Dot (•) before filename:** You have unsaved changes
- **Dimensions:** Current canvas size in pixels
- **Undo/Redo buttons:** Click to undo or redo actions

### Property Cards

When you select a drawing tool, a settings panel slides down showing options for that tool:

| Tool | Available Settings |
|------|-------------------|
| Arrow | Colour, line style, line width |
| Line | Colour, line style, line width |
| Text | Colour, size |
| Steps | Colour, size |
| Symbols | Symbol picker, size |
| Rectangle | Border colour, fill colour, line style, border width, corner style |
| Highlight | Colour |
| Fill | Colour, what to fill |

---

## Annotation Tools

### Select Tool (V)

Use to select, move, and edit existing annotations.

**Basic Selection:**
- Click any annotation or added image to select it (shows blue outline)
- Drag to move the selected item. If you drag an image past the edge, the canvas grows.
- Press Delete to remove it

**Selecting Multiple Items:**
- Hold Ctrl and click each item
- All selected items move together when dragged
- Press Delete to remove all selected items

**Smart Guides (Alignment Snapping):**
- When dragging objects, magenta dashed lines appear when edges or centres align with other objects or the canvas centre
- Objects snap to alignment automatically (threshold: 6px)
- Hold Ctrl while dragging to disable snapping temporarily
- Works with multi-select (uses combined bounding box)
- Configure via Settings JSON: `smartGuides.enabled`, `snapThreshold`, `guideColor`

**Right-Click Menu:**
- Right-click any selected item for quick actions:
  - Bring to Front / Send to Back
  - Flatten Selected (merge multiple items)
  - Delete

### Arrow Tool (A)

Draw arrows to point out features in your image.

**How to Draw:**
1. Click and hold where you want the arrow to start
2. Drag to where you want the arrowhead
3. Release the mouse button

**Tip:** Hold Shift while drawing to snap to perfectly horizontal or vertical.

### Line Tool (L)

Draw straight lines without arrowheads.

**How to Draw:**
1. Click and hold at the starting point
2. Drag to the end point
3. Release the mouse button

### Rectangle Tool (R)

Draw rectangles to frame or highlight areas.

**How to Draw:**
1. Click and hold at one corner
2. Drag to the opposite corner
3. Release the mouse button

**Options in Property Card:**
- Border colour and fill colour
- Line style: solid, dashed, or dotted
- Corner style: square or rounded

### Text Tool (T)

Add text labels and annotations.

**How to Add Text:**
1. Click where you want the text
2. Type your text (press Enter for new lines)
3. Click outside the text area or press Escape when done

### Steps Tool (N)

Add numbered circles for step-by-step instructions.

**How to Use:**
1. Choose a colour, and a size: 16, 24, 36 or 48 pixels
2. Click to place step 1
3. Click again to place step 2, and so on up to 20

**Right-click** on the canvas to change the next step number.

### Symbols Tool (Y)

Add emoji symbols for visual indicators.

**How to Use:**
1. Select a symbol from the property card grid
2. Choose a size: 16, 24, 36 or 48 pixels
3. Click on the canvas to place it

**Changing the list:** click **Edit Symbols**. Click a symbol to remove it, or type or paste new ones and click **Add**. **Standard Symbols** brings back the original 40.

Any emoji works. Your system has a list of them: press Meta+. (full stop) on KDE, Windows+. on Windows, or Ctrl+Cmd+Space on macOS. You can also copy them from a site such as [Emojipedia](https://emojipedia.org).

Each system draws emoji in its own style, so a symbol can look different if you open the `.ssce` file on another computer. Windows shows country flags as letters. Exported images look the same everywhere.

### Highlight Tool (H)

Draw semi-transparent rectangles to highlight areas.

**How to Use:**
1. Click and drag to draw a highlight rectangle
2. The highlight is semi-transparent (30% opacity)

**Tip:** Yellow is the classic highlighter colour, but any colour works.

### Redact Tool

Hide names, faces, passwords and other private details.

**How to Use:**
1. Choose Redact from the More Tools menu
2. Choose **Pixelate** or **Solid Block**
3. Drag over what you want to hide. It is hidden as you drag.
4. To adjust the area, drag it, its handles, or use the arrow keys. To hide something else, start dragging outside the area.

Use **Solid Block** for passwords, account numbers and anything else that matters. Pixelated text can sometimes be worked out. Pixelate is best for faces and general detail.

Redact changes the image itself, so what you hid is not in the saved file, even in a `.ssce` file. Ctrl+Z brings it back until you close the drawing. These are not changed:
- **Text, arrows and other annotations** stay visible and can still be edited. Delete any that give something away.
- **Snapshots** you took earlier still show the original, and are saved in the `.ssce` file. Redact before you take a snapshot.
- **The file you opened** stays as it was until you save over it.

### Combine Tool (C)

Merge two images together side-by-side or stacked. The canvas grows to hold both, whatever their sizes.

**How to Use:**
1. Open your first image
2. Choose the Combine tool, then press Ctrl+V to paste the second image, or drop it onto the canvas
3. Choose position: Above, Below, Left, or Right
4. Fine-tune with the arrow keys (Shift for 10px), then press Enter to confirm or Escape to cancel

### Fill Tool (F)

Fill the transparent (checkerboard) parts of your image with a colour.

**How to Use:**
1. Choose a colour
2. Click the image. Everything transparent is filled, however many gaps there are.

The fill lies behind all your images. You can still move them, and if the canvas grows, the new space is filled too. Click again with another colour to change it, or click **Remove Fill**.

### Fade Edges Tool

Fade edges to transparent for seamless embedding in documents.

**How to Use:**
1. Click the edge buttons to select which edges to fade
2. Drag the handles to adjust fade width
3. Press Ctrl+Enter to apply, or Escape to cancel

### Borders Tool

Add borders around your entire image.

**How to Use:**
1. Select Borders from the More Tools menu
2. Adjust width, colour, and corner radius
3. Click Apply

---

## Working with Layers

Every annotation you add creates a new layer. This means:

- **Your original image is never modified** - annotations sit on top
- **You can undo while you work** - and after reopening a .ssce file, Undo removes one layer at a time from the top (Redo puts it back). Moves, deletions and other edits from earlier sessions can't be undone.
- **You can rearrange order** - put text in front of arrows, etc.
- **You can edit individual items** - move, resize, or delete

### Changing Layer Order

If an annotation is hidden behind another:
1. Select the item you want to move
2. Right-click and choose:
   - **Bring to Front** - move to very top
   - **Bring Forward** - move up one level
   - **Send Backward** - move down one level
   - **Send to Back** - move to very bottom

### Flattening Layers

**Flatten All** (File menu): Merges everything into a single image. Use before final export.

**Flatten Selected** (right-click menu): Merges only selected items. Useful for grouping related annotations together.

---

## Auto-Save and Recovery

SSCE2 automatically saves your work in the background to protect against crashes and unexpected closures.

### How Auto-Save Works

- After 30 seconds of inactivity, SSCE automatically saves your current session
- Auto-save files are stored in a temporary location (`~/.ssce-temp/` on Linux, `%APPDATA%\.ssce-temp\` on Windows)
- The auto-save is updated each time you stop working for 30 seconds
- Auto-save files are deleted when you save normally or close the app cleanly

### Crash Recovery

If SSCE closes unexpectedly (crash, power loss, etc.):

1. On next launch, SSCE will detect the recovery file
2. A dialog will appear offering to recover your work
3. Choose **Recover** to restore your session, or **Discard** to start fresh

**Note:** After recovery, Undo removes one layer at a time, as in a reopened file. The full edit history from before the crash is not preserved.

### Snapshots for Extra Protection

For important work, use **Snapshots** to create recovery points you control:

- Snapshots are saved inside your .ssce project file
- You can view and restore any snapshot later
- Snapshots persist even after closing and reopening the file

**Snapshot Reminder:** After approximately 20 edits, SSCE will prompt you to take a snapshot. You can:
- **Take Snapshot** - Create a recovery point now
- **Remind Later** - Ask again after more edits
- **Don't Remind** - Disable reminders for this session

**What counts as an edit:**
- Adding any annotation (arrow, text, shape, etc.)
- Moving or resizing an existing annotation
- Deleting an annotation
- Combining images

**Tip:** You can adjust or disable the snapshot reminder by changing `snapshotReminderEdits` in the settings (set to 0 to disable).

### Creating a Snapshot Manually

1. Click **File > Add Snapshot** (or use the snapshot button)
2. Enter a title and optional description
3. Click **Save**

### Viewing and Restoring Snapshots

1. Click **File > View Snapshots**
2. Browse through your saved snapshots
3. Click **Restore This Snapshot** to replace your layers with that flat picture. You can undo this until you close the file.

---

## Saving Your Work

### Quick Save (Ctrl+S)

Saves to the current file, overwriting it.

### Save As (Ctrl+Shift+S)

Opens a save dialog where you can:
- Choose a new filename
- Select a different folder
- Choose format (PNG or JPG)

### Saving as .ssce (Project File)

The .ssce format preserves all your layers, so you can:
- Close the file and come back later
- Continue editing with all annotations still separate
- Make changes without starting over

**To save as .ssce:**
1. Click File > Save As
2. Choose "SSCE Files" in the format dropdown
3. Enter a filename and click Save

### Saving for Sharing

For sharing with others, save as PNG or JPG:
- **PNG** - Best quality, supports transparency
- **JPG** - Smaller file size, good for photos

---

## Library & Search

SSCE2 maintains a library of your .ssce files, making it easy to find and reopen previous work.

### Recent Files

Access your recently opened files via **File > Recent Files** or press **Ctrl+R**.

The Recent Files dialog shows:
- Thumbnail preview of each file
- Filename and title
- Last modified date
- Snapshot count (shown as a badge)

Click any file to open it immediately.

**Rebuild from Library:** If your recent files list is incomplete (e.g., after migrating from another computer), click the "Rebuild from Library" button to scan your library folder and re-index all .ssce files.

### Search Library

For larger collections, use **File > Search Library** or press **Ctrl+Shift+F** to search across all your .ssce files.

**Search options:**
- **Text search** - Matches filename, title, summary, and keywords
- **Date range** - Filter by modification date (From/To)

The search uses full-text indexing, so partial matches work (typing "scr" finds "screenshot").

**Date format:** Enter dates in your local format (e.g., 15/1/2026 for UK, 1/15/2026 for US). The placeholder shows an example in your locale.

### Library Location

By default, .ssce files are saved to your library folder organised by year-month (e.g., `2026-01/`).

Configure the library path in **Settings** (gear icon in toolbar) under `paths.libraryPath`.

---

## Bulk Export & Backup

SSCE2 can batch-export your .ssce files to standard image formats, or back them up as a ZIP archive. Open via **File > Bulk Export / Backup** or press **Ctrl+Shift+E**.

The dialog has two modes, selectable at the top:

### Mode 1: Export as Images (PNG/JPEG)

Converts .ssce files to standard image formats for sharing or archiving outside SSCE.

**How to use:**
1. Select **Export as images (PNG/JPEG)** mode
2. Browse to your source folder containing .ssce files
3. Use the date filter to narrow down which files to export:
   - **All files** - exports everything
   - **This month / Last month** - quick filters with file counts shown
   - **Custom range** - pick start and end dates
   - **Select months** - tick individual months from a list
4. Choose the image format:
   - **PNG** - lossless, supports transparency
   - **JPEG** - smaller files, no transparency
   - **Auto** - PNG if the image has transparency, JPEG otherwise
5. Optionally tick **Include snapshots as separate files** to export each snapshot as its own image
6. Choose output type:
   - **Export to folder** - saves individual image files to a folder
   - **Export to ZIP archive** - bundles all images into a single ZIP
7. For ZIP output, the filename is auto-suggested with a timestamp (e.g. `ssce-backup-2026-01-2026-01-31-14-30.zip`). The full output path is shown below the filename field.
8. Optionally tick **Organize by month** to create subfolders (e.g. `2026-01/`) within the ZIP or output folder
9. Click **Export**

A progress bar shows file-by-file status during export.

### Mode 2: Backup .ssce Files to ZIP

Bundles your raw .ssce project files into a ZIP archive for portable backup. No rendering or conversion is performed - the original files are copied directly.

**How to use:**
1. Select **Backup .ssce files to ZIP** mode
2. Browse to your source folder
3. Use the date filter to select which files to include
4. Enter a ZIP filename (auto-suggested with timestamp) or click Browse to choose a save location
5. Optionally tick **Organize by month** for subfolder structure within the ZIP
6. Click **Backup**

The ZIP is saved to the source folder by default. The full output path is displayed below the filename field.

### Tips

- The ZIP filename includes a timestamp so you can run backups repeatedly without overwriting previous ones
- Use monthly backups (filter by "Last month") as part of a regular archiving workflow
- The output path is always shown so you know exactly where the file will be written

---

## Keyboard Shortcuts

On macOS, use Cmd instead of Ctrl for the file and editing shortcuts.

### File Operations

| Shortcut | Action |
|----------|--------|
| Ctrl+N | New canvas |
| Ctrl+O | Open file |
| Ctrl+S | Save |
| Ctrl+Shift+S | Save As |
| Ctrl+R | Recent Files |
| Ctrl+Shift+F | Search Library |
| Alt+S | Take Snapshot |
| Ctrl+Shift+E | Bulk Export / Backup |
| Ctrl+C | Copy to clipboard |
| Ctrl+V | Paste from clipboard |
| Ctrl+Z | Undo |
| Ctrl+Y | Redo |
| Ctrl+P | Print |


### Tool Selection

| Key | Tool |
|-----|------|
| V | Select |
| A | Arrow |
| L | Line |
| R | Rectangle |
| T | Text |
| N | Steps (numbers) |
| Y | Symbols |
| H | Highlight |
| C | Combine |
| F | Fill |
| Escape | Deselect tool |

### Editing

| Shortcut | Action |
|----------|--------|
| Delete | Delete selected |
| Arrow keys | Move selected 10px |
| Ctrl+Arrow | Move selected 1px |
| Ctrl+Click | Add to selection |
| Shift+Drag | Snap to horizontal/vertical |

### Quick Reference Card

```
FILE                TOOLS              EDITING
────────────────────────────────────────────────
Ctrl+N  New         V  Select          Del    Delete
Ctrl+O  Open        A  Arrow           ←→↑↓   Move 10px
Ctrl+S  Save        L  Line            Ctrl+← Move 1px
Ctrl+Z  Undo        R  Rectangle       Ctrl+Click Multi-select
Ctrl+Y  Redo        T  Text            Shift+Drag Snap axis
Ctrl+C  Copy        N  Steps
Ctrl+V  Paste       Y  Symbols
Ctrl+P  Print       H  Highlight
```

---

## Tips & Tricks

### 1. Draw Straight Lines

Hold **Shift** while drawing arrows or lines to snap them perfectly horizontal or vertical.

### 2. Group Related Annotations

If you've added an arrow and text label together:
1. Select both (Ctrl+click each)
2. Right-click > Flatten Selected
3. Now they move as one unit

### 3. Match Any Colour on Your Screen

1. Choose a tool that has colours, such as Arrow or Fill
2. Click the eyedropper, the last button in the row of colours
3. Click the colour you want, in your image or anywhere else on the screen. Press Escape to cancel.

If SSCE2 covers the colour you want, hold Shift when you click the eyedropper. SSCE2 then minimises until you have picked (KDE only).

### 4. Quick Layer Reordering

Text hidden behind an arrow? Select the text and press **Ctrl+]** to bring it to front instantly.

### 5. Keyboard-Driven Workflow

For speed, learn the tool shortcuts:
1. Press **A** for Arrow
2. Draw your arrow
3. Press **T** for Text
4. Click and type
5. Press **V** to Select
6. Press **Ctrl+S** to Save

### 6. Create Before/After Comparisons

1. Open your "before" image
2. Press **C** for Combine, then paste your "after" image (Ctrl+V)
3. Choose "Right", then press Enter
4. Both images appear side-by-side
5. Add arrows pointing to differences

### 7. Use Undo Freely

SSCE has unlimited undo. Don't be afraid to experiment - you can always press Ctrl+Z to go back.

### 8. Save Early, Save Often

Press Ctrl+S regularly to save your work. The dot (•) in the status bar reminds you when you have unsaved changes.

### 9. Toggle Background for Dark Images

When editing dark screenshots (terminal, dark mode apps), the default dark background can make edges hard to see.

**Right-click on the background area** (outside the canvas) to toggle between light and dark backgrounds for better contrast.

SSCE will also show a helpful tip when it detects you've loaded a dark image.

---

## Troubleshooting

### Image Won't Open

**Possible causes:**
- File format not supported (try PNG, JPG, or GIF)
- File is corrupted
- File permissions prevent access

**Try:** Drag and drop the image directly onto SSCE2 instead of using File > Open.

### Can't Select an Annotation

1. Make sure you're using the Select tool (press V)
2. Click directly on the annotation, not empty space
3. For arrows and lines, try clicking the line itself or the drag points

### Annotations Disappeared After Closing

If you closed without saving, annotations are lost. Always save your work:
- Use Ctrl+S to save regularly
- Save as .ssce to preserve layers for later editing

### Application Won't Start

1. Check that a Chromium-based browser (Brave, Chrome, Chromium or Edge) is installed
2. On Linux, run `ssce2` from a terminal to see any error message
3. To use a particular browser, set the environment variable `SSCE2_BROWSER` to the full path of its program

---

## Frequently Asked Questions

**Can I edit images saved as PNG later?**

Once you save as PNG (or JPG), annotations become permanent pixels. To keep editing later, save as .ssce format which preserves layers.

**What's the difference between Save and Save As?**

- **Save** overwrites the current file
- **Save As** lets you choose a new filename and location

**Can I open SSCE files in other applications?**

No, .ssce files are specific to SSCE2. Export as PNG or JPG to share with others.

**Is there a size limit for images?**

SSCE works best with images under 4000x4000 pixels. Larger images may be slow to edit.

**Can I use SSCE for batch editing?**

SSCE edits one image at a time, but you can batch-export your .ssce files to PNG/JPEG or back them up as a ZIP using **File > Bulk Export / Backup** (Ctrl+Shift+E).

---

## Getting Help

- **Bug Reports:** https://github.com/HamptonNorth/ssce2/issues
- **Feature Requests:** Open an issue with [Feature Request] in the title

---

## Appendix: Technical Details

*This section is for advanced users and system administrators.*

### System Requirements

- 64-bit processor
- A Chromium-based browser: Brave, Chrome, Chromium or Edge. On Linux, browsers installed with Flatpak are not found.
- On Linux, `kdialog` or `zenity` for file dialogs. The packages install one if needed.

### File Locations

| | Settings and library | Browser profile |
|---|---|---|
| Linux | `~/.config/ssce2/` | `~/.local/share/ssce2/`, or `~/snap/<browser>/common/ssce2/` for a browser installed as a snap |
| Windows | `%APPDATA%\ssce2\` | in the same folder |
| macOS | `~/Library/Application Support/ssce2/` | in the same folder |

Auto-saved work is in `.ssce-temp` in your home folder on every system.

### Command Line Usage (Linux)

```
ssce2                    # Open with empty canvas
ssce2 /path/to/image.png # Open specific image
```

### Building from Source

See the project README at https://github.com/HamptonNorth/ssce2 for build instructions.

---

**Version History:**
- SSCE2 v0.9.4 (in development): Finished text stays exactly where it was typed, SSCE2 can capture its own window
- SSCE2 v0.9.3: 10 palette colours, selection boxes that fit, text starts where you click, the first item on a blank canvas can be moved, positioning with the arrow keys is one undo
- SSCE2 v0.9.2: Every button and field has a name for screen readers
- SSCE2 v0.9.1: Redact tool, 40 symbols and a way to change them, steps up to 20, larger symbols and steps, Fill covers everything transparent, colour picking from the whole screen, added images are placed automatically
- SSCE2 v0.9.0: Rebuilt as a Bun executable with a Chromium app window. Its version numbers start again, so the versions below are of the earlier SSCE Desktop.
- v1.4.0 (Feb 2026): Canvas resize handles, fill tool, about dialog, open with file arg, single-instance
- v1.3.0 (Jan 2026): Bulk export & backup, print positioning, testing foundation, macOS build
- v1.2.0 (Jan 2026): Library search with SQLite/FTS5, canvas background toggle, locale-aware dates
- v1.0.0 (Jan 2026): Initial Tauri desktop release with native file dialogs

**License:** MIT

