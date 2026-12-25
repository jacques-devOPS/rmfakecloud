// LAB step 5l A: one size rule for every block. On the way to the pages a block with a size
// (the folder tree, Properties, Thumbnails) and a stack (a row or column of its own that
// holds one) have one number: a width beside the pages, a height above or under them, never
// a share of their row or column. A stack that holds Thumbnails with the folder tree is as
// large as the whole thumbnails that fit in its number; at its lower limit the thumbnails
// stretch to fill it. The lab first, on every placement; then the app, for the folder tree
// and Thumbnails (the app does not draw Properties yet), with its sizes set against the
// lab's rule.
//
// Chromium runs this file twice, as thumbs.spec.js: with scroll bars hidden and with scroll
// bars that take room (project chromium_bars). Every expected size is worked out with the
// bar's own thickness, read where it is drawn.
const { test, expect } = require("@playwright/test");

const { login, row, inFolder, uploadPdf, pdfPages, n, slot, perTest } = require("./helpers");

perTest();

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

// the rule's numbers, written again here on purpose (ui/src/layout/schema.js, blocks.js):
// the limits of the folder tree and of Properties; a thumbnail's cell across the way the
// thumbnails run (12 px wider than its size down a column, 30 px higher along a row) and
// the part's two edges (8 px)
const LIMITS = { side: [160, 360], props: [180, 400] };
const NAMES = { side: "Folder tree", props: "Properties" };
const cellOf = (s, along) => s + (along ? 30 : 12);
// what a stack that holds Thumbnails is drawn at: its size, how many thumbnails across, and
// the size one is drawn at (`bar`: the scroll bar's thickness across the way they run)
function snap(number, thumb, along, bar, low) {
  const pad = 8 + bar, cell = cellOf(thumb, along);
  let across = Math.max(1, Math.floor((number - pad) / cell)), size = across * cell + pad, drawn = thumb;
  if (size < low) {
    size = low;
    across = Math.max(1, Math.floor((low - pad) / cell));
    drawn = Math.floor((low - pad) / across) - (along ? 30 : 12);
  }
  return { size, across, drawn };
}

const NAV = { bar: ["brand", "documents", "integrations", "connect", "screenshare", "admin", "account"] };
const BAR = { bar: ["thumbs", "prev", "page", "count", "next", "zoom", "rotate"] };
const MAIN = (...more) => ({ d: "col", c: [{ p: "crumbs" }, BAR, ...more] });
const preset = (body, size = {}) => ({
  format: "rmfakecloud-ui-lab/3",
  tree: { d: "col", c: [NAV, body] },
  size: { side: 220, thumbs: 92, props: 240, ...size },
  groups: { fit: "zoom", layout: "count", rotate: "button", thumbs: "button", props: "button" },
  align: {},
  theme: {},
});
// a block `k` on each side of the pages; `row`: its size there is a width
const PLACES = [
  { name: "left of the pages", row: true, of: (k) => ({ d: "row", c: [k, MAIN({ p: "pages" })] }) },
  { name: "right of the pages", row: true, of: (k) => ({ d: "row", c: [MAIN({ p: "pages" }), k] }) },
  { name: "above the pages", row: false, of: (k) => MAIN(k, { p: "pages" }) },
  { name: "under the pages", row: false, of: (k) => MAIN({ p: "pages" }, k) },
];

// the layout with block `p` at `place`, in a row or column that keeps shares from before:
// 300 for the block (a column above or under the pages is the layout's own column: a
// column inside a column is one column)
function withShares(place, p) {
  const body = place.of({ p }), l = preset(body), box = place.row ? body : l.tree;
  if (!place.row) l.tree.c = [NAV, ...body.c];
  box.sz = box.c.map((k) => (k.p === p ? 300 : k.p === "pages" || k.c ? 900 : 40));
  return l;
}

