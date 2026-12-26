import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test } from "./fixtures.js";

const layers = (page) => page.evaluate(() => import("/js/state.js").then((m) => m.modules.layerManager.getLayers().length));

/** The user's own settings file, in a test's home folder */
const settingsFile = (home) => join(home, { win32: "AppData/Roaming", darwin: "Library/Application Support" }[process.platform] || ".config", "ssce2/defaults.json");

const canvasSize = (page) => page.evaluate(() => [document.getElementById("main-canvas").width, document.getElementById("main-canvas").height]);
/** Where each image is on the canvas: [x, y] */
const imagePositions = (page) => page.evaluate(() => import("/js/state.js").then((m) => m.modules.layerManager.getLayers().filter((l) => l.type === "image").map((l) => [l.data.x, l.data.y])));

/** A PNG of one colour, as base64 */
const makePng = (page, width, height) => page.evaluate(([width, height]) => {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const c = canvas.getContext("2d");
  c.fillStyle = "#00ff00";
  c.fillRect(0, 0, width, height);
  return canvas.toDataURL().split(",")[1];
}, [width, height]);

/** Press Ctrl+V with this image on the clipboard */
const paste = (page, png) => page.evaluate((data) => {
  const clipboardData = new DataTransfer();
  clipboardData.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], "b.png", { type: "image/png" }));
  document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true }));
}, png);

/** Draw a line, which adds one layer */
async function drawLine(page) {
  await page.click("#btn-tool-line");
  const canvas = page.locator("#main-canvas");
  await canvas.hover({ position: { x: 20, y: 20 } }); // Waits for the canvas to stop moving as the tool's panel opens
  await page.mouse.down();
  await canvas.hover({ position: { x: 90, y: 70 } });
  await page.mouse.up();
}

test("starts empty, styled, with no errors or internet access", async ({ page, launch }) => {
  await launch();
  await expect(page.locator("#main-canvas")).toBeVisible();
  await expect(page.locator("body")).toHaveCSS("background-color", "oklch(0.21 0.034 264.665)");
  await expect(page.locator("#dialog-print")).toBeHidden();
  await expect(page.locator("#app-version")).toHaveText(/^(v\d+\.|Built: )/);
});

test("every button and field has a name for screen readers", async ({ page, launch }) => {
  await launch();
  const nameless = await page.evaluate(() => [
    ...[...document.querySelectorAll("button:not(#btn-selected-more-tool)")].filter((e) => !(e.ariaLabel || e.title || e.textContent.trim())), // That one gets its title when it is shown
    ...[...document.querySelectorAll("input, select, textarea")].filter((e) => !(e.labels.length || e.ariaLabel || e.title || e.placeholder)),
  ].map((e) => e.outerHTML.slice(0, 120)));
  expect(nameless).toEqual([]);
});

test("open, draw, save, then find it in Recent Files and Search", async ({ page, launch, home, choose }) => {
  await launch(join(home, "pic.png"));
  await expect(page.locator("#filename")).toHaveText("pic.png");
  await expect(page.locator("#dimensions")).toContainText("128");
  await drawLine(page);
  expect(await layers(page)).toBe(2);

  const saved = join(home, "lib", "my drawing.ssce");
  const asked = choose(saved);
  await page.keyboard.press("Control+s");
  await expect(page.locator("#filename")).toHaveText("my drawing.ssce");
  expect(asked[0].defaultPath).toMatch(/Pictures[\\/]ssce-library[\\/]\d{4}-\d\d[\\/]pic\.ssce$/);
  expect(JSON.parse(readFileSync(saved, "utf8")).layers).toHaveLength(2);

  // A second save goes to the same file without asking
  await drawLine(page);
  await page.keyboard.press("Control+s");
  await expect.poll(() => JSON.parse(readFileSync(saved, "utf8")).layers.length).toBe(3);
  expect(asked).toHaveLength(1);

  await page.keyboard.press("Control+n");
  await expect.poll(() => layers(page)).toBe(0);
  await page.click("#file-menu-btn");
  await page.click("#menu-recent-files");
  await page.locator("#recent-files-grid [data-path]").click();
  await expect.poll(() => layers(page)).toBe(3);

  await page.click("#file-menu-btn");
  await page.click("#menu-search-library");
  await page.fill("#search-library-query", "drawing");
  await page.click("#search-library-btn");
  await expect(page.locator("#search-library-grid")).toContainText("my drawing");
});

test("open and export through file dialogs", async ({ page, launch, home, choose }) => {
  await launch();
  choose(null); // Cancelled
  await page.keyboard.press("Control+o");
  expect(await layers(page)).toBe(0);

  choose(join(home, "pic.png"));
  await page.keyboard.press("Control+o");
  await expect(page.locator("#filename")).toHaveText("pic.png");

  const png = join(home, "out.png");
  choose(png);
  await page.keyboard.press("Control+e");
  await expect(page.locator("#toast-container")).toContainText("Exported: out.png");
  expect(readFileSync(png).readUInt32BE(16)).toBe(128); // Width in the PNG header
  await expect(page.locator(".dialog-cover")).toHaveCount(0);
});

test("copy, then paste with Ctrl+V", async ({ page, launch, home, context }) => {
  await launch(join(home, "pic.png"));
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await expect(page.locator("#filename")).toHaveText("pic.png");
  await page.keyboard.press("Control+c");
  await expect(page.locator("#toast-container")).toContainText("copied");
  await page.keyboard.press("ControlOrMeta+v");
  await expect.poll(() => layers(page)).toBe(2);
  expect(await canvasSize(page)).toEqual([128, 256]);
});

test("offers to recover work after a crash, with the right date", async ({ page, launch, home, choose }) => {
  await launch(join(home, "pic.png"));
  await drawLine(page);
  const saved = join(home, "crash.ssce");
  choose(saved);
  await page.keyboard.press("Control+s");
  await expect.poll(() => existsSync(saved)).toBe(true);

  const temp = join(home, ".ssce-temp/autosave_mkmkxbxy1kowd_crash.ssce");
  writeFileSync(temp, readFileSync(saved));
  utimesSync(temp, new Date("2026-03-04T12:00:00"), new Date("2026-03-04T12:00:00"));
  await page.reload();
  await expect(page.locator("#dialog-choice")).toContainText("2026");
  await page.locator("#choice-buttons").getByText("Recover").click();
  await expect.poll(() => layers(page)).toBe(2);
  await expect.poll(() => existsSync(temp)).toBe(false);
  await page.keyboard.press("Control+z");
  await expect.poll(() => layers(page)).toBe(1);
});

