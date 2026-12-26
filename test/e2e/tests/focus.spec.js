// #141: one hover and focus look for every button and field, from the theme's variables
// (--app-accent, --app-hover-fill, --app-focus-ring-width).
// Hover: the control keeps its colours and text colour, lightened by the hover fill, with
// an accent border, drawn above its neighbours in a group. Focus: an accent ring, whole;
// buttons and checkboxes only for the keyboard, text fields while they take typing.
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
// the element drawn at a point on the control's left and right edge
const onEdges = (page, locator) => locator.evaluate((el) => {
  const r = el.getBoundingClientRect();
  const at = (x) => document.elementFromPoint(x, r.top + r.height / 2);
  return [at(r.left + 0.5) === el || el.contains(at(r.left + 0.5)), at(r.right - 0.5) === el || el.contains(at(r.right - 0.5))];
});

// Hover: accent border (if the control has one), the fill laid over it (not on a
// checkbox: its box is its check mark), its text colour unchanged (readable on any
// background), and drawn above its neighbours
async function expectHover(page, control, { border = true, fill = true } = {}) {
  const accent = await themeColour(page, "--app-accent");
  await page.mouse.move(0, 0);
  const colour = await style(control, "color");
  await control.hover();
  if (border) await expect.poll(() => borders(control)).toEqual([accent, accent, accent, accent]);
  if (fill) await expect.poll(async () => {
    const [image, bg] = [await style(control, "backgroundImage"), await style(control, "backgroundColor")];
    return image.includes("gradient") || bg === (await themeColour(page, "--app-hover-fill"));
  }, { message: `hover fill on ${control}` }).toBe(true);
  expect(await style(control, "color")).toBe(colour);
  expect(await onEdges(page, control), `drawn on top: ${control}`).toEqual([true, true]);
  await page.mouse.move(0, 0);
}

// Keyboard focus: the accent ring. The control is reached with Tab from the control
// before it (every browser shows keyboard focus then; focus set by a script may not show)
async function expectKeyboardRing(page, control) {
  const accent = await themeColour(page, "--app-accent");
  await control.evaluate((el) => {
    const scope = el.closest(".modal") || document;
    const tabbable = [...scope.querySelectorAll("button, input, select, textarea, a[href], [tabindex]")]
      .filter((e) => e.tabIndex >= 0 && !e.disabled && e.getClientRects().length);
    const before = tabbable[tabbable.indexOf(el) - 1];
    if (before) before.focus();
    else if (scope !== document) scope.focus(); // a dialog: Tab from the dialog itself
    else el.blur();
  });
  await page.keyboard.press("Tab");
  await expect(control).toBeFocused();
  await expect.poll(() => style(control, "boxShadow")).toContain(accent);
}

// A mouse click on a button or checkbox: no ring
async function expectNoRingOnClick(page, control) {
  const accent = await themeColour(page, "--app-accent");
  await control.evaluate((el) => el.blur()); // not focused yet: a click is what focuses it
  await control.click();
  // let any fade finish (Bootstrap fades the ring over 0.15 s), then look
  await control.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  expect(await style(control, "boxShadow")).not.toContain(accent);
}

async function openViewer(page) {
  await login(page);
  await inFolder(page, n("Focus"));
  const name = n("focus-doc");
  await uploadPdf(page, name, pdfPages(3));
  await row(page, name).getByText(name).click();
  await expect(page.getByTestId("viewer-page").locator("canvas").last()).toBeVisible();
}

test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name.startsWith("phone_"), "desktop pointer");
  await page.setViewportSize({ width: 1300, height: 800 });
});