async function openLab(page, info, p, view) {
  await page.setViewportSize({ width: 1900, height: 900 });
  await page.goto("/ui-lab.html");
  const file = info.outputPath("layout.json");
  require("fs").writeFileSync(file, JSON.stringify(p));
  await page.locator("#presetfile").setInputFiles(file);
  await expect(page.locator("#pmsg")).toContainText("Loaded layout.json"); // the lab reads the file after that call returns
  if (view) await page.locator("#vp").getByRole("button", { name: view }).click();
  await expect(page.locator('#app [data-part="pages"]')).toBeVisible();
}
// the lab's block that holds part `p` and has its own size, as drawn: its width and height,
// the room of the row or column it is in, and the scroll bars' thickness of Thumbnails
const labOwn = (page, p) => page.locator(`#app .leaf[data-part="${p}"]`).evaluate((leaf) => {
  const cell = leaf.closest("[data-own]"), r = cell.getBoundingClientRect(), box = cell.parentElement.getBoundingClientRect();
  const t = document.querySelector('#app .leaf[data-part="thumbs"]'), cells = t ? [...t.querySelectorAll(":scope > div")].map((d) => d.getBoundingClientRect()) : [];
  const tb = t && t.querySelector(".tb") ? t.querySelector(".tb").getBoundingClientRect() : null, tr = t ? t.getBoundingClientRect() : null;
  return {
    width: Math.round(r.width), height: Math.round(r.height), room: [Math.round(box.width), Math.round(box.height)],
    bar: t ? [t.offsetWidth - t.clientWidth, t.offsetHeight - t.clientHeight] : [0, 0],
    thumbs: t ? { run: t.dataset.run, width: Math.round(tr.width), height: Math.round(tr.height), box: tb ? [Math.round(tb.width), Math.round(tb.height)] : null,
      columns: new Set(cells.map((c) => Math.round(c.left))).size, rows: new Set(cells.map((c) => Math.round(c.top))).size,
      // the room left beside the cells, across the way they run, inside the part's own edges
      left: [Math.round(tr.left + t.clientLeft + t.clientWidth - parseFloat(getComputedStyle(t).paddingRight) - Math.max(...cells.map((c) => c.right))),
        Math.round(tr.top + t.clientTop + t.clientHeight - parseFloat(getComputedStyle(t).paddingBottom) - Math.max(...cells.map((c) => c.bottom)))] } : null,
  };
});
const slider = (page, p) => page.locator(`#s-${p}`);
const labelOf = (page, p) => page.locator(`label[for="s-${p}"]`);
// set a slider with the keyboard: to an end, or to a value by steps of one from the nearer end
async function slideTo(page, p, v) {
  const s = slider(page, p), min = +(await s.getAttribute("min")), max = +(await s.getAttribute("max"));
  await s.focus();
  await page.keyboard.press(v - min <= max - v ? "Home" : "End");
  const from = v - min <= max - v ? min : max;
  for (let i = 0; i < Math.abs(v - from); i++) await page.keyboard.press(v > from ? "ArrowRight" : "ArrowLeft");
  await expect(slider(page, p)).toHaveValue(String(v));
}

// set a slider to a value in one move (its `input`, then its `change`: a slide that ends)
async function setSlider(page, p, v) {
  await slider(page, p).evaluate((el, x) => { el.value = String(x); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }, v);
  await expect(slider(page, p)).toHaveValue(String(v));
}

for (const p of ["side", "props"]) for (const place of PLACES) for (const view of ["Desktop", "Tablet"]) {
  test(`lab, ${view}: ${NAMES[p]} ${place.name} has one size, its slider's; saved shares give it none; its line and its slider move the same number`, async ({ page }, info) => {
    // the row or column keeps shares from before: they are read once as the number (300), never as a share
    const sideOf = place.row ? "width" : "height";
    await openLab(page, info, withShares(place, p), view);
    await expect(labelOf(page, p)).toHaveText(`${NAMES[p]}: ${sideOf}, px`);
    await expect(slider(page, p)).toHaveValue("300");
    let o = await labOwn(page, p);
    const half = Math.floor((place.row ? o.room[0] : o.room[1]) / 2), drawn = (v) => Math.min(v, half);
    expect(Math.abs(o[sideOf] - drawn(300)), `drawn at ${o[sideOf]}, the number 300, half ${half}`).toBeLessThanOrEqual(1);
    // no typed width box is left, and no share line beside the pages
    await expect(page.locator("#parts input[type=number]")).toHaveCount(0);
    await expect(page.locator("#app .split.sized")).toHaveCount(1);
    // the slider at both ends: the block's drawn size is read after each
    for (const end of LIMITS[p]) {
      await slideTo(page, p, end);
      o = await labOwn(page, p);
      expect(Math.abs(o[sideOf] - drawn(end)), `slider at ${end}: drawn at ${o[sideOf]}`).toBeLessThanOrEqual(1);
      // on a small room the drawing stops at half of it, the number is kept and the slider says so
      if (end > half + 1) await expect(page.locator(`#sn-${p}`)).toHaveText(`drawn at ${o[sideOf]}: half of the ${place.row ? "row" : "column"}`);
      else await expect(page.locator(`#sn-${p}`)).toHaveText("");
    }
    // the line on the side that faces the pages: dragged 40 px towards them, the number
    // grows by 40; then the slider is moved and the block follows it too
    await slideTo(page, p, 200);
    const line = page.locator("#app .split.sized"), b = await line.boundingBox();
    const towards = { "left of the pages": [40, 0], "right of the pages": [-40, 0], "above the pages": [0, 40], "under the pages": [0, -40] }[place.name];
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + towards[0], y + towards[1], { steps: 5 });
    await page.mouse.up();
    await expect(slider(page, p)).toHaveValue("240");
    o = await labOwn(page, p);
    expect(Math.abs(o[sideOf] - drawn(240))).toBeLessThanOrEqual(1);
    // one step for Undo; the line takes the keyboard (16 px a press) and keeps the focus
    await page.locator("#undo").click();
    await expect(slider(page, p)).toHaveValue("200");
    await page.locator("#app .split.sized").focus();
    await page.keyboard.press(towards[0] + towards[1] > 0 ? (place.row ? "ArrowRight" : "ArrowDown") : (place.row ? "ArrowLeft" : "ArrowUp"));
    await expect(slider(page, p)).toHaveValue("216");
    await expect(page.locator("#app .split.sized")).toBeFocused();
    await expect(page.locator("#app .split.sized")).toHaveAttribute("aria-valuenow", "216");
  });
}

