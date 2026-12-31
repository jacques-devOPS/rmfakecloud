// S1: layout. The Fold sizes (#76), an iPhone in WebKit, and two desktop widths: no
// sideways scroll, items on a phone, the drawer, the top bar menu, pinned bars, the
// sidebar's edge and fold button, the viewer's toolbar strip, pages that scroll (#78).
// Desktop projects run every size; the phone projects (touch) run at their own size.
const { test, expect } = require("@playwright/test");

const { login, row, treeItem, createFolder, upload, inFolder, n, perTest } = require("./helpers");

perTest();

// browser area of the maintainer's phone (Galaxy Z Fold 8), CSS px
const FOLD = [
  { width: 396, height: 532 }, // folded
  { width: 593, height: 312 }, // folded, landscape
  { width: 586, height: 685 }, // unfolded
  { width: 777, height: 494 }, // unfolded, landscape
];
const WIDE = [
  { width: 1300, height: 800 },
  { width: 1900, height: 1000 },
];

const isPhone = (info) => info.project.name.startsWith("phone_");
// the sizes a test runs at: every listed size, or the phone's own
const sizesFor = (info, list) => (isPhone(info) ? [null] : list);
async function resize(page, size) {
  if (size) await page.setViewportSize(size);
}

const sidebar = (page) => page.getByTestId("sidebar");
// what scrolls the items: the folder's list area in the wide layout
const listArea = (page) => page.getByTestId("list-scroll");
const foldersButton = (page) => page.getByRole("button", { name: "Folders", exact: true });
// the phones tap, the desktop projects click
const open = (page, info) => (isPhone(info) ? foldersButton(page).tap() : foldersButton(page).click());

// Every box that scrolls sideways, and the page itself. The viewer's toolbar is the one
// place allowed to (it scrolls inside its strip).
async function sidewaysScrollers(page) {
  return page.evaluate(() => {
    const out = [];
    const root = document.scrollingElement;
    if (root.scrollWidth > root.clientWidth) out.push(`page ${root.scrollWidth} > ${root.clientWidth}`);
    for (const el of document.querySelectorAll("body *")) {
      if (el.closest("[data-testid=viewer-toolbar]")) continue;
      const { overflowX } = getComputedStyle(el);
      if (!["auto", "scroll"].includes(overflowX)) continue;
      if (el.scrollWidth > el.clientWidth + 1) {
        out.push(`${el.tagName}.${el.className} ${el.scrollWidth} > ${el.clientWidth}`);
      }
    }
    return out;
  });
}

// fully inside the window
async function inWindow(page, locator) {
  const box = await locator.boundingBox();
  const { height, width } = page.viewportSize();
  return !!box && box.y >= -0.5 && box.y + box.height <= height + 0.5 && box.x >= -0.5 && box.x + box.width <= width + 0.5;
}

test("no page scrolls sideways", async ({ page }, info) => {
  test.setTimeout(120000);
  await login(page);
  const name = n("S1 a folder with a rather long name that does not fit on a phone");
  await inFolder(page, name);
  const doc = n("s1 a document with a very long name that never fits on one line of a phone");
  await upload(page, doc);
  const folderUrl = page.url();

  // each page, and what shows once its data has arrived
  const pages = {
    "/": page.getByRole("heading", { name: "Welcome to your own reMarkable Cloud!" }),
    "/documents": page.getByTestId("action-bar"),
    [folderUrl]: row(page, doc),
    "/connect": page.locator("h1").filter({ hasText: /\S/ }),
    "/integrations": page.getByRole("heading", { name: "Integrations" }),
    "/profile": page.getByRole("heading", { name: "Reset password" }),
    "/admin": page.locator('td[data-label="User id"]', { hasText: /^e2e$/ }),
    "/screenshare": page.locator(".alert"),
  };
  for (const size of sizesFor(info, [...FOLD, ...WIDE])) {
    await resize(page, size);
    for (const [path, ready] of Object.entries(pages)) {
      await page.goto(path);
      await expect(ready.first()).toBeVisible();
      expect(await sidewaysScrollers(page), `${path} at ${JSON.stringify(size || page.viewportSize())}`).toEqual([]);
    }
  }
});

