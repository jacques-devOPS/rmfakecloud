// L3: order and names. Folders first, natural name order remembered, one-line names,
// rename in place.
const { test, expect } = require("@playwright/test");

const { login, row, openTree, createFolder, upload, select, n, showGrid, inFolder, perTest } = require("./helpers");

perTest();

// the names in the list, top to bottom
const listed = (page) => page.locator(".filelist-item .filename").allInnerTexts();

test("folders first, names in natural order, the choice is remembered", async ({ page }) => {
  await login(page);
  await inFolder(page, n("L3 Order"));
  await upload(page, n("item 10"), n("item 2"), n("Item 1"));
  await createFolder(page, n("zeta"));

  const asc = [n("zeta"), n("Item 1"), n("item 2"), n("item 10")];
  await expect.poll(() => listed(page)).toEqual(asc);

  await page.locator(".filelist-header-cell", { hasText: "Name" }).click();
  const desc = [n("zeta"), n("item 10"), n("item 2"), n("Item 1")];
  await expect.poll(() => listed(page)).toEqual(desc);

  await page.reload();
  await expect.poll(() => listed(page)).toEqual(desc);

  // the grid uses the same order
  await showGrid(page);
  await expect.poll(() => page.locator(".filegrid-file-item .filename").allInnerTexts())
    .toEqual([n("item 10"), n("item 2"), n("Item 1")]);
});

test("a long name stays on one line, cut with …", async ({ page }) => {
  await login(page);
  await inFolder(page, n("L3 Long"));
  const long = n("a very long name " + "that goes on ".repeat(20));
  await upload(page, long.trim());

  const name = row(page, "a very long name").locator(".filename");
  await expect(name).toHaveAttribute("title", long.trim());
  const { cut, oneLine } = await name.evaluate((el) => ({
    cut: el.scrollWidth > el.clientWidth,
    // the text's line boxes all start at the same height
    oneLine: (() => {
      const r = document.createRange();
      r.selectNodeContents(el);
      return new Set([...r.getClientRects()].map((c) => Math.round(c.top))).size === 1;
    })(),
  }));
  expect(cut).toBe(true);
  expect(oneLine).toBe(true);
});

test("rename in place: right-click in the list and the grid; Esc keeps the name", async ({ page }) => {
  await login(page);
  await inFolder(page, n("L3 Rename"));
  await upload(page, n("l3-list"), n("l3-grid"));

  await row(page, n("l3-list")).locator(".filename").click({ button: "right" });
  await page.getByLabel("New name").fill(n("l3-list-new"));
  await page.getByLabel("New name").press("Enter");
  await expect(row(page, n("l3-list-new"))).toBeVisible();

  await row(page, n("l3-list-new")).locator(".filename").click({ button: "right" });
  await page.getByLabel("New name").fill("not kept");
  await page.getByLabel("New name").press("Escape");
  await expect(page.getByLabel("New name")).toHaveCount(0);
  await expect(row(page, n("l3-list-new"))).toBeVisible();

  await showGrid(page);
  const grid = (name) => page.locator(".filegrid-file-item .filename", { hasText: name });
  await grid(n("l3-grid")).click({ button: "right" });
  await page.getByLabel("New name").fill(n("l3-grid-new"));
  await page.getByLabel("New name").press("Enter");
  await expect(grid(n("l3-grid-new"))).toBeVisible();
});

test("rename in place in the viewer and the breadcrumb", async ({ page }) => {
  await login(page);
  await inFolder(page, n("L3 Crumb"));
  await upload(page, n("l3-viewer"));

  await row(page, n("l3-viewer")).getByText(n("l3-viewer")).click();
  await page.getByRole("button", { name: n("l3-viewer") }).click();
  await page.getByLabel("New name").fill(n("l3-viewer-new"));
  await page.getByLabel("New name").press("Enter");
  await expect(page.getByRole("button", { name: n("l3-viewer-new") })).toBeVisible();

  // the folder on show, from its own breadcrumb
  await page.getByRole("button", { name: n("L3 Crumb") }).click();
  await expect(page.getByTestId("folder-page")).toBeVisible();
  await page.getByRole("button", { name: n("L3 Crumb") }).click();
  await page.getByLabel("New name").fill(n("L3 Crumb new"));
  await page.getByLabel("New name").press("Enter");
  await expect(page.getByRole("button", { name: n("L3 Crumb new") })).toBeVisible();
  await expect(row(page, n("l3-viewer-new"))).toBeVisible();
});

test("size order: folders first, then smallest or largest", async ({ page }) => {
  await login(page);
  await inFolder(page, n("L3 Size"));
  // documents of different sizes: the name is part of the file's bytes
  await upload(page, n("s"), n("a much longer name, so a larger file"));
  await createFolder(page, n("L3 Sub"));

  await page.locator(".filelist-header-cell", { hasText: "Size" }).click(); // largest first
  await expect.poll(() => listed(page)).toEqual([n("L3 Sub"), n("a much longer name, so a larger file"), n("s")]);
  await page.locator(".filelist-header-cell", { hasText: "Size" }).click();
  await expect.poll(() => listed(page)).toEqual([n("L3 Sub"), n("s"), n("a much longer name, so a larger file")]);
});

test("a click elsewhere saves the name; nothing in the Trash can be renamed", async ({ page }) => {
  await login(page);
  await inFolder(page, n("L3 Elsewhere"));
  await upload(page, n("l3-click"));

  await row(page, n("l3-click")).locator(".filename").click({ button: "right" });
  await page.getByLabel("New name").fill(n("l3-clicked"));
  await page.getByTestId("action-bar").click();
  await expect(row(page, n("l3-clicked"))).toBeVisible();

  await select(page, n("l3-clicked"));
  await page.getByRole("button", { name: "Move to Trash" }).click();
  await openTree(page, "Trash");
  await row(page, n("l3-clicked")).locator(".filename").click({ button: "right" });
  await expect(page.getByLabel("New name")).toHaveCount(0);
  await row(page, n("l3-clicked")).getByText(n("l3-clicked")).click();
  await page.getByRole("button", { name: n("l3-clicked") }).click();
  await expect(page.getByLabel("New name")).toHaveCount(0);
});