test("lab, Phone: the folder tree is a drawer and its slider sets the drawer's width; Properties cover the pages and their slider is off and says why", async ({ page }, info) => {
  await openLab(page, info, preset({ d: "row", c: [{ p: "side" }, MAIN({ p: "pages" }), { p: "props" }] }), "Phone");
  await expect(labelOf(page, "side")).toHaveText("Folder tree: drawer width, px");
  await expect(slider(page, "side")).toBeEnabled();
  await expect(slider(page, "props")).toBeDisabled();
  await expect(page.locator("#sn-props")).toHaveText("covers the pages: no size to set");
  // a part taken out of the layout: its slider is off and says why, its number is kept
  await page.locator("#pt-props").selectOption("off");
  await expect(slider(page, "props")).toBeDisabled();
  await expect(slider(page, "props")).toHaveValue("240");
  await expect(page.locator("#sn-props")).toHaveText("hidden: no size to set");
  await expect(page.locator("#app .split")).toHaveCount(0);
});

for (const place of [PLACES[0], PLACES[3]]) {
  test(`lab: the folder tree and Properties in one stack ${place.name}: one slider for both, within the limits they share; the line inside keeps its ratio`, async ({ page }, info) => {
    const stack = { d: place.row ? "col" : "row", sz: [3, 1], c: [{ p: "side" }, { p: "props" }] }, sideOf = place.row ? "width" : "height";
    await openLab(page, info, preset(place.of(stack), { side: 250, props: 250 }));
    await expect(labelOf(page, "side")).toHaveText(`Folder tree and Properties: ${sideOf}, px`);
    await expect(slider(page, "props")).toHaveCount(0);
    await expect(page.locator("#parts")).toContainText(`Properties: ${sideOf} set with Folder tree`);
    expect([await slider(page, "side").getAttribute("min"), await slider(page, "side").getAttribute("max")]).toEqual(["180", "360"]);
    const read = () => page.evaluate(() => Object.fromEntries(["side", "props"].map((p) => { const r = document.querySelector(`#app .leaf[data-part="${p}"]`).getBoundingClientRect(); return [p, [r.width, r.height]]; })));
    const ratio = (r) => r.side[place.row ? 1 : 0] / r.props[place.row ? 1 : 0];
    const before = await read();
    expect(Math.abs((await labOwn(page, "side"))[sideOf] - 250)).toBeLessThanOrEqual(1);
    expect(Math.abs(ratio(before) - 3)).toBeLessThan(0.2);
    for (const end of [180, 360]) {
      await slideTo(page, "side", end);
      const o = await labOwn(page, "side"), half = Math.floor((place.row ? o.room[0] : o.room[1]) / 2), now = await read();
      expect(Math.abs(o[sideOf] - Math.min(end, half)), `the stack at ${end}`).toBeLessThanOrEqual(1);
      // both blocks have the stack's size; their ratio the other way is the one the line gave
      expect(Math.abs(now.side[place.row ? 0 : 1] - now.props[place.row ? 0 : 1])).toBeLessThanOrEqual(1);
      expect(Math.abs(ratio(now) - ratio(before))).toBeLessThan(0.05);
    }
    // one line for the stack's number, and the line inside the stack that shares between its two blocks
    await expect(page.locator("#app .split.sized")).toHaveCount(1);
    await expect(page.locator("#app .split:not(.sized):not(.step)")).toHaveCount(1);
  });
}

