// The functions a button can call (#256): run with `node --test`
import test from "node:test";
import assert from "node:assert/strict";
import { FUNCTIONS, callOf, fnOf, canRun, runsAlone, pressOf } from "./functions.js";
import { cleanLayout, cleanSettings, settingsOf, layoutFor, hiddenOf, noWayOut, menuGroups, DEF_LAYOUT } from "./schema.js";

const f = (id) => fnOf(callOf(id));

test("every function has an id of its own, and a set's choices exist", () => {
  assert.equal(new Set(FUNCTIONS.map((x) => x.id)).size, FUNCTIONS.length);
  for (const x of FUNCTIONS) for (const c of x.set || []) assert.ok(f(c)?.choice, c);
});

test("canRun: a function works where what it needs is there, whatever the screen", () => {
  const reading = { open: true, page: true }, list = (selected, more) => ({ list: true, selected, ...more });
  // Download, Rename, Move, Trash: the open document, or those selected
  for (const id of ["pdf", "rmdoc", "rename", "move", "trash"]) {
    assert.equal(canRun(f(id), reading), true, id);
    assert.equal(canRun(f(id), list(1)), true, id);
    assert.equal(canRun(f(id), list(0)), false, id);
  }
  assert.equal(canRun(f("rename"), list(2)), false);
  assert.equal(canRun(f("pdf"), list(2)), true);
  assert.equal(canRun(f("pdf"), list(2, { folders: true })), false);
  assert.equal(canRun(f("trash"), list(2, { folders: true })), true);
  // a page to turn or a list to select in
  assert.equal(canRun(f("rotate"), reading), true);
  assert.equal(canRun(f("rotate"), list(1)), false);
  assert.equal(canRun(f("selectall"), reading), false);
  assert.equal(canRun(f("clear"), list(0)), false);
  // a document open that cannot be shown: no page to turn, but it can be downloaded and left
  assert.equal(canRun(f("rotate"), { open: true }), false);
  for (const id of ["pdf", "back"]) assert.equal(canRun(f(id), { open: true }), true, id);
  // nothing needed
  for (const id of ["logout", "upload", "documents"]) assert.equal(canRun(f(id), {}), true, id);
  // the Trash has its own functions
  assert.equal(canRun(f("restore"), list(1)), false);
  assert.equal(canRun(f("restore"), list(1, { inTrash: true })), true);
  assert.equal(canRun(f("trash"), list(1, { inTrash: true })), false);
  // the search is in the folder tree
  assert.equal(canRun(f("search"), { parts: ["side"] }), true);
  assert.equal(canRun(f("search"), { parts: ["thumbs"] }), false);
  // sorting takes a list on the screen
  assert.equal(canRun(f("sort-name"), list(0)), true);
  assert.equal(canRun(f("sort-name"), reading), false);
  // a part the layout does not show
  assert.equal(canRun(f("props"), { ...reading, parts: ["thumbs"] }), false);
});

test("runsAlone: one function runs; a set, two functions or an entry open a list", () => {
  assert.equal(runsAlone(["fn:rotate"])?.id, "rotate");
  for (const items of [[], ["fn:fit"], ["fn:rotate", "fn:next"], ["screenshare"], ["fn:nothing"]]) assert.equal(runsAlone(items), null);
});

const tree = (...bar) => ({ d: "col", c: [{ bar }, { p: "pages" }] });

test("a made item: only known functions, looks and icons; the same function in two items", () => {
  const o = cleanLayout({ tree: tree("brand", "dd1", "dd2"), menus: {
    dd1: { name: "A", look: "both", icon: "rotate", items: ["fn:rotate", "fn:rotate", "fn:<img>", "screenshare", "fn:screenshare"] },
    dd2: { name: "B", look: "constructor", icon: "<svg>", items: ["fn:rotate"] },
    account: { items: ["fn:rotate"] },
  } });
  assert.deepEqual(o.menus.dd1, { name: "A", look: "both", icon: "rotate", items: ["fn:rotate", "screenshare", "fn:screenshare"] });
  assert.deepEqual(o.menus.dd2, { name: "B", items: ["fn:rotate"] });
  assert.ok(!o.menus.account.items.includes("fn:rotate"));
});

test("an entry taken out stays out once saved; a layout from before has them all", () => {
  const l = cleanLayout({ ...DEF_LAYOUT });
  l.tree.c[0].bar = l.tree.c[0].bar.filter((i) => i !== "screenshare");
  l.menus.account.items = l.menus.account.items.filter((i) => i !== "logout");
  l.menus.dd1 = { name: "Aside", items: ["fn:next"] };
  const saved = cleanSettings(JSON.parse(JSON.stringify(settingsOf(l))));
  const back = layoutFor(saved, "desktop");
  assert.deepEqual(hiddenOf(back), ["screenshare", "logout", "dd1"]);
  assert.deepEqual(back.menus.dd1.items, ["fn:next"]);
  // the same layout without the list of hidden items: from before, nothing is lost
  const { hidden, ...older } = back;
  assert.equal(hidden.length, 3);
  assert.deepEqual(hiddenOf(cleanLayout(older)), []);
  // the name and version too: it marks nothing since the anchor (#328)
  assert.ok(!cleanLayout({ tree: tree("documents"), hidden: ["brand"] }).tree.c[0].bar.includes("brand"));
});

