// LAB step 5b: with the lab's layout in use, the viewer's toolbars follow it: its toolbars
// and their buttons in order and groups, floating toolbars over the pages, the Menus
// choices; without it, the toolbar of today. Steps 5c and 5d: the parts and the library.
const { test, expect } = require("@playwright/test");

const { login, row, inFolder, uploadPdf, uploadRmdoc, pdfPages, n, perTest, slot, showGrid, view } = require("./helpers");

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

async function openWith(page, preset) {
  await login(page);
  if (preset) {
    await page.evaluate((p) => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "lab", preset: p, pending: true })), preset);
    await page.reload();
  }
  await inFolder(page, n("5b"));
  const name = n("5b-doc");
  await uploadPdf(page, name, pdfPages(6));
  await row(page, name).getByText(name).click();
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
}

test("without the lab's layout: the toolbar of today", async ({ page }) => {
  await openWith(page, null);
  await expect(page.getByTestId("viewer-toolbar")).toHaveCount(1);
  await expect(page.getByTestId("layout-toolbar")).toHaveCount(0);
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
  // in the View menu (not drawn yet: Properties comes with #155), Rotate its own button
  await tb.getByRole("button", { name: "Fit" }).click();
  await expect(page.getByRole("menu", { name: "Fit" })).toContainText("Whole page");
  await page.keyboard.press("Escape");
  await fl.getByRole("button", { name: "Layout" }).click();
  await expect(page.getByRole("menu", { name: "Layout" })).toContainText("Two pages");
  await page.getByRole("menuitemradio", { name: "Two pages" }).click();
  await expect(slot(page, 2).locator("canvas")).toBeVisible();
  // Thumbnails toggle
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
  // Thumbnails right of the pages
  await page.getByTestId("layout-toolbar").getByRole("button", { name: "Thumbnails" }).click();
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
  // the column holding only Properties (not drawn) takes no room: the column of the pages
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
  expect(Math.abs((await page.getByTestId("viewer-thumbnails").boundingBox()).width - 110)).toBeLessThan(12); // 92 + 18 of padding
  // ArrowLeft brings the line back
  await line.focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowLeft");
  await expect.poll(async () => (await page.locator("#folders").boundingBox()).width).toBeLessThan(w0 + 20);
  // dragged far: Thumbnails kept at their lowest width (60 px and padding), not crushed
  const tl = await page.getByRole("separator", { name: "Resize blocks and Thumbnails" }).boundingBox();
  await page.mouse.move(tl.x + tl.width / 2, tl.y + 200);
  await page.mouse.down();
  await page.mouse.move(page.viewportSize().width - 4, tl.y + 200, { steps: 8 }); // to the window's edge, not past it (Firefox)
  await page.mouse.up();
  await expect.poll(async () => (await page.getByTestId("viewer-thumbnails").boundingBox()).width).toBeGreaterThan(72);
  expect((await page.getByTestId("viewer-thumbnails").boundingBox()).width).toBeLessThan(120);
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

// LAB step 5d: the library from the layout
test("with the lab's layout: the library's action bar at the bottom, the folder tree left, Grid kept with the layout's card width", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 800 });
  await login(page);
  await page.evaluate((p) => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "lab", preset: p, pending: true })),
    { ...PARTS, lib: { view: "list", bar: "bottom", card: 200, sel: "bar" } });
  await page.reload();
  await inFolder(page, n("5d"));
  await uploadPdf(page, n("5d-doc"), pdfPages(1));
  await expect(page.getByTestId("layout-tree")).toHaveCount(1);
  await expect(page.getByTestId("layout-toolbar")).toHaveCount(0); // the viewer's toolbars: not here
  // the action bar below the items, with the selection actions; the folder tree left of them
  const bar = page.getByTestId("library-bar");
  const list = await page.getByTestId("list-scroll").boundingBox();
  expect((await bar.boundingBox()).y).toBeGreaterThanOrEqual(list.y + list.height - 1);
  await expect(bar.getByTestId("action-bar")).toHaveCount(1);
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

