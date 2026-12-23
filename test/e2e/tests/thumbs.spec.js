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
// playwright.config.js). Every expected size is worked out with the bar's own thickness.
const { test, expect } = require("@playwright/test");

const { login, row, inFolder, uploadPdf, pdfPages, n, slot, view, perTest } = require("./helpers");

perTest();

// the rule's numbers, written again here on purpose (ui/src/layout/schema.js, THUMB): the
// box, the cell around it (12 px wider, 30 px taller: the outline's room and the page
// number), and the part's two edges (8 px)
const box = (w) => [w, Math.round((w * 297) / 210)];
const wide = (n, w = 92) => n * (w + 12) + 8; // the part's width for n thumbnails across
const high = (n, w = 92) => n * (box(w)[1] + 30) + 8; // its height for n rows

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
  }
  await expect(page.locator('#app [data-part="pages"]')).toBeVisible();
}

// the lab's Thumbnails as drawn: the part, its scroll bars' thickness, every box with its
// page, how many columns and rows of thumbnails it holds, and what scrolls
const labThumbs = (page) => page.locator('#app [data-part="thumbs"]').evaluate((t) => {
  const r = t.getBoundingClientRect();
  const boxes = [...t.querySelectorAll(".tb")].map((b) => {
    const x = b.getBoundingClientRect(), g = b.querySelector(".pg").getBoundingClientRect();
    return { w: Math.round(x.width), h: Math.round(x.height), page: `${Math.round(g.width)}x${Math.round(g.height)}`,
      inside: g.left >= x.left - 0.5 && g.right <= x.right + 0.5 && g.top >= x.top - 0.5 && g.bottom <= x.bottom + 0.5 };
  });
  const cells = [...t.querySelectorAll(":scope > div")].map((d) => d.getBoundingClientRect());
  return {
    run: t.dataset.run, width: Math.round(r.width), height: Math.round(r.height),
    bar: [t.offsetWidth - t.clientWidth, t.offsetHeight - t.clientHeight], boxes,
    columns: new Set(cells.map((c) => Math.round(c.left))).size, rows: new Set(cells.map((c) => Math.round(c.top))).size,
    // how far the thumbnails reach past the part's own room, sideways and down (the lab's
    // handle, drawn over the part's corner, is not a thumbnail and is not counted)
    sideways: Math.max(0, Math.round(Math.max(...cells.map((c) => c.right)) - (r.left + t.clientLeft + t.clientWidth))),
    down: Math.max(0, Math.round(Math.max(...cells.map((c) => c.bottom)) - (r.top + t.clientTop + t.clientHeight))),
  };
});
const sameBox = (r, w) => {
  expect(r.boxes.length).toBe(60);
  expect([...new Set(r.boxes.map((b) => `${b.w}x${b.h}`))]).toEqual([box(w).join("x")]);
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
      sameBox(r, 92);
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
      await page.mouse.move(x + side.more[0] * by, y + side.more[1] * by, { steps: 6 });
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

test("lab: stacked under the folder tree, Thumbnails fill the column, as many per row as fit; an ordinary line shares its height", async ({ page }, info) => {
  const tree = { d: "col", c: [NAV, { d: "row", c: [{ d: "col", c: [{ p: "side" }, { p: "thumbs" }] }, { d: "col", c: [{ p: "crumbs" }, BAR, { p: "pages" }] }] }] };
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
  const line = page.locator('#app .split[aria-label="Resize blocks and Pages"]');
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
  test(`lab: Thumbnails over the pages (${over}): the same box`, async ({ page }, info) => {
    await openLab(page, info, layoutOf([{ d: "row", c: [{ p: "pages" }, { p: "thumbs", o: over }] }]));
    const r = await labThumbs(page);
    sameBox(r, 92);
    if (over === "float") expect(r.rows).toBe(1); // one row over the pages
    if (over === "float") expect(r.height).toBeLessThan(high(1) + r.bar[1] + 16);
    if (over === "card") expect(r.columns).toBe(1);
    if (over === "card") expect(r.sideways).toBe(0);
    if (over === "cover") expect(r.columns).toBeGreaterThan(4); // as many per row as fit the pages
  });
}

test("lab: the Tablet view draws Thumbnails as the Desktop view; the Phone view draws them in one row, with no line", async ({ page }, info) => {
  await openLab(page, info, layoutOf([{ p: "pages" }, { p: "thumbs" }]));
  await page.locator("#vp").getByRole("button", { name: "Tablet" }).click();
  let r = await labThumbs(page);
  expect(r.run).toBe("along");
  expect(r.height).toBe(high(1) + r.bar[1]);
  expect(r.rows).toBe(1);
  await expect(page.locator("#app .split.step")).toHaveCount(1);
  await page.locator("#vp").getByRole("button", { name: "Phone" }).click();
  r = await labThumbs(page);
  expect(r.run).toBe("along");
  expect(r.rows).toBe(1);
  expect(r.down).toBe(0);
  sameBox(r, 92);
  await expect(page.locator("#app .split")).toHaveCount(0);
});