test("settings: edit, save and reset", async ({ page, launch, home }) => {
  await launch();
  const file = settingsFile(home);
  const open = async () => {
    await page.click("#btn-settings");
    await page.click("#menu-edit-settings");
    await expect(page.locator("#settings-path")).toContainText(file);
    await expect(page.locator("#settings-json-editor")).toBeVisible(); // Once the settings have loaded
  };
  await open();
  const settings = JSON.parse(await page.inputValue("#settings-json-editor"));
  settings.canvas.defaultWidth = 640;
  await page.fill("#settings-json-editor", JSON.stringify(settings));
  await page.click("#settings-save");
  await page.click("#confirm-ok"); // Restart now
  await expect(page.locator("#dimensions")).toContainText("640");
  expect(JSON.parse(readFileSync(file, "utf8")).canvas.defaultWidth).toBe(640);

  await open();
  await page.click("#settings-reset");
  await page.click("#confirm-ok");
  await expect.poll(() => existsSync(file)).toBe(false);
});

test("backs up a folder to a ZIP", async ({ page, launch, home, choose }) => {
  await launch(join(home, "pic.png"));
  await expect(page.locator("#filename")).toHaveText("pic.png");
  choose(join(home, "Pictures/ssce-library/a_2026-03-04.ssce"));
  await page.keyboard.press("Control+s");
  await expect(page.locator("#filename")).toHaveText("a_2026-03-04.ssce");

  await page.keyboard.press("Control+Shift+E");
  await expect(page.locator("#bulk-export-file-count")).toHaveText("Found: 1 .ssce file");
  await page.click("#bulk-export-btn");
  const zips = () => readdirSync(home, { recursive: true }).filter((f) => f.endsWith(".zip"));
  await expect.poll(zips).toHaveLength(1);
  expect(readFileSync(join(home, zips()[0])).subarray(0, 2).toString()).toBe("PK");
});

test("snapshots, About and Help", async ({ page, launch, home }) => {
  await launch(join(home, "pic.png"));
  await expect(page.locator("#filename")).toHaveText("pic.png");
  await page.keyboard.press("Alt+s");
  await page.click("#front-matter-confirm");
  await page.click("#file-menu-btn");
  await page.click("#menu-view-snapshots");
  await expect(page.locator("ssce-snapshot-carousel img.snapshot-image")).toBeVisible();
  await page.click("#view-snapshots-close");

  await page.click("#btn-settings");
  await page.click("#menu-about");
  await expect(page.locator("#about-content")).toContainText(/SSCE2 v\d+\.[\s\S]+Chromium \d+/);
  await page.locator("#dialog-about [data-action=close]").click();

  page.on("dialog", (d) => d.accept());
  await page.getByText("Help", { exact: true }).click();
  await expect(page.locator("#markdown-content h1")).toHaveText("SSCE2 - User Guide");
});

for (const how of ["pasted", "dropped"]) {
  test(`combine with a ${how} image`, async ({ page, launch, home, context }) => {
    const size = () => page.evaluate(() => [document.getElementById("main-canvas").width, document.getElementById("main-canvas").height]);
    const image = readFileSync(join(home, "pic.png")).toString("base64");
    const addSecond = async () => {
      if (how === "pasted") {
        await page.keyboard.press("c");
        await expect(page.locator("#toast-container")).toContainText("paste the second image");
        await page.keyboard.press("ControlOrMeta+v");
      } else {
        await page.evaluate((data) => {
          const dataTransfer = new DataTransfer();
          dataTransfer.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], "b.png", { type: "image/png" }));
          document.getElementById("canvas-container").dispatchEvent(new DragEvent("drop", { dataTransfer, bubbles: true }));
        }, image);
        await page.getByRole("button", { name: "Combine Images" }).last().click();
      }
      await expect(page.locator("#dialog-combine")).toBeVisible();
    };

    await launch(join(home, "pic.png"));
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await expect(page.locator("#filename")).toHaveText("pic.png");
    await page.keyboard.press("Control+c");
    await expect(page.locator("#toast-container")).toContainText("copied");
    await drawLine(page);
    const line = () => page.evaluate(() => import("/js/state.js").then((m) => m.modules.layerManager.getLayers()[1].data.startX));
    const lineX = await line();

    // Escape puts everything back, including the line that moved to make room
    await addSecond();
    await page.click('#dialog-combine [data-position="left"]');
    await expect.poll(size).toEqual([256, 128]);
    expect(await line()).toBe(lineX + 128);
    await page.keyboard.press("Escape");
    await expect.poll(size).toEqual([128, 128]);
    expect(await layers(page)).toBe(2);
    expect(await line()).toBe(lineX);

    await addSecond();
    await page.click('#dialog-combine [data-position="left"]');
    await page.keyboard.press("Enter");
    await expect.poll(size).toEqual([256, 128]);
    expect(await layers(page)).toBe(3);

    await page.keyboard.press("Control+z");
    await expect.poll(() => layers(page)).toBe(2);
    await expect.poll(size).toEqual([128, 128]);
    expect(await line()).toBe(lineX);
  });
}

test("a submenu stays open when the pointer slips off it and straight back", async ({ page, launch }) => {
  await launch();
  await page.click("#file-menu-btn");
  await page.locator(".submenu-trigger", { hasText: "Export" }).hover();
  const item = await page.locator("#menu-export-png").boundingBox();
  await page.mouse.move(item.x + 20, item.y + 10);
  await page.mouse.move(900, 500);
  await page.mouse.move(item.x + 20, item.y + 10);
  await page.waitForTimeout(300); // Longer than the submenu takes to close
  await expect(page.locator("#menu-export-png")).toBeVisible();
  await page.mouse.move(900, 500);
  await expect(page.locator("#menu-export-png")).toBeHidden();
});

test("Paste in the menu suggests Ctrl+V when the browser blocks it", async ({ page, launch, home }) => {
  await launch(join(home, "pic.png"));
  await page.evaluate(() => (navigator.clipboard.read = () => Promise.reject(new DOMException("Read permission denied.", "NotAllowedError"))));
  await page.click("#file-menu-btn");
  await page.click("#menu-paste");
  await expect(page.locator("#toast-container")).toContainText("Press Ctrl+V instead");
});

test("a screen capture opens as a new image, asking first if changes would be lost", async ({ page, launch, home }) => {
  test.skip(process.platform !== "linux", "Only Linux has the Capture menu");
  await launch(join(home, "pic.png"));
  copyFileSync(join(home, "pic.png"), join(home, "capture.png"));
  let answer = { value: join(home, "capture.png") };
  await page.route("**/command/capture_screen", (route) => route.fulfill({ json: answer }));
  const capture = async (kind) => {
    await page.click("#file-menu-btn");
    await page.hover("#submenu-capture-container");
    await page.click(`#menu-capture-${kind}`);
  };
  const name = page.locator("#filename");

  await capture("area"); // Nothing to lose, so no question
  await expect(name).toHaveText("capture.png");
  expect(await layers(page)).toBe(1);

  await page.evaluate(() => import("/js/state.js").then((m) => (m.state.hasUnsavedChanges = true)));
  answer = { value: join(home, "pic.png") };
  await capture("window");
  await page.click("#confirm-cancel");
  await expect(name).toContainText("capture.png");
  await capture("window");
  await page.click("#confirm-ok");
  await expect(name).toHaveText("pic.png");

  answer = { value: null }; // Cancelled
  await capture("area");
  await expect(page.locator(".dialog-cover")).toHaveCount(0);
  await expect(name).toHaveText("pic.png");
  answer = { error: "Install Spectacle" };
  await capture("area");
  await expect(page.locator("#toast-container")).toContainText("Install Spectacle");
});

