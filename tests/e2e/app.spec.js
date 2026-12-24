import { copyFileSync, existsSync, readdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "./fixtures.js";

const layers = (page) => page.evaluate(() => import("/js/state.js").then((m) => m.modules.layerManager.getLayers().length));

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
  expect(asked[0].defaultPath).toMatch(/Pictures\/ssce-library\/\d{4}-\d\d\/pic\.ssce$/);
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
  await page.keyboard.press("Control+v");
  await expect(page.locator("#dialog-paste-position")).toBeVisible();
  await page.click("#paste-confirm");
  await expect.poll(() => layers(page)).toBe(2);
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
  const file = join(home, ".config/ssce2/defaults.json");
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
        await page.keyboard.press("Control+v");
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

test("Paste in the menu suggests Ctrl+V when the browser blocks it", async ({ page, launch, home }) => {
  await launch(join(home, "pic.png"));
  await page.evaluate(() => (navigator.clipboard.read = () => Promise.reject(new DOMException("Read permission denied.", "NotAllowedError"))));
  await page.click("#file-menu-btn");
  await page.click("#menu-paste");
  await expect(page.locator("#toast-container")).toContainText("Press Ctrl+V instead");
});

test("a screen capture opens as a new image, asking first if changes would be lost", async ({ page, launch, home }) => {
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
  const size = () => page.evaluate(() => [document.getElementById("main-canvas").width, document.getElementById("main-canvas").height]);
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

  await add("area");
  await page.click('#dialog-combine [data-position="right"]');
  await expect.poll(size).toEqual([256, 128]);
  // A third, without pressing Enter to confirm the second
  await add("window");
  await page.click('#dialog-combine [data-position="below"]');
  await page.keyboard.press("Enter");
  await expect.poll(size).toEqual([256, 256]);
  expect(await layers(page)).toBe(4); // The line can still be edited

  await page.keyboard.press("Control+z");
  await expect.poll(size).toEqual([256, 128]);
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

  await page.keyboard.press("ArrowDown"); // A run of arrow keys is one undo
  await page.keyboard.press("ArrowDown");
  expect((await line())[1]).toBe(start[1] + 20);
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
