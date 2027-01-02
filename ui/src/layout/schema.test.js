// node --test ui/src/layout/schema.test.js: the checks every layout from outside goes through
import { test } from "node:test";
import assert from "node:assert/strict";
import { allBars, cleanLayout, cleanTree, fromPreset, presetOf, menuGroups, DEF_LAYOUT, DEFTREE, PRESET_FORMAT, PRESET, PRESET_NAMES, settingsOf, layoutFor, withView, viewOf, cleanSettings, overOn, hiddenOn, resizes } from "./schema.js";
import { TOPMENU } from "./blocks.js";
import { contrast } from "./theme.js";

test("cleanLayout: nothing, or not an object, gives the default", () => {
  assert.deepEqual(cleanLayout(undefined), DEF_LAYOUT);
  assert.deepEqual(cleanLayout("x"), DEF_LAYOUT);
});

test("cleanLayout: unknown keys and bad values keep the default", () => {
  const o = cleanLayout({
    size: { side: 9999, thumbs: 100, evil: 3 },
    theme: { b1: "red;}</style>", ac: "#ABCDEF", fs: 99, style: "filled", x: 1 },
    lib: { bar: "float", card: 5 },
    groups: { fit: "view", nope: "view", layout: "<b>" },
    align: { rotate: "center", export: "<i>", nope: "right" },
  });
  assert.equal(o.size.side, DEF_LAYOUT.size.side);
  assert.equal(o.size.thumbs, 100);
  assert.equal(o.size.evil, undefined);
  assert.equal(o.theme.b1, DEF_LAYOUT.theme.b1);
  assert.equal(o.theme.ac, "#abcdef");
  assert.equal(o.theme.fs, DEF_LAYOUT.theme.fs);
  assert.equal(o.theme.style, "filled");
  assert.equal(o.theme.x, undefined);
  assert.ok(allBars(o.tree).some((b) => b.o === "float" && b.bar.includes("upload"))); // an older layout's action bar: the library's toolbar (library.test.js)
  assert.equal(o.lib.card, DEF_LAYOUT.lib.card);
  assert.deepEqual(o.groups, { ...DEF_LAYOUT.groups, fit: "view" });
  // no tree: the default one, whose top menu keeps the account menu on the right
  assert.deepEqual(o.align, { rotate: "center", account: "right", list: "right", grid: "right" });
});

test("cleanTree: unknown parts and repeated buttons go; a part may show twice; nothing left is the default", () => {
  const t = cleanTree({ d: "col", c: [{ bar: [...TOPMENU] }, { p: "pages" }, { p: "pages" }, { p: "evil" }, { bar: ["next", "next", "<x>"], o: "float" }, { p: "props", o: "evil" }] });
  assert.deepEqual(t, { d: "col", c: [{ bar: [...TOPMENU], anchor: true }, { p: "pages" }, { p: "pages" }, { bar: ["next"], o: "float" }, { p: "props" }] });
  assert.deepEqual(cleanTree({ d: "row", c: [{ p: "evil" }] }), DEFTREE);
  // no Page viewer: kept, the lab warns (#328)
  assert.deepEqual(cleanTree({ d: "col", c: [{ bar: [...TOPMENU] }, { p: "side" }] }).c[1], { p: "side" });
  assert.deepEqual(cleanTree("x"), DEFTREE);
});

test("cleanTree: sizes kept only when whole and in range; a lone part becomes a column", () => {
  const menu = { bar: [...TOPMENU], anchor: true };
  assert.deepEqual(cleanTree({ d: "col", c: [menu, { d: "row", c: [{ p: "side" }, { p: "pages" }], sz: [1, 2] }] }).c[1].sz, [1, 2]);
  assert.equal(cleanTree({ d: "col", c: [menu, { d: "row", c: [{ p: "side" }, { p: "pages" }], sz: [1.5, 2] }] }).c[1].sz, undefined);
  assert.deepEqual(cleanTree({ p: "pages" }), { d: "col", c: [menu, { p: "pages" }] });
});

// LAB step 3: the top menu is a toolbar of menu items
test("cleanTree: a layout from before step 3 reads its top menu as the toolbar of menu items", () => {
  const old = { d: "col", c: [{ p: "nav" }, { d: "row", c: [{ p: "side" }, { p: "pages" }] }] };
  assert.deepEqual(cleanTree(old).c[0], { bar: [...TOPMENU], anchor: true });
  const o = cleanLayout({ tree: old, align: { props: "right" } });
  assert.equal(o.align.account, "right");
  // a layout of this step keeps the account menu where it was put (left: no entry)
  const now = cleanLayout({ tree: { d: "col", c: [{ bar: [...TOPMENU] }, { p: "pages" }] }, align: {} });
  assert.equal(now.align.account, undefined);
});

