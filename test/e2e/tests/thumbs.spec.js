// LAB step 5k: the viewer's thumbnails. Every thumbnail in one box (an A4 page as wide as
// the layout's thumbnail size) with its page fitted inside; the Thumbnails part as large as
// its thumbnails on every side of the pages, never a share of its row or column; the line
// beside them steps whole thumbnails. The lab first: its mock holds 60 thumbnails in three
// page shapes, so what a short document of one page size hides is seen here. Then the app,
// with a generated document of 60 pages in three sizes, on the same layouts, and its sizes
// set against the lab's.
//
// Chromium runs this file twice: with scroll bars hidden (the tests' browser by default)
// and with scroll bars that take room, as a desktop shows them (project chromium_bars,
// playwright.config.js, a job of its own). Every expected size is worked out with the bar's
// own thickness, and the first test checks that each run has the scroll bars it is meant to.
const { test, expect } = require("@playwright/test");

const { login, row, inFolder, uploadPdf, pdfPages, n, slot, view, perTest } = require("./helpers");

perTest();

// the rule's numbers, written again here on purpose (ui/src/layout/schema.js, THUMB): the
// box, an A4 page whose side across the way the thumbnails run is the thumbnail size (its
// width down a column, its height along a row); the cell around it (12 px wider, 30 px
// taller: the outline's room and the page number); the part's two edges (8 px)
const box = (s, along) => (along ? [Math.round((s * 210) / 297), s] : [s, Math.round((s * 297) / 210)]);
const wide = (n, s = 92) => n * (s + 12) + 8; // the part's width for n thumbnails across, down a column
const high = (n, s = 92) => n * (s + 30) + 8; // its height for n rows, along a row

// any script error on a page fails the test that caused it
const pageErrors = new WeakMap();
test.beforeEach(({ page }) => {
  const errors = [];
  pageErrors.set(page, errors);
  page.on("pageerror", (e) => errors.push(e.message));
});
test.afterEach(({ page }) => {
  expect(pageErrors.get(page), "script errors on the page").toEqual([]);
});

const NAV = { bar: ["brand", "documents", "integrations", "connect", "screenshare", "admin", "account"] };
const BAR = { bar: ["thumbs", "prev", "page", "count", "next", "zoom", "rotate"] };
// a layout: the folder tree, then a column of the Path, a toolbar and `inner`
const layoutOf = (inner, size = {}) => ({
  format: "rmfakecloud-ui-lab/3",
  tree: { d: "col", c: [NAV, { d: "row", c: [{ p: "side" }, { d: "col", c: [{ p: "crumbs" }, BAR, ...inner] }] }] },
  size: { side: 220, thumbs: 92, props: 240, ...size },
  groups: { fit: "zoom", layout: "count", rotate: "button", thumbs: "button", props: "button" },
  align: {},
  theme: {},
});

async function openLab(page, info, preset) {
  await page.setViewportSize({ width: 1900, height: 900 });
  await page.goto("/ui-lab.html");
  if (preset) {
    const file = info.outputPath("layout.json");
    require("fs").writeFileSync(file, JSON.stringify(preset));
    await page.locator("#presetfile").setInputFiles(file);
    // the lab reads the file after that call returns: wait until it says the layout is in.
    // Measured before, the lab still shows the layout from before, or a part that is just
    // being drawn again (seen on GitHub in Firefox: a part 0 px wide)
    await expect(page.locator("#pmsg")).toContainText("Loaded layout.json");
  }
  await expect(page.locator('#app [data-part="pages"]')).toBeVisible();
}

