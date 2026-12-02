// V1: the viewer's toolbar. Pages, zoom, fit, layout, rotate, thumbnails, the keys, at a
// desktop size and a phone size (the Fold, folded).
const { test, expect } = require("@playwright/test");

const { login, row, inFolder, uploadPdf, pdfPages, n, perTest } = require("./helpers");

perTest();

const WIDE = { width: 1300, height: 800 };
const PHONE = { width: 396, height: 532 };

const pageBox = (page) => page.getByRole("textbox", { name: "Page" });
const pageArea = (page) => page.getByTestId("viewer-page");
const percent = (page) => page.getByRole("button", { name: /^Zoom \d+ %, back to the fit$/ });
const slot = (page, p) => pageArea(page).locator(`[data-page="${p}"]`);

async function view(page, name) {
  await page.getByRole("button", { name: "View", exact: true }).click();
  await page.getByRole("menuitemradio", { name }).or(page.getByRole("menuitemcheckbox", { name })).or(page.getByRole("button", { name, exact: true })).first().click();
}

// a 12-page document (300 x 400 units a page), opened in the viewer
async function openDocument(page, pages = 12, width = 300, height = 400) {
  await login(page);
  await inFolder(page, n("V1"));
  const name = n(`v1-${pages}-pages`);
  await uploadPdf(page, name, pdfPages(pages, width, height));
  await row(page, name).getByText(name).click();
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  return name;
}

const zoomValue = async (page) => parseInt(await percent(page).innerText(), 10);
const box = async (page) => pageArea(page).evaluate((el) => ({ width: el.clientWidth, height: el.clientHeight }));