// LAB step 5f C: thumbnails
// the accent colour as the browser gives it (for the outline)
const accent = (page) => page.evaluate(() => {
  const probe = document.body.appendChild(document.createElement("i"));
  probe.style.color = "var(--app-accent)";
  const c = getComputedStyle(probe).color;
  probe.remove();
  return c;
});
const boxOf = async (loc) => { const b = await loc.boundingBox(); return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }; };
// every thumbnail: its box `w` px wide and A4; its page as large as goes inside, centred
async function boxesAreA4(page, w, count) {
  const boxes = page.getByTestId("thumb-box");
  await expect(boxes).toHaveCount(count);
  for (let i = 0; i < count; i++) {
    await boxes.nth(i).scrollIntoViewIfNeeded();
    const b = await boxOf(boxes.nth(i)), p = await boxOf(boxes.nth(i).locator("[data-page]"));
    expect([Math.round(b.w), Math.round(b.h)]).toEqual([w, Math.round((w * 297) / 210)]);
    expect(p.w).toBeLessThanOrEqual(b.w + 0.5);
    expect(p.h).toBeLessThanOrEqual(b.h + 0.5);
    expect(Math.min(b.w - p.w, b.h - p.h)).toBeLessThan(1.5); // it touches the box on one side (a page's px are rounded down)
    expect(Math.abs(p.cx - b.cx)).toBeLessThanOrEqual(1);
    expect(Math.abs(p.cy - b.cy)).toBeLessThanOrEqual(1);
  }
  return boxes;
}
// nothing spills: no thumbnail is wider than the room, sideways, in the Thumbnails area
const spill = (page) => page.getByTestId("viewer-thumbnails").evaluate((el) => el.scrollWidth - el.clientWidth);
// the lab's layout with Thumbnails `w` px wide, in `tree`; then a document open with Thumbnails shown
async function openThumbs(page, tree, w, name, upload) {
  await page.setViewportSize({ width: 1300, height: 800 });
  await login(page);
  if (tree) await page.evaluate((p) => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "lab", preset: p, pending: true })), { ...PARTS, tree, size: { side: 220, thumbs: w, props: 240 } });
  // without the lab's layout: "default" chosen and sent to the account, which may hold an earlier test's layout (LAB step 5g)
  else await page.evaluate((p) => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "default", preset: p, pending: true })), PARTS);
  await page.reload();
  await inFolder(page, n(`${name}-f`));
  await upload(n(name));
  await row(page, n(name)).getByText(n(name)).click();
  // Thumbnails on: its own button in the lab's layout, a choice of the View menu without it
  if (tree) await page.getByTestId("layout-toolbar").getByRole("button", { name: "Thumbnails" }).click();
  else await view(page, "Thumbnails");
  await expect(page.getByTestId("viewer-thumbnails")).toBeVisible();
}
// PARTS with its Thumbnails over the pages
const over = (o) => JSON.parse(JSON.stringify(PARTS.tree).replace('{"p":"thumbs"}', JSON.stringify({ p: "thumbs", o })));

test("thumbnails: every box an A4 page of the layout's width, each page fitted and centred inside, as the document has it; the outline on the current box only; nothing spills; side by side when wide (#220, #221, #233, #244 review)", async ({ page }) => {
  // page 2 wide, page 3 tall and narrow, page 4 turned by the document itself (/Rotate 90)
  await openThumbs(page, PARTS.tree, 100, "5fc-doc", (name) => uploadPdf(page, name, pdfPages(4, (i) => (i === 2 ? 600 : i === 3 ? 200 : 300), (i) => (i === 3 ? 600 : 400), (i) => (i === 4 ? 90 : 0))));
  const boxes = await boxesAreA4(page, 100, 4);
  expect(await spill(page)).toBe(0);
  // page 4, 300 by 400 turned a quarter by the document: shown lying, as the document has it
  const four = await boxOf(boxes.nth(3).locator("[data-page]"));
  expect(four.w).toBeGreaterThan(four.h);
  // the outline: the accent colour, on the current page's box and on no other
  const shadows = await boxes.evaluateAll((els) => els.map((el) => getComputedStyle(el).boxShadow));
  expect(shadows[0]).toContain(await accent(page));
  expect(shadows.slice(1)).toEqual(["none", "none", "none"]);
  await expect(page.locator('[aria-current="page"]').getByTestId("thumb-box")).toHaveCount(1);
  // the viewer turned (waited for: the shown page lies down); the thumbnails are not
  const before = await boxOf(boxes.nth(1).locator("[data-page]"));
  const shown = slot(page, 1);
  const upright = await boxOf(shown);
  expect(upright.h).toBeGreaterThan(upright.w);
  await page.getByTestId("layout-toolbar").getByRole("button", { name: "Rotate" }).click();
  await expect.poll(async () => { const b = await boxOf(shown); return b.w > b.h; }).toBe(true);
  const after = await boxOf(boxes.nth(1).locator("[data-page]"));
  expect([Math.round(after.w), Math.round(after.h)]).toEqual([Math.round(before.w), Math.round(before.h)]);
  // wide: side by side, still the same boxes, nothing spills
  const line = page.getByRole("separator", { name: "Resize Pages and Thumbnails" });
  await line.focus();
  for (let i = 0; i < 12; i++) await page.keyboard.press("ArrowLeft");
  await expect.poll(async () => Math.round((await boxes.nth(1).boundingBox()).y) === Math.round((await boxes.nth(0).boundingBox()).y)).toBe(true);
  await boxesAreA4(page, 100, 4);
  expect(await spill(page)).toBe(0);
});

