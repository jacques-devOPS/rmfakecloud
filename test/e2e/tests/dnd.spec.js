// L2: drag and drop. Files from the computer upload; items dragged onto a folder move.
const { test, expect } = require("@playwright/test");

const { PDF, login, row, treeItem, openTree, createFolder, upload, select, n, perTest } = require("./helpers");

perTest();

// drops PDF files from the computer on a target (the browser cannot drag real files
// in a test, so the drop event carries them as a real drag would)
async function dropFiles(page, target, ...names) {
  const dataTransfer = await page.evaluateHandle(({ names, bytes }) => {
    const dt = new DataTransfer();
    for (const name of names) {
      dt.items.add(new File([new Uint8Array(bytes)], `${name}.pdf`, { type: "application/pdf" }));
    }
    return dt;
  }, { names, bytes: [...PDF] });
  await target.dispatchEvent("dragover", { dataTransfer });
  await target.dispatchEvent("drop", { dataTransfer });
}

const toast = (page, text) => page.locator(".Toastify__toast", { hasText: text });

test("files dropped on the folder page upload into the folder on show", async ({ page }) => {
  await login(page);
  await createFolder(page, n("L2 Page"));
  await row(page, n("L2 Page")).getByText(n("L2 Page")).click();
  await dropFiles(page, page.getByTestId("folder-page"), n("l2-page-a"), n("l2-page-b"));
  await expect(row(page, n("l2-page-a"))).toBeVisible();
  await expect(row(page, n("l2-page-b"))).toBeVisible();
});

test("files dropped on a folder upload into that folder", async ({ page }) => {
  await login(page);
  await createFolder(page, n("L2 Into"));
  await dropFiles(page, row(page, n("L2 Into")), n("l2-into"));
  await expect(row(page, n("L2 Into"))).toContainText("1");
  await expect(row(page, n("l2-into"))).toHaveCount(0);
  await row(page, n("L2 Into")).getByText(n("L2 Into")).click();
  await expect(row(page, n("l2-into"))).toBeVisible();
});

test("files dropped on the Trash are refused", async ({ page }) => {
  await login(page);
  await dropFiles(page, treeItem(page, "Trash"), n("l2-trash"));
  await expect(toast(page, "cannot be uploaded to the Trash")).toBeVisible();
});

test("an item dragged onto a folder row moves; a selection moves together", async ({ page }) => {
  await login(page);
  await createFolder(page, n("L2 Dest"));
  await upload(page, n("l2-one"), n("l2-two"), n("l2-three"));

  await row(page, n("l2-one")).dragTo(row(page, n("L2 Dest")));
  await expect(row(page, n("l2-one"))).toHaveCount(0);

  await select(page, n("l2-two"), n("l2-three"));
  await row(page, n("l2-two")).dragTo(row(page, n("L2 Dest")));
  await expect(row(page, n("l2-two"))).toHaveCount(0);
  await expect(row(page, n("l2-three"))).toHaveCount(0);

  await row(page, n("L2 Dest")).getByText(n("L2 Dest")).click();
  for (const d of ["l2-one", "l2-two", "l2-three"]) await expect(row(page, n(d))).toBeVisible();
});

test("an item dragged onto a grid folder or a sidebar folder moves", async ({ page }) => {
  await login(page);
  await createFolder(page, n("L2 Grid"));
  await createFolder(page, n("L2 Side"));
  await upload(page, n("l2-grid"), n("l2-side"));

  // the sidebar lists folders only
  await expect(treeItem(page, n("L2 Side"))).toBeVisible();
  await expect(treeItem(page, n("l2-side"))).toHaveCount(0);

  // grid first: the toast after a move covers the list/grid switch
  await page.locator("#grid").click({ force: true });
  const gridFile = (name) => page.locator(".filegrid-file-item", { hasText: n(name) });
  const gridFolder = page.locator(".filegrid-folder-item", { hasText: n("L2 Grid") });
  await gridFile("l2-grid").dragTo(gridFolder);
  await expect(gridFile("l2-grid")).toHaveCount(0);

  await gridFile("l2-side").dragTo(treeItem(page, n("L2 Side")));
  await expect(gridFile("l2-side")).toHaveCount(0);

  await openTree(page, n("L2 Side"));
  await expect(gridFile("l2-side")).toBeVisible();
  await openTree(page, n("L2 Grid"));
  await expect(gridFile("l2-grid")).toBeVisible();
});

test("a folder dropped onto itself or into its own folder is refused", async ({ page }) => {
  await login(page);
  await createFolder(page, n("L2 Self"));
  await row(page, n("L2 Self")).getByText(n("L2 Self")).click();
  await createFolder(page, n("L2 Inner"));
  await openTree(page, "My Files");

  await row(page, n("L2 Self")).dragTo(row(page, n("L2 Self")), { targetPosition: { x: 200, y: 10 } });
  await expect(toast(page, "cannot go inside itself")).toBeVisible();
  await toast(page, "cannot go inside itself").locator(".Toastify__close-button").click();
  await expect(toast(page, "cannot go inside itself")).toHaveCount(0);

  // into a folder inside it: refused by the server, with the same reason
  await openTree(page, n("L2 Self"));
  await openTree(page, "My Files");
  await expect(treeItem(page, n("L2 Inner"))).toBeVisible();
  await row(page, n("L2 Self")).dragTo(treeItem(page, n("L2 Inner")));
  await expect(toast(page, "cannot go inside itself")).toBeVisible();
  await expect(row(page, n("L2 Self"))).toBeVisible();
});

test("an .rmdoc already in the library is replaced when Overwrite is accepted", async ({ page }) => {
  await login(page);
  await createFolder(page, n("L2 Again"));
  await row(page, n("L2 Again")).getByText(n("L2 Again")).click();
  await upload(page, n("l2-again"));

  // an .rmdoc keeps the document's id, so uploading it back is a conflict
  await row(page, n("l2-again")).getByText(n("l2-again")).click();
  await page.locator(".dropdown-toggle.btn-sm").click();
  const download = page.waitForEvent("download");
  await page.getByText("Download .rmdoc").click();
  const rmdoc = await (await download).path();
  await page.getByRole("button", { name: n("L2 Again") }).click();

  await page.locator('input[type="file"]').setInputFiles({
    name: `${n("l2-again")}.rmdoc`, mimeType: "application/zip", buffer: require("fs").readFileSync(rmdoc),
  });
  await expect(row(page, n("l2-again"))).toHaveCount(1);
  await openTree(page, "Trash");
  await expect(row(page, n("l2-again"))).toHaveCount(0);
});
