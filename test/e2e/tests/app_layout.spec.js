// LAB step 5b: with the lab's layout in use, the viewer's toolbars follow it: its toolbars
// and their buttons in order and groups, floating toolbars over the pages, the Menus
// choices; without it, the toolbar of today. Steps 5c and 5d: the parts and the library.
const { test, expect } = require("@playwright/test");

const { login, row, inFolder, upload, uploadPdf, pdfPages, n, perTest, slot, showGrid } = require("./helpers");

perTest();

const PRESET = {
  format: "rmfakecloud-ui-lab/3",
  tree: { d: "col", c: [
    { bar: ["brand", "documents", "integrations", "connect", "screenshare", "admin", "account"] },
    { d: "row", c: [{ p: "side" }, { d: "col", c: [
      { p: "crumbs" },
      { bar: ["thumbs", "zminus", "zoom", "zplus", "rotate", "view", "export"] },
      { bar: ["page", "count", "prev", "next"], o: "float" },
      { d: "row", c: [{ p: "pages" }, { p: "thumbs" }] },
    ] }] },
  ] },
  groups: { fit: "zoom", layout: "count", rotate: "button", thumbs: "button", props: "view" },
  align: { account: "right", rotate: "right", view: "right", export: "right", thumbs: "left", zminus: "center", zoom: "center", zplus: "center" },
  theme: {},
};

async function openWith(page, preset, pages = 6) {
  await login(page);
  if (preset) {
    await page.evaluate((p) => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "lab", preset: p, pending: true })), preset);
    await page.reload();
  }
  await inFolder(page, n("5b"));
  const name = n("5b-doc");
  await uploadPdf(page, name, pdfPages(pages));
  await row(page, name).getByText(name).click();
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
}

test("without the lab's layout: the toolbar of today", async ({ page }) => {
  await openWith(page, null);
  await expect(page.getByTestId("viewer-toolbar")).toHaveCount(1);
  await expect(page.getByTestId("layout-toolbar")).toHaveCount(0);
});

// Hide while reading (#251): the blocks that carry the choice fold while the reader scrolls
// the pages down, wherever the layout puts them, on any kind of screen; the others stay.
// one move of the reader's: a wheel, then the scroll; waits until the page has seen it (a
// browser may hand over two quick moves as one, which is then no direction at all)
const readerScroll = (page, y) => page.getByTestId("viewer-page").evaluate((el, y) => new Promise((done) => {
  el.addEventListener("scroll", () => requestAnimationFrame(done), { once: true });
  el.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
  el.scrollTo(0, y);
  setTimeout(done, 1000); // already there: no scroll to wait for
}), y);
const tall = (page) => page.getByTestId("viewer-page").evaluate((el) => { // room to scroll, whatever the fit
  const d = document.createElement("div"); d.style.height = "3000px"; d.style.flex = "none"; el.appendChild(d);
});

test("hide while reading, phone: the Path and the toolbar hide with the top menu, and come back (#251)", async ({ page }) => {
  await page.setViewportSize({ width: 396, height: 800 });
  await openWith(page, PRESET);
  await tall(page);
  const bar = page.getByTestId("layout-toolbar").first(), path = page.locator('[data-slot="crumbs"]'), nav = page.locator("nav").first();
  await expect(bar).toBeVisible();
  await readerScroll(page, 40);
  await readerScroll(page, 400);
  await expect(bar).toBeHidden();
  await expect(path).toBeHidden();
  await expect(nav).toBeHidden();
  await expect(page.getByTestId("layout-float").first()).toBeVisible(); // floating: not by default
  await page.waitForTimeout(450); // past the quiet time after a change
  await readerScroll(page, 300);
  await expect(bar).toBeVisible();
  await expect(path).toBeVisible();
  await expect(nav).toBeVisible();
});

test("hide while reading, desktop: only the blocks with the choice fold; a column gives its width to the pages (#251)", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  const p = JSON.parse(JSON.stringify(PRESET));
  const main = p.tree.c[1];
  main.c[0].hide = true; // the folder tree
  main.c[1].c[2].hide = true; // the floating toolbar
  await openWith(page, p);
  await tall(page);
  const side = page.locator("[data-ci][data-hide]"), float = page.getByTestId("layout-float").first();
  const line = page.locator("[data-ci][data-hide] + [data-split]"); // the resize line beside the folder tree
  const bar = page.getByTestId("layout-toolbar").first(), nav = page.locator("nav").first();
  await expect(side).toHaveCount(1);
  const before = (await page.getByTestId("viewer-page").boundingBox()).width;
  await readerScroll(page, 40);
  await readerScroll(page, 400);
  await expect(float).toBeHidden();
  await expect.poll(async () => (await side.boundingBox()).width).toBe(0);
  await expect(line).toBeHidden(); // nothing to resize beside a folded block
  expect((await page.getByTestId("viewer-page").boundingBox()).width).toBeGreaterThan(before + 100);
  await expect(bar).toBeVisible(); // no choice on a desktop screen: they stay
  await expect(nav).toBeVisible();
  const a = await page.getByTestId("viewer-page").boundingBox();
  await page.mouse.click(a.x + a.width / 2, a.y + a.height / 2); // a tap brings them back
  await expect(float).toBeVisible();
  await expect.poll(async () => (await side.boundingBox()).width).toBeGreaterThan(100);
  await expect(line).toBeVisible();
});

test("hide while reading: the Path and a toolbar on one line give their height to the pages; a column whose blocks all hide gives its width (#251)", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  const p = JSON.parse(JSON.stringify(PRESET));
  const main = p.tree.c[1], right = main.c[1];
  // the folder tree and a toolbar in one column; the Path and the other toolbar on one line
  main.c[0] = { d: "col", c: [{ p: "side", hide: true }, { bar: ["rotate"], hide: true }] };
  right.c = [{ d: "row", c: [{ p: "crumbs", hide: true }, { bar: ["thumbs", "zminus", "zoom", "zplus", "view", "export"], hide: true }] }, right.c[2], right.c[3]];
  await openWith(page, p);
  await tall(page);
  const pages = page.getByTestId("viewer-page");
  const before = await pages.boundingBox();
  await readerScroll(page, 40);
  await readerScroll(page, 400);
  await expect(page.locator('[data-slot="crumbs"]')).toBeHidden();
  await expect.poll(async () => (await pages.boundingBox()).height).toBeGreaterThan(before.height + 30);
  await expect.poll(async () => (await pages.boundingBox()).width).toBeGreaterThan(before.width + 100);
  const after = await pages.boundingBox();
  expect(after.y).toBeLessThan(before.y - 30); // the line above is gone, not left empty
  expect(after.x).toBeLessThan(before.x - 100);
});