// the lab's Thumbnails as drawn: the part, its scroll bars' thickness, every box with its
// page, how many columns and rows of thumbnails it holds, and what scrolls
const labThumbs = (page) => page.locator('#app [data-part="thumbs"]').evaluate((t) => {
  const r = t.getBoundingClientRect(), cs = getComputedStyle(t), first = t.querySelector(".tb").getBoundingClientRect();
  const edge = (a, b) => Math.round(parseFloat(cs[a]) + parseFloat(cs[b]));
  const boxes = [...t.querySelectorAll(".tb")].map((b) => {
    const x = b.getBoundingClientRect(), g = b.querySelector(".pg").getBoundingClientRect();
    return { w: Math.round(x.width), h: Math.round(x.height), page: `${Math.round(g.width)}x${Math.round(g.height)}`,
      inside: g.left >= x.left - 0.5 && g.right <= x.right + 0.5 && g.top >= x.top - 0.5 && g.bottom <= x.bottom + 0.5 };
  });
  const cells = [...t.querySelectorAll(":scope > div")].map((d) => d.getBoundingClientRect());
  return {
    run: t.dataset.run, width: Math.round(r.width), height: Math.round(r.height),
    bar: [t.offsetWidth - t.clientWidth - edge("borderLeftWidth", "borderRightWidth"), t.offsetHeight - t.clientHeight - edge("borderTopWidth", "borderBottomWidth")], boxes,
    columns: new Set(cells.map((c) => Math.round(c.left))).size, rows: new Set(cells.map((c) => Math.round(c.top))).size,
    // over the pages the part is its own panel: its size, border included, and where the
    // first box stands in it
    panel: [Math.round(r.width), Math.round(r.height)], first: [Math.round(first.left - r.left), Math.round(first.top - r.top)],
    // how far the thumbnails reach past the part's own room, sideways and down (the lab's
    // handle, drawn over the part's corner, is not a thumbnail and is not counted)
    sideways: Math.max(0, Math.round(Math.max(...cells.map((c) => c.right)) - (r.left + t.clientLeft + t.clientWidth))),
    down: Math.max(0, Math.round(Math.max(...cells.map((c) => c.bottom)) - (r.top + t.clientTop + t.clientHeight))),
  };
});
const sameBox = (r, s, along = false) => {
  expect(r.boxes.length).toBe(60);
  expect([...new Set(r.boxes.map((b) => `${b.w}x${b.h}`))]).toEqual([box(s, along).join("x")]);
  expect(r.boxes.filter((b) => !b.inside), "pages outside their box").toEqual([]);
};
const setSize = (page, part, value) => page.locator(`#s-${part}`).evaluate((el, v) => {
  el.value = String(v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}, value);

test("lab: 60 thumbnails in three page shapes, each in the same A4 box with its page inside; the outline on the box; the slider sets the size", async ({ page }, info) => {
  await openLab(page, info);
  let r = await labThumbs(page);
  sameBox(r, 92);
  // the two Chromium runs differ by this alone: scroll bars that take room, or none
  if (info.project.name === "chromium_bars") expect(r.bar[0], "this run must draw scroll bars that take room").toBeGreaterThan(0);
  if (info.project.name === "chromium") expect(r.bar[0], "this run must hide its scroll bars").toBe(0);
  expect(new Set(r.boxes.map((b) => b.page)).size).toBe(3); // an A4 page, a long page, a wide page
  // the current page's outline is drawn on the box, whatever the page's own shape
  await page.locator('#app [data-part="thumbs"] > div').nth(2).click(); // page 3: a wide page
  const cur = await page.locator('#app [data-part="thumbs"] .cur .tb').first().evaluate((b) => {
    const s = getComputedStyle(b), x = b.getBoundingClientRect();
    return { style: s.outlineStyle, width: s.outlineWidth, box: `${Math.round(x.width)}x${Math.round(x.height)}` };
  });
  expect(cur).toEqual({ style: "solid", width: "2px", box: "92x130" });
  // the thumbnail size is the lab's slider, and nothing else: the box follows it
  for (const w of [60, 180]) {
    await setSize(page, "thumbs", w);
    await expect(page.locator("#s-thumbs + output")).toHaveText(String(w));
    r = await labThumbs(page);
    sameBox(r, w);
    expect(r.width).toBe(wide(1, w) + r.bar[0]);
    expect(r.sideways).toBe(0);
  }
});

// The size is the side across the way the thumbnails run, so the slider says which side it
// sets where they are now, and it is live: the mock follows while it moves.
for (const [name, inner, sideName, along] of [
  ["left of the pages", [{ d: "row", c: [{ p: "thumbs" }, { p: "pages" }] }], "width", false],
  ["under the pages", [{ p: "pages" }, { p: "thumbs" }], "height", true],
  ["above the pages", [{ p: "thumbs" }, { p: "pages" }], "height", true],
  ["floating over the pages", [{ d: "row", c: [{ p: "pages" }, { p: "thumbs", o: "float" }] }], "height", true],
  ["as a card over the pages", [{ d: "row", c: [{ p: "pages" }, { p: "thumbs", o: "card" }] }], "width", false],
]) {
  test(`lab, the size slider with Thumbnails ${name}: it sets their ${sideName}, says so, and is live`, async ({ page }, info) => {
    await openLab(page, info, layoutOf(inner));
    const slider = page.locator("#s-thumbs");
    await expect(page.locator('label[for="s-thumbs"]')).toHaveText(`Thumbnails: ${sideName}, px`);
    await expect(slider).toHaveAttribute("type", "range");
    // moved, not let go: the mock follows at once, and the slider is still the same element
    await slider.evaluate((el) => { window.__slider = el; });
    for (const s of [60, 180, 120]) {
      await slider.evaluate((el, v) => { el.value = String(v); el.dispatchEvent(new Event("input", { bubbles: true })); }, s);
      const r = await labThumbs(page);
      sameBox(r, s, along);
      if (name === "left of the pages") expect(r.width).toBe(wide(1, s) + r.bar[0]);
      if (name === "under the pages" || name === "above the pages") expect(r.height).toBe(high(1, s) + r.bar[1]);
      expect(await page.evaluate(() => window.__slider.isConnected && window.__slider === document.querySelector("#s-thumbs")), "the slider was drawn again while moving").toBe(true);
      await expect(page.locator("#s-thumbs + output")).toHaveText(String(s));
    }
    // let go: kept, as one step; Undo gives the size before the slider moved
    await slider.evaluate((el) => el.dispatchEvent(new Event("change", { bubbles: true })));
    await page.reload();
    sameBox(await labThumbs(page), 120, along);
    await expect(page.locator("#s-thumbs")).toHaveValue("120");
  });
}

test("lab: the slider's change is one step for Undo; the folder tree and Properties keep typed widths", async ({ page }, info) => {
  await openLab(page, info);
  const slider = page.locator("#s-thumbs");
  for (const s of [70, 100, 150]) await slider.evaluate((el, v) => { el.value = String(v); el.dispatchEvent(new Event("input", { bubbles: true })); }, s);
  await slider.evaluate((el) => el.dispatchEvent(new Event("change", { bubbles: true })));
  sameBox(await labThumbs(page), 150);
  await page.getByRole("button", { name: "Undo" }).click();
  sameBox(await labThumbs(page), 92);
  await expect(page.locator("#s-thumbs")).toHaveValue("92");
  // not sliders: a width typed in, as before
  for (const part of ["side", "props"]) await expect(page.locator(`#s-${part}`)).toHaveAttribute("type", "number");
  await page.locator("#s-side").fill("300");
  await page.locator("#s-side").dispatchEvent("change");
  await expect.poll(async () => Math.round((await page.locator('#app [data-part="side"]').boundingBox()).width)).toBe(300);
});

// Review of this step: the controls were drawn again after each key, and the slider lost the
// keyboard after one press.
test("lab: the size slider takes the keyboard: each arrow press moves it one step, and the focus stays on it", async ({ page }, info) => {
  await openLab(page, info);
  const slider = page.locator("#s-thumbs");
  await slider.focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveValue("95");
  await expect(slider).toBeFocused();
  sameBox(await labThumbs(page), 95);
  await page.keyboard.press("ArrowLeft");
  await expect(slider).toHaveValue("94");
  await expect(slider).toBeFocused();
});

// A slide ends when the pointer lets go, or is taken away by the browser, with no timer:
// back where it started, nothing is kept; else the change is one step.
test("lab: a slide that comes back where it started keeps nothing; one the browser takes away is kept as one step", async ({ page }, info) => {
  await openLab(page, info);
  const slider = page.locator("#s-thumbs"), undo = page.getByRole("button", { name: "Undo" });
  const slide = (v) => slider.evaluate((el, x) => { el.value = String(x); el.dispatchEvent(new Event("input", { bubbles: true })); }, v);
  await expect(undo).toBeDisabled();
  await slide(140);
  sameBox(await labThumbs(page), 140);
  await slide(92);
  await slider.dispatchEvent("pointerup");
  await expect(undo).toBeDisabled();
  await expect(page.locator('label[for="s-thumbs"]')).toHaveText("Thumbnails: width, px");
  await slide(140);
  await slider.dispatchEvent("pointercancel");
  sameBox(await labThumbs(page), 140);
  await expect(undo).toBeEnabled();
  await undo.click();
  sameBox(await labThumbs(page), 92);
  await expect(undo).toBeDisabled();
});

test("lab: a typed width for the folder tree wins over a dragged size also when the tree sits in a column of the resized row", async ({ page }, info) => {
  // the folder tree above Thumbnails in one column; the row of that column and the pages was resized
  const tree = { d: "col", c: [NAV, { d: "row", sz: [500, 900], c: [{ d: "col", sz: [300, 400], c: [{ p: "side" }, { p: "thumbs" }] }, { d: "col", c: [{ p: "crumbs" }, BAR, { p: "pages" }] }] }] };
  await openLab(page, info, { ...layoutOf([]), tree });
  const side = page.locator('#app [data-part="side"]');
  const before = await side.boundingBox();
  expect(before.width).toBeGreaterThan(400); // the dragged share
  await page.locator("#s-side").fill("300");
  await page.locator("#s-side").dispatchEvent("change");
  await expect.poll(async () => Math.round((await side.boundingBox()).width)).toBe(300);
  // the column's own shares (heights) are kept
  expect(Math.abs((await side.boundingBox()).height - before.height)).toBeLessThanOrEqual(2);
});

// one rule on every side of the pages: across (columns) beside them, rows above or under
const SIDES = [
  { name: "left of the pages, in a row with saved shares", inner: [{ d: "row", sz: [1000, 760], c: [{ p: "thumbs" }, { p: "pages" }] }], along: false, more: [1, 0] },
  { name: "right of the pages", inner: [{ d: "row", c: [{ p: "pages" }, { p: "thumbs" }] }], along: false, more: [-1, 0] },
  { name: "under the pages", inner: [{ p: "pages" }, { p: "thumbs" }], along: true, more: [0, -1] },
  { name: "above the pages, in a column with saved shares", inner: [{ d: "col", sz: [900, 100], c: [{ p: "thumbs" }, { p: "pages" }] }], along: true, more: [0, 1] },
];
for (const side of SIDES) {
  test(`lab, Thumbnails ${side.name}: as large as their thumbnails, never a share; the line steps whole thumbnails`, async ({ page }, info) => {
    await openLab(page, info, layoutOf(side.inner));
    const size = (n) => (side.along ? high(n) : wide(n));
    const count = (r) => (side.along ? r.rows : r.columns);
    // the part's size across the way its thumbnails run, as drawn, and what must not scroll
    const check = async (n) => {
      const r = await labThumbs(page);
      expect(side.along ? r.height : r.width, "the part's size").toBe(size(n) + r.bar[side.along ? 1 : 0]);
      expect(r.run).toBe(side.along ? "along" : "down");
      expect(count(r), "thumbnails across").toBe(n);
      expect(side.along ? r.down : r.sideways, "scrolls across").toBe(0);
      sameBox(r, 92, side.along);
      return r;
    };
    await check(1);
    // the pages get the rest of the row or column
    const pages = await page.locator('#app [data-part="pages"]').boundingBox();
    expect(side.along ? pages.height : pages.width).toBeGreaterThan(side.along ? 450 : 1000);
    // one line beside them, on the side of the pages
    const line = page.locator("#app .split.step");
    await expect(line).toHaveCount(1);
    await expect(line).toHaveAttribute("aria-label", "Thumbnails: more or fewer across");
    const drag = async (cells) => {
      const b = await line.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
      const by = cells * (side.along ? high(2) - high(1) : wide(2) - wide(1));
      await page.mouse.move(x, y);
      await page.mouse.down();
      // never past the window's edge: a pointer outside the window is not reported (Firefox)
      const view = page.viewportSize(), within = (v, max) => Math.max(4, Math.min(max - 4, v));
      await page.mouse.move(within(x + side.more[0] * by, view.width), within(y + side.more[1] * by, view.height), { steps: 6 });
      await page.mouse.up();
    };
    // less than half a thumbnail: nothing changes; a whole one: one more across
    await drag(0.4);
    await check(1);
    await drag(1.1);
    await check(2);
    // kept with the layout
    await page.reload();
    await check(2);
    // from the keyboard: an arrow towards Thumbnails takes one away
    await line.focus();
    await page.keyboard.press(side.along ? (side.more[1] > 0 ? "ArrowUp" : "ArrowDown") : (side.more[0] > 0 ? "ArrowLeft" : "ArrowRight"));
    await check(1);
    await expect(line).toBeFocused();
    // dragged as far as it goes: never more than half of the row or column
    await drag(20);
    const far = await labThumbs(page);
    const room = await line.evaluate((el, along) => el.parentElement.getBoundingClientRect()[along ? "height" : "width"], side.along);
    expect(count(far)).toBeGreaterThan(1);
    expect(side.along ? far.height : far.width).toBeLessThanOrEqual(room / 2);
    expect(side.along ? far.height : far.width).toBe(size(count(far)) + far.bar[side.along ? 1 : 0]);
  });
}

// (their block keeps a number across from another place, three: it does not count here, where
// no line could set it back, and the column stays as wide as the folder tree)
test("lab: stacked under the folder tree, Thumbnails fill the column, as many per row as fit, whatever number across they keep; an ordinary line shares its height", async ({ page }, info) => {
  const tree = { d: "col", c: [NAV, { d: "row", c: [{ d: "col", c: [{ p: "side" }, { p: "thumbs", across: 3 }] }, { d: "col", c: [{ p: "crumbs" }, BAR, { p: "pages" }] }] }] };
  await openLab(page, info, { ...layoutOf([]), tree, size: { side: 260, thumbs: 92, props: 240 } });
  const r = await labThumbs(page);
  expect(Math.abs(r.width - 260)).toBeLessThanOrEqual(1); // the column: its widest part
  expect(r.columns).toBe(2); // two boxes of 92 fit 260 px, with or without a scroll bar
  expect(r.sideways).toBe(0);
  sameBox(r, 92);
  await expect(page.locator("#app .split.step")).toHaveCount(0);
  await expect(page.locator('#app .split[aria-label="Resize Folder tree and Thumbnails"]')).toHaveCount(1);
});

test("lab: a line beside a block next to Thumbnails still resizes that block against the pages", async ({ page }, info) => {
  // the maintainer's stacked layout (2026-12-19): a column, Thumbnails, the pages, in one row
  const tree = { d: "col", c: [NAV, { d: "row", c: [{ d: "col", c: [{ p: "side" }, { p: "props" }] }, { p: "thumbs" }, { p: "pages" }] }] };
  await openLab(page, info, { ...layoutOf([]), tree });
  const line = page.locator('#app .split[aria-label="Resize blocks and Page viewer"]');
  const column = page.locator('#app [data-part="side"]');
  const before = (await column.boundingBox()).width, thumbs = (await labThumbs(page)).width;
  const b = await line.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 80, b.y + b.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await column.boundingBox()).width).toBeGreaterThan(before + 60);
  expect((await labThumbs(page)).width).toBe(thumbs); // Thumbnails keep their size
});

