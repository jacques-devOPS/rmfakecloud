// #159: text in the viewer can be selected: a PDF's own text, and the typed text of a
// notebook (drawn as PDF text by the server)
const { test, expect } = require("@playwright/test");

const { login, row, inFolder, uploadPdf, textPdf, rmdocWithPage, n, perTest } = require("./helpers");

perTest();

const pageArea = (page) => page.getByTestId("viewer-page");
const textLayer = (page) => pageArea(page).locator('[data-page="1"] .textLayer');
const canvas = (page) => pageArea(page).locator('[data-page="1"] canvas');

// the text layer lies on the drawn page: same box as the canvas, to the pixel
async function aligned(page) {
  await expect(async () => {
    const [t, c] = [await textLayer(page).boundingBox(), await canvas(page).boundingBox()];
    for (const k of ["x", "y", "width", "height"]) expect(Math.abs(t[k] - c[k]), k).toBeLessThanOrEqual(1);
  }).toPass();
}

async function view(page, name) {
  await page.getByRole("button", { name: "View", exact: true }).click();
  const menu = page.getByRole("menu", { name: "View" });
  await menu.getByRole("menuitemradio", { name }).or(menu.getByRole("menuitemcheckbox", { name })).or(menu.getByRole("menuitem", { name })).first().click();
}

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

  // the text is not drawn twice: the layer's own text is transparent, selected too (#168)
  expect(await word.evaluate((el) => getComputedStyle(el).color)).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
  const sel = await word.evaluate((el) => {
    const s = getComputedStyle(el, "::selection");
    return { color: s.color, background: s.backgroundColor };
  });
  expect(sel.color).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
  expect(sel.background).toMatch(/rgba\(0, 110, 255, 0\.3\)/);
  // line breaks stay untinted
  const br = textLayer(page).locator("br").first();
  if (await br.count()) expect(await br.evaluate((el) => getComputedStyle(el, "::selection").backgroundColor)).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);

  // the layer follows the page at the fit, after a zoom and after a rotation
  await aligned(page);
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.getByRole("button", { name: /^Zoom \d+ %, back to the fit$/ })).toBeVisible();
  await aligned(page);
  await view(page, "Rotate");
  await aligned(page);
});

test("thumbnails have no text layer", async ({ page }) => {
  await login(page);
  await inFolder(page, n("T4"));
  const name = n("t4-thumbs");
  await uploadPdf(page, name, textPdf(["Only in the page"]));
  await open(page, name);
  await view(page, "Thumbnails");
  const thumbs = page.getByTestId("viewer-thumbnails");
  await expect(thumbs.locator("canvas").first()).toBeVisible();
  await expect(thumbs.locator(".textLayer")).toHaveCount(0);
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

test("Select all takes only the document's text, not the menus, folders or bars (#184)", async ({ page }) => {
  await login(page);
  const folder = n("T5");
  await inFolder(page, folder);
  const name = n("t5-pdf");
  await uploadPdf(page, name, textPdf(["Only the document", "Second line here"]));
  await open(page, name);
  await expect(textLayer(page).getByText("Only the document")).toBeVisible();
  for (const how of ["keys", "command"]) {
    await pageArea(page).click();
    if (how === "keys") await page.keyboard.press("ControlOrMeta+A");
    else await page.evaluate(() => document.execCommand("selectAll")); // as a phone's selection menu does
    const all = await selected(page);
    expect(all, how).toContain("Only the document");
    for (const outside of ["Documents", "My Files", folder, "View"]) expect(all, `${how}: ${outside}`).not.toContain(outside);
  }
  // fields still take typing: the page box
  await page.getByRole("textbox", { name: "Page", exact: true }).fill("1");
  await expect(page.getByRole("textbox", { name: "Page", exact: true })).toHaveValue("1");
  // leaving the viewer gives the selection back to the rest of the app
  await page.getByRole("button", { name: "Back to the folder" }).click();
  await expect(pageArea(page)).toHaveCount(0);
  expect(await page.evaluate(() => getComputedStyle(document.body).userSelect)).not.toBe("none");
});
