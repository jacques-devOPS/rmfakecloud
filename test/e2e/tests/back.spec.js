// L4: back to the folder. Arrow, Esc, browser Back and Forward; the document just
// viewed is marked and in view.
const { test, expect } = require("@playwright/test");

const { login, row, upload, n, showGrid, inFolder, perTest } = require("./helpers");

perTest();

const back = (page) => page.getByRole("button", { name: "Back to the folder" });
const marked = (page) => page.locator("[data-last-viewed]");

async function openDoc(page, name) {
  await row(page, name).getByText(name).click();
  await expect(back(page)).toBeVisible();
}

test("the arrow and Esc return to the folder, the document marked", async ({ page }) => {
  await login(page);
  await inFolder(page, n("L4 Back"));
  await upload(page, n("l4-a"), n("l4-b"));

  await openDoc(page, n("l4-a"));
  await back(page).click();
  await expect(page.getByTestId("folder-page")).toBeVisible();
  await expect(marked(page)).toHaveCount(1);
  await expect(marked(page)).toContainText(n("l4-a"));

  await openDoc(page, n("l4-b"));
  await page.keyboard.press("Escape");
  await expect(marked(page)).toContainText(n("l4-b"));

  // opening another folder forgets it
  await page.getByRole("button", { name: "My Files" }).click();
  await expect(marked(page)).toHaveCount(0);
});

test("Esc while renaming only cancels the rename", async ({ page }) => {
  await login(page);
  await inFolder(page, n("L4 Rename"));
  await upload(page, n("l4-rename"));

  await openDoc(page, n("l4-rename"));
  await page.getByRole("button", { name: n("l4-rename") }).click();
  await page.getByLabel("New name").press("Escape");
  await expect(page.getByLabel("New name")).toHaveCount(0);
  await expect(back(page)).toBeVisible(); // still in the viewer

  // Esc in the sidebar search belongs to the search
  await page.getByRole("button", { name: "Search folders" }).click();
  await page.getByLabel("Folder name").press("Escape");
  await expect(back(page)).toBeVisible();
});

test("browser Back and Forward; the mark in the grid", async ({ page }) => {
  await login(page);
  await inFolder(page, n("L4 History"));
  await upload(page, n("l4-history"));

  await openDoc(page, n("l4-history"));
  await page.goBack();
  await expect(marked(page)).toContainText(n("l4-history"));
  await page.goForward();
  await expect(back(page)).toBeVisible();

  await page.goBack();
  await showGrid(page);
  await expect(page.locator(".filegrid-file-item[data-last-viewed]")).toContainText(n("l4-history"));
});

test("the document just viewed is scrolled into view", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 500 });
  await login(page);
  await inFolder(page, n("L4 Scroll"));
  const names = Array.from({ length: 14 }, (_, i) => n(`l4-s${String(i).padStart(2, "0")}`));
  await upload(page, ...names);

  const last = names[names.length - 1];
  await row(page, last).scrollIntoViewIfNeeded();
  await openDoc(page, last);
  // the page column starts at the top, whatever the viewer's height
  await back(page).evaluate((el) => {
    for (let n = el; n; n = n.parentElement) if (n.scrollHeight > n.clientHeight) n.scrollTop = 0;
  });
  await page.keyboard.press("Escape");
  await expect(marked(page)).toBeInViewport();
});

test("the breadcrumb starts at the same place in the viewer and in the folder", async ({ page }) => {
  await login(page);
  await inFolder(page, n("L4 Still"));
  await upload(page, n("l4-still"));

  const start = () => page.getByRole("button", { name: "My Files" }).boundingBox();
  const inFolderX = (await start()).x;
  await openDoc(page, n("l4-still"));
  expect((await start()).x).toBe(inFolderX);
});