test("more captures can be added to the image", async ({ page, launch, home }) => {
  test.skip(process.platform !== "linux", "Only Linux has the Capture menu");
  const size = () => canvasSize(page);
  await launch();
  await page.route("**/command/capture_screen", (route) => route.fulfill({ json: { value: join(home, "pic.png") } }));
  const add = async (kind) => {
    await page.click("#file-menu-btn");
    await page.hover("#submenu-capture-container");
    await page.click(`#menu-add-${kind}`);
  };
  await add("area"); // Nothing is open yet, so it opens
  await expect.poll(size).toEqual([128, 128]);
  await drawLine(page);

  // Each goes below the one before, without a question
  await add("area");
  await expect.poll(size).toEqual([128, 256]);
  await add("window");
  await expect.poll(size).toEqual([128, 384]);
  expect(await layers(page)).toBe(4); // The line can still be edited
  await page.keyboard.press("Control+z");
  await expect.poll(size).toEqual([128, 256]);

  // While the Combine tool waits for Enter: what it placed is kept
  await page.keyboard.press("c");
  await paste(page, readFileSync(join(home, "pic.png")).toString("base64"));
  await page.click('#dialog-combine [data-position="right"]');
  await expect.poll(size).toEqual([256, 256]);
  await add("area");
  await expect.poll(size).toEqual([256, 384]);
  expect(await layers(page)).toBe(5);
});

test("a pasted image can be dragged anywhere, and the canvas follows", async ({ page, launch, home, choose }) => {
  await launch(join(home, "pic.png")); // 128 x 128
  await expect(page.locator("#filename")).toHaveText("pic.png");
  const size = () => canvasSize(page);
  const png = await makePng(page, 100, 60);
  const green = (x, y) => page.evaluate(([x, y]) => {
    const [r, g, b] = document.getElementById("main-canvas").getContext("2d").getImageData(x, y, 1, 1).data;
    return g > 250 && r < 5 && b < 5; // Brave changes colours slightly when a page reads them
  }, [x, y]);
  /** Drag by an exact distance. Ctrl turns snapping off, so press it after the image is held. */
  const drag = async (from, dx, dy) => {
    const canvas = page.locator("#main-canvas");
    await canvas.hover({ position: { x: from[0], y: from[1] } });
    const box = await canvas.boundingBox();
    await page.mouse.move(box.x + from[0], box.y + from[1]);
    await page.mouse.down();
    await page.keyboard.down("Control");
    await page.mouse.move(box.x + from[0] + dx, box.y + from[1] + dy, { steps: 3 });
    const shown = await page.locator(".dragged-image").count();
    await page.mouse.up();
    await page.keyboard.up("Control");
    await expect(page.locator(".dragged-image")).toHaveCount(0);
    return shown;
  };

  await paste(page, png);
  await expect.poll(size).toEqual([128, 188]);
  expect(await imagePositions(page)).toEqual([[0, 0], [0, 128]]);
  await expect(page.locator("#filename")).toHaveText("• pic.png");

  // From below to the right. The pointer leaves the canvas, and the room below is not needed any more.
  expect(await drag([50, 158], 140, -128)).toBe(1); // Visible outside the canvas too
  await expect.poll(size).toEqual([240, 128]);
  expect(await imagePositions(page)).toEqual([[0, 0], [140, 0]]);
  // Past the top left corner
  await drag([190, 30], -160, -20);
  await expect.poll(size).toEqual([148, 148]);
  expect(await imagePositions(page)).toEqual([[20, 20], [0, 0]]);
  // It is all there, and the selection is not part of the image
  for (const [x, y] of [[1, 1], [98, 1], [1, 58], [98, 58]]) expect(await green(x, y), `${x},${y}`).toBe(true);
  expect(await page.evaluate(() => document.getElementById("selection-canvas").getContext("2d").getImageData(0, 0, 148, 148).data.some((v) => v > 0))).toBe(true);

  await page.keyboard.press("Control+z");
  await expect.poll(size).toEqual([240, 128]);
  await page.keyboard.press("Control+z");
  await expect.poll(size).toEqual([128, 188]);
  await page.keyboard.press("Control+y");
  await expect.poll(size).toEqual([240, 128]);
  // The arrow keys do the same
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowRight");
  await expect.poll(size).toEqual([250, 128]);
  await page.keyboard.press("Control+z");
  await expect.poll(size).toEqual([240, 128]);

  // Something drawn in the new room keeps it
  await page.click("#btn-tool-line");
  await drag([150, 90], 60, 20);
  await expect.poll(() => layers(page)).toBe(3);
  await page.keyboard.press("v");
  await page.locator("#main-canvas").click({ position: { x: 190, y: 20 } });
  await page.keyboard.press("Delete");
  await expect.poll(() => layers(page)).toBe(2);
  const [width, height] = await size();
  expect(width).toBeGreaterThanOrEqual(210);
  expect(width).toBeLessThan(240);
  expect(height).toBe(128);
  // Nothing needs it now
  await page.locator("#main-canvas").click({ position: { x: 180, y: 100 } });
  await page.keyboard.press("Delete");
  await expect.poll(size).toEqual([128, 128]);
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  await expect.poll(size).toEqual([240, 128]);

  // Nor does a paste into a preview keep the preview's size
  await page.keyboard.press("r");
  await paste(page, png);
  await expect.poll(size).toEqual([240, 188]);
  await expect(page.locator(".cursor-select")).toBeVisible();

  const out = join(home, "out.png");
  choose(out);
  await page.keyboard.press("Control+e");
  await expect(page.locator("#toast-container")).toContainText("Exported: out.png");
  const blue = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const c = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height }).getContext("2d");
    c.drawImage(image, 0, 0);
    const { data: d } = c.getImageData(0, 0, image.width, image.height);
    let count = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 59) < 12 && Math.abs(d[i + 1] - 130) < 12 && d[i + 2] > 230) count++; // The outline's colour
    return count;
  }, readFileSync(out).toString("base64"));
  expect(blue).toBe(0);

  // Zoomed to fit, the handles that resize the canvas are at its corners
  await paste(page, await makePng(page, 3000, 2000));
  await expect.poll(size).toEqual([3000, 2188]);
  await expect(page.locator("#zoom-label")).not.toHaveText("100%");
  const box = await page.locator("#main-canvas").boundingBox();
  const corner = await page.locator('[data-handle="br"]').boundingBox();
  expect(Math.abs(corner.x + 5 - box.x - box.width)).toBeLessThan(2);
  expect(Math.abs(corner.y + 5 - box.y - box.height)).toBeLessThan(2);
});