// pages whose content is short at these sizes: a page area that scrolls here means a
// few pixels too many somewhere. Screen Share while streaming: screenshare.spec.js
test("wide: a page that fits the window does not scroll", async ({ page }, info) => {
  test.skip(isPhone(info), "wide layout only");
  await login(page);
  for (const size of WIDE) {
    await resize(page, size);
    for (const [path, ready] of [
      ["/", page.getByRole("heading", { name: "Welcome to your own reMarkable Cloud!" })],
      ["/documents", page.getByTestId("action-bar")],
      ["/connect", page.locator("h1").filter({ hasText: /\S/ })],
      ["/integrations", page.getByRole("heading", { name: "Integrations" })],
      ["/profile", page.getByRole("heading", { name: "Reset password" })],
      // not /screenshare (only its waiting message without a tablet: screenshare.spec.js)
      // not /admin: the test server's user list (one user per browser and spec) is taller
    ]) {
      await page.goto(path);
      await expect(ready.first()).toBeVisible();
      const area = page.getByTestId("page");
      expect(await area.evaluate((el) => el.scrollHeight <= el.clientHeight), `${path} at ${size.width}x${size.height}`).toBe(true);
    }
  }
});

test("a phone shows at least 8 items where the height allows, the selection bar pinned", async ({ page }, info) => {
  test.setTimeout(120000);
  await login(page);
  await inFolder(page, n("S1 Items"));
  const names = Array.from({ length: 12 }, (_, i) => n(`s1-item-${String(i).padStart(2, "0")}`));
  await upload(page, ...names);

  for (const size of sizesFor(info, FOLD)) {
    await resize(page, size);
    // the first item just below the pinned head (action bar and column headers)
    const first = row(page, names[0]);
    await first.evaluate((el) => {
      el.style.scrollMarginTop = `${document.querySelector(".filelist-head").offsetHeight}px`;
      el.scrollIntoView({ block: "start" });
    });
    const head = await page.locator(".filelist-head").boundingBox();
    let shown = 0;
    for (const name of names) {
      const box = await row(page, name).boundingBox();
      if (box.y >= head.y + head.height - 0.5 && (await inWindow(page, row(page, name)))) shown++;
    }
    const { height } = page.viewportSize();
    expect(shown, `items at ${JSON.stringify(page.viewportSize())}`).toBeGreaterThanOrEqual(height >= 520 ? 8 : 3);
    // the selection bar and the column headers stay in view (pinned), also at the end
    await row(page, names[11]).scrollIntoViewIfNeeded();
    expect(await inWindow(page, row(page, names[11]))).toBe(true);
    expect(await inWindow(page, page.getByTestId("action-bar"))).toBe(true);
    expect(await inWindow(page, page.locator(".filelist-header"))).toBe(true);
    // the name on one line: a row is no taller than two short lines
    const box = await first.boundingBox();
    expect(box.height).toBeLessThan(60);
  }
});

test("phone: the folders are a drawer, closed after a pick, opening at the top", async ({ page }, info) => {
  test.setTimeout(120000);
  await login(page);
  // enough folders in My Files for the drawer's list to scroll at the smallest height
  for (let i = 0; i < 9; i++) await createFolder(page, n(`S1 Drawer ${i}`));

  for (const size of sizesFor(info, FOLD)) {
    await resize(page, size);
    await page.goto("/documents");
    await expect(page.getByTestId("action-bar")).toBeVisible();
    await expect(sidebar(page)).toBeHidden(); // closed by default

    await open(page, info);
    await expect(sidebar(page)).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Folders" })).toBeVisible();
    const myFiles = sidebar(page).locator(".treeitem-nodename", { hasText: /^My Files$/ });
    await expect.poll(() => inWindow(page, myFiles)).toBe(true);

    // scrolled down, closed with Esc, opened again: at the top, My Files fully visible (#79)
    await sidebar(page).locator(".documents-tree").evaluate((el) => el.parentElement.scrollTo(0, 10000));
    await page.keyboard.press("Escape");
    await expect(sidebar(page)).toBeHidden();
    await expect(foldersButton(page)).toBeFocused(); // the focus is back on the button
    await open(page, info);
    await expect.poll(() => inWindow(page, myFiles)).toBe(true);
    const tree = await sidebar(page).locator(".documents-tree").evaluate((el) => el.parentElement.scrollTop);
    expect(tree).toBe(0);

    // a pick opens the folder and closes the drawer
    const pick = n("S1 Drawer 3");
    await sidebar(page).locator(".treeitem-nodename", { hasText: pick }).click();
    await expect(sidebar(page)).toBeHidden();
    await expect(page.getByRole("button", { name: pick })).toBeVisible();

    // the close button and a tap beside the drawer close it too
    await open(page, info);
    await page.getByRole("button", { name: "Close folders" }).click();
    await expect(sidebar(page)).toBeHidden();
    await open(page, info);
    const { width, height } = page.viewportSize();
    await page.mouse.click(width - 5, height / 2);
    await expect(sidebar(page)).toBeHidden();
  }
});