for (const size of [WIDE, PHONE]) {
  const at = `${size.width}x${size.height}`;

  test(`pages: buttons, page box, keys (${at})`, async ({ page }) => {
    await page.setViewportSize(size);
    await openDocument(page);
    await expect(page.getByTestId("viewer-strip")).toHaveJSProperty("scrollWidth", await page.getByTestId("viewer-strip").evaluate((el) => el.clientWidth)); // fits
    await expect(pageBox(page)).toHaveValue("1");
    await expect(page.getByRole("button", { name: "Previous page" })).toBeDisabled();
    await page.getByRole("button", { name: "Next page" }).click();
    await expect(pageBox(page)).toHaveValue("2");
    await expect(slot(page, 2)).toBeVisible();

    // type a number, Enter jumps; a page that does not exist is refused
    await pageBox(page).fill("7");
    await pageBox(page).press("Enter");
    await expect(slot(page, 7)).toBeVisible();
    await pageBox(page).fill("40");
    await pageBox(page).press("Enter");
    await expect(pageBox(page)).toHaveValue("7");
    // Esc in the box belongs to the box: the viewer stays
    await pageBox(page).press("Escape");
    await expect(pageArea(page)).toBeVisible();

    // arrows and Page Up / Down, outside a field
    await pageArea(page).focus();
    await page.keyboard.press("ArrowRight");
    await expect(pageBox(page)).toHaveValue("8");
    await page.keyboard.press("PageUp");
    await page.keyboard.press("ArrowLeft");
    await expect(pageBox(page)).toHaveValue("6");
    await pageBox(page).fill("12");
    await pageBox(page).press("Enter");
    await expect(page.getByRole("button", { name: "Next page" })).toBeDisabled();
  });

  test(`zoom: − + and back to the fit, with the keys too (${at})`, async ({ page }) => {
    await page.setViewportSize(size);
    await openDocument(page);
    const fitted = await zoomValue(page);
    const w = async () => (await slot(page, 1).boundingBox()).width;
    const fittedWidth = await w();

    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect.poll(() => zoomValue(page)).toBeGreaterThan(fitted);
    await expect.poll(w).toBeGreaterThan(fittedWidth);
    await page.getByRole("button", { name: "Zoom out" }).click();
    await page.getByRole("button", { name: "Zoom out" }).click();
    await expect.poll(() => zoomValue(page)).toBeLessThan(fitted);
    await percent(page).click();
    await expect.poll(() => zoomValue(page)).toBe(fitted);

    await pageArea(page).focus();
    await page.keyboard.press("Control+=");
    await expect.poll(() => zoomValue(page)).toBeGreaterThan(fitted);
    await page.keyboard.press("Control+0");
    await expect.poll(() => zoomValue(page)).toBe(fitted);
    await page.keyboard.press("Control+-");
    await expect.poll(() => zoomValue(page)).toBeLessThan(fitted);
  });

  test(`fit: whole page, width, height, tablet size; kept after a reload (${at})`, async ({ page }) => {
    await page.setViewportSize(size);
    await openDocument(page);
    const s = async () => slot(page, 1).boundingBox();

    let b = await box(page);
    let p = await s(); // whole page: inside the box, touching one side
    expect(p.width).toBeLessThanOrEqual(b.width + 1);
    expect(p.height).toBeLessThanOrEqual(b.height + 1);
    expect(Math.min(b.width - p.width, b.height - p.height)).toBeLessThan(2);

    await view(page, "Width");
    await expect.poll(async () => Math.abs((await s()).width - b.width)).toBeLessThan(2);
    await view(page, "Height");
    b = await box(page);
    await expect.poll(async () => Math.abs((await s()).height - b.height)).toBeLessThan(2);
    await view(page, "Tablet size (100 %)");
    await expect.poll(async () => (await s()).width).toBe(300); // the page's own size
    await expect.poll(() => zoomValue(page)).toBe(100);

    await page.reload();
    await expect(slot(page, 1).locator("canvas")).toBeVisible();
    await expect.poll(() => zoomValue(page)).toBe(100); // the fit is kept
    await page.getByRole("button", { name: "View", exact: true }).click();
    await expect(page.getByRole("menuitemradio", { name: "Tablet size (100 %)" })).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape"); // closes the menu, the viewer stays
    await expect(pageArea(page)).toBeVisible();
  });

  test(`layout: two pages, continuous; rotate; thumbnails (${at})`, async ({ page }) => {
    await page.setViewportSize(size);
    await openDocument(page);

    // two pages: 1-2 side by side, next shows 3-4
    await view(page, "Two pages");
    await expect(slot(page, 2)).toBeVisible();
    const one = await slot(page, 1).boundingBox();
    const two = await slot(page, 2).boundingBox();
    expect(two.x).toBeGreaterThan(one.x + one.width - 1);
    expect(Math.abs(two.y - one.y)).toBeLessThan(1);
    await page.getByRole("button", { name: "Next page" }).click();
    await expect(slot(page, 3)).toBeVisible();
    await expect(slot(page, 4)).toBeVisible();
    await expect(slot(page, 1)).toHaveCount(0);

    // continuous: every page has its box, only those near the window are drawn
    await view(page, "Continuous");
    await expect(pageArea(page).locator("[data-page]")).toHaveCount(12);
    await expect(slot(page, 3)).toBeInViewport(); // the page shown stays the page shown
    expect(await pageArea(page).locator("canvas").count()).toBeLessThan(12);
    await pageArea(page).evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expect(pageBox(page)).toHaveValue("12");
    await expect(slot(page, 12).locator("canvas")).toBeVisible();
    await pageBox(page).fill("5");
    await pageBox(page).press("Enter");
    await expect(slot(page, 5)).toBeInViewport();
    await expect(pageBox(page)).toHaveValue("5");

    // the layout is kept after a reload
    await page.reload();
    await expect(pageArea(page).locator("[data-page]")).toHaveCount(12);
    await view(page, "One page");
    await expect(pageArea(page).locator("[data-page]")).toHaveCount(1);

    // rotate: the portrait page turns landscape
    await view(page, "Rotate");
    await expect.poll(async () => {
      const r = await slot(page, 1).boundingBox();
      return r.width > r.height;
    }).toBe(true);

    // thumbnails: one per page; a click shows that page, which is marked
    await view(page, "Thumbnails");
    const thumbs = page.getByTestId("viewer-thumbnails");
    await expect(thumbs.getByRole("button")).toHaveCount(12);
    await thumbs.getByRole("button", { name: "Page 6" }).click();
    await expect(pageBox(page)).toHaveValue("6");
    await expect(thumbs.getByRole("button", { name: "Page 6" })).toHaveAttribute("aria-current", "page");
    await view(page, "Thumbnails");
    await expect(thumbs).toHaveCount(0);
  });

  test(`menus: under their buttons, inside the window; their keys stay theirs (${at})`, async ({ page }) => {
    await page.setViewportSize(size);
    await openDocument(page);
    const toggle = page.getByRole("button", { name: "View", exact: true });
    await toggle.click();
    const menu = page.locator(".dropdown-menu.show");
    await expect(menu).toBeVisible();
    const m = await menu.boundingBox();
    const t = await toggle.boundingBox();
    expect(m.y).toBeGreaterThanOrEqual(t.y + t.height - 1);
    expect(m.x).toBeGreaterThanOrEqual(0);
    expect(m.x + m.width).toBeLessThanOrEqual(size.width);
    // arrows move in the menu, not through the pages; Esc closes the menu, not the viewer
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowRight");
    await expect(pageBox(page)).toHaveValue("1");
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(pageArea(page)).toBeVisible();
    // Esc again, the focus still on the closed menu's button: back to the folder
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("folder-page")).toBeVisible();
  });
}

test("a document opens at page 1 with its own zoom; the fit and layout carry over", async ({ page }) => {
  await page.setViewportSize(WIDE);
  const first = await openDocument(page, 4);
  await page.getByRole("button", { name: "Zoom in" }).click();
  await view(page, "Rotate");
  await view(page, "Width");
  await page.getByRole("button", { name: "Next page" }).click();
  await page.keyboard.press("Escape");
  const second = n("v1-second");
  await uploadPdf(page, second, pdfPages(3));
  await row(page, second).getByText(second).click();
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await expect(pageBox(page)).toHaveValue("1");
  const s = await slot(page, 1).boundingBox();
  expect(s.height).toBeGreaterThan(s.width); // not rotated
  const b = await box(page);
  expect(Math.abs(s.width - b.width)).toBeLessThan(2); // fit: width, carried over
  expect(first).not.toBe(second);
});

test("phone: Esc in the folder drawer closes the drawer, the document stays", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openDocument(page, 2);
  await page.getByRole("button", { name: "Folders", exact: true }).click();
  await expect(page.getByTestId("sidebar")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("sidebar")).toBeHidden();
  await expect(pageArea(page)).toBeVisible();
  await expect(page.getByTestId("folder-page")).toHaveCount(0);
});
