// node --test ui/src/layout/sizing.test.js: the sizing rule and the button rules shared by
// the lab and the app (schema.js, LAB steps 5b, 5c, 5f A)
import { test } from "node:test";
import assert from "node:assert/strict";
import { cellOf, minOf, weightsOf, drawnIn, dockedBars, barKey, partStrip, stripOf, dirOf, stripRow, resizes, widest, hasPart, sizable, moveShare, buttonShown, menuSections, barGroups, cleanLayout } from "./schema.js";

const size = { side: 220, thumbs: 92, props: 240 };
const ctx = (shown = () => true) => ({ size, over: (n) => !!n.o, shown, narrow: false });
// the maintainer's layout of #233: a column of the folder tree and Thumbnails, beside the
// column of the Path, a toolbar and the pages
const sideCol = { d: "col", c: [{ p: "side" }, { p: "thumbs" }] };
const mainCol = { d: "col", c: [{ p: "crumbs" }, { bar: ["zoom"] }, { p: "pages" }] };
const row = { d: "row", c: [sideCol, mainCol] };

test("cellOf: a column beside the pages keeps its widest part's width, Thumbnails shown or not (#233)", () => {
  assert.deepEqual(cellOf(row, sideCol, 0, ctx()), { share: 0, width: 220, grow: false, strip: false, mode: "width" });
  assert.equal(cellOf(row, sideCol, 0, ctx((p) => p !== "thumbs")).width, 220);
  const wide = { ...size, thumbs: 300 };
  assert.equal(cellOf(row, sideCol, 0, { ...ctx(), size: wide }).width, 318); // thumbs + 18 for the padding
  assert.equal(cellOf(row, sideCol, 0, { ...ctx((p) => p !== "thumbs"), size: wide }).width, 220);
});

test("cellOf: the pages grow; parts with a size grow in a column without the pages", () => {
  assert.equal(cellOf(row, mainCol, 1, ctx()).grow, true);
  assert.equal(cellOf(row, mainCol, 1, ctx()).width, 0);
  assert.equal(cellOf(sideCol, sideCol.c[0], 0, ctx()).grow, true);
  assert.equal(cellOf(mainCol, mainCol.c[0], 0, ctx()).grow, false); // the Path keeps its height
});

test("cellOf: a part beside the pages keeps its size; a row of strips lets the Path grow", () => {
  const r = { d: "row", c: [{ p: "side" }, { p: "pages" }, { p: "thumbs" }] };
  assert.equal(cellOf(r, r.c[0], 0, ctx()).width, 220);
  assert.equal(cellOf(r, r.c[2], 2, ctx()).width, 110);
  assert.equal(cellOf(r, r.c[2], 2, ctx(() => false)).width, 0);
  const strip = { d: "row", c: [{ p: "crumbs" }, { bar: ["zoom"] }] };
  assert.deepEqual(cellOf(strip, strip.c[0], 0, ctx()), { share: 0, width: 0, grow: true, strip: true, mode: "grow" });
  assert.equal(cellOf(strip, strip.c[1], 1, ctx()).grow, false);
});

test("cellOf: shares a resize line gave win; over the pages, none", () => {
  const r = { d: "row", c: [{ p: "side" }, { p: "pages" }], sz: [300, 900] };
  assert.equal(cellOf(r, r.c[0], 0, ctx()).share, 300);
  assert.equal(cellOf({ ...r, sz: [300] }, r.c[0], 0, ctx()).share, 0); // shares not matching the blocks: ignored
  const o = { d: "row", c: [{ p: "side", o: "drawer" }, { p: "pages" }], sz: [300, 900] };
  assert.equal(cellOf(o, o.c[0], 0, ctx()).share, 0);
});

test("weightsOf: a block not drawn keeps its weight, or its usual width, never 0 (#234 1)", () => {
  const r = { d: "row", c: [{ p: "side" }, { p: "pages" }, { p: "thumbs" }] };
  assert.deepEqual(weightsOf(r, [220, 800, 0], ctx()), [220, 800, 110]);
  assert.deepEqual(weightsOf({ ...r, sz: [200, 700, 150] }, [220, 800, 0], ctx()), [220, 800, 150]);
  const c = { d: "col", c: [{ p: "pages" }, { p: "props" }] };
  assert.deepEqual(weightsOf(c, [500, 0], ctx()), [500, 200]);
  const s = { d: "row", c: [{ p: "crumbs" }, { bar: ["zoom"] }] };
  assert.deepEqual(weightsOf(s, [400, 0], ctx()), [400, 200]); // a row of strips: every block resizes
});