for (const place of PLACES) {
  test(`lab: the folder tree and Thumbnails in one stack ${place.name}: as large as the whole thumbnails that fit; at its lower limit they stretch to fill it`, async ({ page }, info) => {
    const along = !place.row, stack = { d: place.row ? "col" : "row", c: [{ p: "side" }, { p: "thumbs", across: 3 }] }, sideOf = place.row ? "width" : "height";
    await openLab(page, info, preset(place.of(stack)));
    await expect(labelOf(page, "side")).toHaveText(`Folder tree: ${sideOf}, px`);
    await expect(page.locator("#app .split.step")).toHaveCount(0); // the number across kept on Thumbnails is not used here
    for (const thumb of [60, 92, 180]) {
      await setSlider(page, "thumbs", thumb);
      for (const number of [160, 215, 290, 360]) {
        await setSlider(page, "side", number);
        const o = await labOwn(page, "side"), bar = o.bar[along ? 1 : 0], want = snap(number, thumb, along, bar, 160), at = `number ${number}, thumbnails ${thumb}, bar ${bar}`;
        const half = Math.floor((place.row ? o.room[0] : o.room[1]) / 2);
        if (want.size > half) continue; // the drawing stops at half of the room: covered by the test of one block
        expect(o[sideOf], `the stack: ${at}`).toBe(want.size);
        expect(o.thumbs.run, at).toBe(along ? "along" : "down");
        expect(along ? o.thumbs.rows : o.thumbs.columns, `how many across: ${at}`).toBe(want.across);
        expect(o.thumbs.box[along ? 1 : 0], `the size one is drawn at: ${at}`).toBe(want.drawn);
        // no room left over beside the thumbnails: under one px for each across, from rounding,
        // and the 2 px the part keeps for its own border lines (5k)
        const left = o.thumbs.left[along ? 1 : 0];
        expect(left >= 0 && left <= want.across + 2, `room left over ${left}: ${at}`).toBe(true);
        expect(want.size >= 160 || want.across === 1, at).toBe(true);
        const note = want.size === number && want.drawn === thumb ? "" : `drawn at ${want.size}: ${want.across} thumbnail${want.across > 1 ? "s" : ""}${want.drawn !== thumb ? `, stretched to ${want.drawn}` : ""}`;
        await expect(page.locator("#sn-side"), at).toHaveText(note);
      }
    }
  });
}

test("lab: Thumbnails with a toolbar in a column of their own beside the pages: as wide as their whole thumbnails, with the stepping line", async ({ page }, info) => {
  const stack = { d: "col", c: [{ bar: ["zoom"] }, { p: "thumbs", across: 2 }] };
  await openLab(page, info, preset({ d: "row", c: [{ p: "side" }, MAIN({ p: "pages" }), stack] }));
  let o = await labOwn(page, "thumbs");
  expect(o.width).toBe(2 * 104 + 8 + o.bar[0]);
  expect(o.thumbs.columns).toBe(2);
  await expect(page.locator("#app .split.step")).toHaveCount(1);
  await page.locator("#app .split.step").focus();
  await page.keyboard.press("ArrowLeft"); // towards the pages: one more
  o = await labOwn(page, "thumbs");
  expect(o.width).toBe(3 * 104 + 8 + o.bar[0]);
  expect(o.thumbs.columns).toBe(3);
});