test("phone: the top bar is a menu button", async ({ page }, info) => {
  await login(page);
  for (const size of sizesFor(info, FOLD)) {
    await resize(page, size);
    await page.goto("/documents");
    const integrations = page.getByRole("link", { name: "Integrations" });
    await expect(integrations).toBeHidden();
    await page.getByRole("button", { name: "Menu" }).click();
    await expect(integrations).toBeVisible();
    await integrations.click();
    await expect(page).toHaveURL(/\/integrations$/);
    await expect(integrations).toBeHidden(); // a pick closes the menu
  }
});

test("phone: tables of records are cards", async ({ page }, info) => {
  await login(page);
  for (const size of sizesFor(info, FOLD)) {
    await resize(page, size);
    await page.goto("/admin");
    const user = page.locator("tbody tr").filter({ has: page.locator('td[data-label="User id"]', { hasText: /^e2e$/ }) });
    await expect(user).toBeVisible();
    // one card per row: the cells are stacked, each on its own line, labelled
    const cells = user.locator("td:visible");
    const boxes = [];
    for (let i = 0; i < (await cells.count()); i++) boxes.push(await cells.nth(i).boundingBox());
    for (let i = 1; i < boxes.length; i++) expect(boxes[i].y).toBeGreaterThanOrEqual(boxes[i - 1].y + boxes[i - 1].height - 1);
    const label = await user.locator('td[data-label="Email"]').evaluate((el) => getComputedStyle(el, "::before").content);
    expect(label).toBe('"Email"');
    // the column names are not shown; the New button is, above the cards
    await expect(page.getByRole("columnheader", { name: "Email" })).toBeHidden();
    await expect(page.getByRole("button", { name: "New User" })).toBeVisible();
  }
});