for (const over of ["float", "card", "cover"]) {
  test(`lab: Thumbnails over the pages (${over}): the same box, the rule's room around it, one across`, async ({ page }, info) => {
    await openLab(page, info, layoutOf([{ d: "row", c: [{ p: "pages" }, { p: "thumbs", o: over, across: 3 }] }]));
    const r = await labThumbs(page);
    sameBox(r, 92, over === "float");
    // the first box stands 10 px inside the panel (the part's edge, 4, and the outline's
    // room, 6), as in the app; sideways a cover centres its thumbnails
    expect(r.first[1]).toBe(10);
    if (over !== "cover") expect(r.first[0]).toBe(10);
    if (over === "float") expect(r.rows).toBe(1); // one row over the pages, whatever number across is kept
    if (over === "float") expect(r.panel[1]).toBe(high(1) + r.bar[1]);
    if (over === "card") expect(r.panel[0]).toBe(wide(1) + r.bar[0]); // the card itself, border included
    if (over === "card") expect(r.columns).toBe(1);
    if (over === "card") expect(r.sideways).toBe(0);
    if (over === "cover") expect(r.columns).toBeGreaterThan(4); // as many per row as fit the pages
  });
}

// (the layout keeps two across: the Phone view has no line to change that number, so there
// it does not count. Review of this step: a phone showed as many rows as the layout kept)
test("lab: the Tablet view draws Thumbnails as the Desktop view; the Phone view draws them in one row, with no line, whatever number across the layout keeps", async ({ page }, info) => {
  await openLab(page, info, layoutOf([{ p: "pages" }, { p: "thumbs", across: 2 }]));
  await page.locator("#vp").getByRole("button", { name: "Tablet" }).click();
  let r = await labThumbs(page);
  expect(r.run).toBe("along");
  expect(r.height).toBe(high(2) + r.bar[1]);
  expect(r.rows).toBe(2);
  await expect(page.locator("#app .split.step")).toHaveCount(1);
  await expect(page.locator("#app .split.step")).toHaveAttribute("aria-valuenow", "2");
  await page.locator("#vp").getByRole("button", { name: "Phone" }).click();
  r = await labThumbs(page);
  expect(r.run).toBe("along");
  expect(r.rows).toBe(1);
  expect(r.height).toBe(high(1) + r.bar[1]);
  expect(r.down).toBe(0);
  sameBox(r, 92, true);
  await expect(page.locator("#app .split")).toHaveCount(0);
});

