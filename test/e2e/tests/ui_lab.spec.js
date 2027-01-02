// #165: the UI lab is served by the server, opened from the account menu, loads nothing
// from outside, saves and loads presets, refuses unsafe values, and changes the app only
// through "Use in the app" (step 3). No test may leave a script error on the page.
const { test, expect } = require("@playwright/test");

const { login, perTest, upload, uploadPdf, pdfPages } = require("./helpers");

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

// a block's arrows show when the pointer is over that block
async function arrow(page, title) {
  await page.locator(`#zones .tgt:has(.zn[title="${title}"])`).hover({ position: { x: 4, y: 4 } });
  return page.locator(`#zones .zn[title="${title}"]`);
}

// drags an item (a button or menu item) by itself with the pointer, in small steps, to a
// place given by a function that runs once the drag has started (groups drawn while dragging)
async function dragItem(page, from, to) {
  await from.scrollIntoViewIfNeeded(); // the lab's left panel scrolls on its own; fonts change its height
  const a = await from.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 8, a.y + a.height / 2, { steps: 2 });
  const [x, y] = await to();
  await page.mouse.move(x, y, { steps: 8 });
  await page.mouse.up();
}
// points: just inside the start or the end of an element, or its middle
const at = (page, sel, where = "mid") => async () => {
  await page.locator(sel).scrollIntoViewIfNeeded();
  const b = await page.locator(sel).boundingBox();
  return [where === "start" ? b.x + 3 : where === "end" ? b.x + b.width - 3 : b.x + b.width / 2, b.y + b.height / 2];
};

// a new block or menu, named in the box that opens at once
async function make(page, button, name) {
  await page.locator(button).click();
  await page.locator("#app .rename").fill(name);
  await page.locator("#app .rename").press("Enter");
}

// a new block, with a name of its own (#328)
async function makeBlock(page, name) {
  await page.locator("#newblock").click();
  await page.getByRole("button", { name: "Rename Empty block", exact: true }).click();
  await page.locator("#app .rename").fill(name);
  await page.locator("#app .rename").press("Enter");
}
const block = (name) => `#app [data-leaf][data-name="${name}"]`;
// the block of the list, by name; what a block over the pages does (list "Over the pages")
const blockRow = (page, name) => page.locator("#blocks [data-row]").filter({ has: page.getByText(name, { exact: true }).and(page.locator("span")) });
const overRow = (page, name) => page.locator("#floats .row").filter({ hasText: name }).locator("select");
// a docked block goes over the pages: its handle, then the choice under the arrows of the Page viewer
async function putOver(page, name, way) {
  await page.locator(`${block(name)} > .hd`).click();
  await (await arrow(page, way)).click();
}

async function theme(page) {
  const d = page.locator("details", { has: page.locator("#presets") });
  if (!(await d.evaluate((el) => el.open))) await d.locator("summary").click();
}

test("the account menu opens the lab in a new tab; the lab loads nothing from outside", async ({ page, context, baseURL }) => {
  await login(page);
  const outside = [];
  context.on("request", (r) => { if (!r.url().startsWith(new URL(baseURL).origin) && !r.url().startsWith("blob:") && !r.url().startsWith("data:")) outside.push(r.url()); });
  await page.locator("#userMenu").click();
  const [lab] = await Promise.all([context.waitForEvent("page"), page.getByText("Appearance lab", { exact: true }).click()]);
  await lab.waitForLoadState("load");
  await expect(lab).toHaveURL(/\/ui-lab\.html$/);
  await expect(lab.getByRole("heading", { name: "rmfakecloud UI lab" })).toBeVisible();
  await expect(lab.locator("#app .bar.topmenu").first()).toBeVisible();
  // the lab says which step and which build it is: the app's own version (#186)
  const version = (await page.getByTestId("version").textContent()).trim();
  await expect(lab.locator("#labver")).toHaveText(`Step 3 (top menu) · build ${version}`);
  await expect(lab.locator("#app .ver")).toHaveText(version); // the mock's top menu too, no fake number
  expect(outside).toEqual([]);
  const headers = (await lab.request.get("/ui-lab.html")).headers();
  const csp = headers["content-security-policy"];
  expect(headers["cache-control"]).toBe("no-store"); // never an old lab build (LAB step 5g)
  expect(csp).toContain("connect-src 'none'");
});

test("a preset saves to a file and loads back; a wrong file is refused", async ({ page }, info) => {
  await page.goto("/ui-lab.html");
  await theme(page);
  await page.locator("#presets").getByRole("button", { name: "E-ink" }).click();
  await page.locator("summary", { hasText: "Toolbar buttons" }).click();
  await page.locator('#items select[data-b="rotate"]').selectOption("center");
  await page.locator("#pname").fill("eink-test");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save preset" }).click()]);
  expect(dl.suggestedFilename()).toBe("eink-test.json");
  const file = info.outputPath("preset.json");
  await dl.saveAs(file);
  const saved = JSON.parse(require("fs").readFileSync(file, "utf8"));
  expect(saved.format).toBe("rmfakecloud-ui-lab/4"); // one layout per kind of screen, one theme (LAB step 5e)
  expect(saved.theme.b1).toBe("#ecebe6");
  expect(saved.views.desktop.align.rotate).toBe("center");

  await page.getByRole("button", { name: "Reset all" }).click();
  await expect(page.locator("#t-b1")).toHaveValue("#212529");
  await page.locator("#presetfile").setInputFiles(file);
  await expect(page.locator("#t-b1")).toHaveValue("#ecebe6");
  await expect(page.locator("#pmsg")).toHaveText("Loaded preset.json");
  await expect(page.locator('#app .bz-center [data-id="rotate"]')).toHaveCount(1);

  await page.locator("#presetfile").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from('{"theme":{}}') });
  await expect(page.locator("#pmsg")).toContainText("Not a preset");
  await expect(page.locator("#t-b1")).toHaveValue("#ecebe6");
});

test("a preset with unsafe values is cleaned: nothing runs, defaults stay", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await theme(page);
  const ran = [];
  page.on("dialog", (d) => { ran.push(d.message()); d.dismiss(); });
  const evil = '"><img src=x onerror=alert(1)>';
  const preset = {
    format: "rmfakecloud-ui-lab/2",
    tree: { d: "col", c: [{ p: "pages" }, { p: evil }, { bar: ["next", evil, "next"] }, { d: evil, c: [{ p: "side" }] }] },
    size: { side: evil, props: 300 },
    groups: { fit: evil },
    lib: { view: evil, card: "1px;background:url(http://x)" },
    theme: { b1: "url(http://x)", f1: "#112233", font: evil, rad: 999, h: 40, extra: evil },
  };
  await page.locator("#presetfile").setInputFiles({ name: "evil.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(preset)) });
  await expect(page.locator("#pmsg")).toContainText("Loaded evil.json. One layout: it is now the Desktop view"); // an older preset (LAB step 5e)
  await expect(page.locator("#t-b1")).toHaveValue("#212529"); // refused, default kept
  await expect(page.locator("#t-f1")).toHaveValue("#112233"); // allowed
  await expect(page.locator("#t-rad")).toHaveValue("4");
  await expect(page.locator("#t-h")).toHaveValue("40");
  // the layout keeps only known parts and buttons, once each
  const kept0 = JSON.parse(await page.evaluate(() => localStorage.getItem("rmf-ui-lab-3")));
  // a layout without the menu items gets them back at the top, and without the library's buttons gets
  // their toolbar above the pages: nothing is ever lost
  expect(kept0.tree).toEqual({ d: "col", c: [{ bar: ["brand", "documents", "integrations", "connect", "screenshare", "admin", "account"], anchor: true }, { bar: ["upload", "newfolder", "selectall", "rename", "move", "trash", "list", "grid"] }, { p: "pages" }, { bar: ["next"] }] });
  await expect(page.locator("#s-props")).toHaveValue("300");
  await expect(page.locator("img[src=x]")).toHaveCount(0);
  // the cleaned state is what the browser keeps
  const kept = await page.evaluate(() => localStorage.getItem("rmf-ui-lab-3"));
  expect(kept).not.toContain("onerror");
  expect(kept).not.toContain("url(");
  expect(ran).toEqual([]);
});

test("the lab writes nothing of the app's own in the browser", async ({ page }) => {
  await login(page);
  const keys = () => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => !k.startsWith("rmf-ui-lab-")).map((k) => [k, localStorage.getItem(k)])));
  const before = await keys();
  await page.goto("/ui-lab.html");
  await theme(page);
  await page.locator("#presets").getByRole("button", { name: "Light", exact: true }).click();
  await page.getByRole("button", { name: "Reset all" }).click();
  expect(await keys()).toEqual(before);
  await page.goto("/documents");
  await expect(page.locator(".navbar")).toBeVisible();
});

test("any block docks on any edge of another: Properties under the folder tree", async ({ page }) => {
  await page.goto("/ui-lab.html");
  const side = page.locator('#app [data-part="side"]');
  const props = page.locator('#app [data-part="props"]');
  await expect(props).toBeVisible();
  await props.locator(".hd").click();
  await (await arrow(page, "Below Folder tree")).click();
  const [s, p] = [await side.boundingBox(), await props.boundingBox()];
  expect(p.y).toBeGreaterThanOrEqual(s.y + s.height - 1);
  expect(Math.abs(p.x - s.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(p.width - s.width)).toBeLessThanOrEqual(1); // one column, one width
  await expect(page.locator("#out")).toContainText("column[ Folder tree, Properties ]");

  // a toolbar button goes into a block made in the lab
  await makeBlock(page, "Tools");
  await dragItem(page, page.locator('#app .it[data-id="export"]'), at(page, '#app [data-leaf][data-name="Tools"]'));
  await expect(page.locator("#out")).toContainText('Toolbar(Export) "Tools"');

  // undo brings the button back; the layout is kept after a reload
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("#out")).toContainText('Empty block "Tools"');
  await page.reload();
  await expect(page.locator("#out")).toContainText("column[ Folder tree, Properties ]");
});

test("a block stays when emptied, and goes with its ×; a pick ends on undo", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await makeBlock(page, "Tools");
  await dragItem(page, page.locator('#app .it[data-id="export"]'), at(page, '#app [data-leaf][data-name="Tools"]'));
  await expect(page.locator("#out")).toContainText('Toolbar(Export) "Tools"');
  // its only button back after Properties: the block stays, empty, with its ×
  await dragItem(page, page.locator('#app .it[data-id="export"]'), at(page, '#app .it[data-id="props"]', "end"));
  await expect(page.locator("#out")).toContainText('Toolbar() "Tools"');
  await page.getByRole("button", { name: "Remove Tools", exact: true }).click();
  await expect(page.locator("#out")).not.toContainText('"Tools"');

  // a block picked, then Undo: the drop places go, nothing is drawn twice
  await page.locator('#app [data-part="props"] .hd').click();
  await expect(page.locator("#zones")).toHaveClass(/(^|\s)on(\s|$)/);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("#zones")).not.toHaveClass(/(^|\s)on(\s|$)/);
  await expect(page.locator('#app [data-part="props"]')).toHaveCount(1);
});

// LAB step 3, third version: inside a block, Thumbnails over the pages, dropdowns
test("the centre button: what a block shows goes into an empty block, a toolbar's items into a toolbar", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await makeBlock(page, "Side");
  await page.locator('#app [data-part="side"] .hd').click();
  await (await arrow(page, "Inside Side")).click();
  await expect(page.locator("#out")).toContainText('Folder tree "Side"');
  await expect(page.locator('#app [data-part="side"]')).toHaveCount(1);
  await expect(page.locator('#app [data-part="empty"]')).toHaveCount(0);
  await page.locator('#app [data-part="side"] > .hd').click();
  await (await arrow(page, "Right of Page viewer")).click();
  await expect(page.locator("#out")).toContainText('Page viewer, Folder tree "Side"');
  // a block that shows something has no centre button
  await page.locator('#app [data-part="props"] .hd').click();
  await expect(page.locator('#zones .zn[title="Inside Page viewer"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  // the viewer's toolbar inside the top menu: its buttons join it, the toolbar goes
  await page.locator("#app .bar:not(.topmenu) .hd").first().click();
  await (await arrow(page, "Inside Top menu")).click();
  await expect(page.locator("#app .bar")).toHaveCount(1);
  await expect(page.locator('#app .bar.topmenu .it[data-id="export"]')).toHaveCount(1);
});

test("Thumbnails float over the pages, as a card or covering them", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await page.locator('#app [data-part="thumbs"] .hd').click();
  await expect(page.locator("#zones .zn.ovz")).toHaveText(["Float over the pages", "Card over the pages", "Cover the pages"]);
  await (await arrow(page, "Float over the pages")).click();
  const t = page.locator("#app .leaf.thumbs.ov-float"), p = await page.locator('#app [data-part="pages"]').boundingBox();
  await expect(t).toHaveCount(1);
  const b = await t.boundingBox();
  expect(b.width).toBeGreaterThan(p.width / 2); // a strip along the bottom of the pages
  expect(b.y + b.height).toBeGreaterThan(p.y + p.height - 40);
  await overRow(page, "Thumbnails").selectOption("card");
  await expect(page.locator("#app .leaf.thumbs.ov-card")).toHaveCount(1);
  await overRow(page, "Thumbnails").selectOption("cover");
  const c = await page.locator("#app .leaf.thumbs.ov-cover").boundingBox();
  expect(c.width).toBeGreaterThan(p.width - 20);
  await expect(page.locator("#out")).toContainText("Thumbnails (cover the pages)");
});

// #237: where a dragged item would land was read from the preview, which draws the item at
// its new place and so moves the blocks under the pointer. Held still on a menu's name, the
// item was first drawn in the menu and then, at the next move of the pointer, beside it.
// The lab now reads the place from the layout as it was when the drag began. Each test holds
// an item on one kind of landing place, moves the pointer by one px to and fro, and checks
// that the place does not change, while held and once let go.
async function holdItem(page, from, to) {
  await from.scrollIntoViewIfNeeded();
  const a = await from.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 8, a.y + a.height / 2, { steps: 2 });
  const [x, y] = await to();
  await page.mouse.move(x, y, { steps: 8 });
  return async () => { for (let i = 0; i < 8; i++) await page.mouse.move(x + (i % 2), y); };
}
const editLab = async (page) => {
  await page.goto("/ui-lab.html");
  await page.locator("#mode").getByRole("button", { name: "Edit" }).click();
};

test("an item held on a menu's name stays in that menu while the pointer moves a little, and when let go (#237)", async ({ page }) => {
  await editLab(page);
  await make(page, "#newmenu", "Go");
  const wiggle = await holdItem(page, page.locator('#app .it[data-id="connect"]'), at(page, '#app .it[data-id="dd1"]'));
  await expect(page.locator("#out")).toContainText("Go ▾[Connect]");
  await wiggle();
  await expect(page.locator("#out")).toContainText("Go ▾[Connect]");
  await page.mouse.up();
  await expect(page.locator("#out")).toContainText("Go ▾[Connect]");
});

test("an item held on a place inside a menu's open list stays at that place (#237)", async ({ page }) => {
  await editLab(page);
  await make(page, "#newmenu", "Go");
  for (const id of ["connect", "integrations"]) await dragItem(page, page.locator(`#app .it[data-id="${id}"]`), at(page, '#app .it[data-id="dd1"]'));
  await expect(page.locator("#out")).toContainText("Go ▾[Connect, Integrations]");
  // Admin onto the menu's name: its list opens, Admin at the end; then up to the first place
  await holdItem(page, page.locator('#app .it[data-id="admin"]'), at(page, '#app .it[data-id="dd1"]'));
  await expect(page.locator("#out")).toContainText("Go ▾[Connect, Integrations, Admin]");
  const first = await page.locator('#app .ddl[data-menu="dd1"] .it[data-id="connect"]').boundingBox();
  const x = first.x + first.width / 2, y = first.y + 3;
  await page.mouse.move(x, y, { steps: 6 });
  await expect(page.locator("#out")).toContainText("Go ▾[Admin, Connect, Integrations]");
  for (let i = 0; i < 8; i++) await page.mouse.move(x + (i % 2), y);
  await expect(page.locator("#out")).toContainText("Go ▾[Admin, Connect, Integrations]");
  await page.mouse.up();
  await expect(page.locator("#out")).toContainText("Go ▾[Admin, Connect, Integrations]");
});

test("an item held on a floating toolbar stays in it, though the toolbar grows and moves under the pointer (#237)", async ({ page }, info) => {
  await editLab(page);
  const file = info.outputPath("floating.json");
  require("fs").writeFileSync(file, JSON.stringify(FLOATING));
  await page.locator("#presetfile").setInputFiles(file);
  await expect(page.locator("#pmsg")).toContainText("Loaded floating.json");
  const inFloat = page.locator('#app .fl .bar.ov-float .it[data-id="rotate"]');
  await expect(inFloat).toHaveCount(0);
  for (const where of ["start", "end"]) {
    const wiggle = await holdItem(page, page.locator('#app .it[data-id="rotate"]'), at(page, "#app .fl .bar.ov-float", where));
    await expect(inFloat).toHaveCount(1);
    await wiggle();
    await expect(inFloat).toHaveCount(1);
    await page.mouse.up();
    await expect(inFloat).toHaveCount(1);
    await page.getByRole("button", { name: "Undo" }).click(); // back in its toolbar, for the other end
    await expect(inFloat).toHaveCount(0);
  }
});

test("an item held on the hidden buttons, or on a block made in the lab, stays there (#237)", async ({ page }) => {
  await editLab(page);
  let wiggle = await holdItem(page, page.locator('#app .it[data-id="rotate"]'), at(page, "#tray"));
  await expect(page.locator('#app .it[data-id="rotate"]')).toHaveCount(0);
  await wiggle();
  await expect(page.locator('#app .it[data-id="rotate"]')).toHaveCount(0);
  await page.mouse.up();
  await expect(page.locator('#tray .it[data-id="rotate"]')).toHaveCount(1);
  await makeBlock(page, "Tools");
  const inBlock = page.locator('#app [data-leaf][data-name="Tools"] .it[data-id="export"]');
  wiggle = await holdItem(page, page.locator('#app .it[data-id="export"]'), at(page, '#app [data-leaf][data-name="Tools"]'));
  await expect(inBlock).toHaveCount(1);
  await wiggle();
  await expect(inBlock).toHaveCount(1);
  await page.mouse.up();
  await expect(inBlock).toHaveCount(1);
});

