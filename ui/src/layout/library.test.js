// The library's buttons in the layout (#256): a toolbar like the others, what an older layout
// becomes, what shows on which screen.
import test from "node:test";
import assert from "node:assert/strict";
import { cleanLayout, cleanSettings, settingsOf, layoutFor, presetOf, fromPreset, hiddenOf, shownOn, isLibraryBar, libraryBar, barShows, linesOf, allBars, findPart, parentOf, clone, DEF_LAYOUT } from "./schema.js";
import { LIBBTN, SELBTN, TOPMENU, ALLBTN } from "./blocks.js";
import { FUNCTIONS } from "./functions.js";

const libBar = (l) => allBars(l.tree).filter((b) => b.bar.some((i) => LIBBTN.includes(i)));
// a layout as saved before the library's buttons were blocks
const old = (lib, tree) => ({ lib: { view: "list", card: 130, bar: "top", sel: "bar", ...lib },
  tree: tree || { d: "col", c: [{ bar: [...TOPMENU] }, { d: "row", c: [{ p: "side" }, { d: "col", c: [{ p: "crumbs" }, { bar: [...ALLBTN] }, { d: "row", c: [{ p: "thumbs" }, { p: "pages" }, { p: "props" }] }] }], sz: [300, 900] }] },
  align: { props: "right", export: "right", account: "right" } });
const beside = (l) => { const [box, at] = parentOf(l.tree, findPart(l.tree, "pages")); return [box.c[at - 1], box.c[at + 1]]; };

test("each button of the library has the id of the function it calls", () => {
  for (const i of LIBBTN) assert.ok(FUNCTIONS.some((f) => f.id === i), i);
});

test("an older layout gets the library's toolbar where its action bar was", () => {
  const top = cleanLayout(old({}));
  assert.deepEqual(beside(top)[0], { bar: LIBBTN });
  assert.equal(libBar(top).length, 1);
  assert.deepEqual([top.align.list, top.align.grid], ["right", "right"]);
  assert.deepEqual(top.tree.c[1].sz, [300, 900]); // the shares around it are kept
  assert.deepEqual(top.lib, { view: "list", card: 130 });
  assert.deepEqual(beside(cleanLayout(old({ bar: "bottom" })))[1], { bar: LIBBTN });
  assert.equal(libBar(cleanLayout(old({ bar: "float" })))[0].o, "float");
});

test("an older layout without the selection's actions has them hidden, and they stay hidden", () => {
  const l = cleanLayout(old({ sel: "none" }));
  assert.deepEqual(hiddenOf(l), ["selectall", ...SELBTN]);
  const again = layoutFor(fromPreset(JSON.parse(JSON.stringify(presetOf(settingsOf(l))))).settings, "desktop");
  assert.deepEqual(hiddenOf(again), ["selectall", ...SELBTN]);
  assert.deepEqual(again.tree, l.tree);
});

test("a preset without a tree keeps its action bar's place", () => {
  assert.deepEqual(beside(cleanLayout({ lib: { bar: "bottom" } }))[1], { bar: LIBBTN });
  assert.equal(libBar(cleanLayout({ lib: { bar: "bottom" } })).length, 1);
  assert.deepEqual(hiddenOf(cleanLayout({ lib: { sel: "none" } })), ["selectall", ...SELBTN]);
  assert.deepEqual(cleanLayout({}).tree, DEF_LAYOUT.tree);
});

test("the library's buttons taken out stay out; one that is missing goes back beside the others", () => {
  const none = clone(DEF_LAYOUT);
  allBars(none.tree).forEach((b) => (b.bar = b.bar.filter((i) => !LIBBTN.includes(i))));
  none.tree.c[1].c[1].c = none.tree.c[1].c[1].c.filter((k) => !k.bar || k.bar.length);
  const kept = cleanSettings(settingsOf(none)).views.desktop;
  assert.equal(libBar(kept).length, 0);
  assert.deepEqual(kept.hidden, LIBBTN);
  const one = clone(DEF_LAYOUT);
  libBar(one)[0].bar = LIBBTN.filter((i) => i !== "upload");
  assert.ok(libBar(cleanLayout(one))[0].bar.includes("upload"));
});