// A block made in the lab ("+ New block") that holds Thumbnails, alone or under a toolbar.
// Beside the pages it is as wide as its thumbnails. Above or under them it is as high as
// what it holds (the toolbar and the rows of thumbnails). On every placement it has the
// stepping line on its side that faces the pages and never takes more than half of the row
// or column (review of this step: above or under the pages it had neither, and the pages
// could be pushed out of view).
const MINE = [
  { name: "Thumbnails alone", inner: () => [{ p: "thumbs", across: 4 }] },
  { name: "a toolbar above Thumbnails", inner: () => [{ bar: ["zoom"] }, { p: "thumbs", across: 4 }] },
];
for (const mine of MINE) for (const place of PLACES) {
  test(`lab: a block made in the lab with ${mine.name}, ${place.name}: the stepping line beside it, never more than half`, async ({ page }, info) => {
    const block = { d: "col", name: "Mine", c: mine.inner() };
    await openLab(page, info, preset(place.of(block), { thumbs: 180 }));
    const read = () => page.evaluate(() => {
      const t = document.querySelector('#app .leaf[data-part="thumbs"]'), b = t.closest(".nbox").closest("[data-ci]"), g = document.querySelector('#app [data-part="pages"]');
      const r = b.getBoundingClientRect(), room = b.parentElement.getBoundingClientRect(), pg = g.getBoundingClientRect(), cells = [...t.querySelectorAll(":scope > div")].map((d) => d.getBoundingClientRect());
      return { block: [Math.round(r.width), Math.round(r.height)], room: [Math.round(room.width), Math.round(room.height)], pages: [Math.round(pg.width), Math.round(pg.height)],
        across: [new Set(cells.map((c) => Math.round(c.left))).size, new Set(cells.map((c) => Math.round(c.top))).size], run: t.dataset.run,
        bar: [t.offsetWidth - t.clientWidth, t.offsetHeight - t.clientHeight] };
    });
    const i = place.row ? 0 : 1, o = await read();
    expect(o.run).toBe(place.row ? "down" : "along");
    expect(o.block[i], `the block takes ${o.block[i]} of ${o.room[i]}`).toBeLessThanOrEqual(Math.floor(o.room[i] / 2) + 1);
    expect(o.pages[i], "the pages keep room").toBeGreaterThan(o.room[i] / 4);
    // one stepping line, beside the block; none inside it
    const line = page.locator("#app .split.step");
    await expect(line).toHaveCount(1);
    await expect(line).toHaveAttribute("aria-valuenow", "4");
    // it steps the Thumbnails in the block: away from the pages, one fewer, and never more
    // than fit in half of the row or column (thumbnails of 180: a cell is 192 wide, 210 high)
    const most = Math.max(1, Math.floor((o.room[i] / 2 - 8 - o.bar[i]) / cellOf(180, !place.row)));
    await line.focus();
    await page.keyboard.press({ "left of the pages": "ArrowLeft", "right of the pages": "ArrowRight", "above the pages": "ArrowUp", "under the pages": "ArrowDown" }[place.name]);
    await expect(page.locator("#app .split.step")).toHaveAttribute("aria-valuenow", String(Math.min(3, most)));
    await expect(page.locator("#app .split.step")).toBeFocused();
  });
}

test("lab: a layout saved before reads its shares as numbers: the maintainer's stack of the folder tree and Properties is 233 px wide, and stays so", async ({ page }, info) => {
  const old = preset({ d: "row", sz: [233, 1292], c: [{ d: "col", sz: [2, 1], c: [{ p: "side" }, { p: "props" }] }, MAIN({ p: "pages" })] }, { side: 360, thumbs: 91, props: 323 });
  await openLab(page, info, old);
  await expect(slider(page, "side")).toHaveValue("233");
  expect((await labOwn(page, "side")).width).toBe(233);
  await page.reload();
  await expect(page.locator('#app [data-part="pages"]')).toBeVisible();
  await expect(slider(page, "side")).toHaveValue("233");
  expect((await labOwn(page, "props")).width).toBe(233);
});

// ---- the app ----
const showThumbs = async (page) => {
  const thumbs = page.getByTestId("viewer-thumbnails");
  if (!(await thumbs.isVisible())) await page.getByRole("button", { name: "Thumbnails" }).click();
  await expect(thumbs).toBeVisible();
};
// a document open with `p` in use; `thumbs`: Thumbnails shown
async function openApp(page, p, { window = { width: 1900, height: 900 }, thumbs = false } = {}) {
  await page.setViewportSize(window);
  await login(page);
  await page.evaluate((x) => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "lab", preset: x, pending: true })), p);
  await page.reload();
  await inFolder(page, n("5l"));
  const name = n("5l-doc");
  await uploadPdf(page, name, pdfPages(30));
  await row(page, name).getByText(name).click();
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  if (thumbs) await showThumbs(page);
}
// the app's cell of the layout that holds `sel`, as drawn, with the room of its row or column
const appCell = (page, sel) => page.locator(sel).first().evaluate((el) => {
  let cell = el.closest("[data-ci]");
  // the cell with its own size: the nearest one that is not the full size of its row or column both ways
  while (cell && cell.parentElement.closest("[data-ci]") && cell.style.width === "" && cell.style.height === "") cell = cell.parentElement.closest("[data-ci]");
  const r = cell.getBoundingClientRect(), box = cell.parentElement.getBoundingClientRect();
  return { width: Math.round(r.width), height: Math.round(r.height), room: [Math.round(box.width), Math.round(box.height)] };
});