test("with the lab's layout: its toolbars, order and groups; the page turn floats over the pages", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await openWith(page, PRESET);
  await expect(page.getByTestId("viewer-toolbar")).toHaveCount(0);
  const tb = page.getByTestId("layout-toolbar");
  await expect(tb).toHaveCount(1);
  // the buttons in the layout's order, by group
  const labels = (g) => tb.locator(`[data-group="${g}"]`).locator("button, input").evaluateAll((e) => e.map((x) => x.getAttribute("aria-label")));
  expect(await labels("left")).toEqual(["Thumbnails"]);
  expect(await labels("center")).toEqual(["Zoom out", "Fit", "Zoom in"]);
  expect(await labels("right")).toEqual(["Rotate", "View", "Download"]);
  // centre group in the middle of the toolbar
  const t = await tb.boundingBox(), c = await tb.locator('[data-group="center"]').boundingBox();
  expect(Math.abs(c.x + c.width / 2 - (t.x + t.width / 2))).toBeLessThan(t.width / 6);
  // the floating page turn: over the pages, at the bottom, in the middle, as wide as it holds
  const fl = page.getByTestId("layout-float"), f = await fl.boundingBox();
  expect(f.width).toBeLessThan(400);
  const stage = await fl.locator("xpath=../..").boundingBox();
  expect(Math.abs(f.x + f.width / 2 - (stage.x + stage.width / 2))).toBeLessThan(12);
  expect(stage.y + stage.height - (f.y + f.height)).toBeLessThan(40);
  // it works: next page
  await fl.getByRole("button", { name: "Next page" }).click();
  await expect(fl.getByRole("textbox", { name: "Page" })).toHaveValue("2");
  // the Menus choices: Fit opens from the zoom %, Layout from the page count, Properties
  // in the View menu, Rotate its own button
  await tb.getByRole("button", { name: "Fit" }).click();
  await expect(page.getByRole("menu", { name: "Fit" })).toContainText("Whole page");
  await page.keyboard.press("Escape");
  await fl.getByRole("button", { name: "Layout" }).click();
  await expect(page.getByRole("menu", { name: "Layout" })).toContainText("Two pages");
  await page.getByRole("menuitemradio", { name: "Two pages" }).click();
  await expect(slot(page, 2).locator("canvas")).toBeVisible();
  // Thumbnails toggle: open at the start (#330)
  await expect(page.getByTestId("viewer-thumbnails")).toBeVisible();
  await tb.getByRole("button", { name: "Thumbnails" }).click();
  await expect(page.getByTestId("viewer-thumbnails")).toHaveCount(0);
  await tb.getByRole("button", { name: "Thumbnails" }).click();
  await expect(page.getByTestId("viewer-thumbnails")).toBeVisible();
});

// LAB step 5c: the parts where the lab puts them, their sizes, resize lines kept
const PARTS = {
  ...PRESET,
  tree: { d: "col", c: [
    { bar: ["brand", "documents", "integrations", "connect", "screenshare", "admin", "account"] },
    { d: "row", c: [{ p: "side" }, { d: "col", c: [
      { d: "row", c: [{ p: "crumbs" }, { bar: ["thumbs", "zminus", "zoom", "zplus", "rotate", "view", "export"] }] },
      { bar: ["page", "count", "prev", "next"], o: "float" },
      { d: "row", c: [{ p: "pages" }, { p: "thumbs" }] },
    ] }] },
  ] },
};

test("with the lab's layout: the Path beside the toolbar, Thumbnails right of the pages, a resize line kept", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await openWith(page, PARTS);
  await expect(page.getByTestId("layout-tree")).toHaveCount(1);
  const path = await page.getByRole("button", { name: "Back to the folder" }).boundingBox();
  const tb = await page.getByTestId("layout-toolbar").boundingBox();
  expect(Math.abs(path.y + path.height / 2 - (tb.y + tb.height / 2))).toBeLessThan(12); // one line
  expect(tb.x).toBeGreaterThan(path.x);
  // the folder tree left of the pages
  const tree = await page.locator("#folders").boundingBox(), pages = await slot(page, 1).boundingBox();
  expect(tree.x + tree.width).toBeLessThanOrEqual(pages.x);
  // Thumbnails right of the pages, open at the start (#330)
  const th = await page.getByTestId("viewer-thumbnails").boundingBox();
  expect(th.x).toBeGreaterThan(pages.x + pages.width - 1);
  // the line between the folder tree and the rest: moved, kept after a reload
  const line = page.getByRole("separator", { name: "Resize Folder tree and blocks" });
  const b = await line.boundingBox(), w0 = tree.width;
  await page.mouse.move(b.x + b.width / 2, b.y + 200);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 120, b.y + 200, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await page.locator("#folders").boundingBox()).width).toBeGreaterThan(w0 + 80);
  await page.reload();
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  expect((await page.locator("#folders").boundingBox()).width).toBeGreaterThan(w0 + 80);
});

// LAB step 5f A: one sizing rule, shared with the lab
const STACKED = {
  ...PRESET,
  tree: { d: "col", c: [
    { bar: ["brand", "documents", "integrations", "connect", "screenshare", "admin", "account"] },
    { d: "row", c: [{ d: "col", c: [{ p: "side" }, { p: "thumbs" }] }, { d: "col", c: [
      { p: "crumbs" },
      { bar: ["thumbs", "zminus", "zoom", "zplus", "export"] },
      { p: "pages" },
    ] }] },
  ] },
};