test("dropdowns: a new menu and the account menu take items; the app draws them", async ({ page }) => {
  await login(page);
  await page.goto("/ui-lab.html");
  await page.locator("#mode").getByRole("button", { name: "Edit" }).click();
  await make(page, "#newmenu", "Go");
  const go = page.locator('#app .bar.topmenu .it[data-id="dd1"]');
  await expect(go).toContainText("Go ▾");
  // dropped on its name: in its list; the list opens while an item is over it
  await dragItem(page, page.locator('#app .it[data-id="connect"]'), at(page, '#app .it[data-id="dd1"]'));
  await dragItem(page, page.locator('#app .it[data-id="integrations"]'), at(page, '#app .it[data-id="dd1"]'));
  await expect(page.locator("#out")).toContainText("Go ▾[Connect, Integrations]");
  // Admin into the account menu
  await dragItem(page, page.locator('#app .it[data-id="admin"]'), at(page, '#app .it[data-id="account"]'));
  await expect(page.locator("#out")).toContainText("Account menu ▾[Profile, Appearance lab, Layout, Log out, Admin]"); // dropped on the name: at the end
  // an account entry moves like any item: Log out from the account menu into Go
  await page.locator('#app [data-dd="account"]').click();
  await dragItem(page, page.locator('#app .ddl[data-menu="account"] .it[data-id="logout"]'), at(page, '#app .it[data-id="dd1"]'));
  await expect(page.locator("#out")).toContainText("Go ▾[Connect, Integrations, Log out]");
  // a dropdown at the right: after the account menu
  await dragItem(page, page.locator('#app .it[data-id="dd1"]'), at(page, '#app .it[data-id="account"]', "end"));
  await expect(page.locator('#app .bar.topmenu .bz-right .it[data-id="dd1"]')).toHaveCount(1);
  await page.reload(); // kept
  await expect(page.locator("#out")).toContainText("Go ▾[Connect, Integrations, Log out]");
  // a click opens the list; the items in it are dragged like any other
  await page.locator('#app [data-dd="dd1"]').click();
  await expect(page.locator('#app .ddl[data-menu="dd1"] .it')).toHaveCount(3);
  await page.locator("#mode").getByRole("button", { name: "Edit" }).click();
  await page.getByRole("button", { name: "Use in the app" }).click();
  await expect(page.locator("#pmsg")).toContainText("now uses this layout");

  await page.goto("/documents");
  await page.locator("#menu-dd1").click();
  await expect(page.locator('[aria-labelledby="menu-dd1"] .dropdown-item')).toHaveText(["Connect", "Integrations", "Log out"]);
  // at the right edge it opens towards the left, inside the window
  const list = await page.locator('[aria-labelledby="menu-dd1"]').boundingBox();
  expect(list.x + list.width).toBeLessThanOrEqual(page.viewportSize().width);
  await page.keyboard.press("Escape");
  await page.locator("#userMenu").click();
  await expect(page.locator('[aria-labelledby="userMenu"] .dropdown-item')).toHaveText(["Profile", "Appearance lab", "From the lab", "Default", "Admin"]); // Log out moved to Go
  await expect(page.locator("#topbar-menu > .navbar-nav > .nav-item .nav-link", { hasText: "Admin" })).toHaveCount(0);

  // the dropdown removed: its items back in the top menu
  await page.goto("/ui-lab.html");
  await page.getByRole("button", { name: "Remove Go" }).click();
  await expect(page.locator('#app .bar.topmenu .it[data-id="connect"]')).toHaveCount(1);
  await expect(page.locator("#out")).not.toContainText("Go ▾");
});

// floating blocks: as wide as what they hold, nine places, stacked, a block of floats takes no room
const FLOATING = {
  format: "rmfakecloud-ui-lab/3",
  tree: { d: "col", c: [{ bar: ["brand", "documents", "integrations", "connect", "screenshare", "admin", "account"] }, { d: "row", c: [{ p: "side" }, { d: "col", c: [{ p: "crumbs" }, { bar: ["page", "count", "zminus", "zoom", "zplus", "rotate", "fitbtn", "layoutbtn", "view", "thumbs", "props", "export"] }, { d: "col", name: "navi", c: [{ bar: ["next", "prev"], o: "float" }] }, { p: "pages" }, { p: "thumbs", o: "float" }] }] }] },
  align: { props: "right", export: "right", account: "right", prev: "center", next: "center" },
  theme: {},
};
test("a floating toolbar is as wide as its buttons, centred, above floating Thumbnails", async ({ page }, info) => {
  await page.goto("/ui-lab.html");
  const file = info.outputPath("floating.json");
  require("fs").writeFileSync(file, JSON.stringify(FLOATING));
  await page.locator("#presetfile").setInputFiles(file);
  const bar = page.locator("#app .fl .bar.ov-float"), pages = await page.locator('#app [data-part="pages"]').boundingBox();
  const b = await bar.boundingBox(), its = await bar.locator(".it").evaluateAll((e) => e.reduce((w, x) => w + x.getBoundingClientRect().width, 0));
  expect(b.width).toBeLessThan(its + 120); // two arrows wide, with its handle and padding
  expect(Math.abs(b.x + b.width / 2 - (pages.x + pages.width / 2))).toBeLessThan(12);
  // not covered by the Thumbnails floating at the same place
  expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y).closest(".bar.ov-float"), [b.x + b.width / 2, b.y + b.height / 2])).toBe(true);
  await expect(page.locator("#app .fl .leaf.thumbs")).toBeVisible();
  // the group that held it alone (a layout from before #328) is that toolbar, with its name
  await expect(bar).toHaveAttribute("data-name", "navi");
  await expect(page.locator("#app .nbox")).toHaveCount(0);
});

test("a floating block goes to any of nine places: dragged by its handle, from the list, by arrow keys", async ({ page }, info) => {
  await page.goto("/ui-lab.html");
  const file = info.outputPath("floating.json");
  require("fs").writeFileSync(file, JSON.stringify(FLOATING));
  await page.locator("#presetfile").setInputFiles(file);
  const hd = page.locator("#app .fl .bar.ov-float .hd"), pages = await page.locator('#app [data-part="pages"]').boundingBox();
  const h = await hd.boundingBox();
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(pages.x + 40, pages.y + 40, { steps: 10 });
  await expect(page.locator("#app .flgrid span.on")).toHaveAttribute("data-at", "top-left"); // shown while dragging
  await page.mouse.up();
  await expect(page.locator('#app .fl[data-at="top-left"] .bar.ov-float')).toHaveCount(1);
  await expect(page.locator("#zones")).not.toHaveClass(/(^|\s)on(\s|$)/); // a drag does not pick the block
  const b = await page.locator("#app .fl .bar.ov-float").boundingBox();
  expect(b.x).toBeLessThan(pages.x + 30);
  expect(b.y).toBeLessThan(pages.y + 30);
  await page.reload(); // kept
  await expect(page.locator('#app .fl[data-at="top-left"] .bar.ov-float')).toHaveCount(1);
  await expect(page.locator("#out")).toContainText("(float over the pages, top left)");
  // from the list
  await page.locator("#floats select").first().selectOption("middle-right");
  await expect(page.locator('#app .fl[data-at="middle-right"] .bar.ov-float')).toHaveCount(1);
  // each of the nine places
  for (const p of ["top-left", "top-center", "top-right", "middle-left", "middle-center", "middle-right", "bottom-left", "bottom-center", "bottom-right"]) {
    await page.locator("#floats select").first().selectOption(p);
    await expect(page.locator(`#app .fl[data-at="${p}"] .bar.ov-float`)).toHaveCount(1);
  }
  await page.locator("#floats select").first().selectOption("middle-right");
  // by arrow keys on its handle
  await page.locator("#app .fl .bar.ov-float .hd").focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('#app .fl[data-at="bottom-right"] .bar.ov-float')).toHaveCount(1);
  await expect(page.locator("#app .fl .bar.ov-float .hd")).toBeFocused();
});

// the items list says where each item is, shows it, and is a place to drag items from
test("the items list: where each item is, a click shows it, a row drags into the preview", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await page.locator("summary", { hasText: "Toolbar buttons and menu items" }).click();
  const loc = (id) => page.locator(`#items .it[data-id="${id}"] .loc`);
  await expect(loc("brand")).toHaveText("Top menu, left");
  await expect(loc("account")).toHaveText("Top menu, right");
  await expect(loc("next")).toHaveText("Toolbar, left");
  await expect(loc("profile")).toHaveText("in Account menu ▾");
  await expect(page.locator('#items select[data-b="profile"]')).toHaveValue("in");
  // a click shows it: Profile in the opened account menu
  await page.locator('#items .it[data-id="profile"]').click();
  await expect(page.locator('#app .ddl[data-menu="account"] .it[data-id="profile"]')).toHaveClass(/flash/);
  await page.locator('#items .it[data-id="next"]').click();
  await expect(page.locator('#app .it[data-id="next"]')).toHaveClass(/flash/);
  // hidden, then dragged from its row back into the toolbar, before Zoom out
  await page.locator('#app .it[data-id="rotate"]').focus();
  await page.keyboard.press("Delete");
  await expect(loc("rotate")).toHaveText("Hidden");
  await dragItem(page, page.locator('#items .it[data-id="rotate"]'), at(page, '#app .it[data-id="zminus"]', "start"));
  const order = await page.locator("#app .bar:not(.topmenu) .it").evaluateAll((e) => e.map((x) => x.dataset.id));
  expect(order.indexOf("rotate")).toBe(order.indexOf("zminus") - 1);
  await expect(loc("rotate")).toHaveText("Toolbar, left");
});

test("a dropdown or a block is renamed in place", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await make(page, "#newmenu", "Go");
  await page.locator('#app [data-dd="dd1"]').dblclick();
  await page.locator("#app .rename").fill("Pages to read");
  // arrow keys move the caret, not the dropdown
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(page.locator('#app [data-dd="dd1"]')).toContainText("Pages to read ▾");
  await expect(page.locator('#app .bar.topmenu .bz-left > .ddw > .it, #app .bar.topmenu .bz-left > .it').last()).toHaveAttribute("data-id", "dd1"); // not moved: still last of the left group
  // F2 on it, then Esc: the name stays
  await page.locator('#app .it[data-id="dd1"]').focus();
  await page.keyboard.press("F2");
  await page.locator("#app .rename").fill("Other");
  await page.keyboard.press("Escape");
  await expect(page.locator('#app [data-dd="dd1"]')).toContainText("Pages to read ▾");
  // a block: double-click its handle; emptied, it is called by what it shows again
  await makeBlock(page, "Side");
  await page.locator('#app [data-leaf][data-name="Side"] > .hd').dblclick();
  await page.locator("#app .rename").fill("Tools");
  await page.locator("#app .rename").press("Enter");
  await expect(page.locator('#app [data-leaf][data-name="Tools"]')).toHaveCount(1);
  await page.locator('#app [data-leaf][data-name="Tools"] > .hd').dblclick();
  await page.locator("#app .rename").fill("  ");
  await page.locator("#app .rename").press("Enter");
  await expect(page.locator(block("Empty block"))).toHaveCount(1);
  await page.locator("#undo").click();
  await expect(page.locator(block("Tools"))).toHaveCount(1);
  await page.reload(); // kept
  await expect(page.locator("#out")).toContainText("Pages to read ▾");
  await expect(page.locator("#out")).toContainText('Empty block "Tools"');

  // names are text: drawn as text in the preview, the drop places, their hint and the lists
  await page.locator('#app [data-leaf][data-name="Tools"] > .hd').dblclick();
  await page.locator("#app .rename").fill('<i id="x">T</i> & "q"');
  await page.locator("#app .rename").press("Enter");
  await page.locator("#app .bar:not(.topmenu) .hd").first().click(); // drop places, with the names
  await expect(page.locator('#zones .zn[title^="Inside <i"]')).toHaveCount(1);
  await expect(page.locator("#x")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.locator("#app .leaf.empty > .hd").click(); // the hint names the moving block
  await expect(page.locator("#zones .hint")).toContainText('<i id="x">T</i> & "q"');
  await expect(page.locator("#x")).toHaveCount(0);
});

test("a new menu is named at once; Esc keeps its plain name; ✎ renames it, or a block", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await page.locator("#newmenu").click();
  await expect(page.locator("#app .rename")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator('#app [data-dd="dd1"]')).toContainText("Menu ▾");
  await page.getByRole("button", { name: "Rename Menu" }).click();
  await page.locator("#app .rename").fill("Reading");
  await page.keyboard.press("Enter");
  await expect(page.locator('#app [data-dd="dd1"]')).toContainText("Reading ▾");
  await makeBlock(page, "Tools");
  await expect(page.locator(block("Tools"))).toHaveCount(1);
  await page.getByRole("button", { name: "Rename Tools", exact: true }).press("Enter"); // the keyboard too
  await expect(page.locator("#app .rename")).toHaveValue("Tools");
  await page.keyboard.press("Escape");
  await expect(page.locator("#nbname")).toHaveCount(0); // no separate name box
});

test("a row of strips has resize lines: the Path and a toolbar share the row; a toolbar keeps its buttons", async ({ page }) => {
  await page.goto("/ui-lab.html");
  // the viewer's toolbar right of the Path: one row of strips
  await page.locator("#app .bar:not(.topmenu) .hd").first().click();
  await (await arrow(page, "Right of Path")).click();
  const line = page.locator('#app .split[aria-label="Resize Path and Toolbar"]');
  await expect(line).toHaveCount(1);
  const path = page.locator('#app [data-part="crumbs"]'), w0 = (await path.boundingBox()).width;
  const b = await line.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 - 80, b.y + b.height / 2, { steps: 6 });
  await page.mouse.up();
  expect((await path.boundingBox()).width).toBeLessThan(w0 - 40);
  // as far as it goes: the toolbar's buttons all stay in one line, inside the row
  const c = await line.boundingBox();
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
  await page.mouse.down();
  await page.mouse.move(c.x - 2000, c.y + c.height / 2, { steps: 6 });
  await page.mouse.up();
  expect((await path.boundingBox()).width).toBeGreaterThanOrEqual(119);
  const bar = await page.locator("#app .bar:not(.topmenu)").boundingBox(), its = page.locator("#app .bar:not(.topmenu) .it");
  const tops = await its.evaluateAll((e) => [...new Set(e.map((x) => Math.round(x.getBoundingClientRect().top)))]);
  expect(tops.length).toBe(1);
  await page.reload(); // kept
  await expect(page.locator("#out")).toContainText("row[ Path, Toolbar(");
});

// every block can be removed in Edit, but the anchor; nothing is lost
test("removing blocks: a toolbar's buttons are hidden, its menu items go back; a part is hidden; undo", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await expect(page.getByRole("button", { name: "Remove Top menu", exact: true })).toHaveCount(0);
  // Documents into the viewer's toolbar, then that toolbar removed
  await dragItem(page, page.locator('#app .it[data-id="documents"]'), at(page, '#app .it[data-id="export"]', "end"));
  await page.locator('#app .bar[data-name="Toolbar"] > .hd > .rmx').click(); // (a toolbar holding a menu item is drawn like the top menu)
  await expect(page.locator("#app .bar")).toHaveCount(1);
  await expect(page.locator('#app .bar.topmenu .it[data-id="documents"]')).toHaveCount(1); // back in the top menu
  await expect(page.locator('#tray .it[data-id="rotate"]')).toHaveCount(1); // the buttons: hidden
  // a part: hidden, as in the Parts list
  await page.getByRole("button", { name: "Remove Properties", exact: true }).click();
  await expect(page.locator('#app [data-part="props"]')).toHaveCount(0);
  await expect(blockRow(page, "Properties")).toHaveCount(0);
  // undo brings the block back
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator('#app [data-part="props"]')).toHaveCount(1);
});

test("the drop places work from the keyboard", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await page.locator('#app [data-part="props"] .hd').focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#zones .zn").first()).toBeFocused();
  // Tab to "Below Folder tree", then Enter
  for (let i = 0; i < 40; i++) {
    if ((await page.evaluate(() => document.activeElement.title)) === "Below Folder tree") break;
    await page.keyboard.press("Tab");
  }
  await page.keyboard.press("Enter");
  await expect(page.locator("#out")).toContainText("column[ Folder tree, Properties ]");
});

test("the Phone view stacks the blocks: the pages keep the full width", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await page.locator("#vp").getByRole("button", { name: "Phone" }).click();
  await expect.poll(async () => (await page.locator("#frame").boundingBox()).width).toBeLessThan(420); // after its width transition
  const [frame, pages] = [await page.locator("#frame").boundingBox(), await page.locator('#app [data-part="pages"]').boundingBox()];
  expect(pages.width).toBeGreaterThan(frame.width * 0.9);
});