// ---------------------------------------------------------------------------------------
// The app: the same rule, with a document of real length and pages of three sizes.

// 60 pages: an A4 page, a long page, a wide page, in turn (nothing personal: generated)
const pageWidth = (i) => (i % 3 === 0 ? 842 : 595);
const pageHeight = (i) => (i % 3 === 0 ? 595 : i % 3 === 2 ? 1250 : 842);

const showThumbs = async (page) => {
  const thumbs = page.getByTestId("viewer-thumbnails");
  if (!(await thumbs.count())) {
    const button = page.getByRole("button", { name: "Thumbnails", exact: true });
    if (await button.count()) await button.first().click();
    else await view(page, "Thumbnails"); // the default layout: in the View menu
  }
  await expect(thumbs).toBeVisible();
  await expect(thumbs.locator("canvas").first()).toBeVisible();
};
// the 60-page document open with `preset` in use (null: the default layout), Thumbnails shown
async function openApp(page, preset, window = { width: 1900, height: 900 }) {
  await page.setViewportSize(window);
  await login(page);
  await page.evaluate((p) => localStorage.setItem("rmfakecloud.layout", JSON.stringify(p ? { use: "lab", preset: p, pending: true } : { use: "default", pending: true })), preset);
  await page.reload();
  await inFolder(page, n("5k"));
  const name = n("5k-doc");
  await uploadPdf(page, name, pdfPages(60, pageWidth, pageHeight));
  await row(page, name).getByText(name).click();
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await showThumbs(page);
}
// the app's Thumbnails as drawn (as labThumbs above; `drawn`: the page has been painted)
const appThumbs = (page) => page.getByTestId("viewer-thumbnails").evaluate((t) => {
  const r = t.getBoundingClientRect(), cs = getComputedStyle(t), first = t.querySelector('[data-testid="thumb-box"]').getBoundingClientRect();
  // over the pages the part sits in a panel that carries the border
  const panel = /tover/.test(t.parentElement.className) ? t.parentElement.getBoundingClientRect() : r;
  const boxes = [...t.querySelectorAll('[data-testid="thumb-box"]')].map((b) => {
    const x = b.getBoundingClientRect(), g = b.firstElementChild.getBoundingClientRect();
    return { w: Math.round(x.width), h: Math.round(x.height), page: `${Math.round(g.width)}x${Math.round(g.height)}`, drawn: !!b.querySelector("canvas"),
      inside: g.left >= x.left - 0.5 && g.right <= x.right + 0.5 && g.top >= x.top - 0.5 && g.bottom <= x.bottom + 0.5 };
  });
  const cells = [...t.querySelectorAll("button")].map((d) => d.getBoundingClientRect());
  return {
    run: t.dataset.run, width: Math.round(r.width), height: Math.round(r.height),
    bar: [t.offsetWidth - t.clientWidth - Math.round(parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth)), t.offsetHeight - t.clientHeight - Math.round(parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth))],
    boxes, columns: new Set(cells.map((c) => Math.round(c.left))).size, rows: new Set(cells.map((c) => Math.round(c.top))).size,
    sideways: Math.max(0, Math.round(Math.max(...cells.map((c) => c.right)) - (r.left + t.clientLeft + t.clientWidth))),
    down: Math.max(0, Math.round(Math.max(...cells.map((c) => c.bottom)) - (r.top + t.clientTop + t.clientHeight))),
    failed: [...t.querySelectorAll('[data-testid="thumb-box"]')].filter((b) => /could not/i.test(b.textContent)).length,
    panel: [Math.round(panel.width), Math.round(panel.height)], first: [Math.round(first.left - panel.left), Math.round(first.top - panel.top)],
  };
});