for (const place of PLACES) {
  test(`app: the folder tree ${place.name} has the layout's size, whatever shares the layout kept; its line moves the number and it is kept`, async ({ page }) => {
    await openApp(page, withShares(place, "side"));
    const sideOf = place.row ? "width" : "height";
    let o = await appCell(page, '[data-testid="sidebar"]');
    expect(Math.abs(o[sideOf] - Math.min(300, Math.floor((place.row ? o.room[0] : o.room[1]) / 2)))).toBeLessThanOrEqual(1);
    const line = page.locator("[data-size]");
    await expect(line).toHaveCount(1);
    await expect(line).toHaveAttribute("aria-valuenow", "300");
    await line.focus();
    const key = { "left of the pages": "ArrowLeft", "right of the pages": "ArrowRight", "above the pages": "ArrowUp", "under the pages": "ArrowDown" }[place.name]; // away from the pages: smaller
    for (let i = 0; i < 5; i++) await page.keyboard.press(key);
    await expect(page.locator("[data-size]")).toHaveAttribute("aria-valuenow", "220");
    o = await appCell(page, '[data-testid="sidebar"]');
    expect(Math.abs(o[sideOf] - 220)).toBeLessThanOrEqual(1);
    // arrows pressed on the line move the line only (found here: they also turned the page).
    // ArrowRight turns to the next page when the viewer takes it: two of them, then two
    // ArrowLeft, leave the number where it was and the page box at 1 all along
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(page.getByLabel("Page", { exact: true })).toHaveValue("1");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("[data-size]")).toHaveAttribute("aria-valuenow", "220");
    await expect(page.getByLabel("Page", { exact: true })).toHaveValue("1");
    await page.reload();
    await expect(slot(page, 1).locator("canvas")).toBeVisible();
    await expect(page.locator("[data-size]")).toHaveAttribute("aria-valuenow", "220");
    expect(Math.abs((await appCell(page, '[data-testid="sidebar"]'))[sideOf] - 220)).toBeLessThanOrEqual(1);
  });
}

for (const number of [160, 215, 290]) {
  test(`app: the folder tree and Thumbnails in one stack beside the pages, number ${number}: the same size as the lab's rule, no room left over`, async ({ page }) => {
    const stack = { d: "col", c: [{ p: "side" }, { p: "thumbs", across: 3 }] };
    await openApp(page, preset({ d: "row", c: [stack, MAIN({ p: "pages" })] }, { side: number }), { thumbs: true });
    const t = await page.getByTestId("viewer-thumbnails").evaluate((el) => {
      const r = el.getBoundingClientRect(), cells = [...el.querySelectorAll("button")].map((d) => d.getBoundingClientRect()), b = el.querySelector('[data-testid="thumb-box"]').getBoundingClientRect();
      return { width: Math.round(r.width), bar: el.offsetWidth - el.clientWidth, columns: new Set(cells.map((c) => Math.round(c.left))).size, box: Math.round(b.width),
        left: Math.round(r.left + el.clientLeft + el.clientWidth - parseFloat(getComputedStyle(el).paddingRight) - Math.max(...cells.map((c) => c.right))) };
    });
    const want = snap(number, 92, false, t.bar, 160);
    expect(t.width, `the stack's width, bar ${t.bar}`).toBe(want.size);
    expect(t.columns).toBe(want.across);
    expect(t.box).toBe(want.drawn);
    expect(t.left >= 0 && t.left <= want.across + 2, `room left over ${t.left}`).toBe(true);
    const side = await page.getByTestId("sidebar").evaluate((el) => Math.round(el.getBoundingClientRect().width));
    expect(side).toBe(want.size);
    await expect(page.locator("[data-step]")).toHaveCount(0);
    await expect(page.locator("[data-size]")).toHaveCount(1);
  });
}

for (const place of [PLACES[3], PLACES[2]]) test(`app: the folder tree and Thumbnails side by side in one stack ${place.name}: as high as the whole rows that fit; both fill the stack`, async ({ page }) => {
  const stack = { d: "row", c: [{ p: "side" }, { p: "thumbs", across: 3 }] };
  await openApp(page, preset(place.of(stack), { side: 290 }), { thumbs: true });
  const r = await page.evaluate(() => {
    const t = document.querySelector('[data-testid="viewer-thumbnails"]'), s = document.querySelector('[data-testid="sidebar"]'), cells = [...t.querySelectorAll("button")].map((d) => d.getBoundingClientRect());
    const tr = t.getBoundingClientRect(), sr = s.getBoundingClientRect(), row = t.closest("[data-ci]").parentElement.getBoundingClientRect();
    return { run: t.dataset.run, bar: t.offsetHeight - t.clientHeight, height: Math.round(tr.height), side: [Math.round(sr.width), Math.round(sr.height)], thumbs: Math.round(tr.width), row: Math.round(row.width), rows: new Set(cells.map((c) => Math.round(c.top))).size };
  });
  const want = snap(290, 92, true, r.bar, 160);
  expect(r.run).toBe("along");
  expect(r.height, `the stack's height, bar ${r.bar}`).toBe(want.size);
  expect(r.rows).toBe(want.across);
  expect(r.side[1]).toBe(want.size);
  // side by side they fill the stack's width between them (the line between them: 8 px at most)
  expect(Math.abs(r.side[0] + r.thumbs - r.row)).toBeLessThanOrEqual(8);
  await expect(page.locator("[data-size]")).toHaveCount(1);
  await expect(page.getByRole("separator", { name: "Resize Folder tree and Thumbnails" })).toHaveCount(1);
});