test("the canvas grows to hold added images of any size", async ({ page, launch, home }) => {
  await launch(join(home, "pic.png")); // 128 x 128
  await expect(page.locator("#filename")).toHaveText("pic.png");
  const wide = await makePng(page, 300, 60);
  const size = () => canvasSize(page);
  // The first image, the added one, and whether all four corners of the added one are on the canvas
  const placed = () => page.evaluate(() => import("/js/state.js").then(({ modules }) => {
    const [first, added] = modules.layerManager.getLayers().filter((l) => l.type === "image").map((l) => l.data);
    const c = document.getElementById("main-canvas").getContext("2d");
    const corners = [[1, 1], [298, 1], [1, 58], [298, 58]].every(([x, y]) => c.getImageData(added.x + x, added.y + y, 1, 1).data[1] > 250); // Brave changes colours slightly when a page reads them
    return [first.x, first.y, added.x, added.y, corners];
  }));

  for (const [position, expected, where] of [
    ["below", [300, 188], [0, 0, 0, 128, true]],
    ["above", [300, 188], [0, 60, 0, 0, true]],
    ["left", [428, 128], [300, 0, 0, 0, true]],
    ["right", [428, 128], [0, 0, 128, 0, true]],
  ]) {
    await page.keyboard.press("c");
    await paste(page, wide);
    await page.click(`#dialog-combine [data-position="${position}"]`);
    await expect.poll(size, position).toEqual(expected);
    expect(await placed(), position).toEqual(where);
    if (position !== "right") {
      await page.keyboard.press("Escape");
      await expect.poll(size).toEqual([128, 128]);
    }
  }

  // The arrow keys can move it past any edge, and back again
  await page.keyboard.press("Shift+ArrowUp");
  await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(size).toEqual([438, 138]);
  expect(await placed()).toEqual([0, 10, 138, 0, true]);
  await page.keyboard.press("Shift+ArrowDown");
  await page.keyboard.press("Shift+ArrowLeft");
  await expect.poll(size).toEqual([428, 128]);
  expect(await placed()).toEqual([0, 0, 128, 0, true]);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Control+z");
  await expect.poll(size).toEqual([128, 128]);
});

test("a reopened file can be undone layer by layer, whatever its snapshots", async ({ page, launch, home, choose }) => {
  const saved = join(home, "layers.ssce");
  const undo = page.locator("#btn-undo");
  const redo = page.locator("#btn-redo");
  await launch(join(home, "pic.png"));
  await expect(page.locator("#filename")).toHaveText("pic.png");
  await drawLine(page);
  await drawLine(page);
  await page.keyboard.press("Alt+s");
  await page.click("#front-matter-confirm");
  choose(saved);
  await page.keyboard.press("Control+s");
  await expect(page.locator("#filename")).toHaveText("layers.ssce");

  await page.keyboard.press("Control+n");
  await expect.poll(() => layers(page)).toBe(0);
  await page.keyboard.press("Control+o");
  await expect.poll(() => layers(page)).toBe(3);
  await expect(redo).toBeDisabled();
  await page.keyboard.press("Control+z");
  await expect.poll(() => layers(page)).toBe(2);
  await undo.click();
  await expect.poll(() => layers(page)).toBe(1);
  await expect(undo).toBeDisabled(); // Never past the base image, nor to a snapshot
  await redo.click();
  await redo.click();
  await expect.poll(() => layers(page)).toBe(3);
  await expect(redo).toBeDisabled();

  // Restoring a snapshot is a choice, and can be undone
  await page.click("#file-menu-btn");
  await page.click("#menu-view-snapshots");
  await page.click("#view-snapshots-restore");
  await page.click("#confirm-ok");
  await expect.poll(() => layers(page)).toBe(1);
  await undo.click();
  await expect.poll(() => layers(page)).toBe(3);
});

test("moves can be undone", async ({ page, launch, home }) => {
  await launch(join(home, "pic.png"));
  await expect(page.locator("#filename")).toHaveText("pic.png");
  await drawLine(page);
  const line = () => page.evaluate(() => import("/js/state.js").then((m) => (({ startX, startY, endX, endY }) => [startX, startY, endX, endY])(m.modules.layerManager.getLayers()[1].data)));
  const start = await line();
  const undoSteps = () => page.evaluate(() => import("/js/state.js").then((m) => m.modules.layerManager.undoStack.length));
  const steps = await undoSteps();
  const drag = async (from, to) => {
    const canvas = page.locator("#main-canvas");
    await canvas.hover({ position: from });
    await page.mouse.down();
    await canvas.hover({ position: to });
    await page.mouse.up();
  };

  await page.keyboard.press("Escape"); // Select tool
  await page.locator("#main-canvas").click({ position: { x: 55, y: 45 } });
  expect(await undoSteps()).toBe(steps); // Selecting is not a change

  await drag({ x: 55, y: 45 }, { x: 70, y: 65 }); // The whole line
  const moved = await line();
  expect(moved).not.toEqual(start);
  await page.keyboard.press("Control+z");
  expect(await line()).toEqual(start);
  await page.keyboard.press("Control+y");
  expect(await line()).toEqual(moved);
  await page.keyboard.press("Control+z");

  await drag({ x: 90, y: 70 }, { x: 110, y: 100 }); // One end
  expect((await line()).slice(0, 2)).toEqual(start.slice(0, 2));
  expect(await line()).not.toEqual(start);
  await page.keyboard.press("Control+z");
  expect(await line()).toEqual(start);

  const before = await undoSteps(); // Positioning with the arrow keys is one undo and one edit, however long it takes
  for (let i = 0; i < 12; i++) await page.keyboard.press("Control+ArrowDown");
  await page.waitForTimeout(1100);
  await page.keyboard.press("ArrowDown");
  expect((await line())[1]).toBe(start[1] + 22);
  expect(await undoSteps()).toBe(before + 1);
  await expect(page.locator("#dialog-choice")).toBeHidden(); // The snapshot reminder, after 10 edits
  await page.keyboard.press("Control+z");
  expect(await line()).toEqual(start);

  await page.keyboard.press("Control+z"); // Removes the selected line itself
  expect(await layers(page)).toBe(1);
  await page.keyboard.press("ArrowDown");
  expect(await layers(page)).toBe(1);
});

test("snapshots and file details stay with their own drawing", async ({ page, launch, home, choose }) => {
  const first = join(home, "first.ssce");
  await launch(join(home, "pic.png"));
  await expect(page.locator("#filename")).toHaveText("pic.png");
  await drawLine(page);
  await page.keyboard.press("Alt+s");
  await page.click("#front-matter-confirm");
  choose(first);
  await page.keyboard.press("Control+s");
  await expect(page.locator("#filename")).toHaveText("first.ssce");
  await page.evaluate(() => import("/js/state.js").then((m) => (m.state.frontMatter = { title: "Private title" })));
  const kept = () => page.evaluate(() => import("/js/state.js").then(({ state }) => [state.snapshots.length, state.frontMatter?.title ?? null]));
  expect(await kept()).toEqual([1, "Private title"]);

  choose(join(home, "pic.png"));
  await page.keyboard.press("Control+o");
  await expect(page.locator("#filename")).toHaveText("pic.png");
  expect(await kept()).toEqual([0, null]);
  const second = join(home, "second.ssce");
  choose(second);
  await page.keyboard.press("Control+s");
  await expect(page.locator("#filename")).toHaveText("second.ssce");
  expect(JSON.parse(readFileSync(second, "utf8")).snapshots).toEqual([]);
  expect(readFileSync(second, "utf8")).not.toContain("Private title");

  choose(first);
  await page.keyboard.press("Control+o");
  await expect(page.locator("#filename")).toHaveText("first.ssce");
  expect((await kept())[0]).toBe(1);
  await page.keyboard.press("Control+n");
  await expect.poll(kept).toEqual([0, null]);
});

