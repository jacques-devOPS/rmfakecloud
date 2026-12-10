// #159: text in the viewer can be selected: a PDF's own text, and the typed text of a
// notebook (drawn as PDF text by the server)
const { test, expect } = require("@playwright/test");

const { login, row, inFolder, uploadPdf, textPdf, rmdocWithPage, n, perTest } = require("./helpers");

perTest();

const pageArea = (page) => page.getByTestId("viewer-page");
const textLayer = (page) => pageArea(page).locator('[data-page="1"] .textLayer');
const selected = (page) => page.evaluate(() => window.getSelection().toString().replace(/\s+/g, " ").trim());

async function open(page, name) {
  await row(page, name).getByText(name).click();
  await expect(textLayer(page).locator("span").first()).toBeAttached();
}

async function uploadRmdoc(page, name, rmFile) {
  await page.locator('input[type="file"]').setInputFiles([
    { name: `${name}.rmdoc`, mimeType: "application/zip", buffer: rmdocWithPage(name, rmFile) },
  ]);
  await expect(row(page, name)).toBeVisible();
}

test("a PDF's text can be selected with the mouse; zoom and pages still work", async ({ page }) => {
  await login(page);
  await inFolder(page, n("T1"));
  const name = n("t1-pdf");
  await uploadPdf(page, name, textPdf(["Hello selectable world", "Second line here"]));
  await open(page, name);

  const word = textLayer(page).getByText("Hello selectable world");
  await expect(word).toBeVisible();
  const b = await word.boundingBox();
  await page.mouse.move(b.x + 1, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width - 1, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
  expect(await selected(page)).toContain("selectable");

  // the toolbar still answers after a selection
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.getByRole("button", { name: /^Zoom \d+ %, back to the fit$/ })).toBeVisible();
});

test("a notebook's typed text can be selected, with bold, italic and headings", async ({ page }) => {
  await login(page);
  await inFolder(page, n("T2"));
  const name = n("t2-typed");
  await uploadRmdoc(page, name, "Normal_A_stroke_2_layers_v3.3.2.rm");
  await open(page, name);
  await textLayer(page).selectText();
  const text = await selected(page);
  for (const want of ["Normal bold italic", "Bold italic normal", "Bold line", "Heading line"]) expect(text).toContain(want);
});

test("a notebook's typed text keeps its accents when selected", async ({ page }) => {
  await login(page);
  await inFolder(page, n("T3"));
  const name = n("t3-accents");
  await uploadRmdoc(page, name, "Accents_plain.rm");
  await open(page, name);
  await textLayer(page).selectText();
  expect(await selected(page)).toContain("Été à Noël, ça va: où, être, cœur");
});