test("one sizing rule: the folder tree and Thumbnails stacked keep the folder tree's width; opening Thumbnails moves nothing (#233)", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await openWith(page, STACKED);
  await page.getByTestId("layout-toolbar").getByRole("button", { name: "Thumbnails" }).click(); // open at the start (#330)
  await expect(page.getByTestId("viewer-thumbnails")).toHaveCount(0);
  const pagesX = async () => (await slot(page, 1).boundingBox()).x;
  const x0 = await pagesX(), tree = await page.locator("#folders").boundingBox();
  expect(Math.abs(tree.width - 220)).toBeLessThan(4);
  await page.getByTestId("layout-toolbar").getByRole("button", { name: "Thumbnails" }).click();
  await expect(page.getByTestId("viewer-thumbnails")).toBeVisible();
  expect(Math.abs((await pagesX()) - x0)).toBeLessThan(2);
  expect(Math.abs((await page.locator("#folders").boundingBox()).width - tree.width)).toBeLessThan(2);
  await page.getByTestId("layout-toolbar").getByRole("button", { name: "Thumbnails" }).click();
  await expect(page.getByTestId("viewer-thumbnails")).toHaveCount(0);
  expect(Math.abs((await pagesX()) - x0)).toBeLessThan(2);
});

test("one sizing rule: Thumbnails closed during a resize come back at their size; a box with nothing drawn takes no room; arrow keys resize (#234)", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await openWith(page, { ...PRESET, tree: { d: "col", c: [
    { bar: ["brand", "documents", "integrations", "connect", "screenshare", "admin", "account"] },
    { d: "row", c: [{ p: "side" }, { d: "col", c: [{ p: "crumbs" }, { bar: ["thumbs", "zoom"] }, { p: "pages" }] }, { p: "thumbs" }, { d: "col", c: [{ p: "props" }] }] },
  ] } });
  // both closed (open at the start, #330)
  await page.getByTestId("layout-toolbar").getByRole("button", { name: "Thumbnails" }).click();
  await page.getByTestId("viewer-properties").getByRole("button", { name: "Close properties" }).click();
  await expect(page.getByTestId("viewer-thumbnails")).toHaveCount(0);
  // the column holding only Properties (not open) takes no room: the column of the pages
  // (its toolbar as wide as it) reaches the edge
  const view = page.viewportSize(), col = await page.getByTestId("layout-toolbar").boundingBox();
  expect(col.x + col.width).toBeGreaterThan(view.width - 30);
  // the line beside the folder tree, by the keyboard
  const line = page.getByRole("separator", { name: "Resize Folder tree and blocks" });
  const w0 = (await page.locator("#folders").boundingBox()).width;
  await line.focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
  await expect.poll(async () => (await page.locator("#folders").boundingBox()).width).toBeGreaterThan(w0 + 60);
  // Thumbnails, closed while the line moved, open at their size (not squeezed)
  await page.getByTestId("layout-toolbar").getByRole("button", { name: "Thumbnails" }).click();
  await expect(page.getByTestId("viewer-thumbnails")).toBeVisible();
  // one thumbnail of 92 px: 112 px, and the scroll bar's room where one takes room (LAB step 5k)
  const one = (await page.getByTestId("viewer-thumbnails").boundingBox()).width;
  expect(one).toBeGreaterThanOrEqual(112);
  expect(one).toBeLessThanOrEqual(132);
  // ArrowLeft brings the line back
  await line.focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowLeft");
  await expect.poll(async () => (await page.locator("#folders").boundingBox()).width).toBeLessThan(w0 + 20);
  // the line beside Thumbnails steps whole thumbnails (LAB step 5k; its own tests:
  // thumbs.spec.js): dragged away from them it shows a second thumbnail (so the line is seen
  // to act); then dragged as far as it goes towards them, one thumbnail stays, not crushed
  const stepLine = page.getByRole("separator", { name: "Thumbnails: more or fewer across" });
  const dragLine = async (to) => {
    const tl = await stepLine.boundingBox();
    await page.mouse.move(tl.x + tl.width / 2, tl.y + 200);
    await page.mouse.down();
    await page.mouse.move(to(tl), tl.y + 200, { steps: 8 });
    await page.mouse.up();
  };
  await dragLine((tl) => tl.x - 110);
  await expect.poll(async () => (await page.getByTestId("viewer-thumbnails").boundingBox()).width).toBe(one + 104);
  await dragLine(() => page.viewportSize().width - 4); // to the window's edge, not past it (Firefox)
  await expect.poll(async () => (await page.getByTestId("viewer-thumbnails").boundingBox()).width).toBe(one);
});

// LAB step 5f B: one page, one tree
test("one page, one tree: the folder tree is not rebuilt when a document opens and loads; folded, it leaves no empty column (#234)", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await login(page);
  await page.evaluate((p) => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "lab", preset: p, pending: true })), PARTS);
  await page.reload();
  await inFolder(page, n("5fb"));
  const name = n("5fb-doc");
  await uploadPdf(page, name, pdfPages(3));
  // a search typed in the folder tree, and a mark on its element
  await page.getByRole("button", { name: "Search folders" }).click();
  await page.getByRole("textbox", { name: "Folder name" }).fill("5fb");
  await page.locator("#folders").evaluate((el) => { el.dataset.mark = "kept"; });
  await row(page, name).getByText(name).click();
  await expect(slot(page, 1).locator("canvas")).toBeVisible(); // the PDF has loaded
  await expect(page.locator("#folders")).toHaveAttribute("data-mark", "kept");
  await expect(page.getByRole("textbox", { name: "Folder name" })).toHaveValue("5fb");
  // back to the folder: still the same folder tree
  await page.getByRole("button", { name: "Back to the folder" }).click();
  await expect(page.locator("#folders")).toHaveAttribute("data-mark", "kept");
  // folded: no folder tree, no empty column; the pages' column starts at the left edge
  await page.getByRole("button", { name: "Folders", exact: true }).click();
  await expect(page.locator("#folders")).toHaveCount(0);
  expect((await page.getByTestId("folder-page").boundingBox()).x).toBeLessThan(20);
  await page.getByRole("button", { name: "Folders", exact: true }).click();
  await expect(page.locator("#folders")).toBeVisible();
});

