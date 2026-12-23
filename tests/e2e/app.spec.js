import { existsSync, readdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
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
  await expect(page.locator("#app-version")).toHaveText(/^(v2\.|Built: )/);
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
  await expect(page.locator("#about-content")).toContainText(/SSCE2 v2\.[\s\S]+Chromium \d+/);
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