test("sizable and moveShare: fixed parts and parts over the pages do not resize; shares kept in bounds", () => {
  assert.equal(sizable({ p: "crumbs" }), false);
  assert.equal(sizable({ p: "side", o: "drawer" }), false);
  assert.equal(sizable(sideCol), true);
  assert.deepEqual(moveShare([200, 800, 100], 0, 1, 50), [250, 750, 100]);
  assert.deepEqual(moveShare([200, 800], 0, 1, -500), [60, 940]);
  assert.deepEqual(moveShare([40, 40], 0, 1, 30), [40, 40]); // under 120 px together: neither under half
});

test("buttonShown, menuSections, barGroups: the Menus choices", () => {
  const L = cleanLayout({ tree: { d: "col", c: [{ bar: ["zoom", "view", "rotate", "thumbs"] }, { p: "pages" }] },
    groups: { fit: "zoom", layout: "view", rotate: "button", thumbs: "button", props: "view" }, align: { rotate: "right" } });
  assert.equal(buttonShown(L, "rotate"), true);
  assert.equal(buttonShown(L, "thumbs"), false); // no Thumbnails part in the tree
  assert.equal(buttonShown(L, "fitbtn"), false);
  assert.equal(buttonShown(L, "view"), true);
  assert.deepEqual(menuSections(L.groups, "view"), ["layout", "props"]);
  assert.deepEqual(menuSections(L.groups, "zoom"), ["fit"]);
  assert.deepEqual(menuSections(L.groups, "fitbtn"), ["fit"]);
  assert.deepEqual(barGroups(L, ["zoom", "view", "rotate"]), { left: ["zoom", "view"], center: [], right: ["rotate"] });
  assert.deepEqual(barGroups(L, ["zoom", "view", "rotate"], (i) => i !== "view"), { left: ["zoom"], center: [], right: ["rotate"] });
});

test("minOf and moveShare: a resize line never crushes a part below its lowest width", () => {
  const r = { d: "row", c: [{ p: "side" }, { p: "pages" }, { p: "thumbs" }] };
  assert.equal(minOf(r, r.c[0], ctx()), 160);
  assert.equal(minOf(r, r.c[2], ctx()), 78); // 60 + the padding
  assert.equal(minOf(r, r.c[1], ctx()), 60);
  assert.equal(minOf(r, sideCol, ctx()), 160); // a box: its widest lowest part
  assert.equal(minOf(sideCol, sideCol.c[1], ctx()), 60); // heights: 60
  assert.deepEqual(moveShare([700, 110], 0, 1, 500, [60, 78]), [732, 78]);
  assert.deepEqual(moveShare([220, 800], 0, 1, -300, [160, 60]), [160, 860]);
});

test("cellOf mode: one order for the lab and the app: share, grow, width, content (#235 review 1)", () => {
  const noPages = { d: "row", c: [{ p: "side" }, { p: "props" }] };
  assert.deepEqual([cellOf(noPages, noPages.c[0], 0, ctx()).mode, cellOf(noPages, noPages.c[0], 0, ctx()).width], ["grow", 220]);
  const r = { d: "row", c: [{ p: "side" }, { p: "pages" }], sz: [300, 900] };
  assert.equal(cellOf(r, r.c[0], 0, ctx()).mode, "share");
  assert.equal(cellOf(row, sideCol, 0, ctx()).mode, "width");
  const strip = { d: "row", c: [{ p: "crumbs" }, { bar: ["zoom"] }] };
  assert.equal(cellOf(strip, strip.c[1], 1, ctx()).mode, "content");
});