test("viewer: the page box and the controls around it", async ({ page }) => {
  await openViewer(page);
  const accent = await themeColour(page, "--app-accent");
  const box = page.getByRole("textbox", { name: "Page" });

  await expectHover(page, box);
  await expectHover(page, page.getByRole("button", { name: "Next page" }));
  await expectHover(page, page.getByRole("button", { name: "Zoom in" }));
  await expectHover(page, page.getByRole("button", { name: "View", exact: true }));

  // focus while typing: accent on all four sides, the ring, drawn over both neighbours
  await box.click();
  await page.mouse.move(0, 0);
  await expect.poll(() => borders(box)).toEqual([accent, accent, accent, accent]);
  await expect.poll(() => style(box, "boxShadow")).toContain(accent);
  expect(await onEdges(page, box)).toEqual([true, true]);
  // the whole ring fits inside the toolbar's scrolling part (which clips what sticks out)
  const ring = await box.evaluate((el) => {
    const w = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--app-focus-ring-width"));
    const r = el.getBoundingClientRect();
    const strip = el.closest("[data-testid=viewer-strip]");
    const s = strip.getBoundingClientRect();
    const st = getComputedStyle(strip);
    const clip = { top: s.top + parseFloat(st.borderTopWidth), bottom: s.bottom - parseFloat(st.borderBottomWidth) };
    return { above: r.top - w >= clip.top - 0.5, below: r.bottom + w <= clip.bottom + 0.5 };
  });
  expect(ring).toEqual({ above: true, below: true });

  await expectKeyboardRing(page, page.getByRole("button", { name: "Zoom out" }));
  await expectNoRingOnClick(page, page.getByRole("button", { name: "Zoom out" }));

  // a menu item with the keyboard
  await page.getByRole("button", { name: "View", exact: true }).click();
  await page.keyboard.press("ArrowDown");
  const item = page.locator(".dropdown-item:focus");
  await expect.poll(() => style(item, "boxShadow")).toContain(accent);
  await page.keyboard.press("Escape");

  // thumbnails
  await page.getByRole("button", { name: "View", exact: true }).click();
  await page.getByRole("menuitemcheckbox", { name: "Thumbnails" }).click();
  const thumb = page.getByTestId("viewer-thumbnails").getByRole("button", { name: "Page 2" });
  await expectHover(page, thumb, { border: false });
  await expectKeyboardRing(page, thumb);
});

test("library: buttons, toggles, checkboxes, the sidebar search and a dialog", async ({ page }) => {
  await login(page);
  await inFolder(page, n("Focus lib"));
  await uploadPdf(page, n("focus-lib-doc"), pdfPages(1));
  const accent = await themeColour(page, "--app-accent");

  await expectHover(page, page.getByRole("button", { name: "Create Folder" }));
  await expectHover(page, page.getByRole("button", { name: "Folders", exact: true }));
  await expectHover(page, page.locator('label[for="grid"]')); // a toggle (btn-check)
  await expectKeyboardRing(page, page.getByRole("button", { name: "Create Folder" }));

  // checkboxes: the list's and Select all, one look; a click shows no ring; checked = accent
  const box = row(page, n("focus-lib-doc")).locator('input[type="checkbox"]');
  await expectHover(page, box, { fill: false });
  await expectNoRingOnClick(page, box);
  await expect.poll(() => style(box, "backgroundColor")).toBe(accent);
  await expectKeyboardRing(page, box);
  const all = page.getByTestId("action-bar").locator('input[type="checkbox"]');
  expect(await style(all, "width")).toBe(await style(box, "width"));
  await expect.poll(() => style(all, "backgroundColor")).toBe(accent); // some selected: the accent too

  // text fields: the sidebar search
  await page.getByRole("button", { name: "Search folders" }).click();
  const search = page.getByRole("textbox", { name: "Folder name" });
  await expect(search).toBeFocused();
  await expect.poll(() => borders(search)).toEqual([accent, accent, accent, accent]);
  await expect.poll(() => style(search, "boxShadow")).toContain(accent);
  await page.getByRole("button", { name: "Search folders" }).click();

  // a dialog: its field, its primary button and its close button
  await page.getByRole("button", { name: "Create Folder" }).click();
  const field = page.locator(".modal input");
  await field.focus();
  await expect.poll(() => style(field, "boxShadow")).toContain(accent);
  await field.fill("x");
  await field.evaluate((el) => el.blur()); // a focused field stays above a hovered neighbour
  await expectHover(page, page.locator(".modal").getByRole("button", { name: "Create", exact: true }));
  const close = page.locator(".modal .btn-close");
  await expectHover(page, close, { border: false });
  await expectKeyboardRing(page, close);
});

test("a theme changes the accent in one place: rings and hover borders follow", async ({ page }) => {
  await openViewer(page);
  await page.evaluate(() => document.documentElement.style.setProperty("--app-accent", "rgb(0, 128, 255)"));
  const zoomOut = page.getByRole("button", { name: "Zoom out" });
  await expectKeyboardRing(page, zoomOut);
  await expect.poll(() => style(zoomOut, "boxShadow")).toContain("rgb(0, 128, 255)");
  await expectHover(page, page.getByRole("button", { name: "Zoom in" }));
});

test("phone: the top bar's menu button has the same hover and keyboard ring", async ({ page }) => {
  await page.setViewportSize({ width: 396, height: 532 });
  await login(page);
  const menu = page.getByRole("button", { name: "Menu" });
  await expectHover(page, menu);
  await expectKeyboardRing(page, menu);
  await expectNoRingOnClick(page, menu);
});