test("one page, one tree: with a PDF the tree fills the page; the Path is not rebuilt when the PDF finishes loading (#238 review)", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await login(page);
  await page.evaluate((p) => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "lab", preset: p, pending: true })), PARTS);
  await page.reload();
  await inFolder(page, n("5fb2"));
  const name = n("5fb2-doc");
  await uploadPdf(page, name, pdfPages(2));
  // the PDF held back while the Path is marked
  let release;
  const held = new Promise((r) => { release = r; });
  await page.route(/\/ui\/api\/documents\/[0-9a-f-]+$/, async (route) => { await held; await route.continue(); }); // the PDF itself
  await row(page, name).getByText(name).click();
  const path = page.locator('[data-slot="crumbs"] > *').first();
  await expect(path).toBeVisible();
  await path.evaluate((el) => { el.dataset.mark = "kept"; });
  release();
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await expect(page.locator('[data-slot="crumbs"] > *').first()).toHaveAttribute("data-mark", "kept");
  // the tree reaches the bottom of the page: no empty band under it
  const tree = await page.getByTestId("layout-tree").boundingBox(), content = await page.getByTestId("content").boundingBox();
  expect(Math.abs(tree.y + tree.height - (content.y + content.height))).toBeLessThan(2);
});

// LAB step 5e: the app shows the layout of the screen's kind
test("one layout per kind of screen: the library is a list on a wide screen, a grid on a phone, one theme", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await login(page);
  const desktop = { tree: PARTS.tree, lib: { view: "list", bar: "top", card: 130, sel: "bar" } };
  const phone = { tree: PARTS.tree, lib: { view: "grid", bar: "top", card: 130, sel: "bar" } };
  await page.evaluate((p) => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "lab", preset: p, pending: true })),
    { format: "rmfakecloud-ui-lab/4", theme: { ac: "#aa3311" }, views: { desktop, phone } });
  await page.reload();
  await inFolder(page, n("5e"));
  await uploadPdf(page, n("5e-doc"), pdfPages(1));
  await expect(page.locator(".filelist-item").first()).toBeVisible();
  await page.setViewportSize({ width: 500, height: 800 });
  await expect(page.locator(".filegrid-file-item").first()).toBeVisible();
  await expect(page.locator(".filelist-item")).toHaveCount(0);
  // the lines: 767 px a phone, 768 px a tablet (never made, so the desktop layout)
  await page.setViewportSize({ width: 767, height: 800 });
  await expect(page.locator(".filegrid-file-item").first()).toBeVisible();
  await page.setViewportSize({ width: 768, height: 800 });
  await expect(page.locator(".filelist-item").first()).toBeVisible();
  // on a phone, a document: no resize lines, no Thumbnails beside the pages, the folder tree
  // not a column (as the lab's Phone view)
  await row(page, n("5e-doc")).getByText(n("5e-doc")).click(); // opened on the tablet (a list)
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await page.setViewportSize({ width: 500, height: 800 });
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await expect(page.getByRole("separator")).toHaveCount(0);
  await expect(page.getByTestId("viewer-thumbnails")).toHaveCount(0);
});

// LAB step 5d: the library from the layout; its toolbar, #256
const libBar = (page) => page.locator("[data-bar]", { has: page.getByRole("button", { name: "Show as list" }) });
test("with the lab's layout: the library's action bar at the bottom, the folder tree left, Grid kept with the layout's card width", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await login(page);
  await page.evaluate((p) => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "lab", preset: p, pending: true })),
    { ...PARTS, lib: { view: "list", bar: "bottom", card: 200, sel: "bar" } });
  await page.reload();
  await inFolder(page, n("5d"));
  await uploadPdf(page, n("5d-doc"), pdfPages(1));
  await expect(page.getByTestId("layout-tree")).toHaveCount(1);
  await expect(page.getByTestId("layout-toolbar")).toHaveCount(1); // the library's only: the viewer's are not here
  // the action bar below the items, with the selection actions; the folder tree left of them
  const bar = libBar(page);
  const list = await page.getByTestId("list-scroll").boundingBox();
  expect((await bar.boundingBox()).y).toBeGreaterThanOrEqual(list.y + list.height - 1);
  await expect(bar.getByRole("checkbox", { name: "Select all" })).toHaveCount(1);
  const tree = await page.locator("#folders").boundingBox();
  expect(tree.x + tree.width).toBeLessThanOrEqual(list.x);
  // Grid: cards at least the layout's width; kept in the layout after a reload
  await showGrid(page);
  const card = page.locator(".filegrid-file-item").first();
  await expect(card).toBeVisible();
  expect((await card.boundingBox()).width).toBeGreaterThanOrEqual(199);
  await page.reload();
  await expect(page.locator(".filegrid-file-item").first()).toBeVisible();
  await expect(page.locator(".filelist-item")).toHaveCount(0);
});