test("an older preset (/1) loads its theme; the layout stays the default", async ({ page }) => {
  await page.goto("/ui-lab.html");
  const old = { format: "rmfakecloud-ui-lab/1", reg: { props: "left" }, theme: { b1: "#ecebe6" } };
  await page.locator("#presetfile").setInputFiles({ name: "old.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(old)) });
  await expect(page.locator("#pmsg")).toContainText("older preset");
  await expect(page.locator("#t-b1")).toHaveValue("#ecebe6");
  await expect(page.locator("#out")).toContainText("row[ Thumbnails, Page viewer, Properties ]");
});

test("Try uses the preview as the app; Full screen hides the controls; an arrow shades where the block lands", async ({ page }) => {
  await page.goto("/ui-lab.html");
  // arrow hover: the shade covers the lower half of the folder tree
  await page.locator('#app [data-part="props"] .hd').click();
  const below = await arrow(page, "Below Folder tree");
  await below.hover();
  const [shade, side] = [await page.locator("#shade").boundingBox(), await page.locator('#app [data-part="side"]').boundingBox()];
  expect(Math.abs(shade.y - (side.y + side.height / 2))).toBeLessThanOrEqual(2);
  await page.keyboard.press("Escape");

  await page.locator("#mode").getByRole("button", { name: "Try" }).click();
  await expect(page.locator("#app .hd").first()).toBeHidden();
  await page.locator('#app [data-a="next"]').click();
  await expect(page.locator("#app .pin")).toHaveValue("3");
  await page.getByRole("button", { name: "Full screen" }).click();
  await expect(page.locator(".ctl")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(page.locator(".ctl")).toBeVisible();
});

test("a button dragged by itself goes exactly between two buttons; the others make room", async ({ page }) => {
  await page.goto("/ui-lab.html");
  const exp = page.locator('#app .it[data-id="export"]'), a = await exp.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 - 10, a.y + a.height / 2, { steps: 2 });
  await expect(page.locator(".dragcopy")).toHaveCount(1); // a copy follows the pointer
  const [x, y] = await at(page, '#app .it[data-id="zplus"]', "start")();
  await page.mouse.move(x, y, { steps: 8 });
  // before the drop, the preview already shows it there
  await expect(page.locator("#app .it.drag")).toHaveAttribute("data-id", "export");
  const order = await page.locator("#app .bar:not(.topmenu) .it").evaluateAll((e) => e.map((x) => x.dataset.id));
  expect(order.indexOf("export")).toBe(order.indexOf("zplus") - 1);
  await page.mouse.up();
  await expect(page.locator(".dragcopy")).toHaveCount(0);
  await expect(page.locator("#out")).toContainText("Zoom %, Export, Zoom in");
});

test("a button put aside comes back later by dragging; the name and version is never put aside", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await dragItem(page, page.locator('#app .it[data-id="rotate"]'), at(page, "#tray"));
  await expect(page.locator('#app .it[data-id="rotate"]')).toHaveCount(0);
  await expect(page.locator('#tray .it[data-id="rotate"]')).toHaveText("Rotate");
  await page.reload(); // kept
  await expect(page.locator('#tray .it[data-id="rotate"]')).toHaveCount(1);
  await dragItem(page, page.locator('#tray .it[data-id="rotate"]'), at(page, '#app .it[data-id="zminus"]', "start"));
  await expect(page.locator('#tray .it[data-id="rotate"]')).toHaveCount(0);
  await expect(page.locator("#out")).toContainText("Zoom out");
  const order = await page.locator("#app .bar:not(.topmenu) .it").evaluateAll((e) => e.map((x) => x.dataset.id));
  expect(order.indexOf("rotate")).toBe(order.indexOf("zminus") - 1);
  // the name and version is an item like any other (#328): hidden, the anchor stays
  await dragItem(page, page.locator('#app .it[data-id="brand"]'), at(page, "#tray"));
  await expect(page.locator('#tray .it[data-id="brand"]')).toHaveCount(1);
  await expect(page.locator("#app .bar.anchored")).toHaveCount(1);
  // dropped outside any toolbar: back where it was, nothing changed
  const before = await page.locator("#out").textContent();
  await dragItem(page, page.locator('#app .it[data-id="export"]'), at(page, "#app .pages"));
  await expect(page.locator("#out")).toHaveText(before);
});

test("the keyboard moves an item: arrows, Delete puts a button aside, Enter brings it back; Esc cancels a drag", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await page.locator('#app .it[data-id="documents"]').focus();
  await page.keyboard.press("ArrowLeft");
  let order = await page.locator("#app .bar.topmenu .it").evaluateAll((e) => e.map((x) => x.dataset.id));
  expect(order.slice(0, 2)).toEqual(["documents", "brand"]);
  await expect(page.locator('#app .it[data-id="documents"]')).toBeFocused(); // the focus follows
  await page.locator('#app .it[data-id="rotate"]').focus();
  await page.keyboard.press("Delete");
  await expect(page.locator('#tray .it[data-id="rotate"]')).toHaveCount(1);
  await page.locator('#tray .it[data-id="rotate"]').press("Enter");
  await expect(page.locator('#app .it[data-id="rotate"]')).toHaveCount(1);
  // Esc after pressing, before moving: nothing happens, no error
  const e0 = await page.locator('#app .it[data-id="export"]').boundingBox();
  await page.mouse.move(e0.x + 5, e0.y + 5);
  await page.mouse.down();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  // Esc during a drag: back where it was
  const before = await page.locator("#out").textContent();
  const a = await page.locator('#app .it[data-id="export"]').boundingBox();
  await page.mouse.move(a.x + 5, a.y + 5);
  await page.mouse.down();
  const [x, y] = await at(page, '#app .it[data-id="prev"]', "start")();
  await page.mouse.move(x, y, { steps: 8 });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.locator(".dragcopy")).toHaveCount(0);
  await expect(page.locator("#out")).toHaveText(before);
});

test("the line between two blocks resizes them; the sizes are kept", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await page.locator('#app [data-part="props"] .hd').click();
  await (await arrow(page, "Below Folder tree")).click();
  const side = page.locator('#app [data-part="side"]');
  const before = (await side.boundingBox()).height;
  const split = page.locator('#app .split[aria-label="Resize Folder tree and Properties"]');
  const b = await split.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + 100, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await side.boundingBox()).height).toBeGreaterThan(before + 80);
  const after = (await side.boundingBox()).height;
  // the keyboard moves it too
  await page.locator('#app .split[aria-label="Resize Folder tree and Properties"]').focus();
  await page.keyboard.press("ArrowUp");
  await expect.poll(async () => (await side.boundingBox()).height).toBeLessThan(after - 8);
  // kept after a reload
  const kept = (await side.boundingBox()).height;
  await page.reload();
  await expect.poll(async () => Math.abs((await side.boundingBox()).height - kept)).toBeLessThanOrEqual(2);
});

// a row with no Thumbnails in it: the folder tree, the pages, Properties
const PLAIN_ROW = {
  format: "rmfakecloud-ui-lab/3",
  tree: { d: "col", c: [{ bar: ["brand", "documents", "integrations", "connect", "screenshare", "admin", "account"] }, { d: "row", c: [{ p: "side" }, { p: "pages" }, { p: "props" }] }] },
  size: { side: 220, thumbs: 92, props: 240 },
  groups: { fit: "zoom", layout: "count", rotate: "button", thumbs: "button", props: "button" },
  align: {}, theme: {},
};
test("resizing keeps closed parts, fractional drags and set widths working", async ({ page }, info) => {
  await page.goto("/ui-lab.html");
  const file = info.outputPath("plain.json");
  require("fs").writeFileSync(file, JSON.stringify(PLAIN_ROW));
  await page.locator("#presetfile").setInputFiles(file);
  const props = page.locator('#app [data-part="props"]');
  const line = page.locator('#app .split[aria-label="Resize Page viewer and Properties"]');
  // a drag by a fraction of a pixel is still kept after a reload
  const b = await line.boundingBox();
  await page.mouse.move(b.x + 4.3, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x - 60.7, b.y + b.height / 2, { steps: 4 });
  await page.mouse.up();
  const dragged = (await props.boundingBox()).width;
  expect(dragged).toBeGreaterThan(280);
  await page.reload();
  await expect.poll(async () => Math.abs((await props.boundingBox()).width - dragged)).toBeLessThanOrEqual(2);
  // a part closed while its row is resized comes back at a usable size
  await page.locator('#app [data-part="props"] [aria-label="Close properties"]').click();
  await expect(props).toHaveCount(0);
  await page.locator('#app .split[aria-label="Resize Folder tree and Page viewer"]').focus();
  await page.keyboard.press("ArrowRight");
  await page.reload();
  await expect.poll(async () => (await props.boundingBox()).width).toBeGreaterThan(150);
  // a width typed in its box wins over dragged sizes
  await page.locator("#s-props").evaluate((el) => { el.value = "200"; el.dispatchEvent(new Event("change", { bubbles: true })); });
  await expect.poll(async () => Math.abs((await props.boundingBox()).width - 200)).toBeLessThanOrEqual(2);
});

// #155: what Properties shows, as drawn: its columns, and what is wrong with them
const fieldsOf = (page, block = page.locator('#app [data-part="props"]')) => block.evaluate((el) => {
  const box = (e) => e.getBoundingClientRect(), faults = [];
  const lists = [...el.querySelectorAll("dl")].map((dl) => {
    const cols = new Map(), edges = [];
    for (const f of dl.children) {
      const [n, v] = [box(f.children[0]), box(f.children[1])];
      if (v.left < n.right || Math.abs((n.top + n.bottom) - (v.top + v.bottom)) > 8) faults.push(`${f.textContent}: value not beside its name`);
      if (v.right > el.getBoundingClientRect().right + 1) faults.push(`${f.textContent}: outside the block`);
      // the value's text ends at the right of its column; one cut with "…" fills the column
      // (its measured text runs on past it, as with a wide system font)
      const text = document.createRange();
      text.selectNodeContents(f.children[1]);
      if (text.getBoundingClientRect().right < v.right - 1) faults.push(`${f.textContent}: value not at the right`);
      const x = Math.round(n.left);
      cols.set(x, (cols.get(x) || 0) + 1);
      edges.push(`${x} ${Math.round(v.left)}`);
    }
    return { cols: [...cols.values()], edges: [...new Set(edges)].join(), top: Math.round(box(dl).top), end: Math.round(box(dl).bottom), size: getComputedStyle(dl).fontSize };
  });
  if (el.scrollWidth > el.clientWidth) faults.push("scrolls sideways");
  // the fields use the whole width: the last values end at the right edge of the block
  const edge = box(el.querySelector(".fields")).right, last = Math.max(...[...el.querySelectorAll("dd")].map((v) => box(v).right));
  if (Math.abs(edge - last) > 1) faults.push(`values end ${Math.round(edge - last)} px before the edge`);
  return { cols: lists.map((l) => l.cols), aligned: lists[0].edges === lists[1].edges, nextTo: lists[0].top === lists[1].top, size: lists[0].size, high: Math.max(...lists.map((l) => l.end)) - lists[0].top, scrolls: el.scrollHeight > el.clientHeight, faults };
});

test("Properties: name and value side by side, in the columns the width allows, while the line is dragged", async ({ page }, info) => {
  await page.goto("/ui-lab.html");
  const load = async (name, tree) => {
    const file = info.outputPath(name);
    require("fs").writeFileSync(file, JSON.stringify({ ...PLAIN_ROW, tree }));
    await page.locator("#presetfile").setInputFiles(file);
    await expect(page.locator("#pmsg")).toContainText(name);
  };
  const [top] = PLAIN_ROW.tree.c;
  // standing, under the folder tree: one column, every field seen, the values of both groups lined up
  await load("standing.json", { d: "col", c: [top, { d: "row", c: [{ d: "col", c: [{ p: "side" }, { p: "props" }] }, { p: "pages" }] }] });
  const one = await fieldsOf(page);
  expect(one).toMatchObject({ cols: [[6], [4]], aligned: true, nextTo: false, scrolls: false, faults: [] });
  // dragged wider: two equally long columns, lower, the letters unchanged; seen before the line is let go
  const line = await page.locator("#app .split.s-row").boundingBox(), x = line.x + line.width / 2, y = line.y + line.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 190, y, { steps: 5 });
  await expect.poll(async () => (await fieldsOf(page)).cols).toEqual([[3, 3], [2, 2]]);
  const two = await fieldsOf(page);
  expect(two).toMatchObject({ aligned: true, nextTo: false, size: one.size, faults: [] });
  expect(two.high).toBeLessThan(one.high);
  await page.mouse.move(x, y, { steps: 5 });
  await expect.poll(async () => (await fieldsOf(page)).cols).toEqual([[6], [4]]);
  await page.mouse.up();
  // lying, under the pages: the groups next to each other, no scroll bar
  await load("lying.json", { d: "col", c: [top, { p: "pages" }, { p: "props" }] });
  await expect.poll(async () => (await fieldsOf(page)).nextTo).toBe(true);
  const lying = await fieldsOf(page);
  expect(lying).toMatchObject({ scrolls: false, size: one.size, faults: [] });
  for (const c of lying.cols.flat()) expect(c, "no field alone in a column").toBeGreaterThan(1);
});

test("a row of only toolbars and the top menu stays one strip; the top menu stays visible; a layout from before step 3 reads", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("rmf-ui-lab-3") || "{}");
    s.tree = { d: "col", c: [{ d: "row", c: [{ bar: ["prev", "next", "page", "count"] }, { p: "nav" }, { bar: ["zplus"] }] }, { p: "pages" }] };
    localStorage.setItem("rmf-ui-lab-3", JSON.stringify(s));
  });
  await page.reload();
  // the top menu, saved as one part before LAB step 3, is the toolbar of menu items
  const nav = await page.locator("#app .bar.topmenu").boundingBox();
  expect(nav.width).toBeGreaterThan(300);
  expect(nav.height).toBeLessThan(80);
  for (const bar of await page.locator("#app .bar").all()) {
    expect((await bar.boundingBox()).height).toBeLessThan(80);
    await expect(bar).not.toHaveClass(/(^|\s)v(\s|$)/);
  }
});

test("in Edit the page box drags like a button; in Try it takes a page number", async ({ page }) => {
  await page.goto("/ui-lab.html");
  const box = page.locator('#app .it[data-id="page"] input');
  const b = await box.boundingBox();
  const hit = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e.tagName + "." + e.className; }, [b.x + b.width / 2, b.y + b.height / 2]);
  expect(hit).toMatch(/^SPAN\.it/);
  await page.locator("#mode").getByRole("button", { name: "Try" }).click();
  await page.locator('#app .it[data-id="page"] input').fill("12");
  await expect(page.locator('#app .it[data-id="page"] input')).toHaveValue("12");
});

test("a toolbar floats over the pages, stays after a reload, and docks again on an arrow", async ({ page }) => {
  await page.goto("/ui-lab.html");
  const bar = page.locator("#app .bar").first();
  await bar.locator(".hd").click();
  // the choice is on the compass of the Page viewer, under its arrows
  await (await arrow(page, "Float over the pages")).click();
  const float = page.locator('#app [data-part="pages"] .bar.ov-float');
  await expect(float).toHaveCount(1);
  const [f, p] = [await float.boundingBox(), await page.locator('#app [data-part="pages"]').boundingBox()];
  expect(f.y + f.height).toBeGreaterThan(p.y + p.height - 60); // at the bottom of the pages
  await page.reload();
  await expect(float).toHaveCount(1);
  await float.locator(".hd").click();
  await (await arrow(page, "Above Page viewer")).click();
  await expect(page.locator("#app .bar.ov-float")).toHaveCount(0);
});

test("Properties as a card or a cover; the folder tree as a drawer with its toggle", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await putOver(page, "Properties", "Card over the pages");
  await expect(page.locator('#app [data-part="pages"] .props.ov-card')).toBeVisible();
  await overRow(page, "Properties").selectOption("cover");
  const cover = await page.locator('#app .props.ov-cover').boundingBox(), pages = await page.locator('#app [data-part="pages"]').boundingBox();
  expect(Math.abs(cover.width - pages.width)).toBeLessThan(2);
  await putOver(page, "Folder tree", "Drawer over the pages");
  await expect(page.locator('#app .side.ov-drawer')).toBeVisible();
  await page.locator("#mode").getByRole("button", { name: "Try" }).click();
  await page.locator('#app [data-a="side"]').first().click();
  await expect(page.locator('#app .side')).toHaveCount(0);
  await page.locator('#app [data-a="side"]').first().click();
  await expect(page.locator('#app .side.ov-drawer')).toBeVisible();
});

test("on the Phone view the folder tree is a drawer, Properties a cover, the thumbnail column hides", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await page.locator("#vp").getByRole("button", { name: "Phone" }).click();
  await expect(page.locator('#app [data-part="thumbs"]')).toHaveCount(0);
  await expect(page.locator('#app .side')).toHaveCount(0);
  await expect(page.locator('#app .props.ov-cover')).toBeVisible();
  await page.locator('#app .props [data-a="props"]').click();
  await page.locator("#mode").getByRole("button", { name: "Try" }).click();
  await page.locator('#app [data-a="side"]').first().click();
  await expect(page.locator('#app .side.ov-drawer')).toBeVisible();
});

test("a button goes to the left, centre or right group of its toolbar", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await page.locator("summary", { hasText: "Toolbar buttons" }).click();
  await page.locator('#items select[data-b="rotate"]').selectOption("center");
  await expect(page.locator('#app .bz-center [data-id="rotate"]')).toHaveCount(1);
  // the centre group sits midway between the end of the left group and the start of the right one
  const v = "#app .bar:not(.topmenu)"; // the viewer's toolbar; the top menu has groups too
  const [l, c, r] = [await page.locator(`${v} .bz-left`).boundingBox(), await page.locator(`${v} .bz-center`).boundingBox(), await page.locator(`${v} .bz-right`).boundingBox()];
  const gapL = c.x - (l.x + l.width), gapR = r.x - (c.x + c.width);
  expect(gapL).toBeGreaterThan(10);
  expect(Math.abs(gapL - gapR)).toBeLessThan(4);
  await expect(page.locator('#app .bz-right [data-id="export"]')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('#app .bz-center [data-id="rotate"]')).toHaveCount(1);
});

test("over-the-pages and group values from outside are checked", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await page.evaluate(() => {
    localStorage.setItem("rmf-ui-lab-3", JSON.stringify({ tree: { d: "col", c: [{ bar: ["rotate", "export"], o: "<b>x" }, { d: "row", c: [{ p: "pages" }, { p: "props", o: "evil" }, { p: "side", o: "card" }] }] }, align: { rotate: "<i>", export: "right", nope: "center" } }));
  });
  await page.reload();
  await expect(page.locator("#app .ov")).toHaveCount(0);
  await expect(page.locator('#app .bz-left [data-id="rotate"]')).toHaveCount(1);
  await expect(page.locator('#app .bz-right [data-id="export"]')).toHaveCount(1);
});