test("cleanTree: a menu item is never lost; one may sit in any toolbar", () => {
  // two items left out: back into the toolbar holding the name
  const t = cleanTree({ d: "col", c: [{ bar: ["brand", "documents", "integrations", "connect", "screenshare"] }, { p: "pages" }] });
  assert.deepEqual(t.c[0].bar, [...TOPMENU]);
  // Admin beside the viewer's buttons: kept there
  const u = cleanTree({ d: "col", c: [{ bar: TOPMENU.filter((i) => i !== "admin") }, { bar: ["prev", "admin"] }, { p: "pages" }] });
  assert.deepEqual(u.c[1].bar, ["prev", "admin"]);
  assert.ok(!u.c[0].bar.includes("admin"));
  // no menu item at all: a top menu is added at the top
  assert.deepEqual(cleanTree({ d: "row", c: [{ p: "side" }, { p: "pages" }] }).c[0], { bar: [...TOPMENU], anchor: true });
});

test("cleanLayout: toolbars follow their groups' order", () => {
  const o = cleanLayout({ tree: { d: "col", c: [{ bar: ["export", "rotate", "next"] }, { p: "pages" }] }, align: { export: "right", rotate: "center" } });
  assert.deepEqual(o.tree.c[1].bar, ["next", "rotate", "export"]); // c[0]: the top menu, added back
});

test("fromPreset: settings round-trip; a /3 or /1 preset gives its layout to desktop; others refused", () => {
  const layout = cleanLayout({ theme: { ac: "#123456" }, align: { rotate: "center" } });
  const set = settingsOf(layout);
  assert.deepEqual(fromPreset(JSON.parse(JSON.stringify(presetOf(set)))), { settings: set, v1: false });
  const v3 = fromPreset({ format: "rmfakecloud-ui-lab/3", tree: layout.tree, align: layout.align, theme: layout.theme });
  assert.deepEqual(layoutFor(v3.settings, "phone"), layout); // a view never made shows desktop
  const v1 = fromPreset({ format: "rmfakecloud-ui-lab/1", theme: { ac: "#654321" }, zone: { rotate: "right" }, tree: { p: "pages" } });
  assert.equal(v1.v1, true);
  const l1 = layoutFor(v1.settings, "desktop");
  assert.equal(l1.theme.ac, "#654321");
  assert.deepEqual(l1.tree, cleanLayout({ align: { rotate: "right" } }).tree);
  assert.equal(l1.align.rotate, "right");
  assert.equal(fromPreset({ format: "other", theme: {} }), null);
  assert.equal(fromPreset({ format: PRESET_FORMAT }), null);
  assert.equal(fromPreset(null), null);
});

test("one layout per kind of screen, one theme (LAB step 5e): views, widths, checks", () => {
  assert.deepEqual([viewOf(400), viewOf(767), viewOf(768), viewOf(1199), viewOf(1200)], ["phone", "phone", "tablet", "tablet", "desktop"]);
  const desk = cleanLayout({ theme: { ac: "#112233" } });
  let set = settingsOf(desk);
  // a view shown but not changed is not made
  set = withView(set, "phone", layoutFor(set, "phone"));
  assert.deepEqual(Object.keys(set.views), ["desktop"]);
  // changed in the phone view: its own layout; desktop unchanged; the theme is everyone's
  const phone = { ...layoutFor(set, "phone"), lib: { ...desk.lib, view: "grid" }, theme: { ...desk.theme, ac: "#445566" } };
  set = withView(set, "phone", phone);
  assert.equal(set.views.phone.lib.view, "grid");
  assert.equal(layoutFor(set, "desktop").lib.view, desk.lib.view);
  assert.equal(layoutFor(set, "desktop").theme.ac, "#445566");
  assert.equal(layoutFor(set, "tablet").lib.view, desk.lib.view); // tablet: still the desktop one
  // checked from outside: a broken view falls back to the default, unknown views dropped
  const c = cleanSettings({ theme: { ac: "bad" }, views: { desktop: { lib: { view: "grid" } }, phone: 5, watch: {} } });
  assert.equal(c.views.desktop.lib.view, "grid");
  assert.deepEqual(Object.keys(c.views), ["desktop"]);
  assert.equal(c.theme.ac, DEF_LAYOUT.theme.ac);
  assert.equal("theme" in c.views.desktop, false);
});