test("noWayOut: what no button leads to; a button in a hidden menu does not count", () => {
  assert.deepEqual(noWayOut(DEF_LAYOUT), []);
  const without = cleanLayout({ tree: tree("brand"), hidden: ["account"] });
  assert.deepEqual(noWayOut(without), ["Log out", "Appearance lab", "Layout"]);
  const made = (bar, hidden) => cleanLayout({ tree: tree("brand", ...bar), hidden: ["account", ...hidden], menus: { dd1: { items: ["fn:logout", "fn:lab"] } } });
  assert.deepEqual(noWayOut(made(["dd1"], [])), ["Layout"]);
  assert.deepEqual(noWayOut(made([], ["dd1"])), ["Log out", "Appearance lab", "Layout"]);
});

test("menuGroups: the top menu alone, or with the items of the other toolbars", () => {
  const l = cleanLayout({ tree: { d: "col", c: [{ bar: ["brand", "documents"] }, { bar: ["dd1", "zoom", "account"] }, { p: "pages" }] }, hidden: ["screenshare", "admin", "connect", "integrations"], menus: { dd1: { items: ["fn:rotate"] } } });
  assert.deepEqual(menuGroups(l, false), { left: ["brand", "documents"], center: [], right: [] });
  assert.deepEqual(menuGroups(l), { left: ["brand", "documents", "dd1"], center: [], right: ["account"] });
});

test("a made item in another's list is kept, once, never in itself", () => {
  const o = cleanLayout({ tree: tree("brand", "account", "dd1"), menus: {
    dd1: { name: "Menu", items: ["dd2", "dd1", "connect"] }, dd2: { name: "Turn", items: ["fn:rotate", "dd3"] }, dd3: { name: "Out", items: ["fn:logout", "dd1"] },
    dd4: { name: "Loop", items: ["dd5"] }, dd5: { name: "Loop", items: ["dd4"] }, account: { items: ["dd2", "profile"] },
  } });
  assert.deepEqual(o.menus.account.items.slice(0, 2), ["dd2", "profile"]); // the first holder read keeps it
  assert.deepEqual(o.menus.dd1.items, ["connect"]);
  assert.deepEqual(o.menus.dd2.items, ["fn:rotate", "dd3"]);
  assert.deepEqual(o.menus.dd3.items, ["fn:logout"]);
  assert.ok(!o.menus.dd4 && !o.menus.dd5); // in no toolbar and no menu
  assert.deepEqual(hiddenOf(o), []);
  assert.ok(!noWayOut(o).includes("Log out")); // reached through two lists
});

test("a value: on the face with the look value, a line of the list otherwise; it runs nothing (#305)", () => {
  const is = (look, ...items) => { const p = pressOf({ look, items }); return [p.face?.id || null, p.run?.id || null, p.opens, p.rest.length]; };
  assert.deepEqual(is("value", "fn:pagecount"), ["pagecount", null, false, 0]); // alone: nothing to press
  assert.deepEqual(is("value", "fn:zoomvalue", "fn:fit"), ["zoomvalue", null, true, 1]); // 78 % and the Fit choices
  assert.deepEqual(is("value", "fn:refit", "fn:zoomvalue"), ["zoomvalue", "refit", false, 1]); // 78 %, back to the fit
  assert.deepEqual(is("value", "fn:zoomvalue", "fn:pagecount"), ["zoomvalue", null, true, 1]); // the second one is a line
  assert.deepEqual(is(undefined, "fn:version", "profile"), [null, null, true, 2]); // About, with the version as a line
  assert.deepEqual(is("both", "fn:version"), [null, null, true, 1]);
  assert.deepEqual(is("value", "fn:rotate"), [null, "rotate", false, 1]); // no value: its name
  assert.deepEqual(is("value"), [null, null, true, 0]);
  assert.equal(canRun(f("pagecount"), {}), false);
  assert.equal(canRun(f("version"), {}), true);
  const l = cleanLayout({ tree: tree("brand", "dd1"), menus: { dd1: { name: "Zoom", look: "value", items: ["fn:zoomvalue", "fn:fit"] } } });
  assert.deepEqual(l.menus.dd1, { name: "Zoom", look: "value", items: ["fn:zoomvalue", "fn:fit"] });
});