test("the drawer closes with the path hidden; choices do not cover the arrows; a button goes into an empty group", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await page.getByRole("button", { name: "Remove Path", exact: true }).click();
  await putOver(page, "Folder tree", "Drawer over the pages");
  await page.locator("#mode").getByRole("button", { name: "Try" }).click();
  const tog = page.locator("#app .ov-tog");
  const t = await tog.boundingBox();
  expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y).closest(".ov-tog"), [t.x + t.width / 2, t.y + t.height / 2])).toBe(true);
  await tog.click();
  await expect(page.locator("#app .side")).toHaveCount(0);
  await tog.click();
  await page.keyboard.press("Escape");
  await expect(page.locator("#app .side")).toHaveCount(0);

  await page.locator("#mode").getByRole("button", { name: "Edit" }).click();
  await page.locator("#app .bar:not(.topmenu) .hd").first().click();
  await expect(page.locator("#zones .zn.ovz")).toHaveText(["Float over the pages"]); // the toolbar's only choice
  await (await arrow(page, "Below Top menu")).click();
  await expect(page.locator("#zones .zn")).toHaveCount(0);

  // the empty centre group shows while dragging, so a button goes into it
  await dragItem(page, page.locator('#app .it[data-id="rotate"]'), at(page, "#app .bar:not(.topmenu) .bz-center"));
  await expect(page.locator('#app .bz-center [data-id="rotate"]')).toHaveCount(1);
});

test("on the Phone view a Properties card is a cover", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await putOver(page, "Properties", "Card over the pages");
  await page.locator("#vp").getByRole("button", { name: "Phone" }).click();
  await expect(page.locator("#app .props.ov-cover")).toHaveCount(1);
});

test("a block over the pages takes no room in the layout", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await page.evaluate(() => {
    localStorage.setItem("rmf-ui-lab-3", JSON.stringify({ tree: { d: "col", c: [{ d: "row", c: [{ bar: ["prev", "next"] }, { p: "props", o: "card" }] }, { d: "row", c: [{ d: "col", c: [{ p: "crumbs" }, { p: "side", o: "drawer" }] }, { p: "pages" }] }] } }));
  });
  await page.reload();
  await expect(page.locator("#app .bar").first()).not.toHaveClass(/(^|\s)v(\s|$)/);
  await expect(page.locator("#app .split")).toHaveCount(0);
});

test("a block over the pages: its ways and places in one list, and back in the layout; no help paragraphs; the mock shows the lab's build", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await expect(page.locator(".ctl p.sub")).toHaveCount(1); // only the way back to the app (the maintainer: no help text)
  await putOver(page, "Folder tree", "Float over the pages");
  const way = overRow(page, "Folder tree");
  await expect(way).toHaveValue("bottom-center");
  expect(await way.locator("option").evaluateAll((e) => e.map((o) => o.value))).toEqual(["dock", "drawer", "top-left", "top-center", "top-right", "middle-left", "middle-center", "middle-right", "bottom-left", "bottom-center", "bottom-right"]);
  await way.selectOption("drawer");
  await expect(way).toHaveValue("drawer");
  await expect(page.locator("#app .side.ov-drawer")).toHaveCount(1);
  await way.selectOption("dock");
  await expect(way).toHaveCount(0);
  await expect(page.locator("#app .ov")).toHaveCount(0);
  // the build is filled in (the real one on the server, "dev" without a build), the same in the mock
  const build = await page.locator("#labbuild").textContent();
  expect(build).not.toContain("%");
  await expect(page.locator("#app .ver")).toHaveText(build);
  // the page area keeps room for a scroll bar, as the app does: nothing moves when one appears
  expect(await page.locator("#app .pages").evaluate((el) => getComputedStyle(el).scrollbarGutter)).toBe("stable");
});

// the user's account with no settings (LAB step 5g: they follow the account, so a test that
// needs none clears what an earlier test of the same user saved; `{}` is not settings)
// (and this browser's copy, taken from the account when the app opened at login)
const noSettings = (page) => page.evaluate(async () => {
  await fetch("/ui/api/ui-settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: "{}" });
  localStorage.removeItem("rmfakecloud.layout");
});

test("Use in the app: the app in this browser takes the lab's layout; the account menu switches back (#165 step 3)", async ({ page }) => {
  await login(page);
  await noSettings(page);
  await page.goto("/documents");
  await expect(page.getByTestId("layout-badge")).toHaveCount(0);
  await page.locator("#userMenu").click();
  await expect(page.getByRole("button", { name: "From the lab", exact: true })).toHaveCount(0); // nothing handed over yet
  await page.keyboard.press("Escape");

  await page.goto("/ui-lab.html");
  await theme(page);
  await page.locator("#presets").getByRole("button", { name: "Paper" }).click();
  await page.getByRole("button", { name: "Use in the app" }).click();
  await expect(page.locator("#pmsg")).toContainText("now uses this layout");
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("rmfakecloud.layout")));
  expect(stored.use).toBe("lab");
  expect(stored.preset.format).toBe("rmfakecloud-ui-lab/4");
  expect(stored.preset.theme.font).toBe("serif");

  await page.goto("/documents");
  await expect(page.getByTestId("layout-badge")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.dataset.layout)).toBe("lab");
  await page.locator("#userMenu").click();
  await page.getByRole("button", { name: "Default", exact: true }).click();
  await expect(page.getByTestId("layout-badge")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.dataset.layout)).toBe("default");
  await page.reload();
  await expect(page.getByTestId("layout-badge")).toHaveCount(0); // the choice is kept
  await page.locator("#userMenu").click();
  await page.getByRole("button", { name: "From the lab", exact: true }).click();
  await expect(page.getByTestId("layout-badge")).toBeVisible();
});

test("the app ignores a stored layout that is not a lab preset", async ({ page }) => {
  await login(page);
  await noSettings(page);
  await page.evaluate(() => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "lab", preset: { format: "other", theme: {} } })));
  await page.goto("/documents");
  await expect(page.locator(".navbar")).toBeVisible();
  await expect(page.getByTestId("layout-badge")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.dataset.layout)).toBe("default");
  await page.evaluate(() => localStorage.setItem("rmfakecloud.layout", "{not json"));
  await page.reload();
  await expect(page.locator(".navbar")).toBeVisible();
  await expect(page.getByTestId("layout-badge")).toHaveCount(0);
});

test("picking a theme colour updates the preview live, without errors", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await theme(page);
  await page.locator("#t-b1").fill("#123456");
  expect(await page.locator("#app").evaluate((el) => el.style.getPropertyValue("--b1").trim())).toBe("#123456");
});

// LAB step 3: the top menu is a toolbar of menu items; they move, and the app follows their
// order and groups. All can be hidden (#256, #328)
test("the top menu's items move, and the app follows their order and groups", async ({ page }) => {
  await login(page);
  await page.goto("/ui-lab.html");
  await page.locator("summary", { hasText: "Toolbar buttons and menu items" }).click();
  const connect = page.locator('#items select[data-b="connect"]');
  await expect(connect.locator("option")).toHaveText(["Toolbar, left", "Toolbar, centre", "Toolbar, right", "Hidden"]);
  await expect(page.locator('#items select[data-b="brand"] option')).toHaveText(["Toolbar, left", "Toolbar, centre", "Toolbar, right", "Hidden"]);
  await expect(page.locator('#items select[data-b="rotate"] option')).toHaveText(["Toolbar, left", "Toolbar, centre", "Toolbar, right", "Hidden"]);
  await connect.selectOption("center");
  await expect(page.locator('#app .bar.topmenu .bz-center [data-id="connect"]')).toHaveCount(1);
  // Screen Share moved before Documents, as a button is moved
  await page.locator("#mode").getByRole("button", { name: "Edit" }).click();
  await dragItem(page, page.locator('#app .it[data-id="screenshare"]'), at(page, '#app .it[data-id="documents"]', "start"));
  const order = await page.locator("#app .bar.topmenu .it").evaluateAll((e) => e.map((x) => x.dataset.id));
  expect(order).toEqual(["brand", "screenshare", "documents", "integrations", "admin", "connect", "account"]);
  await page.getByRole("button", { name: "Use in the app" }).click();
  await expect(page.locator("#pmsg")).toContainText("now uses this layout");

  await page.goto("/documents");
  const links = page.locator("#topbar-menu .nav-link");
  await expect(links).toHaveText(["Screen Share", "Documents", "Integrations", "Admin", "Connect", /^e2e/]);
  // Connect sits in the middle: its centre near the bar's centre
  const bar = await page.locator("nav.navbar").boundingBox(), c = await page.locator('#topbar-menu .nav-link', { hasText: "Connect" }).boundingBox();
  expect(Math.abs(c.x + c.width / 2 - (bar.x + bar.width / 2))).toBeLessThan(bar.width / 4);
  // Default: the menu as it always was
  await page.locator("#userMenu").click();
  await page.getByRole("button", { name: "Default", exact: true }).click();
  await expect(links).toHaveText(["Documents", "Integrations", "Connect", "Screen Share", "Admin", /^e2e/]);
});

// review of #216: Admin alone in a group, for someone who is not an admin: no Admin and no
// empty group; the account menu stays on the right
test("Admin placed alone in a group stays hidden from someone who is not an admin", async ({ page }) => {
  await login(page, { admin: false });
  await page.goto("/ui-lab.html");
  await page.locator("summary", { hasText: "Toolbar buttons and menu items" }).click();
  await page.locator('#items select[data-b="admin"]').selectOption("center");
  await page.getByRole("button", { name: "Use in the app" }).click();
  await expect(page.locator("#pmsg")).toContainText("now uses this layout");
  await page.goto("/documents");
  await expect(page.getByTestId("layout-badge")).toBeVisible();
  await expect(page.locator("#topbar-menu .nav-link")).toHaveText(["Documents", "Integrations", "Connect", "Screen Share", /_user$/]);
  await expect(page.locator("#topbar-menu .navbar-nav")).toHaveCount(2); // left and right only
  const bar = await page.locator("nav.navbar").boundingBox(), me = await page.locator("#userMenu").boundingBox();
  expect(bar.x + bar.width - (me.x + me.width)).toBeLessThan(40);
});

test("Use in the app: the lab's theme colours the app; Default takes it off (#165 step 3, stage 2)", async ({ page }) => {
  await login(page);
  await page.goto("/documents");
  await expect(page.locator(".navbar")).toBeVisible();
  const look = () => page.evaluate(() => ({
    bg: getComputedStyle(document.body).backgroundColor,
    nav: getComputedStyle(document.querySelector(".navbar")).backgroundColor,
    scheme: document.documentElement.dataset.bsTheme,
    font: getComputedStyle(document.body).fontFamily,
  }));
  const before = await look();
  expect(before.scheme).toBe("dark");

  await page.goto("/ui-lab.html");
  await theme(page);
  await page.locator("#presets").getByRole("button", { name: "Paper" }).click();
  await page.getByRole("button", { name: "Use in the app" }).click();
  await page.goto("/documents");
  await expect(page.locator(".navbar")).toBeVisible();
  await expect.poll(async () => (await look()).bg).toBe("rgb(250, 248, 243)"); // Paper's background
  const paper = await look();
  expect(paper.nav).toBe("rgb(227, 226, 221)"); // Paper's anchor
  expect(paper.scheme).toBe("light");
  expect(paper.font).toContain("Georgia");

  await page.locator("#userMenu").click();
  await page.getByRole("button", { name: "Default", exact: true }).click();
  await expect.poll(look).toEqual(before); // the app's own look, exactly
});

// every resize line of a layout moves the blocks beside it (LAB step 2). The second layout
// is one the maintainer made (2026-12-19): folder tree and Properties stacked on the left,
// the toolbar beside the top menu and the path. Its theme is the "paper" one.
const STACKED = {
  format: "rmfakecloud-ui-lab/2",
  tree: { d: "col", c: [{ d: "row", c: [{ d: "col", c: [{ p: "nav" }, { p: "crumbs" }] }, { bar: ["thumbs", "prev", "next", "page", "count", "zminus", "zoom", "zplus", "rotate", "fitbtn", "layoutbtn", "view", "props", "export"] }] }, { d: "row", c: [{ d: "col", c: [{ p: "side" }, { p: "props" }], sz: [261, 559] }, { p: "thumbs" }, { p: "pages" }] }] },
  size: { side: 220, thumbs: 92, props: 240 },
  groups: { fit: "zoom", layout: "count", rotate: "button", thumbs: "button", props: "button" },
  lib: { view: "list", bar: "top", card: 130, sel: "bar" },
  align: { props: "right", export: "right" },
  theme: { b1: "#faf8f3", b2: "#efe9dc", f1: "#2a2723", f2: "#6b645a", ac: "#2f6f8f", cv: "#e9e4d8", nav: "#f1ece1", hov: 8, ring: 2, rad: 10, h: 36, fs: 15, style: "ghost", font: "serif", lines: 0, shadow: 1 },
};
for (const [name, lines] of [["the default layout", ["Resize Folder tree and blocks", "Thumbnails: more or fewer across", "Resize Page viewer and Properties"]], ["a stacked layout", ["Resize blocks and Toolbar", "Resize Folder tree and Properties", "Resize blocks and Page viewer", "Thumbnails: more or fewer across"]]]) {
  test(`${name}: each resize line moves the blocks beside it`, async ({ page }, info) => {
    await page.goto("/ui-lab.html");
    if (name !== "the default layout") {
      const file = info.outputPath("stacked.json");
      require("fs").writeFileSync(file, JSON.stringify(STACKED));
      await page.locator("#presetfile").setInputFiles(file);
    }
    const found = await page.locator("#app .split").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    expect([...found].sort()).toEqual([...lines].sort());
    // the line between the top menu and path column and the toolbar starts at its limit (the
    // toolbar as narrow as its buttons): it moves the other way, tested in "a row of strips"
    // the line beside Thumbnails steps whole thumbnails: its own tests (thumbs.spec.js)
    for (const label of lines.filter((l) => l !== "Resize blocks and Toolbar" && !l.startsWith("Thumbnails:"))) {
      const line = page.locator(`#app .split[aria-label="${label}"]`);
      const b = await line.boundingBox();
      const across = b.width < b.height; // a line between side-by-side blocks moves sideways
      // the two blocks the line shares between (not always its neighbours: Thumbnails standing
      // between them are stepped over): widths for side by side, heights for stacked
      const sizes = () => line.evaluate((el, across) => [el.dataset.a, el.dataset.b].map((i) => [...el.parentElement.children].find((x) => x.dataset.ci === i)).map((x) => Math.round(across ? x.getBoundingClientRect().width : x.getBoundingClientRect().height)), across);
      const before = await sizes();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2 + (across ? 40 : 0), b.y + b.height / 2 + (across ? 0 : 40), { steps: 5 });
      await page.mouse.up();
      const after = await sizes();
      expect(after[0], `${label}: the block before the line`).toBeGreaterThan(before[0]);
      expect(after[1], `${label}: the block after the line`).toBeLessThan(before[1]);
    }
  });
}

// 30 theme presets: a card each, dark then light; a card sets the whole theme and is marked
test("theme presets: a card each, grouped dark and light; a card sets the theme", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await theme(page);
  await expect(page.locator("#presets button")).toHaveCount(34);
  await expect(page.locator("#presets h3")).toHaveText(["Dark", "Light"]);
  await page.locator("#presets").getByRole("button", { name: "Harvest", exact: true }).click();
  await expect(page.locator('#presets button[data-p="harvest"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('#presets button[aria-pressed="true"]')).toHaveCount(1);
  expect(await page.locator("#app").evaluate((el) => getComputedStyle(el).getPropertyValue("--b1").trim())).toBe("#282828");
  await page.reload(); // kept
  await expect(page.locator('#presets button[data-p="harvest"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('#presets button[data-p="harvest"]')).toContainText("✓"); // marked in words too
  // from the keyboard: the focus stays on the card picked (the section opened again after the reload)
  await theme(page);
  await page.locator('#presets button[data-p="latte"]').focus();
  await page.keyboard.press("Enter");
  await expect(page.locator('#presets button[data-p="latte"]')).toBeFocused();
  await expect(page.locator('#presets button[data-p="latte"]')).toHaveAttribute("aria-pressed", "true");
});

// LAB step 5f A: the sizing rule shared with the app: the same layout, the same widths
const SIDE_THUMBS = {
  format: "rmfakecloud-ui-lab/3",
  tree: { d: "col", c: [{ bar: ["brand", "documents", "integrations", "connect", "screenshare", "admin", "account"] }, { d: "row", c: [{ d: "col", c: [{ p: "side" }, { p: "thumbs" }] }, { d: "col", c: [{ p: "crumbs" }, { bar: ["thumbs", "zoom", "export"] }, { p: "pages" }] }] }] },
  size: { side: 220, thumbs: 92, props: 240 },
  groups: { fit: "zoom", layout: "view", rotate: "view", thumbs: "button", props: "view" },
  align: {},
  theme: {},
};
test("one sizing rule: the folder tree and Thumbnails stacked keep 220 px in the lab, as in the app (#233)", async ({ page }, info) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/ui-lab.html");
  const file = info.outputPath("stacked.json");
  require("fs").writeFileSync(file, JSON.stringify(SIDE_THUMBS));
  await page.locator("#presetfile").setInputFiles(file);
  const side = page.locator('#app [data-part="side"]');
  await expect(side).toBeVisible();
  const col = await side.locator("xpath=ancestor::div[contains(@class,'box')][1]").boundingBox();
  expect(Math.abs(col.width - 220)).toBeLessThan(4);
});

// LAB step 5e: one layout per kind of screen, one theme
test("views: each kind of screen keeps its own layout; the theme is shared; a view never made shows desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/ui-lab.html");
  await page.locator("summary", { hasText: "Library" }).click();
  await page.locator("#vp").getByRole("button", { name: "Tablet" }).click();
  await expect(page.locator("#l-view")).toHaveValue("list"); // never made: the desktop layout
  await page.locator("#vp").getByRole("button", { name: "Phone" }).click();
  await page.locator("#l-view").selectOption("grid");
  await page.locator("summary", { hasText: /^Theme$/ }).click();
  await page.locator("#presets").getByRole("button", { name: "Paper" }).click();
  await page.locator("#vp").getByRole("button", { name: "Desktop" }).click();
  await expect(page.locator("#l-view")).toHaveValue("list");
  await expect(page.locator("#out")).toContainText("Library: list");
  await page.locator("#vp").getByRole("button", { name: "Phone" }).click();
  await expect(page.locator("#l-view")).toHaveValue("grid");
  // kept in the file: three views at most, one theme
  await page.getByRole("button", { name: "Use in the app" }).click();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("rmfakecloud.layout")));
  expect(stored.preset.views.phone.lib.view).toBe("grid");
  expect(stored.preset.views.desktop.lib.view).toBe("list");
  expect(stored.preset.views.tablet).toBeUndefined();
  expect(stored.preset.views.desktop.theme).toBeUndefined();
  expect(stored.preset.theme.font).toBe("serif"); // Paper, chosen in the phone view, for all
  // after a reload: the same
  await page.reload();
  await expect(page.locator("#l-view")).toHaveValue("grid");
  // Undo goes back to the view its change was made on
  await page.locator("summary", { hasText: /^Library$/ }).click();
  await page.locator("#l-view").selectOption("list");
  await page.locator("#vp").getByRole("button", { name: "Desktop" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator('#vp button[data-v="phone"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#l-view")).toHaveValue("grid");
});

test("on a phone: the lab opens on its Phone view; its settings open over the preview", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/ui-lab.html");
  await expect(page.locator('#vp button[data-v="phone"]')).toHaveAttribute("aria-pressed", "true"); // in the closed settings
  await expect(page.locator("aside.ctl")).toBeHidden();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.locator("aside.ctl")).toBeVisible();
  await page.getByRole("button", { name: "Close settings" }).click();
  await expect(page.locator("aside.ctl")).toBeHidden();
});