// the library's action bar floating, as the lab places it, on each screen and in each view
for (const c of [
  { name: "desktop, list", w: 1300, h: 700, view: "list" },
  { name: "desktop, grid", w: 1300, h: 700, view: "grid", docs: 30 }, // folders are low tiles: documents make cards
  { name: "phone, list", w: 396, h: 800, view: "list" },
]) {
  test(`the library's action bar floating (${c.name}): held at the bottom, the last items scroll above it; selection actions hidden (#232 review)`, async ({ page }) => {
    await page.setViewportSize({ width: c.w, height: c.h });
    await login(page);
    // the settings, and their arrival on the account (the next test reads them from there)
    const use = async (p) => {
      await page.evaluate((p) => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "lab", preset: p, pending: true })), p);
      await Promise.all([
        page.waitForResponse((r) => r.url().includes("/ui/api/ui-settings") && r.request().method() === "PUT" && r.ok()),
        page.reload(),
      ]);
    };
    await use(PARTS); // the list view the helpers read, whatever the test before left (#247)
    await inFolder(page, n(`5d-float ${c.name}`));
    if (c.docs) await upload(page, ...Array.from({ length: c.docs }, (_, i) => n(`doc ${String(i).padStart(2, "0")}`)));
    await use({ ...PARTS, lib: { view: c.view, bar: "float", card: 130, sel: "none" } });
    try {
    const bar = libBar(page), scroller = page.getByTestId("list-scroll");
    const gap = async () => { const b = await bar.boundingBox(), a = await scroller.boundingBox(); return a.y + a.height - (b.y + b.height); };
    // an empty folder: the bar at the bottom of the items' area, as the lab places it
    expect(await gap()).toBeLessThan(20);
    expect(await gap()).toBeGreaterThanOrEqual(0);
    // more items than the screen holds
    const parent = page.url().split("/documents/")[1];
    await page.evaluate(async (pid) => {
      for (let i = 0; i < 60; i++) {
        const r = await fetch("/ui/api/folders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: `f${String(i).padStart(2, "0")}`, parentId: pid }) });
        if (!r.ok) throw new Error(`folder ${i}: ${r.status}`);
      }
    }, parent);
    await page.reload();
    await expect(bar).toBeVisible();
    await expect(page.locator("#select-all")).toHaveCount(0); // selection actions hidden
    await expect(scroller.getByText(/^f\d\d$/)).toHaveCount(60);
    const items = scroller.locator(".filelist-item, .filegrid-folder-item, .filegrid-file-item"); // whole rows and cards, not their names
    await expect(items).toHaveCount(60 + (c.docs || 0));
    // not scrolled: the bar is held at the bottom of the area, over the items, inside the window
    expect(await gap()).toBeLessThan(20);
    expect(await gap()).toBeGreaterThanOrEqual(0);
    const b0 = await bar.boundingBox();
    expect(b0.x).toBeGreaterThanOrEqual(0);
    expect(b0.x + b0.width).toBeLessThanOrEqual(c.w);
    expect(b0.y + b0.height).toBeLessThanOrEqual(c.h);
    // a card as wide as its buttons, as every floating toolbar of the lab
    const area0 = await scroller.boundingBox();
    expect(b0.width).toBeLessThan(area0.width * 0.6);
    expect(await scroller.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    // scrolled to the end: the last item is above the bar, the bar still at the bottom
    await scroller.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    const last = await items.last().boundingBox(), b = await bar.boundingBox();
    expect(last.y + last.height).toBeLessThanOrEqual(b.y + 1);
    expect(await gap()).toBeGreaterThanOrEqual(0);
    expect(await gap()).toBeLessThan(20);
    // scrolled: every checkbox is still inside its own row or card (#263: in the grid they
    // stayed where they were while the cards scrolled away)
    expect(await items.evaluateAll((els) => els.filter((el) => {
      const box = el.querySelector(".filelist-checkbox"); if (!box) return true;
      const a = el.getBoundingClientRect(), b = box.getBoundingClientRect();
      return b.top < a.top - 1 || b.bottom > a.bottom + 1 || b.left < a.left - 1 || b.right > a.right + 1;
    }).length)).toBe(0);
    await page.screenshot({ path: test.info().outputPath(`float-${c.view}-${c.w}.png`) });
    } finally {
      // the account's settings go back to the list view with the selection actions: the
      // next test's sign-in and helpers read them (tests share the account's settings, #247).
      // A failure here is told, and does not replace the test's own.
      await use(PARTS).catch((e) => console.error(`settings not put back: ${e.message}`));
    }
  });
}

test("a long folder with the lab's layout: the list scrolls inside its place; the top menu, the Path and the action bar stay", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 700 });
  await login(page);
  await page.evaluate((p) => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "lab", preset: p, pending: true })), PRESET);
  await page.reload();
  await inFolder(page, n("Long"));
  const names = Array.from({ length: 45 }, (_, i) => n(`Item ${String(i).padStart(2, "0")}`));
  await upload(page, ...names);
  const list = page.getByTestId("list-scroll");
  expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true); // it scrolls by itself
  const box = await list.boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(700);
  expect(await page.evaluate(() => document.scrollingElement.scrollTop)).toBe(0); // the page did not grow
  expect(await page.getByTestId("content").evaluate((el) => el.scrollTop)).toBe(0);
  const upBtn = await page.getByRole("button", { name: "New folder" }).boundingBox(); // the action bar, whole
  expect(upBtn.y).toBeGreaterThanOrEqual(0);
  expect(upBtn.y + upBtn.height).toBeLessThanOrEqual(700);
  await expect(page.locator("nav").first()).toBeInViewport({ ratio: 1 });
  // the last item is reached by scrolling the list, not the page
  await row(page, names[44]).scrollIntoViewIfNeeded();
  await expect(row(page, names[44])).toBeInViewport();
  expect(await page.evaluate(() => document.scrollingElement.scrollTop)).toBe(0);
});