for (const side of SIDES) {
  test(`app, Thumbnails ${side.name}: as large as their thumbnails, never a share; the same size as in the lab; the line steps whole thumbnails`, async ({ page, context }, info) => {
    await openApp(page, layoutOf(side.inner));
    const size = (k) => (side.along ? high(k) : wide(k));
    const count = (r) => (side.along ? r.rows : r.columns);
    const check = async (k) => {
      const r = await appThumbs(page);
      expect(side.along ? r.height : r.width, "the part's size").toBe(size(k) + r.bar[side.along ? 1 : 0]);
      expect(r.run).toBe(side.along ? "along" : "down");
      expect(count(r), "thumbnails across").toBe(k);
      expect(side.along ? r.down : r.sideways, "scrolls across").toBe(0);
      sameBox(r, 92, side.along);
      return r;
    };
    const app = await check(1);
    // the pages get the rest, and are never pushed away (#266: 0 px before)
    const pages = await page.getByTestId("viewer-page").boundingBox();
    expect(side.along ? pages.height : pages.width).toBeGreaterThan(side.along ? 450 : 1000);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight), "the whole page scrolls").toBe(0);
    // the lab draws the same layout with the same part
    const other = await context.newPage();
    await openLab(other, info, layoutOf(side.inner));
    const lab = await labThumbs(other);
    expect(side.along ? lab.height - lab.bar[1] : lab.width - lab.bar[0], "the lab's part, without its scroll bar").toBe(side.along ? app.height - app.bar[1] : app.width - app.bar[0]);
    expect(lab.run).toBe(app.run);
    await other.close();
    // one line beside them; a whole thumbnail more, kept after a reload; an arrow takes it away
    const line = page.locator("[data-step]");
    await expect(line).toHaveCount(1);
    await expect(line).toHaveAttribute("aria-label", "Thumbnails: more or fewer across");
    const drag = async (cells) => {
      const b = await line.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
      const by = cells * (side.along ? high(2) - high(1) : wide(2) - wide(1));
      await page.mouse.move(x, y);
      await page.mouse.down();
      // never past the window's edge: a pointer outside the window is not reported (Firefox)
      const view = page.viewportSize(), within = (v, max) => Math.max(4, Math.min(max - 4, v));
      await page.mouse.move(within(x + side.more[0] * by, view.width), within(y + side.more[1] * by, view.height), { steps: 6 });
      await page.mouse.up();
    };
    await drag(0.4);
    await check(1);
    await drag(1.1);
    await check(2);
    await page.reload();
    await expect(slot(page, 1).locator("canvas")).toBeVisible();
    await showThumbs(page);
    await check(2);
    await line.focus();
    await page.keyboard.press(side.along ? (side.more[1] > 0 ? "ArrowUp" : "ArrowDown") : (side.more[0] > 0 ? "ArrowLeft" : "ArrowRight"));
    await check(1);
    await expect(line).toBeFocused();
    await drag(20);
    const far = await appThumbs(page);
    const room = await line.evaluate((el, along) => el.parentElement.getBoundingClientRect()[along ? "height" : "width"], side.along);
    expect(count(far)).toBeGreaterThan(1);
    expect(side.along ? far.height : far.width).toBeLessThanOrEqual(room / 2);
  });
}