// LAB step 5g: the settings follow the account to every browser and device
test("settings follow the account: Use in the app on one browser, another browser of the same user shows them", async ({ page, browser }) => {
  const logOut = async () => {
    await page.locator("#userMenu").click();
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page.getByPlaceholder("Username")).toBeVisible();
  };
  await login(page, { admin: false }); // the second user: no settings on the account
  await noSettings(page);
  await logOut();
  await login(page);
  await page.goto("/ui-lab.html");
  await page.locator("summary", { hasText: /^Theme$/ }).click();
  await page.locator("#presets").getByRole("button", { name: "Paper" }).click();
  await page.getByRole("button", { name: "Use in the app" }).click();
  // the app sends what the lab saved (the lab page makes no requests)
  await page.goto("/documents");
  await expect.poll(() => page.evaluate(async () => {
    const r = await fetch("/ui/api/ui-settings");
    return r.status === 200 ? (await r.json()).preset?.theme?.font ?? null : null; // `{}` until sent
  })).toBe("serif");
  // another browser (a phone, say): same user, nothing saved there before
  const other = await browser.newContext();
  const phone = await other.newPage();
  await login(phone);
  await phone.goto("/documents");
  await expect.poll(() => phone.evaluate(() => document.documentElement.dataset.layout)).toBe("lab");
  const kept = await phone.evaluate(() => JSON.parse(localStorage.getItem("rmfakecloud.layout")));
  expect(kept.preset.theme.font).toBe("serif");
  await other.close();
  // signed out: the next user of this browser does not see them
  await logOut();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("rmfakecloud.layout"))).toBeNull();
  await login(page, { admin: false });
  await page.goto("/documents");
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.layout)).toBe("default");
  // the first user's account left without settings for the next tests of this file
  await logOut();
  await login(page);
  await noSettings(page);
});

test("hide while reading: a block's choice in the lab; in Try, scrolling the pages folds it (#251)", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto("/ui-lab.html");
  await page.locator("summary", { hasText: "Hide while reading" }).click();
  const rows = page.locator("#hides .row");
  const box = (name) => rows.filter({ hasText: name }).locator("input");
  const kept = () => page.evaluate(() => localStorage.getItem("rmf-ui-lab-3"));
  // a desktop screen: nothing hides until chosen; the Phone screen hides its bars by itself
  await expect(page.locator("#hides input:checked")).toHaveCount(0);
  await page.locator("#vp").getByRole("button", { name: "Phone" }).click();
  await expect(box("Top menu")).toBeChecked();
  await expect(box("Path")).toBeChecked();
  await expect(rows.filter({ hasText: "Folder tree" })).toHaveCount(0); // a drawer there: opened on demand
  await page.locator("#vp").getByRole("button", { name: "Desktop" }).click();
  // a choice taken back leaves none: the Phone screen keeps what it does by itself
  await box("Path").check();
  expect(await kept()).toContain('"hide":true');
  await box("Path").uncheck();
  expect(await kept()).not.toContain('"hide"');
  await box("Folder tree").check();
  await box("Path").check();
  await expect(page.locator("#app .box[data-hide]")).toHaveCount(2);

  await page.locator("#mode").getByRole("button", { name: "Try" }).click();
  const side = page.locator('#app [data-part="side"]'), path = page.locator('#app [data-part="crumbs"]');
  const pages = page.locator("#app .pages");
  const more = () => pages.evaluate((el) => { const d = document.createElement("div"); d.style.cssText = "height:3000px;flex:none;width:1px"; el.appendChild(d); });
  const to = async (y) => { await pages.evaluate((el, y) => el.scrollTo(0, y), y); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); };
  await expect(side).toBeVisible();
  await more();
  await to(10);
  await to(300);
  await expect(side).toBeHidden();
  await expect(path).toBeHidden();
  await expect(page.locator("#app .split[data-split]").first()).toBeHidden(); // the line beside the folder tree
  await expect(page.locator("#app .topmenu")).toBeVisible(); // not chosen: it stays
  // the end of the document: the taller page area moves the scroll by itself; the blocks
  // stay folded (they used to fold and come back for ever)
  await to(1e6);
  const marks = [];
  for (let i = 0; i < 8; i++) { await page.waitForTimeout(120); marks.push(await page.locator("#app").getAttribute("data-viewer-bars")); }
  expect(new Set(marks).size).toBe(1);
  // a tap on the pages brings them back; so does leaving for the library
  await pages.click({ position: { x: 5, y: 5 } });
  await expect(side).toBeVisible();
  await more();
  await page.waitForTimeout(450); // past the quiet time after a change (reading.js QUIET)
  await to(10);
  await to(300);
  await expect(side).toBeHidden();
  await page.locator("#screen").getByRole("button", { name: "Library" }).click();
  await expect(page.locator('#app [data-part="side"]')).toBeVisible();
});

// buttons and menus made by the user, with functions chosen for them (#256, step 1)
const mode = (page, name) => page.locator("#mode").getByRole("button", { name }).click();
const screen = (page, name) => page.locator("#screen").getByRole("button", { name }).click();
const topIds = (page) => page.locator("#app .bar.topmenu .it").evaluateAll((e) => e.map((x) => x.dataset.id));
const add = async (page, ...fns) => { for (const f of fns) await page.locator("#mk-add").selectOption(f); };

test("a made button: one function runs, several open a list, grey where it cannot work (#256)", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await make(page, "#newbutton", "Turn");
  const button = page.locator('#app button[data-dd="dd1"]');
  await expect(button).toHaveAttribute("aria-label", "Turn"); // drawn, with an icon
  await expect(button.locator("svg")).toBeVisible();
  await add(page, "rotate");
  await expect(page.locator("#mk-does")).toHaveText("Pressed, it runs: Rotate.");
  await mode(page, "Try");
  await button.click();
  await expect(page.locator("#app .pages .pg").first()).toHaveAttribute("style", /rotate\(90deg\)/);
  await screen(page, "Library");
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await screen(page, "Viewer");
  // several functions: a list, a set of choices with the one that is on ticked
  await add(page, "fit", "screenshare", "selectall");
  await button.click();
  await expect(page.locator("#app .fnrow")).toHaveText(["Rotate", "Whole page✓", "Width", "Height", "Tablet size (100 %)", "Screen Share", "Select all"]);
  await expect(page.locator('#app .fnrow[data-fn="selectall"]')).toHaveAttribute("aria-disabled", "true");
  await page.locator('#app .fnrow[data-fn="screenshare"]').click();
  await expect(page.locator("#app .site h2")).toHaveText("Screen Share");
  await screen(page, "Viewer");
  await expect(page.locator("#app .ddl")).toHaveCount(0);
  // the look, and the order of the functions; all kept after a reload
  await page.locator("#mk-look").selectOption("both");
  await expect(button).toContainText("Turn");
  await page.getByRole("button", { name: "Move Screen Share up" }).click();
  await page.reload();
  await expect(page.locator("#made .calls li > span")).toHaveText(["Rotate", "Screen Share", "Fit: all choices", "Select all"]);
  await expect(button).toContainText("Turn");
});

test("a made menu starts as text; entries are dragged into it among its functions (#256)", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await make(page, "#newmenu", "Tools");
  await expect(page.locator('#app span[data-dd="dd1"]')).toHaveText("Tools ▾");
  await expect(page.locator("#mk-look")).toHaveValue("text");
  await add(page, "admin", "rotate"); // the function Admin beside the entry Admin
  await dragItem(page, page.locator('#app .it[data-id="connect"]'), at(page, '#app .it[data-id="dd1"]'));
  await dragItem(page, page.locator('#app .it[data-id="admin"]'), at(page, '#app .it[data-id="dd1"]'));
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("rmf-ui-lab-3")).menus.dd1.items);
  expect(kept).toEqual(["fn:admin", "fn:rotate", "connect", "admin"]);
  // the menu removed: its entries go back to the toolbar, its functions go with it
  await page.locator('#app [data-rmdd="dd1"]').click();
  expect([...(await topIds(page))].sort()).toEqual(["account", "admin", "brand", "connect", "documents", "integrations", "screenshare"]);
});

test("any entry can be hidden, stays hidden, and the lab says when no way out is left (#256)", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await dragItem(page, page.locator('#app .it[data-id="screenshare"]'), at(page, "#tray"));
  await expect(page.locator("#tray")).toHaveText("Screen Share");
  await expect(page.locator("#noway")).toHaveText("");
  await page.locator('#app .it[data-id="account"]').focus();
  await page.keyboard.press("Delete");
  await expect(page.locator("#noway")).toContainText("No button for Log out, Appearance lab, Layout");
  await page.reload();
  expect(await topIds(page)).toEqual(["brand", "documents", "integrations", "connect", "admin"]);
  // a function is a way out too, once its button is in a toolbar
  await make(page, "#newbutton", "Leave");
  await add(page, "logout", "lab", "use-default");
  await expect(page.locator("#noway")).toHaveText("");
  await page.locator("#mk-at").selectOption("off");
  await expect(page.locator("#noway")).toContainText("Log out");
  await page.reload();
  await expect(page.locator("#tray .it")).toHaveText(["Screen Share", "Account menu", "Leave"]);
  // the default template is not changed
  await page.locator("#reset").click();
  expect(await topIds(page)).toEqual(["brand", "documents", "integrations", "connect", "screenshare", "admin", "account"]);
});

// step 2: the app draws them. `design` is made in the lab, then used in the app
async function useInApp(page, design) {
  await login(page);
  await page.goto("/ui-lab.html");
  await design();
  await page.getByRole("button", { name: "Use in the app" }).click();
  await expect(page.locator("#pmsg")).toContainText("now uses this layout");
}
const topbar = (page) => page.locator("#topbar-menu");

test("the app: an entry hidden in the lab is gone, a made button for it opens its page; Default has it back (#256)", async ({ page }) => {
  await useInApp(page, async () => {
    await dragItem(page, page.locator('#app .it[data-id="screenshare"]'), at(page, "#tray"));
    await make(page, "#newbutton", "Share");
    await add(page, "screenshare");
  });
  await page.goto("/documents");
  await expect(topbar(page).getByText("Screen Share")).toHaveCount(0);
  const share = topbar(page).getByRole("button", { name: "Share" });
  await expect(share.locator("svg")).toBeVisible(); // drawn with its icon
  // the app changes the layout (list to grid): what was hidden in the lab stays so in it
  await page.getByRole("button", { name: "Show as grid" }).click();
  await expect.poll(() => page.evaluate(() => { const d = JSON.parse(localStorage.getItem("rmfakecloud.layout")).preset.views.desktop; return [d.lib.view, d.hidden]; })).toEqual(["grid", ["screenshare"]]);
  await share.click();
  await expect(page).toHaveURL(/\/screenshare$/);
  await page.locator("#userMenu").click();
  await page.getByRole("button", { name: "Default", exact: true }).click();
  await expect(topbar(page).getByText("Screen Share", { exact: true })).toHaveCount(1);
});

test("the app: a made menu of viewer functions, grey in the library, works on the open document from the top menu (#256)", async ({ page }) => {
  await useInApp(page, async () => {
    await make(page, "#newmenu", "Tools");
    await add(page, "rotate", "layout", "thumbs", "pdf", "props", "logout");
  });
  await page.goto("/documents");
  const tools = topbar(page).getByRole("button", { name: "Tools" }), rows = topbar(page).locator(".dropdown-menu.show .dropdown-item");
  const row = (name) => topbar(page).locator(".dropdown-menu.show .dropdown-item", { hasText: name });
  await tools.click();
  await expect(rows).toHaveText(["Rotate", "One page", "Continuous", "Two pages", "Thumbnails", "Download PDF", "Properties", "Log out"]);
  await expect(row("Rotate")).toBeDisabled();
  await expect(row("Log out")).toBeEnabled();
  await page.keyboard.press("Escape");
  const name = `made-${Date.now()}`;
  await upload(page, name);
  await page.getByText(name).first().click();
  await expect(page.locator("canvas").first()).toBeVisible();
  // open at the start (#330): closed, and opened again
  const props = page.getByTestId("viewer-properties"), thumbs = page.getByTestId("viewer-thumbnails");
  await expect(props).toBeVisible();
  await tools.click();
  await row("Properties").click();
  await expect(props).toHaveCount(0);
  await tools.click();
  await row("Properties").click();
  await expect(props).toBeVisible();
  await tools.click();
  await expect(row("Properties")).toHaveAttribute("aria-checked", "true");
  await row("Two pages").click();
  await tools.click();
  await expect(row("Two pages")).toHaveAttribute("aria-checked", "true");
  const [file] = await Promise.all([page.waitForEvent("download"), row("Download PDF").click()]);
  expect(file.suggestedFilename()).toBe(`${name}.pdf`);
  await tools.click();
  await expect(row("Thumbnails")).toHaveAttribute("aria-checked", "true");
  await row("Thumbnails").click();
  await expect(thumbs).toHaveCount(0);
});

test("the app: made buttons sort the list, search the folders, and open My Files and the Trash (#316)", async ({ page }) => {
  await useInApp(page, async () => {
    for (const [name, f] of [["Order", "sort"], ["Find", "search"], ["Home", "myfiles"], ["Bin", "gotrash"]]) {
      await make(page, "#newbutton", name);
      await add(page, f);
    }
  });
  await page.goto("/documents");
  const press = (name) => topbar(page).getByRole("button", { name, exact: true }).click();
  const row = (name) => topbar(page).locator(".dropdown-menu.show .dropdown-item", { hasText: name });
  const stamp = Date.now(), b = `order-b-${stamp}`, c = `order-c-${stamp}`;
  await upload(page, b, c);
  const names = async () => (await page.locator(".filelist-item .filename").allTextContents()).filter((n) => n.includes(stamp));
  const heading = (name) => page.locator(".filelist-header-cell", { hasText: name });
  await expect.poll(names).toEqual([b, c]);
  // the order that is on, picked again: turned around; the headings and the button say the same
  await press("Order");
  await expect(row("Name")).toHaveAttribute("aria-checked", "true");
  await expect(row("Name")).toContainText("\u2191");
  await row("Name").click();
  await expect.poll(names).toEqual([c, b]);
  await expect(heading("Name")).toContainText("\u2193");
  await heading("Last Modified").click();
  await expect(heading("Last Modified")).toContainText("\u2193"); // newest first
  await press("Order");
  await expect(row("Last Modified")).toHaveAttribute("aria-checked", "true");
  await row("Name").click();
  await expect.poll(names).toEqual([b, c]);
  // the Trash and back; from an open document too, where there is no list to sort
  await press("Bin");
  await expect(page).toHaveURL(/\/documents\/trash$/);
  await press("Home");
  await expect(page).toHaveURL(/\/documents$/);
  await page.getByText(b).first().click();
  await expect(page.locator("canvas").first()).toBeVisible();
  await press("Order");
  await expect(row("Name")).toBeDisabled();
  await page.keyboard.press("Escape");
  await press("Home");
  await expect(page.locator(".filelist-item").first()).toBeVisible();
  // the search: with the folder tree hidden, the tree and its search box, ready to type in
  const box = page.getByRole("textbox", { name: "Folder name" }), tree = page.getByTestId("sidebar");
  await page.getByRole("button", { name: "Folders", exact: true }).click();
  await expect(tree).toHaveCount(0);
  await press("Find");
  await expect(box).toBeFocused();
  await press("Find"); // and away again, as with the tree's own button
  await expect(box).toHaveCount(0);
  await expect(tree).toBeVisible();
  // on a phone the folder tree is a drawer
  await page.setViewportSize({ width: 390, height: 800 });
  await page.locator(".navbar-toggler").click();
  await press("Find");
  await expect(tree).toHaveAttribute("data-open", "true");
  await expect(box).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(tree).not.toHaveAttribute("data-open", "true");
});

