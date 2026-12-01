// L1: selection and actions in the library (rename, move, trash, restore, delete).
const { test, expect } = require("@playwright/test");

const { login, row, openTree, createFolder, upload, select, n, runId, showGrid, perTest } = require("./helpers");

perTest();

test("rename, move into a folder made on the web (#85), trash and restore", async ({ page }) => {
  await login(page);
  await createFolder(page, n("L1 Dest"));
  await upload(page, n("l1-doc"));

  await select(page, n("l1-doc"));
  await page.getByRole("button", { name: "Rename" }).click();
  await page.getByLabel("New name").fill(n("l1-renamed"));
  await page.getByLabel("New name").press("Enter");
  await expect(row(page, n("l1-renamed"))).toBeVisible();

  // still selected after the rename
  await expect(page.getByTestId("action-bar")).toContainText("1 selected");
  await page.getByRole("button", { name: "Move to…" }).click();
  await page.getByTestId("move-destinations").getByText(n("L1 Dest")).click();
  await page.getByRole("button", { name: "Move here" }).click();
  await expect(row(page, n("l1-renamed"))).toHaveCount(0);

  await row(page, n("L1 Dest")).getByText(n("L1 Dest")).click();
  await expect(row(page, n("l1-renamed"))).toBeVisible();

  await select(page, n("l1-renamed"));
  await page.getByRole("button", { name: "Move to Trash" }).click();
  await expect(row(page, n("l1-renamed"))).toHaveCount(0);

  await openTree(page, "Trash");
  await expect(row(page, n("l1-renamed"))).toBeVisible();
  await select(page, n("l1-renamed"));
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(row(page, n("l1-renamed"))).toHaveCount(0);

  await openTree(page, "My Files");
  await expect(row(page, n("l1-renamed"))).toBeVisible();
});

test("delete permanently and empty the trash", async ({ page }) => {
  await login(page);
  await upload(page, n("l1-gone-a"), n("l1-gone-b"), n("l1-gone-c"));
  await select(page, n("l1-gone-a"), n("l1-gone-b"), n("l1-gone-c"));
  await page.getByRole("button", { name: "Move to Trash" }).click();
  await expect(row(page, n("l1-gone-a"))).toHaveCount(0);

  await openTree(page, "Trash");
  await select(page, n("l1-gone-a"));
  await page.getByRole("button", { name: "Delete permanently" }).click();
  await expect(row(page, n("l1-gone-a"))).toHaveCount(0);
  await expect(row(page, n("l1-gone-b"))).toBeVisible();

  await page.getByRole("button", { name: "Empty Trash" }).click();
  await expect(row(page, n("l1-gone-b"))).toHaveCount(0);
  await expect(row(page, n("l1-gone-c"))).toHaveCount(0);
});

test("select all in list and grid; Rename needs one item", async ({ page }) => {
  await login(page);
  await createFolder(page, n("L1 Select"));
  await row(page, n("L1 Select")).getByText(n("L1 Select")).click();
  await upload(page, n("l1-sel-a"), n("l1-sel-b"));

  await page.getByLabel("Select all").check();
  await expect(page.getByTestId("action-bar")).toContainText("2 selected");
  await expect(page.getByRole("button", { name: "Rename" })).toBeDisabled();

  await showGrid(page);
  await expect(page.locator(".filegrid .filelist-checkbox:checked")).toHaveCount(2);
  await page.getByTestId("action-bar").getByRole("checkbox").uncheck();
  await expect(page.locator(".filegrid .filelist-checkbox:checked")).toHaveCount(0);

  await page.locator(".filegrid .filelist-checkbox").first().check();
  await expect(page.getByRole("button", { name: "Rename" })).toBeEnabled();
});

test("download the selected documents", async ({ page }) => {
  await login(page);
  // no space in the name: WebKit turns spaces in download names into "_"
  const name = `l1-dl-${runId()}`;
  await upload(page, name);
  await select(page, name);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download" }).click();
  expect((await download).suggestedFilename()).toBe(`${name}.pdf`);
});

test("a folder is never offered as a destination inside itself", async ({ page }) => {
  await login(page);
  await createFolder(page, n("L1 Parent"));
  await row(page, n("L1 Parent")).getByText(n("L1 Parent")).click();
  await createFolder(page, n("L1 Child"));
  await openTree(page, "My Files");

  await select(page, n("L1 Parent"));
  await page.getByRole("button", { name: "Move to…" }).click();
  const list = page.getByTestId("move-destinations");
  await expect(list).toContainText("My Files");
  await expect(list).not.toContainText(n("L1 Parent"));
  await expect(list).not.toContainText(n("L1 Child"));
});

test("the address keeps the folder on show: reload, Back, Trash", async ({ page }) => {
  await login(page);
  await createFolder(page, n("L2 Address"));
  await row(page, n("L2 Address")).getByText(n("L2 Address")).click();
  await upload(page, n("l2-address"));

  await page.reload();
  await expect(row(page, n("l2-address"))).toBeVisible();

  await page.goBack();
  await expect(row(page, n("L2 Address"))).toBeVisible();

  await openTree(page, "Trash");
  await page.reload();
  await expect(page.getByRole("button", { name: "Empty Trash" })).toBeVisible();
});