// theme presets: every one named, complete, readable (WCAG contrast): text 7:1 on its
// background; text and secondary text 4.5:1 on the background, the panels and the top menu;
// the accent 3:1 on each of them; the anchor's colour is told from the background: darker, and
// clearly so (1.2:1) or as far as the theme allows: black, or the limits above for the accent
// and the secondary text (#328)
test("theme presets: named, complete, readable", () => {
  assert.equal(Object.keys(PRESET).length, 34);
  assert.deepEqual(Object.keys(PRESET_NAMES), Object.keys(PRESET));
  for (const [k, t] of Object.entries(PRESET)) {
    assert.deepEqual(Object.keys(t).sort(), Object.keys(PRESET.app).sort(), k);
    assert.deepEqual(cleanLayout({ theme: t }).theme, t, k); // every value allowed
    assert.ok(contrast(t.f1, t.b1) >= 7, `${k}: text`);
    const black = "#000000", told = contrast(t.nav, t.b1);
    assert.ok(contrast(t.nav, black) < contrast(t.b1, black), `${k}: the anchor is darker`);
    assert.ok(told >= 1.2 || t.nav === black || contrast(t.ac, t.nav) < 3.3 || contrast(t.f2, t.nav) < 4.7, `${k}: the anchor is told from the background (${told.toFixed(2)})`);
    for (const bg of ["b1", "b2", "nav"]) {
      assert.ok(contrast(t.f1, t[bg]) >= 4.5 && contrast(t.f2, t[bg]) >= 4.5, `${k}: text on ${bg}`);
      assert.ok(contrast(t.ac, t[bg]) >= 3, `${k}: accent on ${bg}`);
    }
  }
});

test("menuGroups: the default is today's top menu; moved items keep their order and group", () => {
  assert.deepEqual(menuGroups(DEF_LAYOUT), { left: ["brand", "documents", "integrations", "connect", "screenshare", "admin"], center: [], right: ["account"] });
  const o = cleanLayout({ tree: { d: "col", c: [{ bar: ["brand", "account", "connect", "documents", "integrations", "screenshare"] }, { bar: ["prev", "admin"] }, { p: "pages" }] }, align: { connect: "center", documents: "right" } });
  assert.deepEqual(menuGroups(o), { left: ["brand", "account", "integrations", "screenshare", "admin"], center: ["connect"], right: ["documents"] });
});

// review of #216: a tree that falls back to the default keeps the account menu on the right;
// a step 2 preset file (/2, top menu as one part) loads as the toolbar of menu items
test("cleanLayout: a broken tree falls back with the account menu right; a /2 preset reads", () => {
  assert.equal(cleanLayout({ tree: { d: "row", c: [{ p: "side" }] }, align: { rotate: "center" } }).align.account, "right");
  const r = { layout: layoutFor(fromPreset({ format: "rmfakecloud-ui-lab/2", tree: { d: "col", c: [{ p: "nav" }, { p: "pages" }] }, align: { export: "right" }, theme: {} }).settings, "desktop") };
  assert.deepEqual(r.layout.tree.c[0], { bar: [...TOPMENU], anchor: true });
  assert.equal(r.layout.align.account, "right");
  assert.deepEqual(menuGroups(r.layout).right, ["account"]);
});

// a block made in the lab: a row or column with its own name, text only and short; it
// holds blocks and stays when empty; a named toolbar (second version) is read as one
// (#328: one kind of block; before, a named one held others)
test("cleanTree: a named group of none is an empty block, of one that block; of several it stays; names are cleaned", () => {
  const menu = { bar: [...TOPMENU] }, at1 = (n) => cleanTree({ d: "col", c: [menu, n, { p: "pages" }] }).c[1];
  assert.deepEqual(at1({ d: "col", c: [], name: "  Tools\u0000<b>  " }), { p: "empty", name: "Tools<b>" }); // drawn as text by the lab
  assert.deepEqual(at1({ d: "col", name: "Side", o: "float", at: "top-left", hide: true, c: [{ p: "side" }] }), { p: "side", name: "Side", o: "float", at: "top-left", hide: true });
  assert.deepEqual(at1({ d: "col", name: "Main", o: "float", hide: true, anchor: true, c: [{ p: "pages" }] }), { p: "pages", name: "Main", anchor: true });
  const two = { d: "col", name: "Both", c: [{ p: "side" }, { bar: ["next"] }] };
  assert.deepEqual(at1(two), two);
  assert.equal(at1({ d: "col", c: [], name: "x".repeat(60) }).name.length, 40);
  assert.deepEqual(at1({ d: "col", c: [], name: 7 }), { p: "pages" }); // no name: nothing there
  assert.deepEqual(at1({ bar: ["export"], name: "Tools" }), { bar: ["export"], name: "Tools" });
  assert.deepEqual(at1({ bar: [] }), { bar: [] }); // waits for buttons
  assert.deepEqual(at1({ bar: ["<x>"] }), { p: "pages" }); // nothing of it is known
});