test("the app: items placed in a toolbar are drawn there, on both pages; elsewhere in the top menu (#256)", async ({ page }) => {
  await useInApp(page, async () => {
    await make(page, "#newbutton", "Turn");
    await add(page, "rotate");
    await dragItem(page, page.locator('#app .it[data-id="dd1"]'), at(page, '#app .it[data-id="rotate"]', "end"));
    await dragItem(page, page.locator('#app .it[data-id="account"]'), at(page, '#app .it[data-id="dd1"]', "end"));
  });
  await page.goto("/documents");
  const bar = page.getByTestId("layout-toolbar");
  await expect(bar.getByRole("button", { name: "Turn" })).toBeDisabled(); // the library: no page to turn
  await expect(bar.locator("#userMenu")).toBeVisible();
  await expect(topbar(page).locator("#userMenu")).toHaveCount(0);
  const name = `turn-${Date.now()}`;
  await upload(page, name);
  await page.getByText(name).first().click();
  const canvas = page.locator("canvas").first();
  await expect(canvas).toBeVisible();
  const before = await canvas.boundingBox();
  await bar.getByRole("button", { name: "Turn" }).click();
  await expect.poll(async () => { const b = await canvas.boundingBox(); return b && b.width > b.height; }).toBe(before.width < before.height);
  await page.goto("/integrations"); // a page without toolbars
  await expect(topbar(page).locator("#userMenu")).toBeVisible();
});
test("a made item's settings: a click right after typing the name counts; moving by keyboard keeps to one function (#256)", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await make(page, "#newbutton", "One");
  await add(page, "prev", "next", "rotate");
  await page.locator("#mk-name").fill("Two");
  await page.locator("#mk-i-eye").click(); // no Enter first
  await expect(page.locator("#mk-i-eye")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#mk-name")).toHaveValue("Two");
  await expect(page.locator('#app button[data-dd="dd1"]')).toHaveAttribute("aria-label", "Two");
  await page.getByRole("button", { name: "Move Rotate up" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.locator("#made .calls li > span")).toHaveText(["Rotate", "Previous page", "Next page"]);
  await expect(page.getByRole("button", { name: "Move Rotate down" })).toBeFocused();
});

test("a made item's long list stays inside the preview, wide and on the Phone view (#256)", async ({ page }) => {
  await page.goto("/ui-lab.html");
  // (polled: the preview changes width over a moment when the view changes)
  const inside = () => expect.poll(() => page.evaluate(() => {
    const [l, a] = ["#app .ddl", "#app"].map((q) => document.querySelector(q).getBoundingClientRect());
    return document.querySelector("#frame").getAnimations().length === 0 && l.left >= a.left && l.right <= a.right && l.top >= a.top && l.bottom <= a.bottom;
  })).toBe(true);
  await make(page, "#newbutton", "All");
  const all = await page.locator("#mk-add option").evaluateAll((o) => o.map((x) => x.value).filter(Boolean));
  await add(page, ...all);
  await mode(page, "Try");
  for (const view of ["Desktop", "Phone"]) {
    await page.locator("#vp").getByRole("button", { name: view }).click();
    if (!(await page.locator("#app .ddl").count())) await page.locator('#app [data-dd="dd1"]').click();
    await inside();
    const last = page.locator('#app .fnrow[data-fn="rmdoc"]'); // reached by scrolling the list
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    await inside();
  }
});

test("a hidden made item can be removed; the entries it held stay in Hidden buttons (#256)", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await make(page, "#newmenu", "Box");
  await dragItem(page, page.locator('#app .it[data-id="connect"]'), at(page, '#app .it[data-id="dd1"]'));
  await page.locator("#mk-at").selectOption("off");
  await expect(page.locator("#tray .it")).toHaveText(["Box"]);
  await expect(page.locator('#items .it[data-id="connect"] .loc')).toHaveText("in Box ▾ (hidden)");
  await page.getByRole("button", { name: "Remove this item" }).click();
  await expect(page.locator("#tray .it")).toHaveText(["Connect"]);
  await expect(page.locator("#made")).toBeEmpty();
});

test("no way out is said for every view; a preset file keeps what is hidden (#256)", async ({ page }, info) => {
  await page.goto("/ui-lab.html");
  const view = (name) => page.locator("#vp").getByRole("button", { name }).click();
  await view("Phone");
  await page.locator('#app .it[data-id="account"]').focus();
  await page.keyboard.press("Delete");
  await view("Desktop");
  await expect(page.locator("#noway")).toContainText("Log out, Appearance lab, Layout (Phone view)");
  const [file] = await Promise.all([page.waitForEvent("download"), page.locator("#savep").click()]);
  const saved = info.outputPath("saved.json");
  await file.saveAs(saved);
  await page.locator("#reset").click();
  await expect(page.locator("#noway")).not.toContainText("Desktop");
  await page.locator("#presetfile").setInputFiles(saved);
  await expect(page.locator("#pmsg")).toContainText("Loaded saved.json");
  await view("Phone");
  await expect(page.locator("#tray .it")).toHaveText(["Account menu"]);
});

test("Download is one function: a button for it works on the open document and on the one selected (#256)", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await make(page, "#newbutton", "Get");
  await add(page, "pdf");
  await mode(page, "Try");
  const button = page.locator('#app [data-dd="dd1"]');
  await button.click();
  await expect(page.locator("#said")).toHaveText("In the app: Download PDF");
  await screen(page, "Library");
  await expect(button).toHaveAttribute("aria-disabled", "true"); // no document yet
  await page.locator("#app").getByLabel("Select Folder A").click(); // a folder cannot be downloaded
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await page.locator("#app").getByLabel("Select Folder A").click();
  await page.locator("#app").getByLabel("Select Sample document").click();
  await expect(button).not.toHaveAttribute("aria-disabled", "true");
});

test("the lab's list works as the app's: checkboxes select, a click opens, headings and a made button sort (#316)", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await make(page, "#newbutton", "Order");
  await add(page, "sort");
  await make(page, "#newbutton", "Home");
  await page.locator("#mk-look").selectOption("icon");
  await page.locator("#mk-i-home").click();
  await add(page, "myfiles");
  await mode(page, "Try");
  await screen(page, "Library");
  const app = page.locator("#app"), names = () => app.locator(".lrow .n").allTextContents();
  const all = app.locator(".chk input"), state = () => all.evaluate((i) => [i.checked, i.indeterminate]);
  // nothing, some, all: folders count too
  expect(await state()).toEqual([false, false]);
  await app.getByLabel("Select Folder A").click();
  await app.getByLabel("Select Sketches").click();
  await expect(app.locator(".chk")).toHaveText("2 selected");
  expect(await state()).toEqual([false, true]);
  await all.click();
  await expect(app.locator(".chk")).toHaveText("8 selected");
  expect(await state()).toEqual([true, false]);
  await app.locator(".chk").click();
  await expect(app.locator(".chk")).toHaveText("Select all");
  // folders first, by name; then by size, largest first; the same again turns it around
  expect((await names()).slice(0, 3)).toEqual(["Folder A", "Folder B", "Meeting notebook"]);
  const size = app.locator(".ddl").getByRole("button", { name: "Size" });
  await app.locator('[data-dd="dd1"]').click();
  await size.click();
  expect((await names()).slice(0, 3)).toEqual(["Folder B", "Folder A", "Sample document"]);
  await app.locator('[data-dd="dd1"]').click();
  await expect(size).toContainText("\u2193");
  await size.click();
  expect((await names()).slice(0, 3)).toEqual(["Folder A", "Folder B", "Reading list"]);
  await app.locator(".lhead").getByText("Name").click(); // the heading, the same order
  expect((await names())[2]).toBe("Meeting notebook");
  // a click beside the checkbox opens the document; the made button goes back to the list
  await app.locator(".lrow", { hasText: "Sample book" }).click();
  await expect(app.locator(".pages")).toBeVisible();
  await expect(app.locator('[data-dd="dd2"] svg')).toBeVisible();
  await app.locator('[data-dd="dd2"]').click();
  await expect(app.locator(".lrow").first()).toBeVisible();
});

test("the app: a text menu or button looks like the entries beside it, whatever the theme's buttons (#256)", async ({ page }) => {
  await useInApp(page, async () => {
    await theme(page);
    await page.locator("#t-style").selectOption("outline");
    await make(page, "#newmenu", "Words");
    await add(page, "connect", "logout");
    await make(page, "#newmenu", "One");
    await add(page, "connect");
  });
  for (const at of ["/documents", "/integrations"]) {
    await page.goto(at);
    const look = (l) => l.evaluate((e) => { const c = getComputedStyle(e); return [c.borderTopColor === "rgba(0, 0, 0, 0)" || c.borderTopWidth === "0px", c.fontSize, c.color]; });
    const beside = await look(topbar(page).locator("#userMenu"));
    expect(beside[0]).toBe(true); // no border
    for (const name of ["Words", "One"]) expect(await look(topbar(page).getByRole("button", { name })), name).toEqual(beside);
  }
});

// a design given to the app as it is saved, for a test that is not about making it
const setApp = (page, desktop) => page.evaluate((d) => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "lab", pending: true, uid: JSON.parse(localStorage.getItem("currentUser")).UserID,
  preset: { format: "rmfakecloud-ui-lab/4", theme: {}, views: { desktop: d } } })), desktop);
const giveApp = async (page, desktop) => {
  await login(page);
  await setApp(page, desktop);
};

// Properties in the app (#155), where the layout puts the block; the details are the open document's
const PROPS_BARS = [{ bar: ["brand", "documents", "account"] }, { bar: ["prev", "next", "page", "props"] }];
const openInLayout = async (page, body) => {
  await giveApp(page, { tree: { d: "col", c: [PROPS_BARS[0], ...body(PROPS_BARS[1])] } });
  await page.goto("/documents");
  const name = `props-${Date.now()}`;
  await uploadPdf(page, name, pdfPages(3, 595, 842)); // A4 in PDF points
  await page.getByText(name).first().click();
  await expect(page.locator("canvas").first()).toBeVisible();
  const panel = page.getByTestId("viewer-properties"), button = page.getByRole("button", { name: "Properties", exact: true });
  return { name, panel, button, pages: page.getByTestId("viewer-page") };
};
const fieldOf = (panel, group, name) => panel.getByRole("region", { name: group }).locator("dt", { hasText: new RegExp(`^${name}$`) }).locator("xpath=following-sibling::dd");

test("the app: Properties under the folder tree shows the open document's details; its columns follow the line; closed, it takes no room (#155)", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 950 });
  const { name, panel, button, pages } = await openInLayout(page, (bar) => [{ d: "row", c: [{ d: "col", c: [{ p: "side" }, { p: "props" }] }, { d: "col", c: [{ p: "crumbs" }, bar, { p: "pages" }] }] }]);
  await expect(panel).toBeVisible(); // open at the start (#330)
  await button.click();
  await expect(panel).toHaveCount(0);
  const tree = page.getByTestId("sidebar"), full = (await tree.boundingBox()).height;
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect(fieldOf(panel, "Document", "Type")).toHaveText("PDF");
  await expect(fieldOf(panel, "Document", "Pages")).toHaveText("3");
  await expect(fieldOf(panel, "Document", "Folder")).toHaveText("My Files");
  await expect(fieldOf(panel, "PDF file", "Page size")).toHaveText("210 × 297 mm");
  await expect(panel.getByRole("region", { name: "Book" })).toHaveCount(0); // no value, no row, no group
  const one = await fieldsOf(page, panel), t = await tree.boundingBox(), p = await panel.boundingBox();
  expect(one).toMatchObject({ nextTo: false, aligned: true, scrolls: false, faults: [] });
  expect(one.cols[0]).toHaveLength(1);
  expect(p.y).toBeGreaterThanOrEqual(t.y + t.height);
  expect(p.x + p.width).toBeLessThanOrEqual((await pages.boundingBox()).x + 1);
  // the line pulled wider, before it is let go: lower, with more columns or the groups next to
  // each other (which one depends on the width of the system's letters)
  const line = await page.getByRole("separator", { name: "Resize blocks and blocks" }).boundingBox(), x = line.x + line.width / 2, y = line.y + line.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 260, y, { steps: 5 });
  await expect.poll(async () => (await fieldsOf(page, panel)).high).toBeLessThan(one.high * 0.8);
  expect((await fieldsOf(page, panel)).faults).toEqual([]);
  await page.mouse.up();
  await panel.getByRole("button", { name: "Close properties" }).click();
  await expect(panel).toHaveCount(0);
  await expect.poll(async () => (await tree.boundingBox()).height).toBe(full);
  // not in the library, nor its button
  await button.click();
  await page.getByRole("button", { name: "Back to the folder" }).click();
  await expect(page.getByText(name).first()).toBeVisible();
  await expect(panel).toHaveCount(0);
  await expect(button).toHaveCount(0);
});

test("the app: Properties under the pages lies in several columns; as a card it floats at the right; on a phone it covers the pages (#155)", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 950 });
  const { panel, button, pages } = await openInLayout(page, (bar) => [{ d: "row", c: [{ p: "side" }, { d: "col", c: [{ p: "crumbs" }, bar, { p: "pages" }, { p: "props" }] }] }]);
  await expect(fieldOf(panel, "Document", "Type")).toHaveText("PDF");
  const lying = await fieldsOf(page, panel), a = await pages.boundingBox(), p = await panel.boundingBox();
  expect(lying).toMatchObject({ nextTo: true, scrolls: false, faults: [] });
  expect(p.y).toBeGreaterThanOrEqual(a.y + a.height - 1);
  const at = page.url();
  await setApp(page, { size: { props: 260 }, tree: { d: "col", c: [PROPS_BARS[0], { d: "row", c: [{ p: "side" }, { d: "col", c: [{ p: "crumbs" }, PROPS_BARS[1], { d: "row", c: [{ p: "pages" }, { p: "props", o: "card" }] }] }] }] } });
  await page.goto(at);
  await button.click();
  await expect(fieldOf(panel, "Document", "Type")).toHaveText("PDF");
  const card = await panel.boundingBox(), over = await pages.boundingBox();
  expect(Math.abs(card.width - 260)).toBeLessThan(4);
  expect(over.x + over.width - (card.x + card.width)).toBeLessThan(20);
  expect(card.y).toBeGreaterThan(over.y);
  expect((await fieldsOf(page, panel)).faults).toEqual([]);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(at);
  await button.click();
  await expect(fieldOf(panel, "Document", "Type")).toHaveText("PDF");
  const cover = await panel.boundingBox(), under = await pages.boundingBox();
  expect(Math.abs(cover.width - under.width)).toBeLessThan(4);
  expect(cover.height).toBeGreaterThanOrEqual(under.height - 4);
  expect((await fieldsOf(page, panel)).faults).toEqual([]);
  await panel.getByRole("button", { name: "Close properties" }).click();
  await expect(panel).toHaveCount(0);
});

test("the app: a floating top menu is the app's top menu, not a toolbar over the pages (#256)", async ({ page }) => {
  await giveApp(page, { tree: { d: "col", c: [{ bar: ["brand", "documents", "account"], o: "float" }, { p: "crumbs" }, { p: "pages" }] } });
  await page.goto("/documents");
  await expect(topbar(page).locator("#userMenu")).toBeVisible();
  await expect(page.getByTestId("folder-page")).toBeVisible();
  await expect(page.getByTestId("layout-float")).toHaveCount(0);
});

test("the app on a phone: a toolbar's items stay on the screen; a pick closes the top menu; the folder tree's button says if it is open (#256)", async ({ page }) => {
  await giveApp(page, {
    tree: { d: "col", c: [{ bar: ["brand", "dd1", "dd2"] }, { p: "side" }, { p: "crumbs" }, { bar: ["rotate", "documents", "integrations", "connect", "admin", "account"] }, { p: "pages" }] },
    menus: { dd1: { name: "Tree", items: ["fn:tree"] }, dd2: { name: "Share", items: ["fn:screenshare"] } }, align: {},
  });
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/documents");
  const bar = page.getByTestId("layout-toolbar");
  for (const l of [bar.locator("#userMenu"), bar.getByText("Integrations")]) {
    const b = await l.boundingBox();
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(390);
  }
  await bar.locator("#userMenu").click();
  await expect(page.getByRole("button", { name: "Log out" })).toBeInViewport();
  await page.keyboard.press("Escape");
  await page.locator(".navbar-toggler").click();
  await expect(topbar(page).getByRole("button", { name: "Tree" })).toHaveAttribute("aria-pressed", "false"); // a closed drawer
  await topbar(page).getByRole("button", { name: "Share" }).click();
  await expect(page).toHaveURL(/\/screenshare$/);
  await expect(topbar(page)).toBeHidden();
});

test("the app: a document that cannot be shown can be downloaded from a made button; the account menu is there when the library fails (#256)", async ({ page }) => {
  await useInApp(page, async () => {
    await make(page, "#newmenu", "Get");
    await add(page, "pdf");
    await make(page, "#newmenu", "Turn");
    await add(page, "rotate");
    await dragItem(page, page.locator('#app .it[data-id="account"]'), at(page, '#app .it[data-id="rotate"]', "end"));
  });
  await page.goto("/documents");
  const name = `broken-${Date.now()}`;
  await upload(page, name);
  await page.route(/\/ui\/api\/documents\/[^/?]+$/, (r) => r.fulfill({ status: 200, body: "not a pdf" }));
  await page.getByText(name).first().click();
  await expect(page.getByText("could not be loaded")).toBeVisible();
  await expect(topbar(page).getByRole("button", { name: "Turn" })).toBeDisabled();
  await expect(topbar(page).getByRole("button", { name: "Get" })).toBeEnabled();
  await expect(topbar(page).locator("#userMenu")).toHaveCount(0); // in its toolbar
  await page.route(/\/ui\/api\/documents$/, (r) => r.abort());
  await page.goto("/documents");
  await expect(topbar(page).locator("#userMenu")).toBeVisible();
});