test("the library's toolbar in a deep, a full or a stacked place: the pages are never lost, reading twice changes nothing", () => {
  const menu = { bar: [...TOPMENU] };
  let deep = { p: "pages" };
  for (let i = 0; i < 7; i++) deep = { d: i % 2 ? "col" : "row", c: [deep, { p: ["side", "crumbs", "thumbs", "props"][i] }].filter((k) => k.d || k.p), name: `b${i}` };
  deep = { d: "col", c: [menu, deep] };
  const full = { d: "col", c: [menu, ...Array.from({ length: 14 }, (_, i) => ({ d: "col", c: [], name: `n${i}` })), { p: "pages" }] };
  for (const tree of [deep, full, { d: "col", c: [{ p: "thumbs" }, { p: "pages" }] }, { p: "pages" }, { d: "row", c: [{ p: "pages" }], name: "X" }]) {
    for (const bar of ["top", "bottom", "float"]) {
      const l = cleanLayout(old({ bar }, tree));
      assert.equal(libBar(l).length, 1);
      assert.equal(!!findPart(l.tree, "side"), JSON.stringify(tree).includes('"side"')); // not the default tree
      assert.deepEqual(cleanLayout({ ...clone(l), hidden: hiddenOf(l) }).tree, l.tree);
    }
  }
});

test("shownOn: what a toolbar shows on each screen", () => {
  const plain = LIBBTN.filter((i) => !SELBTN.includes(i)), L = DEF_LAYOUT;
  assert.deepEqual(shownOn(L, LIBBTN, {}), plain); // the list, nothing selected
  assert.deepEqual(shownOn(L, LIBBTN, { selected: 1 }), LIBBTN);
  assert.deepEqual(shownOn(L, LIBBTN, { all: true }), LIBBTN); // the lab's Edit
  assert.deepEqual(shownOn(L, LIBBTN, { viewing: true, all: true }), []); // its own toolbar: not with a document open
  assert.deepEqual(shownOn(L, ["brand", "upload", "rename"], { viewing: true }), ["brand", "upload"]); // Upload in the top menu
  assert.deepEqual(shownOn(L, ["prev", "upload"], { viewing: true }), ["prev", "upload"]);
  assert.deepEqual(shownOn(L, ["prev", "upload"], {}), ["upload"]);
  assert.ok(isLibraryBar({ bar: ["upload"] }) && !isLibraryBar({ bar: ["upload", "dd1"] }) && !isLibraryBar({ bar: [] }) && !isLibraryBar({ p: "pages" }));
});

test("the library's toolbar between the folder tree and the pages: one line, as before it was there", () => {
  const ctx = { shown: () => true, over: (n) => !!n.o, narrow: false, size: DEF_LAYOUT.size };
  for (const bar of ["top", "bottom"]) for (const flip of [false, true]) {
    const two = [{ p: "side" }, { p: "pages" }], l = cleanLayout(old({ bar }, { d: "col", c: [{ bar: [...TOPMENU] }, ...(flip ? two.reverse() : two)] }));
    const n = l.tree, lines = linesOf(n, n.c.map((_, i) => i), ctx).filter(Boolean);
    assert.deepEqual(lines.map((x) => [n.c[x.a].p, n.c[x.b].p].sort()), [["pages", "side"]], `${bar} ${flip}`);
  }
});

test("in the Trash: nothing uploaded, made or renamed; Empty Trash leads the library's toolbar, in the Trash itself", () => {
  const L = DEF_LAYOUT, bar = libraryBar(L), top = allBars(L.tree).find((b) => b.bar.includes("brand"));
  assert.equal(bar, libBar(L)[0]);
  assert.deepEqual(shownOn(L, LIBBTN, { trash: true }), ["selectall", "list", "grid"]);
  assert.deepEqual(barShows(L, bar, { trash: true, emptying: true, selected: 1 }), ["emptytrash", "selectall", "move", "trash", "list", "grid"]);
  assert.ok(!barShows(L, bar, { trash: true }).includes("emptytrash")); // a folder in the Trash
  assert.ok(!barShows(L, top, { trash: true, emptying: true }).includes("emptytrash"));
  assert.ok(!barShows(L, bar, { trash: true, emptying: true, viewing: true }).includes("emptytrash"));
});