test("app at a tablet's width and in a low window: the folder tree keeps its number beside the pages, and stops at half of the column above them", async ({ page }) => {
  await openApp(page, preset({ d: "row", c: [{ p: "side" }, MAIN({ p: "pages" })] }, { side: 300 }), { window: { width: 900, height: 700 } });
  expect(Math.abs((await appCell(page, '[data-testid="sidebar"]')).width - 300)).toBeLessThanOrEqual(1);
  await page.evaluate((x) => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "lab", preset: x, pending: true })), preset(MAIN({ p: "side" }, { p: "pages" }), { side: 300 }));
  await page.setViewportSize({ width: 900, height: 420 });
  await page.reload();
  await expect(page.getByTestId("sidebar")).toBeVisible();
  const o = await appCell(page, '[data-testid="sidebar"]');
  expect(o.height).toBeLessThan(300);
  expect(Math.abs(o.height - Math.floor(o.room[1] / 2))).toBeLessThanOrEqual(1);
});

// ---- after the independent review of this step ----

for (const place of [PLACES[2], PLACES[3]]) {
  test(`app: a block made in the lab with a toolbar and Thumbnails ${place.name}: the stepping line beside it, never more than half; the pages keep their room`, async ({ page }) => {
    const block = { d: "col", name: "Mine", c: [{ bar: ["zoom"] }, { p: "thumbs", across: 4 }] };
    await openApp(page, preset(place.of(block), { thumbs: 180 }), { thumbs: true });
    const o = await page.evaluate(() => {
      const t = document.querySelector('[data-testid="viewer-thumbnails"]'), g = document.querySelector('[data-slot="pages"]');
      let cell = t.closest("[data-ci]");
      while (!cell.parentElement.contains(g)) cell = cell.parentElement.closest("[data-ci]"); // the block's cell: in the column that holds the pages
      return { block: Math.round(cell.getBoundingClientRect().height), room: Math.round(cell.parentElement.getBoundingClientRect().height), pages: Math.round(g.getBoundingClientRect().height), run: t.dataset.run };
    });
    expect(o.run).toBe("along");
    expect(o.block, `the block takes ${o.block} of ${o.room}`).toBeLessThanOrEqual(Math.floor(o.room / 2) + 1);
    expect(o.pages).toBeGreaterThan(o.room / 4);
    await expect(page.locator("[data-step]")).toHaveCount(1);
    await expect(page.locator("[data-step]")).toHaveAttribute("aria-valuenow", "4");
  });
}

test("lab and app: a stack with Properties above the folder tree has one number, the larger of the two kept before, in both; a line moved in the app is the lab's number too", async ({ page }, info) => {
  const stack = { d: "col", c: [{ p: "props" }, { p: "side" }] }, p = preset({ d: "row", c: [stack, MAIN({ p: "pages" })] }, { side: 220, props: 340 });
  await openLab(page, info, p);
  expect((await labOwn(page, "side")).width).toBe(340);
  await expect(slider(page, "props")).toHaveValue("340"); // the first in the stack carries the slider
  expect([await slider(page, "props").getAttribute("min"), await slider(page, "props").getAttribute("max")]).toEqual(["180", "360"]);
  // the app does not draw Properties: the same number and limits all the same
  await openApp(page, p);
  expect((await appCell(page, '[data-testid="sidebar"]')).width).toBe(340);
  const line = page.locator("[data-size]");
  await expect(line).toHaveAttribute("aria-valuemin", "180");
  await line.focus();
  await page.keyboard.press("ArrowLeft"); // away from the pages: 16 px less
  await expect(page.locator("[data-size]")).toHaveAttribute("aria-valuenow", "324");
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("rmfakecloud.layout")));
  const sizes = (kept.preset.views ? kept.preset.views.desktop : kept.preset).size;
  expect([sizes.side, sizes.props]).toEqual([324, 324]); // kept in both
});

