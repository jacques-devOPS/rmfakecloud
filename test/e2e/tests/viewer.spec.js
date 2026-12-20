// V1: the viewer's toolbar. Pages, zoom, fit, layout, rotate, thumbnails, the keys, at a
// desktop size and a phone size (the Fold, folded). The phone projects (touch) run the
// phone tests at their own size.
const { test, expect } = require("@playwright/test");

const { login, row, inFolder, uploadPdf, pdfPages, textPdf, n, perTest, pageArea, pageBox, slot, sideways, selected, view } = require("./helpers");

perTest();

const WIDE = { width: 1300, height: 800 };
const PHONE = { width: 396, height: 532 };

const percent = (page) => page.getByRole("button", { name: /^Zoom \d+ %, back to the fit$/ });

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

const isPhone = (info) => info.project.name.startsWith("phone_");
// the page width at "Width": the area less the margin on each side (#181); by default 7 %
// with a mouse, none on a touch screen, asked of the browser as the app does
const defaultMargin = (page) => page.evaluate(() => (window.matchMedia("(pointer: fine)").matches ? 7 : 0));
const widthAt = async (page, b, margin) => b.width * (1 - (2 * (margin ?? (await defaultMargin(page)))) / 100);
// a test for `size`: desktop projects take that size; phone projects run the phone tests
// only, at their own size
async function sizeFor(page, info, size) {
  test.skip(isPhone(info) && size !== PHONE, "desktop size");
  if (!isPhone(info)) await page.setViewportSize(size);
}

const zoomValue = async (page) => parseInt(await percent(page).innerText(), 10);
const box = async (page) => pageArea(page).evaluate((el) => ({ width: el.clientWidth, height: el.clientHeight }));