test("Fill fills everything transparent, behind all images, and as the canvas grows", async ({ page, launch, home, choose }) => {
  await launch(join(home, "pic.png")); // 128 x 128, transparent around the cup
  await expect(page.locator("#filename")).toHaveText("pic.png");
  const size = () => canvasSize(page);
  const canvas = page.locator("#main-canvas");
  /** The lowest alpha anywhere, and the colour of one pixel */
  const look = (x, y) => page.evaluate(([x, y]) => {
    const c = document.getElementById("main-canvas");
    const { data } = c.getContext("2d").getImageData(0, 0, c.width, c.height);
    let alpha = 255;
    for (let i = 3; i < data.length; i += 4) alpha = Math.min(alpha, data[i]);
    const i = (y * c.width + x) * 4;
    return { opaque: alpha > 250, yellow: data[i] > 250 && data[i + 1] > 250 && data[i + 2] < 5 }; // Brave changes colours slightly when a page reads them
  }, [x, y]);

  await paste(page, await makePng(page, 60, 60)); // Below, leaving an L-shaped gap
  await expect.poll(size).toEqual([128, 188]);
  expect((await look(1, 1)).opaque).toBe(false);
  await page.keyboard.press("f");
  await page.click('.property-card [data-colour="#FFFF00"]');
  await canvas.click({ position: { x: 100, y: 160 } });
  expect(await look(1, 1)).toEqual({ opaque: true, yellow: true });
  expect(await look(100, 160)).toEqual({ opaque: true, yellow: true });
  expect(await layers(page)).toBe(3);

  // The first image stays where it is, and the added one can still be dragged. The new room is filled.
  await page.keyboard.press("v");
  await expect.poll(() => page.evaluate(() => document.getElementById("property-card-container").offsetHeight)).toBeLessThan(2); // The canvas moves as the panel closes
  await canvas.hover({ position: { x: 60, y: 60 } });
  await page.mouse.down();
  await canvas.hover({ position: { x: 90, y: 90 } });
  await page.mouse.up();
  expect(await imagePositions(page)).toEqual([[0, 0], [0, 128]]);
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + 30, box.y + 158);
  await page.mouse.down();
  await page.keyboard.down("Control");
  await page.mouse.move(box.x + 180, box.y + 178, { steps: 3 });
  await page.mouse.up();
  await page.keyboard.up("Control");
  await expect.poll(size).toEqual([210, 208]);
  expect(await look(200, 5)).toEqual({ opaque: true, yellow: true });
  await page.keyboard.press("Control+z");
  await expect.poll(size).toEqual([128, 188]);
  expect(await look(100, 160)).toEqual({ opaque: true, yellow: true });

  // Saved and opened again, it is still the background, and undo stops at the first image
  const saved = join(home, "filled.ssce");
  choose(saved);
  await page.keyboard.press("Control+s");
  await expect(page.locator("#filename")).toHaveText("filled.ssce");
  await page.keyboard.press("Control+n");
  await page.keyboard.press("Control+o");
  await expect.poll(() => layers(page)).toBe(3);
  await page.keyboard.press("Control+z");
  await expect.poll(() => layers(page)).toBe(2);
  await expect(page.locator("#btn-undo")).toBeDisabled();
  await page.keyboard.press("Control+y");

  // Another colour replaces it, and it can be removed
  await page.keyboard.press("f");
  await page.click('.property-card [data-colour="#2563EB"]');
  await canvas.click({ position: { x: 100, y: 160 } });
  expect(await layers(page)).toBe(3);
  expect((await look(100, 160)).yellow).toBe(false);
  await page.click("#fill-remove");
  expect(await layers(page)).toBe(2);
  expect((await look(100, 160)).opaque).toBe(false);
});

