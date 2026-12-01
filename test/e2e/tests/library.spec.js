// L1: selection and actions in the library (rename, move, trash, restore, delete).
const { test, expect } = require("@playwright/test");

const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n" +
    "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n" +
    "trailer<</Root 1 0 R>>\n%%EOF\n"
);

// one user per browser (see serve.sh): browsers running at once never share a trash
async function login(page) {
  const user = `e2e_${test.info().project.name}`;
  await page.goto("/");
  await page.getByPlaceholder("Username").fill(user);
  await page.getByPlaceholder("Password").fill("e2e-password");
  await page.getByRole("button", { name: "Login" }).click();
  await expect(page.locator("#userMenu")).toHaveText(user);
  await page.goto("/documents");
  await expect(page.getByTestId("action-bar")).toBeVisible();
}

const row = (page, name) => page.locator(".filelist-item", { hasText: name });
const treeItem = (page, name) =>
  page.locator(".documents-tree .treeitem-nodename", { hasText: new RegExp(`^${name}$`) });

async function openTree(page, name) {
  await treeItem(page, name).click();
}

async function createFolder(page, name) {
  await page.getByRole("button", { name: "Create Folder" }).click();
  await page.locator(".modal input").fill(name);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(row(page, name)).toBeVisible();
}

async function upload(page, ...names) {
  await page.locator('input[type="file"]').setInputFiles(
    names.map((n) => ({ name: `${n}.pdf`, mimeType: "application/pdf", buffer: PDF }))
  );
  for (const n of names) await expect(row(page, n)).toBeVisible();
}

async function select(page, ...names) {
  for (const n of names) await row(page, n).locator(".filelist-select").click();
}

// names are unique per run, so tests can repeat against the same server
let id = "";
const n = (name) => `${name} ${id}`;

test.beforeEach(({ page }, info) => {
  id = `${info.repeatEachIndex}${Date.now().toString(36)}`;
  page.on("dialog", (d) => d.accept());
});

test("rename, move into a folder made on the web (#85), trash and restore", async ({ page }) => {
  await login(page);
  await createFolder(page, n("L1 Dest"));
  await upload(page, n("l1-doc"));

  await select(page, n("l1-doc"));
  await page.getByRole("button", { name: "Rename" }).click();
  await page.getByLabel("New name").fill(n("l1-renamed"));
  await page.getByRole("button", { name: "Rename" }).last().click();
  await expect(row(page, n("l1-renamed"))).toBeVisible();

  await select(page, n("l1-renamed"));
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

  await page.locator("#grid").click({ force: true });
  await expect(page.locator(".filegrid .filelist-checkbox:checked")).toHaveCount(2);
  await page.getByTestId("action-bar").getByRole("checkbox").uncheck();
  await expect(page.locator(".filegrid .filelist-checkbox:checked")).toHaveCount(0);

  await page.locator(".filegrid .filelist-checkbox").first().check();
  await expect(page.getByRole("button", { name: "Rename" })).toBeEnabled();
});

test("download the selected documents", async ({ page }) => {
  await login(page);
  // no space in the name: WebKit turns spaces in download names into "_"
  const name = `l1-dl-${id}`;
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