test("dirOf, stripRow, resizes, widest, hasPart", () => {
  assert.equal(dirOf(row, ctx()), "row");
  assert.equal(dirOf(row, { ...ctx(), narrow: true }), "col");
  assert.equal(stripRow({ d: "row", c: [{ p: "crumbs" }, { bar: ["zoom"] }] }, ctx()), true);
  assert.equal(stripRow(row, ctx()), false);
  assert.equal(resizes(row, sideCol, ctx()), true);
  assert.equal(resizes(row, { p: "side", o: "drawer" }, ctx()), false);
  assert.equal(widest({ d: "col", c: [{ p: "side", o: "drawer" }, { p: "thumbs" }] }, ctx()), 110);
  assert.equal(widest({ d: "col", c: [{ p: "props" }] }, ctx((p) => p !== "props")), 0);
  assert.equal(hasPart(row, "pages"), true);
  assert.equal(hasPart(sideCol, "pages"), false);
});

test("minOf: a part not shown adds nothing; the Path in a row of strips keeps 120 px", () => {
  const r = { d: "row", c: [{ p: "pages" }, { p: "thumbs" }] };
  assert.equal(minOf(r, r.c[1], ctx((p) => p !== "thumbs")), 60);
  const strip = { d: "row", c: [{ p: "crumbs" }, { bar: ["zoom"] }] };
  assert.equal(minOf(strip, strip.c[0], ctx()), 120);
  assert.equal(minOf(strip, strip.c[1], ctx()), 60);
});

test("weightsOf: shares not matching the blocks are not used (#235 review 4)", () => {
  const r = { d: "row", c: [{ p: "side" }, { p: "pages" }, { p: "thumbs" }], sz: [500, 900] };
  assert.deepEqual(weightsOf(r, [220, 800, 0], ctx()), [220, 800, 110]);
});

test("drawnIn: the top menu, blocks over the pages and boxes with nothing drawn are not drawn", () => {
  const has = (p) => p !== "props", bars = (b) => b.bar.includes("zoom");
  assert.equal(drawnIn({ bar: ["brand", "documents"] }, has, bars), false);
  assert.equal(drawnIn({ bar: ["page"], o: "float" }, has, bars), false);
  assert.equal(drawnIn({ p: "thumbs", o: "card" }, has, bars), false);
  assert.equal(drawnIn({ d: "col", c: [{ p: "props" }] }, has, bars), false);
  assert.equal(drawnIn({ d: "col", c: [{ bar: ["prev"] }, { d: "row", c: [{ p: "props" }] }] }, has, bars), false);
  assert.equal(drawnIn({ d: "col", c: [{ bar: ["zoom"] }] }, has, bars), true);
  assert.equal(drawnIn(sideCol, has, bars), true);
});

test("dockedBars and barKey: the docked toolbars with their places, not the top menu nor floating ones (LAB step 5f B)", () => {
  const tree = { d: "col", c: [{ bar: ["brand", "documents"] }, { d: "row", c: [{ p: "side" }, { d: "col", c: [{ bar: ["zoom"] }, { p: "pages" }, { bar: ["prev"], o: "float" }] }] }, { bar: ["export"] }] };
  assert.deepEqual(dockedBars({ tree }).map((b) => [b.key, b.bar.bar]), [["bar:1.1.0", ["zoom"]], ["bar:2", ["export"]]]);
  assert.equal(barKey([]), "bar:");
});

test("partStrip, stripOf: a part lies across its box in a row of strips, in a column holding the Pages, in any column on a phone (LAB step 5i)", () => {
  assert.equal(partStrip("strip", false, false), true);
  assert.equal(partStrip("col", true, false), true);
  assert.equal(partStrip("col", false, false), false);
  assert.equal(partStrip("col", false, true), true);
  assert.equal(partStrip("row", true, true), false);
  const withPages = { d: "col", c: [{ p: "thumbs" }, { p: "pages" }] };
  assert.equal(stripOf(withPages, withPages.c[0], ctx()), true);
  assert.equal(stripOf(withPages, withPages.c[1], ctx()), false); // the Pages never
  assert.equal(stripOf(sideCol, sideCol.c[1], ctx()), false); // beside the pages: a column
  assert.equal(stripOf(sideCol, sideCol.c[1], { ...ctx(), narrow: true }), true); // on a phone: a strip
  const r = { d: "row", c: [{ p: "thumbs" }, { p: "pages" }] };
  assert.equal(stripOf(r, r.c[0], ctx()), false);
  assert.equal(stripOf(r, r.c[0], { ...ctx(), narrow: true }), true); // the row is stacked on a phone
  assert.equal(stripOf(r, { bar: ["zoom"] }, ctx()), false); // a toolbar is not a part
});