test("Redact hides part of every image for good, and can be adjusted", async ({ page, launch, home, choose }) => {
  // Two images on top of each other, with thin black and white stripes, and a line above them
  const png = await (async () => {
    await launch();
    return page.evaluate(() => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 200, height: 200 });
      const c = canvas.getContext("2d");
      for (let x = 0; x < 200; x++) {
        c.fillStyle = x % 2 ? "#000000" : "#ffffff";
        c.fillRect(x, 0, 1, 200);
      }
      return canvas.toDataURL().split(",")[1];
    });
  })();
  writeFileSync(join(home, "stripes.png"), Buffer.from(png, "base64"));
  choose(join(home, "stripes.png"));
  await page.keyboard.press("Control+o");
  await expect(page.locator("#filename")).toHaveText("stripes.png");
  await paste(page, png);
  await expect.poll(() => canvasSize(page)).toEqual([200, 400]);
  await page.evaluate(() => import("/js/state.js").then(({ modules }) => {
    modules.layerManager.layers[1].data.y = 0;
    modules.layerManager.fitCanvas([1]);
  }));
  expect(await canvasSize(page)).toEqual([200, 200]);
  await drawLine(page);

  /** Whether each image still has its stripes at a point: true, false, or the colour if it is solid */
  const stripes = (x, y) => page.evaluate(([x, y]) => import("/js/state.js").then(({ modules }) => modules.layerManager.layers.filter((l) => l.type === "image").map(({ data }) => {
    const c = Object.assign(document.createElement("canvas"), { width: 2, height: 1 }).getContext("2d");
    c.drawImage(data.image, -x, -y);
    const [r, g, b, , r2] = c.getImageData(0, 0, 2, 1).data;
    if (Math.abs(r - r2) > 200) return true;
    return b > 230 && r < 42 ? "blue" : r < 5 ? "black" : false;
  })), [x, y]);
  const drag = async (x1, y1, x2, y2) => {
    const canvas = page.locator("#main-canvas");
    await canvas.hover({ position: { x: x1, y: y1 } });
    await page.mouse.down();
    const box = await canvas.boundingBox();
    await page.mouse.move(box.x + x2, box.y + y2, { steps: 3 });
    await page.mouse.up();
  };
  const settled = () => expect.poll(() => page.evaluate(() => document.getElementById("property-card-container").getAnimations().length)).toBe(0); // The canvas moves with the panel

  await page.click("#btn-more-tools");
  await page.click("#more-tool-redact");
  await settled();
  await drag(110, 110, 60, 60); // Backwards
  expect(await page.evaluate(() => document.getElementById("selection-canvas").getContext("2d").getImageData(60, 60, 1, 1).data[3])).toBeGreaterThan(250); // A handle
  expect(await stripes(80, 80)).toEqual([false, false]);
  expect(await stripes(20, 80)).toEqual([true, true]);
  expect(await stripes(130, 80)).toEqual([true, true]);
  expect(await layers(page)).toBe(3); // The line is still separate

  // Moving the area brings back what it no longer covers
  await drag(85, 85, 145, 85);
  expect(await stripes(80, 80)).toEqual([true, true]);
  expect(await stripes(140, 80)).toEqual([false, false]);
  await drag(170, 85, 198, 85); // Its right edge
  expect(await stripes(190, 80)).toEqual([false, false]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");

  // A new area leaves the first one hidden. A new setting changes only the new one.
  await drag(10, 150, 50, 260); // Past the edge
  expect(await stripes(140, 80)).toEqual([false, false]);
  expect(await stripes(30, 199)).toEqual([false, false]);
  await page.click('.property-card [data-value="solid"]');
  expect(await stripes(30, 199)).toEqual(["black", "black"]);
  await page.click('.property-card [data-colour="#2563EB"]');
  expect(await stripes(30, 199)).toEqual(["blue", "blue"]);
  expect(await stripes(140, 80)).toEqual([false, false]);
  await settled();

  // Starting just outside an area, near its corner handle, starts another one
  await drag(54, 146, 80, 130);
  expect(await stripes(30, 199)).toEqual(["blue", "blue"]);
  expect(await stripes(46, 152)).toEqual(["blue", "blue"]);
  expect(await stripes(70, 135)).toEqual(["blue", "blue"]);
  await page.keyboard.press("Control+z");
  expect(await stripes(70, 135)).toEqual([true, true]);

  // One undo for each area
  await page.keyboard.press("Control+z");
  expect(await stripes(30, 199)).toEqual([true, true]);
  expect(await stripes(140, 80)).toEqual([false, false]);
  await page.keyboard.press("Control+z");
  expect(await stripes(140, 80)).toEqual([true, true]);
  await page.keyboard.press("Control+y");
  await page.keyboard.press("Control+y");
  expect(await stripes(30, 199)).toEqual(["blue", "blue"]);

  // The original is not in a saved file
  const saved = join(home, "redacted.ssce");
  choose(saved);
  await page.keyboard.press("Control+s");
  await expect(page.locator("#filename")).toHaveText("redacted.ssce");
  expect(readFileSync(saved, "utf8")).not.toContain(png);
  await page.keyboard.press("Control+n");
  await page.keyboard.press("Control+o");
  await expect.poll(() => layers(page)).toBe(3);
  expect(await stripes(30, 199)).toEqual(["blue", "blue"]);
  expect(await stripes(140, 80)).toEqual([false, false]);
  await page.keyboard.press("Control+z"); // Removes the line
  await page.keyboard.press("Control+z"); // Removes the second image
  await expect.poll(() => layers(page)).toBe(1);
  expect(await stripes(140, 80)).toEqual([false]);
});

test("a redacted image can still be dragged past the edge", async ({ page, launch, home }) => {
  await launch(join(home, "pic.png"));
  await expect(page.locator("#filename")).toHaveText("pic.png");
  await paste(page, await makePng(page, 60, 60));
  await expect.poll(() => canvasSize(page)).toEqual([128, 188]);
  await page.evaluate(() => import("/js/ui/toolbar.js").then((m) => m.setActiveTool("redact")));
  await expect.poll(() => page.evaluate(() => document.getElementById("property-card-container").getAnimations().length)).toBe(0);
  const canvas = page.locator("#main-canvas");
  await canvas.hover({ position: { x: 5, y: 135 } });
  await page.mouse.down();
  await canvas.hover({ position: { x: 30, y: 160 } });
  await page.mouse.up();
  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => document.getElementById("property-card-container").offsetHeight)).toBeLessThan(2);
  await canvas.hover({ position: { x: 50, y: 180 } });
  await page.mouse.down();
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + 170, box.y + 180, { steps: 3 });
  const shown = await page.evaluate(() => {
    const image = document.querySelector(".dragged-image");
    const c = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d");
    c.drawImage(image, -50, -50);
    return [image.tagName, c.getImageData(0, 0, 1, 1).data[1] > 250];
  });
  await page.mouse.up();
  expect(shown).toEqual(["CANVAS", true]);
  await expect.poll(() => canvasSize(page).then(([width]) => width)).toBeGreaterThan(128);
});

test("symbols: sizes, and the user's own list", async ({ page, launch, home }) => {
  await launch(join(home, "pic.png"));
  await expect(page.locator("#filename")).toHaveText("pic.png");
  await paste(page, await makePng(page, 400, 300));
  await expect.poll(() => canvasSize(page)).toEqual([400, 428]);
  const card = page.locator(".property-card");
  const symbols = () => card.locator("button.w-9").allTextContents();
  const heights = () => page.evaluate(() => Promise.all([import("/js/state.js"), import("/js/utils/smart-guides.js")]).then(([{ modules }, { getLayerBounds }]) => modules.layerManager.layers.filter((l) => l.type === "symbol").map((l) => {
    const { top, bottom } = getLayerBounds(l, modules.canvasManager.ctx);
    return Math.round(bottom - top);
  })));

  await page.click("#btn-more-tools");
  await page.click("#more-tool-symbols");
  expect(await symbols()).toHaveLength(40);
  await expect(page.locator("#text-options")).toBeHidden(); // The text size, which symbols don't use
  await expect.poll(() => page.evaluate(() => document.getElementById("property-card-container").getAnimations().length)).toBe(0);
  let x = 20;
  for (const size of ["xs", "sm", "md", "lg"]) {
    await card.locator(`[data-value="${size}"]`).click();
    await page.locator("#main-canvas").click({ position: { x, y: 150 } });
    x += 70;
  }
  const [xs, sm, md, lg] = await heights();
  expect(xs).toBeGreaterThan(12);
  expect(sm / xs).toBeCloseTo(24 / 16, 0);
  expect(md / xs).toBeCloseTo(36 / 16, 0);
  expect(lg).toBeGreaterThan(40);
  expect(await page.evaluate(() => import("/js/state.js").then((m) => m.state.textSize))).toBe("md"); // Text keeps its own size

  // Flattening doesn't cut anything off
  const flattened = await page.evaluate(async () => {
    const { modules } = await import("/js/state.js");
    const { getLayerBounds } = await import("/js/utils/smart-guides.js");
    const { layers } = modules.layerManager;
    const bounds = getLayerBounds(layers.at(-1), modules.canvasManager.ctx); // The largest one
    (await import("/js/ui/toolbar.js")).setActiveTool("select");
    modules.selectTool.selectedLayerIndices = [layers.length - 2, layers.length - 1];
    const { handleFlattenSelected } = await import("/js/clipboard.js");
    await handleFlattenSelected(() => {}, () => {});
    while (modules.layerManager.layers.at(-1).type !== "image") await new Promise((resolve) => setTimeout(resolve, 10)); // Once its image has loaded
    const { data } = modules.layerManager.layers.at(-1);
    return data.x <= bounds.left && data.y <= bounds.top && data.x + data.width >= bounds.right && data.y + data.height >= bounds.bottom;
  });
  expect(flattened).toBe(true);

  // Add some, with text that came along, and remove one
  await page.click("#btn-selected-more-tool");
  await page.click("#symbols-edit");
  await page.fill("#edit-symbols-input", "Rocket 🚀 🏴󠁧󠁢󠁳󠁣󠁴󠁿🚀 ✅ 2");
  await page.press("#edit-symbols-input", "Enter");
  await page.locator("#edit-symbols-grid button", { hasText: "🇦🇽" }).click();
  await page.click("#edit-symbols-save");
  await expect(page.locator("#dialog-edit-symbols")).toBeHidden();
  await expect.poll(symbols).toHaveLength(41); // The panel changes just after the dialog closes
  const mine = await symbols();
  expect(mine.slice(-2)).toEqual(["🚀", "🏴󠁧󠁢󠁳󠁣󠁴󠁿"]);
  expect(mine).not.toContain("🇦🇽");

  // Cancelling changes nothing, and the list is still there after a restart
  await page.click("#symbols-edit");
  await page.locator("#edit-symbols-grid button").first().click();
  await page.click("#edit-symbols-cancel");
  expect(await symbols()).toEqual(mine);
  await page.reload();
  await page.click("#btn-more-tools");
  await page.click("#more-tool-symbols");
  await expect.poll(symbols).toEqual(mine);

  await page.click("#symbols-edit");
  await page.click("#edit-symbols-standard");
  await expect.poll(symbols).toHaveLength(40);
});