test("lab: Properties closed, the stack's slider moved, Properties opened again: the stack keeps the number", async ({ page }, info) => {
  const stack = { d: "col", c: [{ p: "side" }, { p: "props" }] };
  await openLab(page, info, preset({ d: "row", c: [stack, MAIN({ p: "pages" })] }, { side: 240, props: 240 }));
  await page.locator('#app [data-part="props"] [aria-label="Close properties"]').click();
  await expect(page.locator('#app [data-part="props"]')).toHaveCount(0);
  await expect(labelOf(page, "side")).toHaveText("Folder tree: width, px");
  await expect(slider(page, "props")).toBeDisabled();
  await expect(page.locator("#sn-props")).toHaveText("closed: its width is set with Folder tree");
  await setSlider(page, "side", 360);
  expect((await labOwn(page, "side")).width).toBe(360);
  await page.reload(); // the lab shows every part again
  await expect(page.locator('#app [data-part="props"]')).toBeVisible();
  await expect(slider(page, "side")).toHaveValue("360");
  expect((await labOwn(page, "props")).width).toBe(360);
});

test("lab: a stack saved before, with two different sizes and no shares, is as wide as its wider block, as it was drawn before", async ({ page }, info) => {
  for (const [side, props, want] of [[220, 240, 240], [180, 380, 360]]) {
    await openLab(page, info, preset({ d: "row", c: [{ d: "col", c: [{ p: "side" }, { p: "props" }] }, MAIN({ p: "pages" })] }, { side, props }));
    expect((await labOwn(page, "side")).width, `folder tree ${side}, Properties ${props}`).toBe(want);
    await expect(slider(page, "side")).toHaveValue(String(want));
  }
});

test("lab: the Thumbnails slider is off and says why when Thumbnails are hidden, and when a phone does not draw them; every slider points to its note", async ({ page }, info) => {
  await openLab(page, info, preset({ d: "row", c: [{ p: "side" }, MAIN({ d: "row", c: [{ p: "thumbs" }, { p: "pages" }] })] }));
  await expect(slider(page, "thumbs")).toBeEnabled();
  for (const p of ["side", "thumbs"]) await expect(slider(page, p)).toHaveAttribute("aria-describedby", `sn-${p}`);
  await expect(page.locator("#sn-thumbs")).toHaveAttribute("aria-live", "polite");
  await page.locator("#vp").getByRole("button", { name: "Phone" }).click();
  await expect(slider(page, "thumbs")).toBeDisabled();
  await expect(page.locator("#sn-thumbs")).toHaveText("not drawn beside the pages on a phone");
  await page.locator("#vp").getByRole("button", { name: "Desktop" }).click();
  await page.locator("#pt-thumbs").selectOption("off");
  await expect(slider(page, "thumbs")).toBeDisabled();
  await expect(page.locator("#sn-thumbs")).toHaveText("hidden: no size to set");
});

test("lab: the slider's note follows the window: made lower, the folder tree above the pages stops at half of the column and the slider says so", async ({ page }, info) => {
  await openLab(page, info, preset(MAIN({ p: "side" }, { p: "pages" }), { side: 360 }));
  expect((await labOwn(page, "side")).height).toBe(360);
  await expect(page.locator("#sn-side")).toHaveText("");
  await page.setViewportSize({ width: 1900, height: 550 });
  await expect.poll(async () => (await labOwn(page, "side")).height).toBeLessThan(360);
  const o = await labOwn(page, "side");
  await expect(page.locator("#sn-side")).toHaveText(`drawn at ${o.height}: half of the column`);
  await page.setViewportSize({ width: 1900, height: 900 });
  await expect(page.locator("#sn-side")).toHaveText("");
});

test("lab: Properties as a card over the pages: the slider sets the card's width, taken with the mouse; one Undo step", async ({ page }, info) => {
  await openLab(page, info, preset({ d: "row", c: [{ p: "side" }, MAIN({ p: "pages" }), { p: "props", o: "card" }] }));
  await expect(labelOf(page, "props")).toHaveText("Properties: card width, px");
  const s = slider(page, "props"), b = await s.boundingBox(), y = b.y + b.height / 2;
  await page.mouse.move(b.x + b.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width - 1, y, { steps: 6 });
  await page.mouse.up();
  await expect(slider(page, "props")).toHaveValue("400");
  await expect.poll(async () => Math.round((await page.locator('#app [data-part="props"]').boundingBox()).width)).toBe(400);
  await page.locator("#undo").click();
  await expect(slider(page, "props")).toHaveValue("240");
});