test("phone: a page taller than the window scrolls", async ({ page }, info) => {
  await login(page);
  for (const size of sizesFor(info, FOLD)) {
    await resize(page, size);
    await page.goto("/");
    const area = page.getByTestId("page");
    await expect(page.getByRole("heading", { name: "Tips" })).toBeVisible();
    const tall = await area.evaluate((el) => el.scrollHeight > el.clientHeight);
    if (page.viewportSize().height < 600) expect(tall).toBe(true); // the home page is taller
    if (!tall) continue;
    await area.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    expect(await area.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect.poll(() => inWindow(page, page.getByRole("link", { name: "README" }))).toBe(true);
  }
});

test("viewer: a full toolbar scrolls in its strip, the page does not move", async ({ page }, info) => {
  await login(page);
  await inFolder(page, n("S1 Viewer"));
  await upload(page, n("s1-viewer"));
  await row(page, n("s1-viewer")).getByText(n("s1-viewer")).click();
  const toolbar = page.getByTestId("viewer-toolbar");
  const strip = page.getByTestId("viewer-strip"); // the part that scrolls (V1)
  const pageBox = page.getByTestId("viewer-page");
  await expect(pageBox.locator("canvas")).toBeVisible();

  for (const size of sizesFor(info, [FOLD[0], FOLD[1], WIDE[0]])) {
    await resize(page, size);
    await expect(pageBox.locator("canvas")).toBeVisible();
    const before = { bar: await toolbar.boundingBox(), page: await pageBox.boundingBox() };

    // more controls than fit: fill the strip far past the window's width
    await strip.evaluate((el) => {
      for (let i = 0; i < 30; i++) {
        const b = document.createElement("button");
        b.className = "btn btn-sm btn-outline-secondary";
        b.dataset.extra = "";
        b.textContent = `Extra ${i}`;
        el.prepend(b);
      }
    });
    expect(await strip.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    expect(await toolbar.boundingBox()).toEqual(before.bar);
    expect(await pageBox.boundingBox()).toEqual(before.page);
    expect(await sidewaysScrollers(page)).toEqual([]);
    // the canvas fits its box
    const canvas = await pageBox.locator("canvas").boundingBox();
    expect(canvas.width).toBeLessThanOrEqual(before.page.width + 1);
    expect(canvas.height).toBeLessThanOrEqual(before.page.height + 1);

    // the menus stay outside the strip: the download menu opens under its button, inside
    // the window
    const toggle = page.getByRole("button", { name: "Download", exact: true });
    await toggle.click();
    const item = page.getByRole("button", { name: "Download .rmdoc" });
    await expect(item).toBeVisible();
    const menu = await page.locator(".dropdown-menu.show").boundingBox();
    const t = await toggle.boundingBox();
    expect(menu.y).toBeGreaterThanOrEqual(t.y + t.height - 1);
    expect(await inWindow(page, page.locator(".dropdown-menu.show"))).toBe(true);
    await toggle.click(); // closes the menu
    await expect(item).toBeHidden();
    await strip.evaluate((el) => el.querySelectorAll("[data-extra]").forEach((b) => b.remove()));
  }
});

test("wide: bars pinned, sidebar resized and folded, no side margins", async ({ page }, info) => {
  test.skip(isPhone(info), "wide layout only");
  test.setTimeout(120000);
  await login(page);
  const folder = n("S1 Wide");
  await inFolder(page, folder);
  await upload(page, ...Array.from({ length: 30 }, (_, i) => n(`s1-wide-${String(i).padStart(2, "0")}`)));

  for (const size of WIDE) {
    await resize(page, size);
    // pinned: breadcrumb, action bar and column headers stay while the list scrolls
    const bars = [page.getByRole("button", { name: folder }), page.getByTestId("action-bar"), page.locator(".filelist-header")];
    const tops = [];
    for (const b of bars) tops.push((await b.boundingBox()).y);
    await listArea(page).evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expect.poll(() => listArea(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    for (let i = 0; i < bars.length; i++) {
      expect((await bars[i].boundingBox()).y).toBeCloseTo(tops[i], 0);
    }
    // the user menu opens over the pinned bars
    await page.locator("#userMenu").click();
    const profile = page.getByRole("link", { name: "Profile" });
    await expect(profile).toBeVisible();
    const p = await profile.boundingBox();
    const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("a")?.textContent, [p.x + p.width / 2, p.y + p.height / 2]);
    expect(top).toBe("Profile");
    await page.locator("#userMenu").click();
    await listArea(page).evaluate((el) => el.scrollTo(0, 0));

    // the edge: dragged 120 px to the left (the fitted width may be near the most), the
    // sidebar is 120 px narrower, kept after a reload
    const edge = page.getByRole("separator", { name: "Resize folders" });
    const width = (await sidebar(page).boundingBox()).width;
    const e = await edge.boundingBox();
    await page.mouse.move(e.x + e.width / 2, e.y + 50);
    await page.mouse.down();
    await page.mouse.move(e.x + e.width / 2 - 60, e.y + 50);
    await page.mouse.move(e.x + e.width / 2 - 120, e.y + 50);
    await page.mouse.up();
    expect((await sidebar(page).boundingBox()).width).toBeCloseTo(width - 120, -1);
    await page.reload();
    await expect(page.getByTestId("action-bar")).toBeVisible();
    expect((await sidebar(page).boundingBox()).width).toBeCloseTo(width - 120, -1);
    // the keyboard moves it too
    await edge.focus();
    await page.keyboard.press("ArrowLeft");
    expect((await sidebar(page).boundingBox()).width).toBeCloseTo(width - 136, -1);

    // folded: the list takes the whole width, with small margins only
    await foldersButton(page).click();
    await expect(sidebar(page)).toBeHidden();
    const list = await page.locator(".filelist-header").boundingBox();
    expect(list.x).toBeLessThan(20);
    expect(size.width - (list.x + list.width)).toBeLessThan(40); // margin and scroll bar
    await page.reload();
    await expect(sidebar(page)).toBeHidden(); // kept
    // every folder is still reached without the sidebar: the breadcrumb
    await page.getByRole("button", { name: "My Files" }).click();
    await expect(row(page, folder)).toBeVisible();
    await foldersButton(page).click();
    await expect(sidebar(page)).toBeVisible();
    await expect(treeItem(page, "My Files")).toBeVisible();
    await row(page, folder).getByText(folder).click();
  }
});

test("wide: the document just viewed is never hidden under the pinned bars", async ({ page }, info) => {
  test.skip(isPhone(info), "wide layout only");
  await page.setViewportSize(WIDE[0]);
  await login(page);
  await inFolder(page, n("S1 Mark"));
  const names = Array.from({ length: 30 }, (_, i) => n(`s1-mark-${String(i).padStart(2, "0")}`));
  await upload(page, ...names);

  await row(page, names[12]).getByText(names[12]).click();
  await page.keyboard.press("Escape");
  const mark = page.locator("[data-last-viewed]");
  await expect(mark).toContainText(names[12]);

  // scrolled past the mark, then list -> grid -> list: the mark shows below the bars
  for (const view of ["grid", "list"]) {
    await listArea(page).evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await page.locator(`label[for="${view}"]`).click();
    const head = await page.locator(".filelist-head").boundingBox();
    const m = await mark.boundingBox();
    expect(m.y).toBeGreaterThanOrEqual(head.y + head.height - 1);
    expect(await inWindow(page, mark)).toBe(true);
  }
});

test("wide: the sidebar fits the longest folder name, once per page open", async ({ page }, info) => {
  test.skip(isPhone(info), "wide layout only");
  // the widest window: names left by other tests of this user stay below the 60 % limit
  await page.setViewportSize(WIDE[1]);
  await login(page);
  const parent = n("S1 Fit");
  const long = n("S1 Fit a folder name that is longer than most");
  await inFolder(page, parent);
  await createFolder(page, long);
  await page.reload(); // the width is worked out when the page opens
  const edge = page.getByRole("separator", { name: "Resize folders" });
  await expect(edge).toHaveAttribute("aria-valuenow", /^\d+$/); // fitted

  // the long folder (shown: its folder is open) is whole, not cut with "…"
  const name = sidebar(page).locator(".treeitem-nodename", { hasText: long });
  await expect(name).toBeVisible();
  expect(await name.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const fit = (await sidebar(page).boundingBox()).width;
  expect(fit).toBeLessThan(WIDE[1].width * 0.6);
  const width = async () => (await sidebar(page).boundingBox()).width;

  // browsing does not change it: closing and opening folders, opening another folder, a
  // library reload with a longer folder name created while the page is open
  await treeItem(page, parent).click(); // closes it
  await expect(name).toBeHidden();
  expect(await width()).toBe(fit);
  await treeItem(page, "My Files").click();
  expect(await width()).toBe(fit);
  await row(page, parent).getByText(parent).click();
  await createFolder(page, n("S1 Fit an even longer folder name, created while the page is open"));
  expect(await width()).toBe(fit);

  // a click on the edge changes nothing; a drag does; a double-click fits again
  await edge.click();
  expect(await width()).toBe(fit);
  const e = await edge.boundingBox();
  await page.mouse.move(e.x + e.width / 2, e.y + 50);
  await page.mouse.down();
  await page.mouse.move(e.x + e.width / 2 - 80, e.y + 50);
  await page.mouse.up();
  expect(await width()).toBeCloseTo(fit - 80, -1);
  await edge.dblclick(); // fits the names as they are now: the longer folder counts
  const refit = await width();
  expect(refit).toBeGreaterThanOrEqual(fit); // equal when an earlier run left a longer name
  await page.reload(); // the dragged width is forgotten: fitted the same way
  await expect(edge).toHaveAttribute("aria-valuenow", /^\d+$/);
  expect(await width()).toBeCloseTo(refit, 0);
});