test("steps: up to 20, in the same sizes as symbols", async ({ page, launch, home }) => {
  await launch(join(home, "pic.png"));
  await expect(page.locator("#filename")).toHaveText("pic.png");
  await paste(page, await makePng(page, 400, 300));
  await expect.poll(() => canvasSize(page)).toEqual([400, 428]);
  await page.click("#btn-more-tools");
  await page.click("#more-tool-steps");
  await expect(page.locator("#text-options")).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.getElementById("property-card-container").getAnimations().length)).toBe(0);

  // Start at 18 instead of clicking 17 times
  const canvas = page.locator("#main-canvas");
  await canvas.click({ button: "right", position: { x: 50, y: 50 } });
  await page.fill("#steps-reset-number", "18");
  await page.press("#steps-reset-number", "Enter");
  let x = 20;
  for (const size of ["xs", "sm", "md", "lg"]) {
    await page.click(`.property-card [data-value="${size}"]`);
    await canvas.click({ position: { x, y: 200 } });
    x += 80;
  }
  const steps = await page.evaluate(() => Promise.all([import("/js/state.js"), import("/js/utils/smart-guides.js")]).then(([{ modules }, { getLayerBounds }]) => modules.layerManager.layers.filter((l) => l.type === "step").map((l) => {
    const { left, right } = getLayerBounds(l, modules.canvasManager.ctx);
    return [l.data.symbol, l.data.pixels, right - left];
  })));
  expect(steps.map(([symbol, pixels]) => [symbol, pixels])).toEqual([["⑱", 16], ["⑲", 24], ["⑳", 36], ["①", 48]]);
  expect(steps[3][2]).toBeGreaterThan(steps[0][2] * 2);

  // The whole of a large one can be selected
  await page.keyboard.press("v");
  await expect.poll(() => page.evaluate(() => document.getElementById("property-card-container").offsetHeight)).toBeLessThan(2);
  await canvas.click({ position: { x: 260 + steps[3][2] - 4, y: 230 } });
  expect(await page.evaluate(() => import("/js/state.js").then(({ modules }) => modules.selectTool.selectedLayerIndices.length))).toBe(1);
});

test("text, steps and symbols: the selection fits what is drawn, and text starts where you click", async ({ page, launch }) => {
  await launch();
  /** How far each side of the measured box is from the drawn pixels */
  const gaps = await page.evaluate(async () => {
    const { modules } = await import("/js/state.js");
    const { getLayerBounds } = await import("/js/utils/smart-guides.js");
    const make = (type, text, pixels) => ({ type, data: { x: 100, y: 100, colour: "#ff0000", size: "lg", pixels, [type === "text" ? "text" : "symbol"]: text } });
    return [make("text", "Typing"), make("text", "One\n\ngap"), ...[16, 48].flatMap((px) => [make("step", "①", px), make("step", "⑳", px), make("symbol", "✅", px), make("symbol", "✔", px)])].map((layer) => {
      const c = Object.assign(document.createElement("canvas"), { width: 400, height: 400 }).getContext("2d");
      modules.canvasManager.renderLayerToContext(c, layer);
      const { data } = c.getImageData(0, 0, 400, 400);
      const box = [400, 400, 0, 0];
      for (let i = 0; i < 160000; i++) {
        if (data[i * 4 + 3] < 40) continue;
        const [x, y] = [i % 400, Math.floor(i / 400)];
        [box[0], box[1], box[2], box[3]] = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x + 1), Math.max(box[3], y + 1)];
      }
      const b = getLayerBounds(layer, modules.canvasManager.ctx);
      const sides = [b.left - box[0], b.top - box[1], b.right - box[2], b.bottom - box[3]].map((gap) => Math.round(gap * 10) / 10);
      return { item: `${layer.type} ${layer.data.text ?? layer.data.symbol} ${layer.data.pixels}`, sides };
    });
  });
  // The items that are off, so that a failure says which
  expect(gaps.filter(({ sides }) => sides.some((gap) => Math.abs(gap) >= 4))).toEqual([]);

  await page.click("#btn-tool-text");
  await expect.poll(() => page.evaluate(() => document.getElementById("property-card-container").getAnimations().length)).toBe(0);
  const canvas = page.locator("#main-canvas");
  await canvas.click({ position: { x: 200, y: 200 } });
  const [typed, area] = [await page.locator("#text-input").boundingBox(), await canvas.boundingBox()];
  expect(Math.abs(typed.y + typed.height / 2 - area.y - 200)).toBeLessThan(2);
  await page.keyboard.type("xxx");
  await page.keyboard.press("Control+Enter");
  const middle = await page.evaluate(async () => {
    const { modules } = await import("/js/state.js");
    return (await import("/js/utils/smart-guides.js")).getLayerBounds(modules.layerManager.layers[0], modules.canvasManager.ctx).centerY / (await import("/js/state.js")).state.zoomScale ** -1;
  });
  expect(Math.abs(middle - 200)).toBeLessThan(5);
});