test("many folders with the lab's layout: the folder tree scrolls inside its place; the page does not scroll (#264)", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 700 });
  await login(page);
  await page.evaluate((p) => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "lab", preset: p, pending: true })), PRESET);
  await page.reload();
  await expect(page.getByTestId("layout-tree")).toBeVisible();
  const tag = n("many"); // its own names: the folders stay in the account
  await page.evaluate(async (tag) => {
    for (let i = 0; i < 40; i++) {
      const r = await fetch("/ui/api/folders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: `${tag} ${String(i).padStart(2, "0")}`, parentId: "" }) });
      if (!r.ok) throw new Error(`folder ${i}: ${r.status}`);
    }
  }, tag);
  const nav = PRESET.tree.c[0], bar = PRESET.tree.c[1].c[1].c[1];
  const beside = { d: "col", c: [nav, { d: "row", c: [{ d: "col", name: "Block", c: [{ p: "side" }, { p: "crumbs" }] }, { d: "col", c: [bar, { d: "row", c: [{ p: "pages" }, { p: "thumbs" }] }] }] }] };
  for (const c of [
    { name: "desktop, tree beside the rest", w: 1300, tree: PRESET.tree },
    { name: "tablet width", w: 1000, tree: PRESET.tree },
    { name: "desktop, tree in a named block with the Path", w: 1300, tree: beside },
  ]) {
    await page.setViewportSize({ width: c.w, height: 700 });
    await page.evaluate((p) => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "lab", preset: p, pending: true })), { ...PRESET, tree: c.tree });
    await page.reload();
    const side = page.getByTestId("sidebar"), last = side.getByText(`${tag} 39`);
    await expect(last, c.name).toBeAttached();
    // the column ends inside the window and keeps most of its height; its folders scroll by themselves
    const box = await side.boundingBox();
    expect(box.y + box.height, c.name).toBeLessThanOrEqual(700);
    expect(box.height, c.name).toBeGreaterThan(400);
    expect(await side.locator(".documents-tree").evaluate((el) => el.parentElement.scrollHeight > el.parentElement.clientHeight), c.name).toBe(true);
    // the page itself has nothing to scroll, and the list keeps its room
    expect(await page.getByTestId("content").evaluate((el) => el.scrollHeight - el.clientHeight), c.name).toBeLessThanOrEqual(0);
    expect((await page.getByTestId("list-scroll").boundingBox()).height, c.name).toBeGreaterThan(300);
    // the last folder is reached by scrolling the tree
    await last.scrollIntoViewIfNeeded();
    await expect(last, c.name).toBeInViewport();
    expect(await page.getByTestId("content").evaluate((el) => el.scrollTop), c.name).toBe(0);
  }
});

test("Thumbnails as a part with a long document: the column scrolls inside its place; the page, the toolbar and the folder tree stay", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await openWith(page, { ...PRESET, tree: { d: "col", c: [
    { bar: ["brand", "documents", "integrations", "connect", "screenshare", "admin", "account"] },
    { d: "row", c: [{ p: "side" }, { d: "col", c: [{ p: "crumbs" }, { bar: ["thumbs", "prev", "next", "zoom"] }, { d: "row", c: [{ p: "thumbs" }, { p: "pages" }, { p: "props" }] }] }] },
  ] } }, 60);
  await page.getByTestId("layout-toolbar").getByRole("button", { name: "Next page" }).click();
  const thumbs = page.getByTestId("viewer-thumbnails");
  await expect(thumbs).toBeVisible();
  // the column is no taller than the window and scrolls by itself
  const box = await thumbs.boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(800);
  expect(await thumbs.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  // nothing else moved out of view: the toolbar whole and at its full height, the folder
  // tree, and the page with most of the window's height
  const bar = await page.getByTestId("layout-toolbar").boundingBox();
  expect(bar.y).toBeGreaterThanOrEqual(0);
  expect(bar.y + bar.height).toBeLessThanOrEqual(800);
  expect(bar.height).toBeGreaterThanOrEqual(await page.getByTestId("layout-toolbar").getByRole("button", { name: "Next page" }).evaluate((el) => el.getBoundingClientRect().height));
  await expect(page.locator("#folders")).toBeInViewport({ ratio: 0.9 });
  const pageArea = await page.getByTestId("viewer-page").boundingBox();
  expect(pageArea.y).toBeGreaterThanOrEqual(0);
  expect(pageArea.y + pageArea.height).toBeLessThanOrEqual(800);
  expect(pageArea.height).toBeGreaterThan(400);
  expect(await page.getByTestId("content").evaluate((el) => el.scrollTop)).toBe(0);
  expect(await page.evaluate(() => document.scrollingElement.scrollTop)).toBe(0);
});

// #256, step 2, second part: the library's toolbar and its functions, from the lab's layout
const TOP = ["brand", "documents", "integrations", "connect", "screenshare", "admin", "account"];
const LIBRARY = ["upload", "newfolder", "selectall", "rename", "move", "trash", "list", "grid"];
const libLayout = (bar, top = TOP, more = {}) => ({
  ...PRESET, lib: { view: "list", card: 130 }, align: { account: "right", list: "right", grid: "right" }, menus: { account: { items: ["profile", "lab", "layout", "logout"] }, ...more.menus },
  hidden: LIBRARY.filter((i) => ![...bar, ...top, ...Object.values(more.menus || {}).flatMap((m) => m.items)].includes(i)), ...more.with,
  tree: { d: "col", c: [{ bar: top }, { d: "row", c: [{ p: "side" }, { d: "col", c: [{ p: "crumbs" }, { bar: ["prev", "page", "next", "zoom"] }, ...(bar.length ? [{ bar }] : []), { p: "pages" }] }] }] },
});
const useLayout = async (page, p) => {
  await page.evaluate((p) => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "lab", preset: p, pending: true })), p);
  await page.reload();
  await expect(page.getByTestId("layout-tree")).toBeVisible();
};
const inTree = (page, name) => page.locator(".documents-tree .treeitem-nodename", { hasText: name });