for (const size of [WIDE, PHONE]) {
  const at = `${size.width}x${size.height}`;

  test(`pages: buttons, page box, keys (${at})`, async ({ page }, info) => {
    await sizeFor(page, info, size);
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

  test(`zoom: − + and back to the fit, with the keys too (${at})`, async ({ page }, info) => {
    await sizeFor(page, info, size);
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

  test(`fit: whole page, width, height, tablet size; kept after a reload (${at})`, async ({ page }, info) => {
    await sizeFor(page, info, size);
    await openDocument(page);
    const s = async () => slot(page, 1).boundingBox();

    let b = await box(page);
    let p = await s(); // whole page: inside the box, touching one side
    expect(p.width).toBeLessThanOrEqual(b.width + 1);
    expect(p.height).toBeLessThanOrEqual(b.height + 1);
    expect(Math.min(b.width - p.width, b.height - p.height)).toBeLessThan(2);

    await view(page, "Width");
    await expect.poll(async () => Math.abs((await s()).width - (await widthAt(page, b)))).toBeLessThan(2);
    await view(page, "Height");
    b = await box(page);
    await expect.poll(async () => Math.abs((await s()).height - b.height)).toBeLessThan(2);
    await view(page, "Tablet size (100 %)");
    await expect.poll(async () => (await s()).width).toBe(400); // real size: 300 units × 96/72
    await expect.poll(() => zoomValue(page)).toBe(100);

    await page.reload();
    await expect(slot(page, 1).locator("canvas")).toBeVisible();
    await expect.poll(() => zoomValue(page)).toBe(100); // the fit is kept
    await page.getByRole("button", { name: "View", exact: true }).click();
    await expect(page.getByRole("menuitemradio", { name: "Tablet size (100 %)" })).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape"); // closes the menu, the viewer stays
    await expect(pageArea(page)).toBeVisible();
  });

  test(`layout: two pages, continuous; rotate; thumbnails (${at})`, async ({ page }, info) => {
    await sizeFor(page, info, size);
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
    await expect.poll(() => pageArea(page).locator("canvas").count()).toBeGreaterThan(0);
    expect(await pageArea(page).locator("canvas").count()).toBeLessThan(12);
    await pageArea(page).evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expect(pageBox(page)).toHaveValue("12");
    await expect(slot(page, 12).locator("canvas")).toBeVisible();
    await pageBox(page).fill("5");
    await pageBox(page).press("Enter");
    await expect(slot(page, 5)).toBeInViewport();
    await expect(pageBox(page)).toHaveValue("5");

    // the layout is kept after a reload, and the page too (#162)
    await page.reload();
    await expect(pageArea(page).locator("[data-page]")).toHaveCount(12);
    await expect(pageBox(page)).toHaveValue("5");
    await view(page, "One page");
    await expect(pageArea(page).locator("[data-page]")).toHaveCount(1);

    // rotate: the portrait page turns landscape
    await view(page, "Rotate");
    await expect.poll(async () => {
      const r = await slot(page, 5).boundingBox();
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

  test(`menus: under their buttons, inside the window; their keys stay theirs (${at})`, async ({ page }, info) => {
    await sizeFor(page, info, size);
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

// V2: the properties panel. Rows with a value only, grouped; a column beside the pages on
// a desktop, over the pages on a phone; closed with its button or the View menu.
for (const size of [WIDE, PHONE]) {
  const at = `${size.width}x${size.height}`;

  test(`properties: rows with a value, close (${at})`, async ({ page }, info) => {
    await sizeFor(page, info, size);
    await openDocument(page, 3, 595, 842); // A4 in PDF points
    await view(page, "Properties");
    const panel = page.getByTestId("viewer-properties");
    const value = (group, name) =>
      panel.getByRole("region", { name: group }).locator("dt", { hasText: new RegExp(`^${name}$`) }).locator("xpath=following-sibling::dd");
    await expect(value("Document", "Type")).toHaveText("PDF");
    await expect(value("Document", "Pages")).toHaveText("3");
    await expect(value("Document", "Folder")).toHaveText(n("V1"));
    await expect(value("PDF file", "Page size")).toHaveText("210 × 297 mm");
    // nothing to show, no row and no group: no book data
    await expect(panel.getByRole("region", { name: "Book" })).toHaveCount(0);
    // the server writes "portrait" in the .content file of an upload; nothing else yet
    await expect(panel.getByRole("region", { name: "Content" }).locator("dt")).toHaveText(["Orientation"]);
    await expect(value("Content", "Orientation")).toHaveText("Portrait");
    await expect(value("Document", "Last opened")).toHaveCount(0);

    const p = await panel.boundingBox();
    const pages = await pageArea(page).boundingBox();
    if (isPhone(info) || size === PHONE) {
      // over the pages, as wide as they are
      expect(Math.abs(p.x - pages.x)).toBeLessThan(2);
      expect(p.width).toBeGreaterThanOrEqual(pages.width - 2);
    } else {
      // beside the pages
      expect(p.x).toBeGreaterThanOrEqual(pages.x + pages.width - 1);
    }

    await page.getByRole("button", { name: "View", exact: true }).click();
    await expect(page.getByRole("menu", { name: "View" }).getByRole("menuitemcheckbox", { name: "Properties" })).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");
    await panel.getByRole("button", { name: "Close properties" }).click();
    await expect(panel).toHaveCount(0);
    await expect(pageArea(page)).toBeVisible();
  });
}

test("a document opens at page 1 with its own zoom and rotation; the fit and layout carry over", async ({ page }, info) => {
  test.skip(isPhone(info), "desktop size");
  await page.setViewportSize(WIDE);
  await openDocument(page, 4);
  await view(page, "Width");
  await page.getByRole("button", { name: "Zoom in" }).click(); // a zoom of its own
  await view(page, "Rotate");
  await page.getByRole("button", { name: "Next page" }).click();
  await pageArea(page).focus();
  await page.keyboard.press("Escape");
  const second = n("v1-second");
  await uploadPdf(page, second, pdfPages(3));
  await row(page, second).getByText(second).click();
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await expect(pageBox(page)).toHaveValue("1");
  const s = await slot(page, 1).boundingBox();
  expect(s.height).toBeGreaterThan(s.width); // not rotated
  const b = await box(page);
  expect(Math.abs(s.width - (await widthAt(page, b)))).toBeLessThan(2); // fit: width, carried over; the zoom is not
});

test("one page and two pages: the page area never empties on a page turn", async ({ page }, info) => {
  await sizeFor(page, info, isPhone(info) ? PHONE : WIDE);
  await openDocument(page);
  for (const layout of ["One page", "Two pages"]) {
    await view(page, layout);
    await expect(slot(page, 1).locator("canvas")).toBeVisible();
    for (let i = 0; i < 4; i++) {
      await page.getByRole("button", { name: "Next page" }).click();
      // right after the click: a page is there, and soon drawn
      expect(await pageArea(page).locator("[data-page]").count()).toBeGreaterThan(0);
      await expect(pageArea(page).locator("canvas").first()).toBeVisible();
    }
    await pageBox(page).fill("1");
    await pageBox(page).press("Enter");
  }
});

test("two pages: an odd count ends with the last page alone; Next stops there", async ({ page }, info) => {
  await sizeFor(page, info, isPhone(info) ? PHONE : WIDE);
  await openDocument(page, 5);
  await view(page, "Two pages");
  const next = page.getByRole("button", { name: "Next page" });
  const prev = page.getByRole("button", { name: "Previous page" });
  await expect(prev).toBeDisabled();
  await next.click();
  await next.click();
  await expect(slot(page, 5)).toBeVisible();
  await expect(pageArea(page).locator("[data-page]")).toHaveCount(1);
  await expect(next).toBeDisabled();
  // the thumbnails mark both pages of a spread
  await prev.click();
  await view(page, "Thumbnails");
  const thumbs = page.getByTestId("viewer-thumbnails");
  await expect(thumbs.locator("[aria-current]")).toHaveCount(2);
});

test("continuous: a zoom keeps the page at the top", async ({ page }, info) => {
  await sizeFor(page, info, isPhone(info) ? PHONE : WIDE);
  await openDocument(page);
  await view(page, "Continuous");
  await expect(pageArea(page).locator("[data-page]")).toHaveCount(12);
  await pageArea(page).evaluate((el) => el.scrollTo(0, el.querySelector('[data-page="8"]').offsetTop + 20));
  await expect(pageBox(page)).toHaveValue("8");
  for (const button of ["Zoom out", "Zoom in", "Zoom in"]) {
    await page.getByRole("button", { name: button }).click();
    await expect(pageBox(page)).toHaveValue("8");
    await expect(slot(page, 8)).toBeInViewport();
    const top = await pageArea(page).evaluate((el) => el.scrollTop - el.querySelector('[data-page="8"]').offsetTop);
    expect(top).toBeGreaterThanOrEqual(0); // page 8 starts at or above the top
    expect(top).toBeLessThan((await slot(page, 8).boundingBox()).height / 3);
  }
});

// a page's box lies inside the page area, left to right
async function inside(page, p) {
  await pageArea(page).evaluate((el, p) => el.scrollTo(0, el.querySelector(`[data-page="${p}"]`).offsetTop), p);
  await expect(slot(page, p).locator("canvas")).toBeVisible();
  const [area, s] = [await pageArea(page).boundingBox(), await slot(page, p).boundingBox()];
  expect(s.x).toBeGreaterThanOrEqual(area.x - 1);
  expect(s.x + s.width).toBeLessThanOrEqual(area.x + area.width + 1);
}

for (const layout of ["Continuous", "Two pages"]) {
  test(`${layout}, pages of different widths: Width fits the widest page, no sideways scroll (#169)`, async ({ page }, info) => {
    await sizeFor(page, info, isPhone(info) ? PHONE : WIDE);
    // page 5 is twice as wide as the others
    await openDocument(page, 8, (i) => (i === 5 ? 600 : 300), 400);
    await view(page, layout);
    await view(page, "Width");
    if (layout === "Continuous") {
      await expect(pageArea(page).locator("[data-page]")).toHaveCount(8);
      for (const p of [1, 5]) await inside(page, p);
    } else {
      await pageBox(page).fill("5");
      await pageBox(page).press("Enter");
      await expect(slot(page, 5).locator("canvas")).toBeVisible();
    }
    await expect.poll(() => sideways(page)).toBeLessThanOrEqual(1);
  });
}

test("Continuous, one page twice as tall: Whole page fits the tallest page (#169)", async ({ page }, info) => {
  await sizeFor(page, info, isPhone(info) ? PHONE : WIDE);
  // page 3 is twice as tall; at the old fit (page 1) it would not fit the window (not
  // taller: on a phone the fit would reach the smallest zoom, 25 %)
  await openDocument(page, 5, 300, (i) => (i === 3 ? 800 : 400));
  await view(page, "Continuous");
  await view(page, "Whole page");
  await expect(pageArea(page).locator("[data-page]")).toHaveCount(5);
  await pageArea(page).evaluate((el) => el.scrollTo(0, el.querySelector('[data-page="3"]').offsetTop));
  await expect(slot(page, 3).locator("canvas")).toBeVisible();
  await expect.poll(async () => (await slot(page, 3).boundingBox()).height).toBeLessThanOrEqual((await box(page)).height + 1);
  await expect.poll(() => sideways(page)).toBeLessThanOrEqual(1);
});

test(`the page box matches "/ n" next to it; 16 px on touch screens (#177)`, async ({ page }, info) => {
  await sizeFor(page, info, isPhone(info) ? PHONE : WIDE);
  await openDocument(page, 8);
  const count = page.getByText(/^\/ 8$/);
  const [boxFont, countFont] = [
    await pageBox(page).evaluate((el) => getComputedStyle(el).fontSize),
    await count.evaluate((el) => getComputedStyle(el).fontSize),
  ];
  if (isPhone(info)) expect(boxFont).toBe("16px");
  else expect(boxFont).toBe(countFont);
  const [b, c] = [await pageBox(page).boundingBox(), await count.boundingBox()];
  expect(Math.abs(b.height - c.height)).toBeLessThanOrEqual(1);
  expect(Math.abs(b.y - c.y)).toBeLessThanOrEqual(1);
  // three digits fit in the box
  await pageBox(page).fill("888");
  expect(await pageBox(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test("thumbnails open at the page shown", async ({ page }, info) => {
  await sizeFor(page, info, isPhone(info) ? PHONE : WIDE);
  await openDocument(page, 30);
  await pageBox(page).fill("25");
  await pageBox(page).press("Enter");
  await view(page, "Thumbnails");
  await expect(page.getByTestId("viewer-thumbnails").getByRole("button", { name: "Page 25" })).toBeInViewport();
});

test("phone: Esc in the folder drawer closes the drawer, the document stays", async ({ page }, info) => {
  await sizeFor(page, info, PHONE);
  await openDocument(page, 2);
  await page.getByRole("button", { name: "Folders", exact: true }).click();
  await expect(page.getByTestId("sidebar")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("sidebar")).toBeHidden();
  await expect(pageArea(page)).toBeVisible();
  await expect(page.getByTestId("folder-page")).toHaveCount(0);
});

test("loading: the text names the file's kind; every control is in place, off, the same height", async ({ page }, info) => {
  await sizeFor(page, info, isPhone(info) ? PHONE : WIDE);
  await login(page);
  await inFolder(page, n("V1 Loading"));
  const name = n("v1-loading");
  await uploadPdf(page, name, pdfPages(3));
  // hold the document back until the loading state is checked
  let release;
  const held = new Promise((r) => (release = r));
  await page.route("**/ui/api/documents/*", async (route) => {
    await held;
    await route.continue();
  });
  await row(page, name).getByText(name).click();
  // "Loading PDF…" once a fresh upload reports its kind (#140); until then "document"
  await expect(page.getByText(/^Loading (PDF|document)…$/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Next page" })).toBeDisabled();
  await expect(pageBox(page)).toBeDisabled();
  await expect(page.getByRole("button", { name: "View", exact: true })).toBeDisabled();
  const before = await page.getByTestId("viewer-toolbar").boundingBox();
  release();
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  // loaded: nothing moved, and every control is one height on one line
  expect(await page.getByTestId("viewer-toolbar").boundingBox()).toEqual(before);
  const boxes = await page.getByTestId("viewer-toolbar").evaluate((el) =>
    [...el.querySelectorAll(".btn, .form-control, .input-group-text")].map((e) => {
      const r = e.getBoundingClientRect();
      return { top: Math.round(r.top), height: Math.round(r.height) };
    }));
  expect(new Set(boxes.map((b) => b.height)).size).toBe(1);
  expect(new Set(boxes.map((b) => b.top)).size).toBe(1);
});

test("phone sizes: the bars above the pages hide on scrolling down, come back on scrolling up and on a tap (#180)", async ({ page }, info) => {
  await sizeFor(page, info, PHONE);
  await openDocument(page, 12);
  await view(page, "Continuous");
  await view(page, "Width");
  await expect(pageArea(page).locator("[data-page]")).toHaveCount(12);
  const toolbar = page.getByTestId("viewer-toolbar");
  // the reader's scrolling: a wheel turn in the page area, then the scroll; one at a time,
  // each in its own frame (scroll events of one frame come as one)
  const scrollTo = async (y) => {
    await pageArea(page).evaluate((el, y) => { el.dispatchEvent(new WheelEvent("wheel", { bubbles: true })); el.scrollTo(0, y); }, y);
    await page.waitForTimeout(80);
  };
  await scrollTo(40);
  await scrollTo(400);
  // they fold away over 200 ms (#183), not at once
  expect(await toolbar.evaluate((el) => getComputedStyle(el).transitionDuration)).toMatch(/0\.2s/);
  await expect(toolbar).toBeHidden();
  await expect(page.locator("nav").first()).toBeHidden();
  await page.waitForTimeout(450); // past the quiet time after a change
  await scrollTo(300);
  await expect(toolbar).toBeVisible();
  await expect(page.locator("nav").first()).toBeVisible();
  await page.waitForTimeout(450);
  await scrollTo(700);
  await expect(toolbar).toBeHidden();
  const a = await pageArea(page).boundingBox();
  await page.mouse.click(a.x + a.width / 2, a.y + a.height / 2); // a tap
  await expect(toolbar).toBeVisible();
  // a scroll the viewer makes itself (next page, zoom) moves no bar
  await page.waitForTimeout(450);
  await page.getByRole("button", { name: "Next page" }).click();
  await page.getByRole("button", { name: "Next page" }).click();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.waitForTimeout(200);
  await expect(toolbar).toBeVisible();
});

test("desktop: the bars stay while scrolling (#180)", async ({ page }, info) => {
  test.skip(isPhone(info), "desktop size");
  await page.setViewportSize(WIDE);
  await openDocument(page, 12);
  await view(page, "Continuous");
  await view(page, "Width");
  for (const y of [40, 600]) {
    await pageArea(page).evaluate((el, y) => { el.dispatchEvent(new WheelEvent("wheel", { bubbles: true })); el.scrollTo(0, y); }, y);
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(200);
  await expect(page.getByTestId("viewer-toolbar")).toBeVisible();
});

test("Width leaves the chosen margin on each side; the choice is kept (#181)", async ({ page }, info) => {
  await sizeFor(page, info, isPhone(info) ? PHONE : WIDE);
  await openDocument(page);
  await view(page, "Width");
  const s = async () => slot(page, 1).boundingBox();
  const b = await box(page);
  await expect.poll(async () => Math.abs((await s()).width - (await widthAt(page, b)))).toBeLessThan(2); // the default
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("rmfakecloud.viewer")).margin ?? null)).toBe(null); // not stored
  const margin = async (name) => {
    await page.getByRole("button", { name: "View", exact: true }).click();
    await page.getByRole("menu", { name: "View" }).getByRole("menuitemradio", { name, exact: true }).click();
  };
  await margin("15 % a side");
  await expect.poll(async () => Math.abs((await s()).width - (await widthAt(page, b, 15)))).toBeLessThan(2);
  const [area, p] = [await pageArea(page).boundingBox(), await s()];
  expect(Math.abs((p.x - area.x) - (area.x + area.width - p.x - p.width))).toBeLessThan(b.width * 0.02 + 20); // centred, a scroll bar at most
  await page.reload();
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await expect.poll(async () => Math.abs((await s()).width - (await widthAt(page, b, 15)))).toBeLessThan(2);
  await margin("None");
  await expect.poll(async () => Math.abs((await s()).width - b.width)).toBeLessThan(2);
  // the default is not stored: only a chosen margin is
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("rmfakecloud.viewer")).margin)).toBe(0);
  await view(page, "Whole page"); // the margin is for Width only
  const w = await s();
  expect(Math.min(b.width - w.width, b.height - w.height)).toBeLessThan(2);
});

test("Select all takes only the document's text, not the menus, folders or bars (#184)", async ({ page }) => {
  await login(page);
  const folder = n("V9");
  await inFolder(page, folder);
  const name = n("v9-pdf");
  await uploadPdf(page, name, textPdf(["Only the document", "Second line here"]));
  await row(page, name).getByText(name).click();
  const text = pageArea(page).locator('[data-page="1"] .textLayer').getByText("Only the document");
  await expect(text).toBeVisible();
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
  await page.getByRole("button", { name: "Back to the folder" }).click(); // on a phone too (the top line)
  await expect(pageArea(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.hasAttribute("data-viewer-open"))).toBe(false);
});