test("a made button is dragged into a menu, the account menu and a block, and out again; in the app it works there (#256)", async ({ page }) => {
  await login(page);
  await page.goto("/ui-lab.html");
  const menus = () => page.evaluate(() => { const m = JSON.parse(localStorage.getItem("rmf-ui-lab-3")).menus; return [m.dd1.items, m.account.items]; });
  const to = (id) => at(page, `#app .it[data-id="${id}"]`);
  const it = (id) => page.locator(`#app .it[data-id="${id}"]`);
  await make(page, "#newmenu", "Go");
  await add(page, "connect");
  await make(page, "#newbutton", "Turn");
  await add(page, "rotate");
  await make(page, "#newbutton", "Pages");
  await add(page, "prev", "next");
  // on a full top menu nothing moves as a drag begins: the menu takes the button where it is drawn
  const was = await it("dd1").boundingBox(), from = await it("dd2").boundingBox();
  await page.mouse.move(from.x + 20, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 26, from.y + from.height / 2, { steps: 2 });
  await page.waitForTimeout(250); // the glide
  expect(Math.abs((await it("dd1").boundingBox()).x - was.x)).toBeLessThan(4);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await dragItem(page, it("dd2"), to("dd1"));
  await dragItem(page, it("dd3"), to("dd1"));
  expect((await menus())[0]).toEqual(["fn:connect", "dd2", "dd3"]);
  await expect(page.locator("#out")).toContainText("Go ▾[Connect, Turn ▾[Rotate], Pages ▾[Previous page, Next page]]");
  await page.locator('#app [data-dd="dd1"]').click();
  await expect(page.locator('#app .ddl [data-id="dd2"] .fnrow')).toHaveText("Turn");
  await expect(page.locator('#app .ddl [data-id="dd3"]')).toContainText("Previous page");
  // in the list it is edited as in a toolbar: a click opens its settings, ✎ renames, × removes
  await page.locator('#app .ddl [data-id="dd2"]').click();
  await expect(page.locator("#mk-id")).toHaveValue("dd2");
  await add(page, "next");
  await expect(page.locator('#app .ddl [data-id="dd2"]')).toContainText("Next page");
  await page.getByRole("button", { name: "Take out Next page" }).click();
  await page.locator("#mk-id").selectOption("dd1");
  await page.locator('#app .ddl [data-id="dd2"]').getByRole("button", { name: "Rename Turn" }).click();
  await expect(page.locator("#mk-id")).toHaveValue("dd2");
  await page.keyboard.press("Control+A");
  await page.keyboard.type("Spin");
  await page.keyboard.press("Enter");
  await expect(page.locator('#app .ddl [data-id="dd2"] .fnrow')).toHaveText("Spin");
  await page.waitForTimeout(450); // a double click of its own, not the third click of the one before
  await page.locator('#app .ddl [data-id="dd2"]').dblclick();
  await page.locator("#app .rename").click(); // a click in the name box places the cursor, the box stays
  await expect(page.locator("#app .rename")).toBeFocused();
  await page.keyboard.press("Control+A");
  await page.keyboard.type("Turn");
  await page.keyboard.press("Enter");
  await expect(page.locator('#app .ddl [data-id="dd2"] .fnrow')).toHaveText("Turn");
  // out of the list, into the account menu
  await dragItem(page, it("dd3"), to("account"));
  expect(await menus()).toEqual([["fn:connect", "dd2"], ["profile", "lab", "layout", "logout", "dd3"]]);
  // a menu does not go into itself, nor a button onto a plain button
  await dragItem(page, it("dd1"), to("dd1"));
  expect((await menus())[0]).toEqual(["fn:connect", "dd2"]);
  // × on a line removes that button only
  await page.locator('#app [data-dd="account"]').click();
  await page.locator('#app .ddl [data-id="dd3"]').getByRole("button", { name: "Remove Pages" }).click();
  expect(await menus()).toEqual([["fn:connect", "dd2"], ["profile", "lab", "layout", "logout"]]);
  await page.locator("#undo").click();
  expect((await menus())[1]).toContain("dd3");
  // into a block, a button straight from "+ New button"
  await makeBlock(page, "Tools");
  await make(page, "#newbutton", "Out");
  await add(page, "screenshare");
  await dragItem(page, it("dd4"), at(page, block("Tools")));
  await expect(page.locator(`${block("Tools")} .it[data-id="dd4"]`)).toHaveCount(1);
  await page.reload();
  expect((await menus())[0]).toEqual(["fn:connect", "dd2"]);
  await expect(page.locator(`${block("Tools")} .it[data-id="dd4"]`)).toHaveCount(1);

  await page.getByRole("button", { name: "Use in the app" }).click();
  await page.goto("/documents");
  const name = `into-${Date.now()}`;
  await upload(page, name);
  await page.getByText(name).first().click();
  const canvas = page.locator("canvas").first();
  await expect(canvas).toBeVisible();
  const before = await canvas.boundingBox();
  await topbar(page).getByRole("button", { name: "Go" }).click();
  await topbar(page).getByRole("menuitem", { name: "Turn" }).click();
  await expect.poll(async () => { const b = await canvas.boundingBox(); return b && b.width > b.height; }).toBe(before.width < before.height);
  await page.locator("#userMenu").click();
  await expect(topbar(page).locator(".dropdown-menu.show")).toContainText("Pages");
  await expect(topbar(page).getByRole("menuitem", { name: "Next page" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByTestId("layout-tree").getByRole("button", { name: "Out", exact: true }).click();
  await expect(page).toHaveURL(/\/screenshare$/);
});

test("a menu inside another's list: a drop lands where it is shown, what it holds is not hidden, an empty one is left out (#256)", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await make(page, "#newmenu", "Go");
  await add(page, "rotate");
  await make(page, "#newbutton", "Empty");
  // Go, with two entries, and Empty at the start of the account menu
  const set = (change) => page.evaluate(`(() => { const s = JSON.parse(localStorage.getItem("rmf-ui-lab-3")); (${change})(s); localStorage.setItem("rmf-ui-lab-3", JSON.stringify(s)); })()`).then(() => page.reload());
  await set(`(s) => {
    s.tree.c[0].bar = s.tree.c[0].bar.filter((i) => !["dd1", "dd2", "connect", "integrations"].includes(i));
    s.menus.dd1.items = ["connect", "integrations"];
    s.menus.account.items = ["dd1", "dd2", "profile", "lab", "layout", "logout"];
  }`);
  const connect = page.locator("#items li", { has: page.locator('.it[data-id="connect"]') });
  await expect(connect.locator(".loc")).toHaveText("in Go ▾");
  await expect(connect).not.toHaveClass("off");
  await page.locator("details", { has: page.locator("#items") }).locator("summary").click();
  await connect.locator(".it").click(); // shown in the preview: the outer list opens
  await expect(page.locator('#app .ddl[data-menu="account"] [data-id="connect"]')).toBeVisible();
  const own = page.locator('#app .ddl[data-menu="account"]');
  await dragItem(page, own.locator('[data-id="logout"]'), async () => { const b = await own.locator('[data-id="profile"]').boundingBox(); return [b.x + 20, b.y + 4]; });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("rmf-ui-lab-3")).menus.account.items)).toEqual(["dd1", "dd2", "logout", "profile", "lab", "layout"]);
  await expect(page.locator('#app [data-id="dd2"]')).toHaveCount(1);
  await page.locator("#mode").getByRole("button", { name: "Try" }).click();
  if (!(await own.count())) await page.locator('#app [data-dd="account"]').click();
  await expect(own.locator('[data-id="dd1"]')).toBeVisible();
  await expect(own.locator('[data-id="dd2"]')).toHaveCount(0);
  await page.locator("#mode").getByRole("button", { name: "Edit" }).click();
  // a top menu down the side: nothing jumps sideways as a drag begins
  await set(`(s) => { const top = s.tree.c.shift(); s.tree = { d: "row", c: [top, s.tree] }; s.align = { ...s.align, account: "right" }; }`);
  await expect(page.locator("#app .bar.topmenu.v")).toHaveCount(1);
  const account = page.locator('#app .it[data-id="account"]'), was = await account.boundingBox();
  const from = await page.locator('#app .it[data-id="documents"]').boundingBox();
  await page.mouse.move(from.x + 10, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 18, from.y + from.height / 2, { steps: 2 });
  await page.waitForTimeout(250); // the glide
  expect(Math.abs((await account.boundingBox()).x - was.x)).toBeLessThan(3);
  await page.keyboard.press("Escape");
  await page.mouse.up();
});

// #256, step 2, second part: the library's row is a toolbar like the others
test("the library's toolbar: each button is dragged, hidden, or put in a menu; the default is one click away", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await screen(page, "Library");
  const it = (id) => page.locator(`#app .it[data-id="${id}"]`), to = (id, where) => at(page, `#app .it[data-id="${id}"]`, where);
  const bar = page.locator('#app .bar[data-name="Library toolbar"]');
  const ids = () => bar.locator(".it").evaluateAll((els) => els.map((e) => e.dataset.id));
  const ALL = ["upload", "newfolder", "selectall", "rename", "move", "trash", "list", "grid"];
  expect(await ids()).toEqual(ALL); // in Edit all of them, to be dragged
  await expect(bar.getByRole("button", { name: "Rename", exact: true })).toHaveAttribute("aria-disabled", "true");
  await expect(page.locator("#l-bar, #l-sel")).toHaveCount(0); // the controls it replaces
  // into the top menu, beside Admin; into a menu; into Hidden buttons
  await dragItem(page, it("upload"), to("admin", "end"));
  await expect(page.locator('#app .bar.topmenu .it[data-id="upload"]')).toHaveCount(1);
  await dragItem(page, it("newfolder"), to("account"));
  await dragItem(page, it("trash"), at(page, "#tray"));
  await expect(page.locator('#tray .it[data-id="trash"]')).toHaveText("Move to Trash");
  expect(await ids()).toEqual(["selectall", "rename", "move", "list", "grid"]);
  await expect(page.locator("#out")).toContainText("Log out, New folder]");
  await page.reload();
  expect(await ids()).toEqual(["selectall", "rename", "move", "list", "grid"]); // kept
  // the toolbar moves like a block: under the pages
  await bar.locator(".hd").click();
  await (await arrow(page, "Below Page viewer")).click();
  await expect.poll(async () => (await bar.boundingBox()).y).toBeGreaterThan((await page.locator('#app [data-part="pages"]').boundingBox()).y);
  // with a document open: Upload stays in the top menu, the library's toolbar is not there
  await screen(page, "Viewer");
  await expect(page.locator('#app .bar.topmenu .it[data-id="upload"]')).toHaveCount(1);
  await expect(bar).toHaveCount(0);
  await page.locator("#reset").click();
  await screen(page, "Library");
  expect(await ids()).toEqual(ALL);
});

test("the library's toolbar in Try: a selection's buttons come with a selection; they and a made button call the same functions", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await screen(page, "Library");
  await make(page, "#newbutton", "Acts");
  await add(page, "upload", "rename", "grid");
  await page.locator("#mode").getByRole("button", { name: "Try" }).click();
  const bar = page.locator('#app .bar[data-name="Library toolbar"]'), said = page.locator("#said");
  await expect(bar.getByRole("button", { name: "Rename", exact: true })).toHaveCount(0);
  const made = page.locator('#app [data-dd="dd1"]'), row = (name) => page.locator("#app .ddl").getByRole("button", { name });
  await made.click();
  await expect(row("Rename the document")).toHaveAttribute("aria-disabled", "true"); // in a made button: there, grey
  await row("Upload").click();
  await expect(said).toHaveText("In the app: Upload");
  await bar.getByRole("button", { name: "Upload" }).click();
  await expect(said).toHaveText("In the app: Upload");
  await page.locator("#app").getByLabel("Select Sample document").click();
  await expect(bar.getByRole("checkbox", { name: "1 selected" })).toBeVisible();
  await bar.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(said).toHaveText("In the app: Rename the document");
  await bar.getByRole("checkbox", { name: "1 selected" }).click(); // all, then none
  await expect(bar.getByRole("checkbox", { name: "8 selected" })).toBeVisible();
  await expect(bar.getByRole("button", { name: "Rename", exact: true })).toHaveAttribute("aria-disabled", "true"); // one at a time
  await bar.getByRole("checkbox", { name: "8 selected" }).click();
  await expect(bar.getByRole("button", { name: "Move to Trash" })).toHaveCount(0);
  await made.click();
  await row("Show as grid").click();
  await expect(page.locator("#app .lgrid")).toBeVisible();
  await expect(bar.getByRole("button", { name: "Show as grid" })).toHaveAttribute("aria-pressed", "true");
  await bar.getByRole("button", { name: "Show as list" }).click();
  await expect(page.locator("#app .lgrid")).toHaveCount(0);
});

test("a layout saved before keeps its action bar's place, in the lab and in the app", async ({ page }, info) => {
  await login(page);
  await page.goto("/ui-lab.html");
  const file = info.outputPath("old.json");
  require("fs").writeFileSync(file, JSON.stringify({ ...STACKED, lib: { ...STACKED.lib, bar: "bottom", sel: "none" } }));
  await page.locator("#presetfile").setInputFiles(file);
  await screen(page, "Library");
  const bar = page.locator('#app .bar[data-name="Library toolbar"]');
  expect((await bar.boundingBox()).y).toBeGreaterThan((await page.locator('#app [data-part="pages"]').boundingBox()).y);
  await expect(page.locator('#tray .it[data-id="rename"]')).toHaveCount(1); // its selection actions were off
  await page.getByRole("button", { name: "Use in the app" }).click();
  await page.goto("/documents");
  const row = page.locator("[data-bar]", { has: page.getByRole("button", { name: "Show as list" }) });
  await expect(row.getByRole("button", { name: "Upload" })).toBeVisible();
  await expect(page.locator("#select-all")).toHaveCount(0);
  await expect(page.getByTestId("layout-toolbar")).toHaveCount(1); // no empty toolbar beside it
  const list = await page.getByTestId("content").boundingBox(), y = (await row.boundingBox()).y;
  expect(y).toBeGreaterThan(list.y + list.height / 2); // at the bottom
});

test("library buttons in other toolbars and menus, with a document open: moved, greyed, and × with Undo", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await screen(page, "Library");
  const it = (id) => page.locator(`#app .it[data-id="${id}"]`), to = (id, where) => at(page, `#app .it[data-id="${id}"]`, where);
  const bar = page.locator('#app .bar[data-name="Library toolbar"]');
  const top = () => page.evaluate(() => JSON.parse(localStorage.getItem("rmf-ui-lab-3")).tree.c[0].bar);
  // × on the toolbar hides its buttons; Undo brings it back
  await bar.locator(".hd .rmx").click();
  await expect(bar).toHaveCount(0);
  await expect(page.locator('#tray .it[data-id="upload"]')).toHaveCount(1);
  await page.locator("#undo").click();
  await expect(bar.locator(".it")).toHaveCount(8);
  await dragItem(page, it("grid"), to("admin", "end"));
  await dragItem(page, it("rename"), to("admin", "end"));
  await dragItem(page, it("upload"), to("admin", "end"));
  await dragItem(page, it("newfolder"), to("account"));
  // a document open: Upload works, the list's buttons are grey, a selection's are not there
  await screen(page, "Viewer");
  await expect(it("upload").locator("button")).not.toHaveAttribute("aria-disabled", "true");
  await expect(it("grid").locator("button")).toHaveAttribute("aria-disabled", "true");
  await expect(it("rename")).toHaveCount(0);
  // the entry in the account menu is shown, and the list on the left says so
  await expect(page.locator("#items li", { has: page.locator('.it[data-id="newfolder"]') })).not.toHaveClass("off");
  // an item moved here leaves the hidden Rename after the same button
  const was = await top();
  expect(was.indexOf("rename")).toBe(was.indexOf("upload") + 1);
  await it("documents").focus();
  await page.keyboard.press("ArrowRight");
  const now = await top();
  expect(now.indexOf("documents")).toBe(was.indexOf("documents") + 1);
  expect(now.indexOf("rename")).toBe(now.indexOf("upload") + 1);
  // the only item that is no library button moves past them too
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("rmf-ui-lab-3")); s.tree.c.push({ bar: ["integrations", "upload", "newfolder"] }); s.tree.c[0].bar = s.tree.c[0].bar.filter((i) => !["integrations", "upload"].includes(i)); s.menus.account.items = s.menus.account.items.filter((i) => i !== "newfolder"); localStorage.setItem("rmf-ui-lab-3", JSON.stringify(s)); });
  await page.reload();
  const mixed = () => page.evaluate(() => JSON.parse(localStorage.getItem("rmf-ui-lab-3")).tree.c.at(-1).bar);
  await it("integrations").focus();
  await page.keyboard.press("ArrowRight");
  expect(await mixed()).toEqual(["upload", "integrations", "newfolder"]);
});

test("made buttons that show a value: page number, page count, zoom with its choices; the version as a line of a menu (#305)", async ({ page }) => {
  await page.goto("/ui-lab.html");
  const it = (id) => page.locator(`#app .it[data-id="${id}"]`), look = page.locator("#mk-look"), does = page.locator("#mk-does");
  const mode = (name) => page.locator("#mode").getByRole("button", { name }).click();
  await make(page, "#newbutton", "Page"); // dd1
  await add(page, "pagenumber");
  await expect(look).toHaveValue("value"); // an empty button given a value shows it
  await expect(does).toHaveText("It shows: Page number. Pressing does nothing.");
  await expect(page.locator("#mk-i-grid")).toHaveCount(0); // no icon to choose
  await make(page, "#newbutton", "Pages"); // dd2
  await add(page, "pagecount");
  await expect(it("dd2")).toContainText("/ 288");
  await make(page, "#newbutton", "Zoom"); // dd3
  await add(page, "zoomvalue", "fit");
  await expect(does).toHaveText("It shows: Zoom. Pressed, it opens a list.");
  await make(page, "#newmenu", "About"); // dd4
  await add(page, "version", "profile");
  await expect(look).toHaveValue("text"); // a menu keeps its name
  await page.reload(); // kept
  await mode("Try");
  // the page number is typed in; the original box shows the same
  const box = it("dd1").getByRole("textbox", { name: "Page" });
  await box.fill("12");
  await box.press("Enter");
  await expect(box).toHaveValue("12");
  await expect(it("page").getByRole("textbox")).toHaveValue("12");
  await box.fill("999"); // no such page: the page shown stays, as in the app
  await box.press("Enter");
  await expect(box).toHaveValue("12");
  // the page count: nothing to press
  await it("dd2").locator("[data-dd]").click();
  await expect(page.locator("#app .ddl")).toHaveCount(0);
  // the zoom's number follows; its list has the choices, not the number again
  const zoom = it("dd3").getByRole("button"), list = page.locator("#app .ddl");
  await expect(zoom).toHaveText("78 %");
  await zoom.click();
  await expect(list.locator(".fnrow")).toHaveCount(4);
  await list.getByRole("button", { name: "Width", exact: true }).click();
  await expect(zoom).toHaveText("112 %");
  // the version: a line, not a button
  await page.locator('#app [data-dd="dd4"]').click();
  await expect(list.locator(".fnrow.val")).toHaveText(/^rmfakecloud \S+$/);
  await list.locator(".fnrow.val").click();
  await expect(list).toBeVisible();
  await expect(list.getByRole("button")).toHaveCount(1); // Profile
  // no document open: a dash, grey; the version as before
  await screen(page, "Library");
  await expect(it("dd1").getByRole("textbox")).toBeDisabled();
  await expect(it("dd1").getByRole("textbox")).toHaveValue("–");
  await expect(it("dd1").getByRole("textbox")).toHaveCSS("opacity", "0.4");
  await expect(it("dd2")).toHaveText("–");
  await expect(it("dd3")).toHaveText("–");
  await expect(it("dd3").getByRole("button")).toHaveAttribute("aria-disabled", "true");
  // another look: the value is a line of the list
  await mode("Edit");
  await page.locator("#mk-id").selectOption("dd2");
  await look.selectOption("both");
  await mode("Try");
  await screen(page, "Viewer");
  await it("dd2").getByRole("button").click();
  await expect(list.locator(".fnrow.val")).toHaveText("Page count288");
});