test("the library's toolbar from the lab: each button works, a selection's buttons come with a selection, the Trash has its own (#256)", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await login(page);
  await useLayout(page, libLayout(LIBRARY));
  const bar = libBar(page), btn = (name) => bar.getByRole("button", { name, exact: true });
  await expect(page.getByTestId("action-bar")).toHaveCount(0); // the app's own bars are not there
  await btn("New folder").click();
  await page.locator(".modal input").fill(n("tb"));
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await row(page, n("tb")).getByText(n("tb")).click();
  await expect(bar.getByRole("checkbox", { name: "Select all" })).toBeDisabled(); // an empty folder
  const chooser = page.waitForEvent("filechooser");
  await btn("Upload").click();
  await (await chooser).setFiles([n("a"), n("b")].map((x) => ({ name: `${x}.pdf`, mimeType: "application/pdf", buffer: pdfPages(1) })));
  await expect(row(page, n("a"))).toBeVisible();
  await expect(row(page, n("b"))).toBeVisible();
  await expect(btn("Rename")).toHaveCount(0);
  await row(page, n("a")).locator(".filelist-select").click();
  await expect(bar.getByRole("checkbox", { name: "1 selected" })).toBeVisible();
  const colour = (sel) => page.locator(sel).first().evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.mouse.move(0, 0);
  await expect.poll(async () => (await colour("#select-all")) === (await colour(".filelist-checkbox:checked, .filelist-checkbox input:checked"))).toBe(true); // the theme's accent, as the row's box
  await btn("Rename").click();
  await page.getByRole("textbox").last().fill(n("renamed"));
  await page.keyboard.press("Enter");
  await expect(row(page, n("renamed"))).toBeVisible();
  await bar.locator("#select-all").click();
  await expect(bar.getByRole("checkbox", { name: "2 selected" })).toBeChecked();
  await expect(btn("Rename")).toBeDisabled(); // one at a time
  await btn("Move to…").click();
  await expect(page.getByTestId("move-destinations")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await btn("Show as grid").click();
  await expect(page.locator(".filegrid-file-item")).toHaveCount(2);
  await btn("Show as list").click();
  await expect(btn("Show as list")).toHaveAttribute("aria-pressed", "true");
  await btn("Move to Trash").click();
  await expect(row(page, n("renamed"))).toHaveCount(0);
  // the Trash: Empty Trash, and with a selection Restore and Delete permanently
  await inTree(page, /^Trash$/).click();
  await expect(btn("Empty Trash")).toBeEnabled();
  await expect(btn("Upload")).toHaveCount(0);
  await expect(btn("New folder")).toHaveCount(0);
  await row(page, n("b")).locator(".filelist-select").click();
  await expect(btn("Restore")).toBeVisible();
  await expect(btn("Move to Trash")).toHaveCount(0);
  await btn("Delete permanently").click();
  await expect(row(page, n("b"))).toHaveCount(0);
});

test("library buttons and made buttons call the same functions, wherever the lab puts them, also with a document open (#256)", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await login(page);
  // Upload in the top menu, New folder in the account menu; a made button with functions
  const p = libLayout(["selectall", "rename", "move", "trash", "list", "grid", "dd1"], ["brand", "documents", "admin", "upload", "dd2", "account"],
    { menus: { dd1: { name: "Acts", items: ["fn:upload", "fn:rename", "fn:move", "fn:trash", "fn:grid", "fn:list"] }, dd2: { name: "Add", items: ["fn:newfolder"] } } });
  p.menus.account.items = ["newfolder", ...p.menus.account.items];
  p.hidden = [];
  await useLayout(page, p);
  const top = page.locator("nav").first(), acts = page.getByRole("menu", { name: "Acts" });
  const act = async (name) => { await page.getByRole("button", { name: "Acts" }).click(); return acts.getByRole("menuitem", { name }); };
  await top.getByRole("button", { name: "Add", exact: true }).click(); // a made button: New folder
  await page.locator(".modal input").fill(n("fn"));
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await row(page, n("fn")).getByText(n("fn")).click();
  await uploadPdf(page, n("doc"), pdfPages(1));
  await expect(await act("Rename the document")).toBeDisabled(); // there, grey: nothing is selected
  await page.keyboard.press("Escape");
  await (await act("Show as grid")).click();
  await expect(page.locator(".filegrid-file-item")).toHaveCount(1);
  await (await act("Show as list")).click();
  await row(page, n("doc")).locator(".filelist-select").click();
  await (await act("Rename the document")).click();
  await page.getByRole("textbox").last().fill(n("doc2"));
  await page.keyboard.press("Enter");
  await expect(row(page, n("doc2"))).toBeVisible();
  // the document open: Upload in the top menu puts a file in its folder; the library's own
  // toolbar shows with what else it holds, its list buttons grey
  await row(page, n("doc2")).getByText(n("doc2")).click();
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  const chooser = page.waitForEvent("filechooser");
  await top.getByRole("button", { name: "Upload" }).click();
  await (await chooser).setFiles([{ name: `${n("second")}.pdf`, mimeType: "application/pdf", buffer: pdfPages(1) }]);
  await expect(page.getByText(`Uploaded 1 item to ${n("fn")}`)).toBeVisible();
  await expect(page.getByRole("button", { name: "Show as grid" })).toBeDisabled();
  await expect(page.locator("#select-all")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Move to Trash" })).toHaveCount(0);
  await page.locator("#userMenu").click();
  await page.getByRole("menuitem", { name: "New folder" }).click(); // the original button, as a line of a menu
  await page.locator(".modal input").fill(n("inside"));
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByText(`Created the folder ${n("inside")}`)).toBeVisible();
  // the open document renamed in the Path, moved, and put in the Trash: its folder shows again
  await (await act("Rename the document")).click();
  await page.locator('[class*="crumbrename"]').fill(n("doc3"));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: n("doc3") })).toBeVisible();
  await (await act("Move to…")).click();
  await page.getByTestId("move-destinations").getByText(n("inside")).dblclick();
  await expect(page.getByTestId("move-destinations")).toHaveCount(0);
  await expect(page.getByTestId("layout-tree").getByRole("button", { name: n("inside") })).toBeVisible(); // in the Path
  await expect(slot(page, 1).locator("canvas")).toBeVisible(); // still open
  await (await act("Move to Trash")).click();
  await expect(page.getByTestId("folder-page")).toBeVisible();
  await expect(row(page, n("doc3"))).toHaveCount(0);
  await page.getByRole("button", { name: n("fn") }).click();
  await expect(row(page, n("second"))).toBeVisible();
  // another page: Upload in the top menu is there, grey
  await page.goto("/integrations");
  await expect(top.getByRole("button", { name: "Upload" })).toBeDisabled();
});