test("on a blank canvas, the first item can be moved and deleted", async ({ page, launch, home, choose }) => {
  await launch();
  const first = () => page.evaluate(() => import("/js/state.js").then(({ modules }) => (({ type, data }) => [type, data.x, data.y])(modules.layerManager.layers[0])));
  await page.evaluate(() => import("/js/state.js").then(({ modules }) => modules.layerManager.addLayer({ type: "shape", id: 1, data: { x: 50, y: 50, width: 100, height: 80, borderColour: "#ff0000", fillColour: "#ff0000", borderWidth: 4, lineStyle: "solid", cornerStyle: "square" } })));
  await page.keyboard.press("v");
  const canvas = page.locator("#main-canvas");
  await canvas.click({ position: { x: 100, y: 90 } });
  await page.keyboard.press("ArrowDown");
  expect(await first()).toEqual(["shape", 50, 60]);

  // An image added to it can go to the back and still be moved, also after saving
  await paste(page, await makePng(page, 60, 60));
  await expect.poll(() => layers(page)).toBe(2);
  await page.evaluate(() => import("/js/state.js").then(({ modules }) => modules.layerManager.moveLayerToBack(1)));
  expect((await first())[0]).toBe("image");
  const fixed = () => page.evaluate(() => Promise.all([import("/js/state.js"), import("/js/utils/smart-guides.js")]).then(([{ modules }, { countFixedLayers }]) => countFixedLayers(modules.layerManager.layers)));
  expect(await fixed()).toBe(0);
  choose(join(home, "blank.ssce"));
  await page.keyboard.press("Control+s");
  await expect(page.locator("#filename")).toHaveText("blank.ssce");
  await page.keyboard.press("Control+n");
  await page.keyboard.press("Control+o");
  await expect.poll(() => layers(page)).toBe(2);
  expect(await fixed()).toBe(0);
});

test("Borders goes around all of several images", async ({ page, launch, home }) => {
  await launch(join(home, "pic.png"));
  await expect(page.locator("#filename")).toHaveText("pic.png");
  await paste(page, await makePng(page, 60, 60));
  await expect.poll(() => canvasSize(page)).toEqual([128, 188]);
  await page.evaluate(() => import("/js/ui/toolbar.js").then((m) => m.setActiveTool("borders")));
  await page.keyboard.press("Escape"); // Cancelling must not cut anything off either
  await expect.poll(() => canvasSize(page)).toEqual([128, 188]);
});

test("the eyedropper takes a colour from the screen, or else from the image", async ({ page, launch, home }) => {
  test.skip(process.platform !== "linux", "Elsewhere the browser does this");
  await launch(join(home, "pic.png"));
  await expect(page.locator("#filename")).toHaveText("pic.png");
  let answer = { value: "#12AB34" };
  const asked = [];
  await page.route("**/command/pick_colour", (route) => {
    asked.push(route.request().postDataJSON().hide);
    return route.fulfill({ json: answer });
  });
  const colour = () => page.evaluate(() => import("/js/state.js").then((m) => m.state.currentColour));
  const dropper = page.locator('.property-card [data-action="eyedropper"]');

  await page.keyboard.press("f");
  await dropper.click();
  await expect.poll(colour).toBe("#12AB34");
  await expect(page.locator(".property-card .colour-last-custom")).toHaveAttribute("data-colour", "#12AB34");
  answer = { value: null }; // Cancelled
  await dropper.click({ modifiers: ["Shift"] });
  await expect.poll(() => asked).toEqual([false, true]);
  expect(await colour()).toBe("#12AB34");

  // No picker on this desktop. The click must not fill anything.
  answer = { error: "To pick a colour, install gjs." };
  await dropper.click();
  await expect(page.locator("#toast-container")).toContainText("install gjs. Click a colour in the image instead.");
  await page.locator("#main-canvas").click({ position: { x: 50, y: 64 } }); // The red cup
  await expect.poll(colour).toMatch(/^#[C-D]\w[01]\w[01]\w$/);
  expect(await layers(page)).toBe(1);
});

test("text stays where it was typed", async ({ page, launch, home }) => {
  // No snapshot reminder, which would cover the canvas after ten edits
  mkdirSync(dirname(settingsFile(home)), { recursive: true });
  writeFileSync(settingsFile(home), JSON.stringify({ autosave: { enabled: false, snapshotReminderEdits: 0 } }));
  await launch();
  await page.click("#btn-tool-text");
  await expect.poll(() => page.evaluate(() => document.getElementById("property-card-container").getAnimations().length)).toBe(0);
  await page.addStyleTag({ content: "#text-input { caret-color: transparent; }" });
  const canvas = page.locator("#main-canvas");
  /** The rows and columns of the screen that have red pixels: [left, top, right, bottom] */
  const redArea = async () => {
    const png = (await page.screenshot()).toString("base64");
    return page.evaluate(async (png) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const c = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height }).getContext("2d");
      c.drawImage(image, 0, 0);
      const area = document.getElementById("main-canvas").getBoundingClientRect();
      const [left, top] = [Math.ceil(area.left), Math.ceil(area.top)];
      const [width, height] = [Math.floor(area.width) - 1, Math.floor(area.height) - 1];
      const { data } = c.getImageData(left, top, width, height);
      const box = [width, height, 0, 0];
      for (let i = 0; i < width * height; i++) {
        if (data[i * 4] - data[i * 4 + 1] < 128) continue;
        const [x, y] = [i % width, Math.floor(i / width)];
        [box[0], box[1], box[2], box[3]] = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)];
      }
      return box;
    }, png);
  };
  const moved = [];
  const type = async (size, y) => {
    await page.evaluate((size) => import("/js/state.js").then(({ state }) => Object.assign(state, { textSize: size, currentColour: "#FF0000" })), size);
    await canvas.click({ position: { x: 200, y } });
    await page.keyboard.type("HxE");
    const typed = await redArea();
    await page.keyboard.press("Control+Enter");
    await expect(page.locator("#text-input")).toBeHidden();
    const done = await redArea();
    moved.push([size, y, ...done.map((n, i) => n - typed[i])]);
    await page.keyboard.press("Control+z");
    await expect.poll(() => layers(page)).toBe(0);
  };
  for (const [i, size] of ["xs", "sm", "md", "lg"].entries()) {
    await type(size, 200);
    await type(size, 151 + i);
  }
  // Zoomed out, where the screen shows two pixels of the image as one
  await page.evaluate(() => import("/js/utils/zoom.js").then(({ applyZoom }) => applyZoom(0.5)));
  for (const size of ["md", "lg"]) await type(size, 130);
  // The bottom of the letters must match exactly. Shrinking softens the other edges.
  expect(moved.filter(([, , left, top, right, bottom]) => bottom || Math.abs(top) > 1 || Math.abs(left) > 1 || Math.abs(right) > 1)).toEqual([]);
});

test("minimising before a capture can be turned off", async ({ page, launch, home }) => {
  test.skip(process.platform !== "linux", "Captures are only for Linux so far");
  await launch();
  const item = page.locator("#menu-capture-minimise");
  await page.click("#file-menu-btn");
  await page.hover("#submenu-capture-container");
  await expect(item).toHaveAttribute("aria-checked", "true");
  await item.click();
  await expect(item).toHaveAttribute("aria-checked", "false");
  await expect(item).toBeVisible();
  await page.reload();
  await expect(item).toHaveAttribute("aria-checked", "false");
});