test("thumbnails of a long document: the column scrolls, no thumbnail is cut or spills, the current one stays in view (#244 review 3, 5)", async ({ page }) => {
  await openThumbs(page, PARTS.tree, 140, "5fc-long", (name) => uploadPdf(page, name, pdfPages(30)));
  await boxesAreA4(page, 140, 30);
  expect(await spill(page)).toBe(0);
  const area = await boxOf(page.getByTestId("viewer-thumbnails"));
  const cell = await boxOf(page.getByRole("button", { name: "Page 1", exact: true }));
  expect(cell.x).toBeGreaterThanOrEqual(area.x - 0.5);
  expect(cell.x + cell.w).toBeLessThanOrEqual(area.x + area.w + 0.5);
});

for (const o of ["card", "cover", "float"]) {
  test(`thumbnails over the pages, ${o}: the same boxes, none over another, nothing spills, the first one reachable (#244 review 1, 2)`, async ({ page }) => {
    await openThumbs(page, over(o), 140, `5fc-${o}`, (name) => uploadPdf(page, name, pdfPages(30, (i) => (i === 2 ? 600 : 300))));
    const boxes = await boxesAreA4(page, 140, 30);
    const area = page.getByTestId("viewer-thumbnails");
    await area.evaluate((el) => el.scrollTo(0, 0));
    const a = await boxOf(boxes.nth(0)), b = await boxOf(boxes.nth(1)), room = await boxOf(area);
    // the first thumbnail is in the area, whole
    expect(a.x).toBeGreaterThanOrEqual(room.x);
    expect(a.y).toBeGreaterThanOrEqual(room.y);
    // two neighbours never share any room
    const apart = b.x >= a.x + a.w || b.y >= a.y + a.h;
    expect(apart).toBe(true);
    if (o === "float") expect(Math.round(a.y)).toBe(Math.round(b.y)); // a strip: one row, scrolled sideways
    else expect(await spill(page)).toBe(0);
  });
}

test("thumbnails without the lab's layout, and of a notebook: the same A4 boxes, nothing spills (#244 review 6)", async ({ page }) => {
  await openThumbs(page, null, 96, "5fc-plain", (name) => uploadPdf(page, name, pdfPages(30, (i) => (i === 2 ? 600 : 300))));
  await boxesAreA4(page, 96, 30);
  expect(await spill(page)).toBe(0);
  await page.goBack();
  // a notebook: two pages of different sizes, each its own display copy
  await uploadRmdoc(page, n("5fc-nb"), ["ballpoint_all_colours.rm", "a2252521-4421-41ba-b3cb-e69a8d6f76d9.rm"]);
  await row(page, n("5fc-nb")).getByText(n("5fc-nb")).click();
  await expect(slot(page, 1)).toBeVisible();
  if (!(await page.getByTestId("viewer-thumbnails").count())) await view(page, "Thumbnails");
  await expect(page.getByTestId("viewer-thumbnails")).toBeVisible();
  await boxesAreA4(page, 96, 2);
  expect(await spill(page)).toBe(0);
});