test("the library's toolbar taken out in the lab is gone in the app, floating it leaves room under the list, on a phone it shows icons (#256)", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await login(page);
  await useLayout(page, libLayout([]));
  await expect(page.getByTestId("layout-toolbar")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Upload" })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 800 });
  await useLayout(page, libLayout(LIBRARY));
  const up = libBar(page).getByRole("button", { name: "Upload" });
  await expect(up).toBeVisible();
  await expect(up.getByText("Upload")).toBeHidden();
  const b = await libBar(page).boundingBox();
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(up.getByText("Upload")).toBeVisible();
  // the app's own look is as before
  await page.locator("#userMenu").click();
  await page.getByRole("button", { name: "Default", exact: true }).click();
  await expect(page.getByTestId("action-bar")).toBeVisible();
  await expect(page.getByRole("button", { name: "Create Folder" })).toBeVisible();
});

// the review of #306
const ACTS = () => libLayout(LIBRARY, [...TOP.slice(0, 6), "dd2", "account"], { menus: { dd1: { name: "x", items: [] }, dd2: { name: "Acts", items: ["fn:rename", "fn:move", "fn:trash"] } } });
const acts = async (page, name) => { await page.getByRole("button", { name: "Acts", exact: true }).click(); await page.getByRole("menuitem", { name }).click(); };

test("a made menu's actions: the name box takes the typing, Esc in Move to… stays on the document, a slow Move to Trash does not pull the user back (#256)", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await login(page);
  await useLayout(page, ACTS());
  await inFolder(page, n("rv"));
  await uploadPdf(page, n("rv-doc"), pdfPages(2));
  await row(page, n("rv-doc")).locator(".filelist-select").click();
  await acts(page, "Rename the document");
  await expect(page.getByRole("textbox", { name: "New name" })).toBeFocused(); // not the menu's button
  await page.keyboard.type(n("typed"));
  await page.keyboard.press("Enter");
  await expect(row(page, n("typed"))).toBeVisible();
  await row(page, n("typed")).getByText(n("typed")).click();
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  // renamed once, cancelled: the box does not come back when the Path is drawn again
  await acts(page, "Rename the document");
  await expect(page.getByRole("textbox", { name: "New name" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("textbox", { name: "New name" })).toHaveCount(0);
  await page.evaluate(() => { const v = JSON.parse(localStorage.getItem("rmfakecloud.layout")), c = v.preset.tree.c[1].c[1].c; c.push(c.shift()); localStorage.setItem("rmfakecloud.layout", JSON.stringify(v)); window.dispatchEvent(new Event("rmfakecloud:layout")); });
  await expect.poll(async () => (await page.getByRole("button", { name: "Back to the folder" }).boundingBox()).y).toBeGreaterThan(400); // the Path, now below
  await expect(page.getByRole("textbox", { name: "New name" })).toHaveCount(0);
  const url = page.url();
  await acts(page, "Move to…");
  await expect(page.getByTestId("move-destinations")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("move-destinations")).toHaveCount(0);
  expect(page.url()).toBe(url);
  await expect(page.getByRole("textbox", { name: "Page" })).toHaveValue("1");
  let release; const gate = new Promise((r) => (release = r));
  await page.route("**/ui/api/documents", async (route) => { if (route.request().method() === "PUT") await gate; await route.continue(); });
  await acts(page, "Move to Trash");
  await page.locator("nav").first().getByRole("link", { name: "Documents", exact: true }).click();
  await expect(page).toHaveURL(/\/documents$/);
  release();
  await expect(page.getByText("Moved 1 item to Trash")).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page).toHaveURL(/\/documents$/);
});

test("the library's buttons only in a menu: in the Trash they restore and delete, and Empty Trash is in the top menu (#256)", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await login(page);
  await useLayout(page, libLayout([], ["brand", "documents", "dd1", "account"], { menus: { dd1: { name: "Acts", items: ["upload", "rename", "move", "trash"] } } }));
  await page.locator('input[type="file"]').setInputFiles([{ name: `${n("only")}.pdf`, mimeType: "application/pdf", buffer: pdfPages(1) }]);
  await row(page, n("only")).locator(".filelist-select").click();
  await expect(page.getByRole("button", { name: "Empty Trash" })).toHaveCount(0);
  await acts(page, "Move to Trash");
  await expect(row(page, n("only"))).toHaveCount(0);
  await page.goto("/documents/trash");
  await expect(page.locator("nav").first().getByRole("button", { name: "Empty Trash" })).toBeEnabled();
  await row(page, n("only")).locator(".filelist-select").click();
  await page.getByRole("button", { name: "Acts", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: "Delete permanently" })).toBeEnabled();
  await page.getByRole("menuitem", { name: "Restore" }).click();
  await expect(row(page, n("only"))).toHaveCount(0);
  await page.goto("/documents");
  await expect(row(page, n("only"))).toBeVisible();
});

test("a floating library toolbar that grows with a selection does not scroll the list back to the last document (#256)", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await login(page);
  const p = libLayout(LIBRARY);
  p.tree.c[1].c[1].c.find((b) => b.bar?.includes("trash")).o = "float";
  await useLayout(page, p);
  await inFolder(page, n("jump"));
  await uploadPdf(page, n("jump-doc"), pdfPages(1));
  await page.evaluate(async (parentId) => {
    for (let i = 0; i < 40; i++) await fetch("/ui/api/folders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: `f${String(i).padStart(2, "0")}`, parentId }) });
  }, page.url().split("/").pop());
  await page.reload();
  const list = page.getByTestId("list-scroll"), top = () => list.evaluate((e) => e.scrollTop);
  await row(page, n("jump-doc")).getByText(n("jump-doc")).click();
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await page.getByRole("button", { name: "Back to the folder" }).click();
  await expect(row(page, n("jump-doc"))).toBeInViewport();
  // and it is above the toolbar, not under it
  const doc = await row(page, n("jump-doc")).boundingBox(), bar = await libBar(page).boundingBox();
  expect(doc.y + doc.height).toBeLessThanOrEqual(bar.y + 1);
  const before = await list.evaluate((e) => e.style.paddingBottom);
  await list.evaluate((e) => { e.scrollTop = 0; });
  await row(page, "f01").locator(".filelist-select").click();
  await expect.poll(() => list.evaluate((e) => e.style.paddingBottom)).not.toBe(before); // the toolbar has grown
  expect(await top()).toBeLessThan(5);
});