test("app: every thumbnail in the same box with its page inside; the outline on the box; Rotate turns no thumbnail; the current one stays in view", async ({ page }) => {
  await openApp(page, layoutOf([{ d: "row", c: [{ p: "thumbs" }, { p: "pages" }] }]));
  const thumbs = page.getByTestId("viewer-thumbnails");
  await expect.poll(async () => (await appThumbs(page)).boxes.filter((b) => b.drawn).length).toBeGreaterThan(5);
  const before = await appThumbs(page);
  sameBox(before, 92);
  expect(before.failed, "thumbnails that could not be shown").toBe(0);
  // the pages drawn first hold the three shapes: each fitted in the box in its own way
  expect(new Set(before.boxes.filter((b) => b.drawn).slice(0, 6).map((b) => b.page)).size).toBe(3);
  // the outline is the box's, not the page's and not the button's
  const cur = await thumbs.locator('[aria-current] [data-testid="thumb-box"]').evaluate((b) => {
    const s = getComputedStyle(b), x = b.getBoundingClientRect(), o = getComputedStyle(b.closest("button"));
    return { style: s.outlineStyle, width: s.outlineWidth, box: `${Math.round(x.width)}x${Math.round(x.height)}`, button: o.borderTopWidth };
  });
  expect(cur).toEqual({ style: "solid", width: "2px", box: "92x130", button: "0px" });
  // Rotate turns the page shown, and no thumbnail
  const shown = await slot(page, 1).boundingBox();
  await page.getByRole("button", { name: "Rotate", exact: true }).click();
  await expect.poll(async () => { const b = await slot(page, 1).boundingBox(); return b.width > b.height; }).toBe(shown.width < shown.height);
  const after = await appThumbs(page);
  expect(after.boxes.slice(0, 6).map((b) => b.page)).toEqual(before.boxes.slice(0, 6).map((b) => b.page));
  // a page far down: its thumbnail comes into view, marked
  await page.getByRole("textbox", { name: "Page", exact: true }).fill("41");
  await page.getByRole("textbox", { name: "Page", exact: true }).press("Enter");
  await expect(thumbs.getByRole("button", { name: "Page 41", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(thumbs.getByRole("button", { name: "Page 41", exact: true })).toBeInViewport();
});

test("app, a thumbnail size from the lab: the box and the part follow it", async ({ page }) => {
  await openApp(page, layoutOf([{ d: "row", c: [{ p: "thumbs" }, { p: "pages" }] }], { thumbs: 180 }));
  const r = await appThumbs(page);
  sameBox(r, 180);
  expect(r.width).toBe(wide(1, 180) + r.bar[0]);
  expect(r.sideways).toBe(0);
});

test("app, no design from the lab in use: the same box, the part as wide as one thumbnail", async ({ page }) => {
  await openApp(page, null);
  const r = await appThumbs(page);
  sameBox(r, 92);
  expect(r.width).toBe(wide(1) + r.bar[0]);
  expect(r.columns).toBe(1);
  expect(r.sideways).toBe(0);
  expect((await page.getByTestId("viewer-page").boundingBox()).width).toBeGreaterThan(1000);
  await expect(page.locator("[data-step]")).toHaveCount(0);
});

test("app: stacked under the folder tree, Thumbnails fill the column, as many per row as fit, whatever number across they keep", async ({ page }) => {
  const tree = { d: "col", c: [NAV, { d: "row", c: [{ d: "col", c: [{ p: "side" }, { p: "thumbs", across: 3 }] }, { d: "col", c: [{ p: "crumbs" }, BAR, { p: "pages" }] }] }] };
  await openApp(page, { ...layoutOf([]), tree, size: { side: 260, thumbs: 92, props: 240 } });
  const r = await appThumbs(page);
  expect(Math.abs(r.width - 260)).toBeLessThanOrEqual(1);
  expect(r.columns).toBe(2);
  expect(r.sideways).toBe(0);
  sameBox(r, 92);
  await expect(page.locator("[data-step]")).toHaveCount(0);
});

// The other kinds of screen (review of this step: no app test ran at a phone's or a tablet's
// width, and a phone showed as many rows as the layout kept). The layout is the Desktop one,
// which a Tablet or Phone never edited shows too (LAB step 5e).
test("app at a phone's width: Thumbnails under the pages are one row whatever number across the layout keeps, with no line, and the pages keep the rest", async ({ page }) => {
  await openApp(page, layoutOf([{ p: "pages" }, { p: "thumbs", across: 3 }]), { width: 390, height: 800 });
  const r = await appThumbs(page);
  expect(r.run).toBe("along");
  expect(r.rows).toBe(1);
  expect(r.height).toBe(high(1) + r.bar[1]);
  expect(r.down).toBe(0);
  sameBox(r, 92, true);
  await expect(page.locator("[data-step]")).toHaveCount(0);
  expect((await page.getByTestId("viewer-page").boundingBox()).height).toBeGreaterThan(2 * r.height);
});

test("app at a tablet's width: the number across the layout keeps counts, and the line that steps it is there", async ({ page }) => {
  await openApp(page, layoutOf([{ p: "pages" }, { p: "thumbs", across: 2 }]), { width: 900, height: 1100 });
  const r = await appThumbs(page);
  expect(r.run).toBe("along");
  expect(r.rows).toBe(2);
  expect(r.height).toBe(high(2) + r.bar[1]);
  sameBox(r, 92, true);
  await expect(page.locator("[data-step]")).toHaveCount(1);
  await expect(page.locator("[data-step]")).toHaveAttribute("aria-valuenow", "2");
  expect((await page.getByTestId("viewer-page").boundingBox()).height).toBeGreaterThan(r.height);
});

for (const over of ["float", "card", "cover"]) {
  test(`app: Thumbnails over the pages (${over}): the same box, the rule's room around it as in the lab, one across`, async ({ page }) => {
    await openApp(page, layoutOf([{ d: "row", c: [{ p: "pages" }, { p: "thumbs", o: over, across: 3 }] }]));
    const r = await appThumbs(page);
    sameBox(r, 92, over === "float");
    expect(r.first[1]).toBe(10); // as the lab's panel: see its test
    if (over !== "cover") expect(r.first[0]).toBe(10);
    if (over === "float") expect(r.panel[1]).toBe(high(1) + r.bar[1]);
    if (over === "card") expect(r.panel[0]).toBe(wide(1) + r.bar[0]); // the card itself, border included: the lab's width
    if (over === "float") expect(r.rows).toBe(1);
    if (over === "float") expect(r.down).toBe(0);
    if (over === "card") expect(r.columns).toBe(1);
    if (over === "card") expect(r.sideways).toBe(0);
    if (over === "cover") expect(r.columns).toBeGreaterThan(4);
  });
}