// dropdowns: the account menu and ones made in the lab hold items; a menu item in one is
// placed, so it is not added again; nothing goes in twice
test("cleanLayout: dropdowns and what they hold", () => {
  const o = cleanLayout({
    tree: { d: "col", c: [{ bar: ["brand", "documents", "dd1", "account", "zz", "dd9"] }, { p: "pages" }] },
    menus: { dd1: { name: "Go", items: ["integrations", "connect", "documents", "brand", "account", "<x>"] }, account: { items: ["admin"] }, dd9: { name: "None" }, dd99: { items: ["screenshare"] } },
  });
  assert.deepEqual(o.tree.c[0].bar, ["brand", "documents", "dd1", "dd9", "screenshare", "account"]); // account: right group
  assert.deepEqual(o.menus, { account: { items: ["admin", "profile", "lab", "layout", "logout"] }, dd1: { name: "Go", items: ["integrations", "connect"] }, dd9: { name: "None", items: [] } });
  // a dropdown not in the tree: gone, its menu items back in the top menu
  const p = cleanLayout({ tree: { d: "col", c: [{ bar: ["brand"] }, { p: "pages" }] }, menus: { dd1: { items: ["connect"] } } });
  assert.deepEqual(p.menus, { account: { items: ["profile", "lab", "layout", "logout"] } });
  assert.ok(p.tree.c[0].bar.includes("connect"));
  // menuGroups: dropdowns are entries of the top menu
  assert.deepEqual(menuGroups(o), { left: ["brand", "documents", "dd1", "dd9", "screenshare"], center: [], right: ["account"] });
});

// the account menu's own entries are menu items: they move, never get lost, and go back
// into the account menu when left out
test("cleanLayout: account entries move anywhere and are never lost", () => {
  const o = cleanLayout({
    tree: { d: "col", c: [{ bar: [...TOPMENU, "dd1", "logout"] }, { p: "pages" }] },
    menus: { dd1: { name: "Me", items: ["profile", "lab"] }, account: { items: ["admin"] } },
  });
  assert.deepEqual(o.menus.dd1.items, ["profile", "lab"]);
  assert.deepEqual(o.menus.account.items, ["layout"]); // Admin is in the top menu already; Layout comes back
  assert.ok(o.tree.c[0].bar.includes("logout"));
  // a layout from before: the account menu holds its four entries, in today's order
  assert.deepEqual(cleanLayout({ tree: { d: "col", c: [{ p: "nav" }, { p: "pages" }] } }).menus.account.items, ["profile", "lab", "layout", "logout"]);
});

// a floating block's place: one of nine, bottom centre by default (not written)
test("cleanTree: a floating block keeps its place; nothing else does", () => {
  const t = cleanTree({ d: "col", c: [{ bar: [...TOPMENU] }, { bar: ["next"], o: "float", at: "top-left" }, { p: "thumbs", o: "float", at: "middle-right" }, { p: "pages" }, { p: "props", o: "card", at: "top-left" }, { bar: ["prev"], o: "float", at: "<x>" }, { bar: ["rotate"], at: "top-left" }, { bar: ["zoom"], o: "float", at: "bottom-center" }] });
  assert.deepEqual(t.c[1], { bar: ["next"], o: "float", at: "top-left" });
  assert.deepEqual(t.c[2], { p: "thumbs", o: "float", at: "middle-right" });
  assert.deepEqual(t.c[4], { p: "props", o: "card" });
  assert.deepEqual(t.c[5], { bar: ["prev"], o: "float" });
  assert.deepEqual(t.c[6], { bar: ["rotate"] });
  assert.deepEqual(t.c[7], { bar: ["zoom"], o: "float" });
});

test("cleanSettings: a tablet or phone view without a tree of its own is not made (#240 review)", () => {
  const c = cleanSettings({ theme: {}, views: { desktop: { lib: { view: "grid" } }, phone: {}, tablet: { lib: { view: "list" } } } });
  assert.deepEqual(Object.keys(c.views), ["desktop"]);
  assert.equal(layoutFor(c, "phone").lib.view, "grid");
});

test("phone rules shared by the lab and the app: drawer, cover, no Thumbnails beside the pages, no resize lines", () => {
  assert.equal(overOn({ p: "side" }, true), "drawer");
  assert.equal(overOn({ p: "props" }, true), "cover");
  assert.equal(overOn({ p: "side" }, false), null);
  assert.equal(overOn({ p: "thumbs", o: "card" }, false), "card");
  const row = { d: "row", c: [{ p: "thumbs" }, { p: "pages" }] };
  const ctx = (narrow) => ({ size: DEF_LAYOUT.size, over: (n) => !!overOn(n, narrow), shown: () => true, narrow });
  assert.equal(hiddenOn(row, row.c[0], ctx(true)), true);
  assert.equal(hiddenOn(row, row.c[0], ctx(false)), false);
  assert.equal(resizes(row, row.c[1], ctx(true)), false);
  assert.equal(resizes(row, row.c[1], ctx(false)), true);
});