test("a page typed in a made button's box: Enter goes to it, leaving the box does not, the next click counts, the focus stays, the last page is the last; its function's button beside it (#305)", async ({ page }) => {
  await page.goto("/ui-lab.html");
  const it = (id) => page.locator(`#app .it[data-id="${id}"]`), mode = (name) => page.locator("#mode").getByRole("button", { name }).click();
  await make(page, "#newbutton", "Jump"); // dd1
  await add(page, "pagenumber", "prev");
  await make(page, "#newbutton", "Strip"); // dd2
  await add(page, "pagenumber", "thumbs");
  await make(page, "#newmenu", "About"); // dd3
  await add(page, "pagenumber", "connect");
  await mode("Try");
  const box = it("dd1").getByRole("textbox"), next = page.locator('#app .it[data-id="next"] button');
  // Enter goes to the page typed. Without it, as in the app, the click counts from the page
  // shown and the number typed is dropped (Two pages: a step of 2)
  await box.fill("12");
  await box.press("Enter");
  await expect(it("page").getByRole("textbox")).toHaveValue("12");
  await box.fill("30");
  await next.click();
  await expect(box).toHaveValue("14");
  await box.fill("30");
  await page.locator('#app .it[data-id="zplus"] button').click();
  await expect(box).toHaveValue("14");
  await box.fill("30");
  await box.press("Escape");
  await expect(box).toHaveValue("14");
  await expect(box).not.toBeFocused();
  await box.fill("289"); // no such page
  await box.press("Enter");
  await expect(box).toHaveValue("14");
  await page.locator('#app [data-dd="dd3"]').click();
  await page.locator("#app .ddl").getByRole("textbox").fill("40");
  await page.locator("#app .ddl").getByRole("button", { name: "Connect" }).click();
  await expect(page.locator("#app .site h2")).toHaveText("Connect");
  await expect(box).toBeDisabled(); // no page to go to there
  await screen(page, "Viewer");
  await expect(box).toHaveValue("14");
  // the focus: kept by Enter, moved on by Tab
  await box.fill("20");
  await box.press("Enter");
  await expect(it("page").getByRole("textbox")).toHaveValue("20");
  await expect(box).toBeFocused();
  await box.fill("21");
  await box.press("Tab");
  await expect(it("page").getByRole("textbox")).toHaveValue("20");
  await expect(it("dd1").getByRole("button", { name: "Previous page" })).toBeFocused(); // named as it reads
  // the last page: no page after it, and Next stays
  await box.fill("288");
  await box.press("Enter");
  await expect(box).toHaveValue("288");
  await next.click();
  await expect(box).toHaveValue("288");
  await expect(page.locator('#app [data-part="pages"] .pg .no')).toHaveText(["288"]);
  // the function's button beside the box: pressed in, and grey, as any other
  await expect(it("dd2").getByRole("button")).toHaveAttribute("aria-pressed", "true");
  await screen(page, "Library");
  await expect(it("dd1").getByRole("button")).toHaveAttribute("aria-disabled", "true");
});

// #330: one show/hide for every panel (usePanel): as last left, in this browser
test("the app: the folder tree, Thumbnails and Properties are open at the start and stay as last left; over the pages they start closed (#330)", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 950 });
  const bar = { bar: ["thumbs", "prev", "next", "props"] };
  await giveApp(page, { tree: { d: "col", c: [PROPS_BARS[0], { d: "row", c: [{ d: "col", c: [{ p: "side" }, { p: "props" }, { p: "thumbs" }] }, { d: "col", c: [{ p: "crumbs" }, bar, { p: "pages" }] }] }] } });
  await page.goto("/documents");
  const names = [1, 2].map((i) => `panel-${Date.now()}-${i}`);
  for (const n of names) await uploadPdf(page, n, pdfPages(3, 595, 842));
  const open = async (n) => { await page.getByText(n).first().click(); await expect(page.locator("canvas").first()).toBeVisible(); };
  const tree = page.locator("#folders"), thumbs = page.getByTestId("viewer-thumbnails"), props = page.getByTestId("viewer-properties");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const are = async (...on) => { for (const [i, p] of [tree, thumbs, props].entries()) await expect(p).toBeVisible({ visible: on[i] }); };
  await open(names[0]);
  await are(true, true, true);
  // one closed: closed in the next document, and after a reload
  await button("Thumbnails").click();
  await are(true, false, true);
  await button("Back to the folder").click();
  await open(names[1]);
  await are(true, false, true);
  await props.getByRole("button", { name: "Close properties" }).click();
  await button("Thumbnails").click();
  await page.reload();
  await are(true, true, false);
  await button("Folders").click();
  await page.reload();
  await are(false, true, false);
  // as cards over the pages: closed at the start, and again in the next document
  const at = page.url();
  await setApp(page, { tree: { d: "col", c: [PROPS_BARS[0], { d: "row", c: [{ p: "side" }, { d: "col", c: [{ p: "crumbs" }, bar, { d: "row", c: [{ p: "pages" }, { p: "props", o: "card" }] }] }] }] } });
  await page.goto(at);
  await expect(page.locator("canvas").first()).toBeVisible();
  await expect(props).toHaveCount(0);
  await button("Properties").click();
  await expect(props).toBeVisible();
  await page.reload();
  await expect(page.locator("canvas").first()).toBeVisible();
  await expect(props).toHaveCount(0);
});

// The blocks (#328): one kind of block; what it shows, and the anchor, on for exactly one
test("the anchor: one block, picked from the list, red in Edit, its own colour in Try; it cannot be removed (#328)", async ({ page }) => {
  await page.goto("/ui-lab.html");
  const on = page.locator("#blocks input:checked"), red = page.locator("#app .anchored");
  const css = (l, k) => l.evaluate((e, k) => getComputedStyle(e)[k], k);
  await expect(on).toHaveCount(1);
  await expect(page.locator('#app .bar.anchored .it[data-id="documents"]')).toHaveCount(1);
  await expect(red.locator("> .hd")).toContainText("Top menu (Anchor)"); // a property beside the name
  // the folder tree instead: still one, and the toolbar before it is a plain one that can go
  await blockRow(page, "Folder tree").locator("input").check();
  await expect(on).toHaveCount(1);
  await expect(red).toHaveCount(1);
  await expect(page.locator('#app [data-part="side"].anchored > .hd')).toContainText("Folder tree (Anchor)");
  await page.mouse.move(5, 5); // off the list, whose row points at its block
  expect(await css(red, "outlineColor")).toBe("rgb(224, 36, 36)");
  await expect(page.getByRole("button", { name: "Remove Folder tree", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Remove Top menu", exact: true })).toHaveCount(1);
  await page.locator("#mode").getByRole("button", { name: "Try" }).click();
  expect(await css(red, "outlineStyle")).toBe("none");
  expect(await css(red, "backgroundColor")).toBe("rgb(15, 15, 15)");
  await page.reload(); // kept
  await expect(page.locator('#app [data-part="side"].anchored')).toHaveCount(1);
  // the Page viewer too
  await page.locator("#mode").getByRole("button", { name: "Edit" }).click();
  await blockRow(page, "Page viewer").locator("input").check();
  await expect(page.locator('#app [data-part="pages"].anchored')).toHaveCount(1);
});

test("the anchor goes anywhere: below the pages, floating; a new block too (#328)", async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  await page.goto("/ui-lab.html");
  const bar = page.locator("#app .bar.anchored"), pages = page.locator('#app [data-part="pages"]');
  await bar.locator(".hd").click();
  await (await arrow(page, "Below Page viewer")).click();
  const a = await bar.boundingBox(), p = await pages.boundingBox();
  expect(a.y).toBeGreaterThanOrEqual(p.y + p.height - 1);
  await putOver(page, "Top menu", "Float over the pages");
  await expect(page.locator('#app .fl[data-at="bottom-center"] .bar.anchored')).toHaveCount(1);
  // wider than the pages (Thumbnails and Properties beside them): no name over another
  const r = await page.locator("#app .bar.anchored .it").evaluateAll((e) => e.map((x) => x.getBoundingClientRect()).map((b) => ({ l: b.left, r: b.right, t: b.top, b: b.bottom })));
  for (let i = 1; i < r.length; i++) expect(r[i].l >= r[i - 1].r - 1 || r[i].t >= r[i - 1].b - 1, `item ${i}`).toBe(true);
  // a new block floats too, with what it shows, and can be the anchor
  await makeBlock(page, "Dock");
  await dragItem(page, page.locator('#app .it[data-id="rotate"]'), at(page, block("Dock")));
  await putOver(page, "Dock", "Float over the pages");
  await overRow(page, "Dock").selectOption("top-right");
  await expect(page.locator('#app .fl[data-at="top-right"] [data-name="Dock"] .it[data-id="rotate"]')).toBeVisible();
  await blockRow(page, "Dock").locator("input").check();
  await expect(page.locator("#app .anchored")).toHaveCount(1);
  await expect(page.locator(`${block("Dock")}.anchored > .hd`)).toContainText("Dock (Anchor)");
});

test("a toolbar dropped into another takes the anchor with it; a removed toolbar's items go to the anchor (#328)", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await page.locator("#app .bar.anchored .hd").click();
  await (await arrow(page, "Inside Toolbar")).click();
  await expect(page.locator("#app .bar")).toHaveCount(1);
  await expect(page.locator('#app .bar.anchored .it[data-id="rotate"]')).toHaveCount(1);
  await page.locator("#undo").click();
  await blockRow(page, "Toolbar").locator("input").check();
  await page.getByRole("button", { name: "Remove Top menu", exact: true }).click();
  await expect(page.locator('#app .bar.anchored .it[data-id="documents"]')).toHaveCount(1);
});

test("a new block asks what it shows; it is called by it; its row points at it; a button dropped in it makes it show buttons (#328)", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await page.locator("#newblock").click();
  const ask = page.locator("#app .leaf.empty select");
  await expect(ask).toBeFocused();
  expect(await ask.locator("option").allTextContents()).toEqual(["Choose…", "Page viewer", "Integrations", "Connect", "Screen Share", "Admin", "Profile", "Buttons", "Folder tree", "Path", "Thumbnails", "Properties"]);
  await ask.selectOption("admin");
  await expect(page.locator('#app [data-part="admin"]')).toContainText("Created");
  await expect(page.locator('#app [data-part="admin"] > .hd')).toContainText("Admin");
  await blockRow(page, "Admin").hover();
  await expect(page.locator('#app [data-part="admin"]')).toHaveClass(/pointed/);
  // the same thing twice: as the user likes
  await blockRow(page, "Admin").locator("select").selectOption("side");
  await expect(page.locator('#app [data-part="side"]')).toHaveCount(2);
  await page.reload(); // kept
  await expect(page.locator('#app [data-part="side"]')).toHaveCount(2);
  await page.locator("#newblock").click();
  await dragItem(page, page.locator('#app .it[data-id="rotate"]'), at(page, "#app .leaf.empty"));
  await expect(page.locator("#app .leaf.empty")).toHaveCount(0);
  await expect(page.locator("#out")).toContainText("Toolbar(Rotate)");
  // empty, it asks in Edit only
  await page.locator("#newblock").click();
  await page.locator("#mode").getByRole("button", { name: "Try" }).click();
  await expect(page.locator("#app .leaf.empty")).toHaveCount(0);
});

test("a block that showed buttons gets them back; no Page viewer: the lab warns and lets it be (#328)", async ({ page }) => {
  await page.goto("/ui-lab.html");
  const first = page.locator("#blocks select").first(), menu = page.locator("#app .bar.anchored .it");
  const was = await menu.count();
  await first.selectOption("connect");
  await expect(page.locator('#app [data-part="connect"].anchored')).toHaveCount(1); // the anchor stays
  await expect(page.locator('#tray .it[data-id="documents"]')).toHaveCount(1);
  await expect(page.locator("#noway")).toContainText("Log out");
  await dragItem(page, page.locator('#tray .it[data-id="admin"]'), at(page, '#app .it[data-id="export"]', "end"));
  await first.selectOption("bar");
  await expect(menu).toHaveCount(was - 1); // not the one put elsewhere meanwhile
  await expect(page.locator("#blockwarn")).toBeEmpty();
  await blockRow(page, "Page viewer").locator("select").selectOption("profile");
  await expect(page.locator("#blockwarn")).toContainText("No block is the Page viewer");
  await page.locator("#mode").getByRole("button", { name: "Try" }).click();
  await page.locator('#app .it[data-id="integrations"]').click();
  await expect(page.locator("#said")).toContainText("nowhere to open a page");
  // a new block and a floating one still have a place
  await page.locator("#mode").getByRole("button", { name: "Edit" }).click();
  await page.locator("#newblock").click();
  await expect(page.locator("#app .leaf.empty")).toBeVisible();
});

test("in Try the menu opens a page in every Page viewer; only these and the anchor stay; a page on the screen is not opened again (#328)", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await page.locator("#newblock").click();
  await page.locator("#app .leaf.empty select").selectOption("pages");
  await page.locator("#newblock").click();
  await page.locator("#app .leaf.empty select").selectOption("connect");
  await expect(page.locator("#app .pages")).toHaveCount(2); // the same document in both
  await expect(page.locator("#app .pages:empty")).toHaveCount(0);
  await page.locator("#mode").getByRole("button", { name: "Try" }).click();
  const go = (id) => page.locator(`#app .it[data-id="${id}"]`).click();
  await go("connect"); // a block shows it
  await expect(page.locator("#said")).toContainText("Connect is on the screen already");
  await expect(page.locator("#app .pages")).toHaveCount(2);
  await go("admin");
  await expect(page.locator('#app [data-part="pages"] .site h2')).toHaveText(["Admin", "Admin"]);
  await expect(page.locator("#app [data-part]")).toHaveCount(2);
  await expect(page.locator("#app .bar")).toHaveCount(1);
  await expect(page.locator('#app .it[data-id="admin"] .mi')).toHaveClass(/(^|\s)on(\s|$)/);
  await go("connect"); // its block is away: in the Page viewer
  await expect(page.locator('#app [data-part="pages"] .site h2')).toHaveText(["Connect", "Connect"]);
  await go("documents");
  await expect(page.locator("#app .lib")).toHaveCount(2);
  await expect(page.locator('#app [data-part="side"]')).toHaveCount(1);
});

test("Undo and Redo step through the design only; the keys too; what is looked at is no step", async ({ page }) => {
  await page.goto("/ui-lab.html");
  const undo = page.locator("#undo"), redo = page.locator("#redo"), admin = page.locator('#app [data-part="admin"]'), ask = page.locator("#app .leaf.empty");
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();
  await page.locator("#newblock").click();
  await ask.locator("select").selectOption("admin");
  // Edit or Try, the screen, the kind of screen
  await page.locator("#mode").getByRole("button", { name: "Try" }).click();
  await screen(page, "Library");
  await page.locator("#vp").getByRole("button", { name: "Phone" }).click();
  await page.locator("#vp").getByRole("button", { name: "Desktop" }).click();
  await page.locator("#mode").getByRole("button", { name: "Edit" }).click();
  await expect(redo).toBeDisabled();
  await undo.click(); // one press: the last change of the design
  await expect(admin).toHaveCount(0);
  await expect(ask).toHaveCount(1);
  await page.keyboard.press("Control+z");
  await expect(ask).toHaveCount(0);
  await expect(undo).toBeDisabled();
  await page.keyboard.press("Control+y");
  await expect(ask).toHaveCount(1);
  await page.keyboard.press("Control+Shift+z");
  await expect(admin).toHaveCount(1);
  await expect(redo).toBeDisabled();
  // Reset all is a step; a new change ends Redo
  await page.locator("#reset").click();
  await expect(admin).toHaveCount(0);
  await undo.click();
  await expect(admin).toHaveCount(1);
  await expect(redo).toBeEnabled();
  await page.locator("#newblock").click();
  await expect(redo).toBeDisabled();
});

test("Thumbnails that cover the pages close when a page is picked (plan 5l, B); else they stay; Edit opens them again", async ({ page }) => {
  await page.goto("/ui-lab.html");
  const thumbs = page.locator('#app [data-part="thumbs"]'), box = page.locator("#app .pin").first();
  const mode = (name) => page.locator("#mode").getByRole("button", { name }).click();
  const pick = async (n, left) => {
    await page.locator(`#app [data-a="goto:${n}"]`).first().click();
    await expect(box).toHaveValue(String(n));
    await expect(thumbs).toHaveCount(left);
  };
  await pick(3, 1);
  await putOver(page, "Thumbnails", "Cover the pages");
  await pick(4, 1); // in Edit
  await mode("Try");
  await pick(5, 0);
  await page.locator('#app .it[data-id="thumbs"] .btn').click(); // its button opens it again
  await expect(thumbs).toHaveCount(1);
  await pick(2, 0);
  await mode("Edit");
  await expect(thumbs).toHaveCount(1);
  for (const way of ["card", "top-left"]) {
    await overRow(page, "Thumbnails").selectOption(way);
    await mode("Try");
    await pick(3, 1);
    await mode("Edit");
  }
});

test("a folder tree above the Page viewer fills the height given by its line", async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  await page.goto("/ui-lab.html");
  await page.locator(`${block("Folder tree")} > .hd`).click();
  await (await arrow(page, "Above Page viewer")).click();
  const line = page.locator('#app .split[aria-label="Resize Folder tree and Page viewer"]'), l = await line.boundingBox();
  await page.mouse.move(l.x + l.width / 2, l.y + l.height / 2);
  await page.mouse.down();
  await page.mouse.move(l.x + l.width / 2, l.y + 200, { steps: 4 });
  await page.mouse.up();
  const t = await page.locator('#app [data-part="side"]').boundingBox(), p = await page.locator('#app [data-part="pages"]').boundingBox();
  expect(t.height).toBeGreaterThan(300);
  expect(p.y - (t.y + t.height)).toBeLessThan(12); // no empty band between them
});
