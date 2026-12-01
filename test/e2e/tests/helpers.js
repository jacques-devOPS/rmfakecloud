// Shared by the library browser tests: one user per browser and file, names unique per run.
const { test, expect } = require("@playwright/test");

const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n" +
    "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n" +
    "trailer<</Root 1 0 R>>\n%%EOF\n"
);

// one user per browser and spec file (see serve.sh): tests running at the same time
// never share a library
async function login(page) {
  const info = test.info();
  const file = require("path").basename(info.file).replace(/\.spec\.js$/, "");
  const user = `e2e_${info.project.name}_${file}`;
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

// a fresh folder for one test, opened: few items, so every row is on screen
async function inFolder(page, name) {
  await createFolder(page, name);
  await row(page, name).getByText(name).click();
  await expect(page.getByRole("button", { name })).toBeVisible();
}

// the list/grid switch: the visible part is the radio's label
async function showGrid(page) {
  await page.locator('label[for="grid"]').click();
  await expect(page.locator("#grid")).toBeChecked();
}

async function select(page, ...names) {
  for (const n of names) await row(page, n).locator(".filelist-select").click();
}

// names are unique per run, so tests can repeat against the same server
let id = "";
const n = (name) => `${name} ${id}`;
const runId = () => id;

// call once at the top of each spec file: a fresh id per test, confirm dialogs accepted
// (a hook here would be registered only by the first file that loads this module)
function perTest() {
  test.beforeEach(({ page }, info) => {
    id = `${info.repeatEachIndex}${Date.now().toString(36)}`;
    page.on("dialog", (d) => d.accept());
  });
}

module.exports = { PDF, login, row, treeItem, openTree, createFolder, upload, select, showGrid, inFolder, n, runId, perTest };
