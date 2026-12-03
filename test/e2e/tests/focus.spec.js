// #141: one hover and focus look for every button and field, from the theme's variables
// (--app-accent, --app-hover-fill, --app-focus-ring): hover = grey fill and accent border,
// focus = accent border and ring, whole, above the neighbours in a group.
const { test, expect } = require("@playwright/test");

const { login, row, inFolder, uploadPdf, pdfPages, n, perTest } = require("./helpers");

perTest();

// the page's own value of a CSS colour variable, as the browser writes colours
async function themeColour(page, name) {
  return page.evaluate((v) => {
    const probe = document.createElement("i");
    probe.style.color = `var(${v})`;
    document.body.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  }, name);
}

const style = (locator, prop) => locator.evaluate((el, p) => getComputedStyle(el)[p], prop);
const borders = (locator) => locator.evaluate((el) => {
  const c = getComputedStyle(el);
  return [c.borderTopColor, c.borderRightColor, c.borderBottomColor, c.borderLeftColor];
});

async function openViewer(page) {
  await login(page);
  await inFolder(page, n("Focus"));
  const name = n("focus-doc");
  await uploadPdf(page, name, pdfPages(3));
  await row(page, name).getByText(name).click();
  await expect(page.getByTestId("viewer-page").locator("canvas")).toBeVisible();
}

test("viewer: the page box's focus is the accent, whole, above its neighbours; hover matches", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await openViewer(page);
  const accent = await themeColour(page, "--app-accent");
  const fill = await themeColour(page, "--app-hover-fill");
  const box = page.getByRole("textbox", { name: "Page" });

  // hover: grey fill and accent border, like the buttons next to it
  await box.hover();
  await expect.poll(() => borders(box)).toEqual([accent, accent, accent, accent]);
  await expect.poll(() => style(box, "backgroundColor")).toBe(fill);
  const next = page.getByRole("button", { name: "Next page" });
  await next.hover();
  await expect.poll(() => style(next, "borderTopColor")).toBe(accent);
  await expect.poll(() => style(next, "backgroundColor")).toBe(fill);

  // focus: accent on all four sides, with the ring, drawn over the "/ n" cell next to it
  await box.click();
  await page.mouse.move(0, 0);
  await expect.poll(() => borders(box)).toEqual([accent, accent, accent, accent]);
  expect(await style(box, "boxShadow")).toContain(accent);
  const b = await box.boundingBox();
  const onTop = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.getAttribute("aria-label"), [b.x + b.width - 0.5, b.y + b.height / 2]);
  expect(onTop).toBe("Page");
});

test("buttons: the keyboard focus ring is the accent; a theme changes it in one place", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await openViewer(page);
  const accent = await themeColour(page, "--app-accent");
  const zoomOut = page.getByRole("button", { name: "Zoom out" });
  await page.getByRole("textbox", { name: "Page" }).focus();
  await page.keyboard.press("Tab"); // the keyboard: the next control, Zoom out
  await expect(zoomOut).toBeFocused();
  await expect.poll(() => style(zoomOut, "boxShadow")).toContain(accent);

  // a theme sets another accent: the ring follows, nothing else to change
  await page.evaluate(() => document.documentElement.style.setProperty("--app-accent", "rgb(0, 128, 255)"));
  await expect.poll(() => style(zoomOut, "boxShadow")).toContain("rgb(0, 128, 255)");
});

test("other fields: sidebar search and the Create Folder dialog have the same focus", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await login(page);
  const accent = await themeColour(page, "--app-accent");

  await page.getByRole("button", { name: "Search folders" }).click();
  const search = page.getByRole("textbox", { name: "Folder name" });
  await expect(search).toBeFocused();
  await expect.poll(() => borders(search)).toEqual([accent, accent, accent, accent]);
  expect(await style(search, "boxShadow")).toContain(accent);
  await page.getByRole("button", { name: "Search folders" }).click();

  await page.getByRole("button", { name: "Create Folder" }).click();
  const name = page.locator(".modal input");
  await name.focus();
  await expect.poll(() => borders(name)).toEqual([accent, accent, accent, accent]);
  expect(await style(name, "boxShadow")).toContain(accent);
});
