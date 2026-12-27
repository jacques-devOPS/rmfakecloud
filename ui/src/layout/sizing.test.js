// node --test ui/src/layout/sizing.test.js: the sizing rule and the button rules shared by
// the lab and the app (schema.js, LAB steps 5b, 5c, 5f A)
import { test } from "node:test";
import assert from "node:assert/strict";
import { cellOf, minOf, weightsOf, drawnIn, dockedBars, barKey, dirOf, stripRow, resizes, widest, hasPart, sizable, moveShare, buttonShown, menuSections, barGroups, cleanLayout, cleanTree, thumbBox, thumbCell, hugSize, thumbVars, hugs, moveSteps, acrossOf, acrossIn, hugAt, parentOf, boxOf, partWidth, findPart, linesOf, runOf, THUMB, axisOf, standsAs, sizeIn, limitsOf, numberOf, numbersFor, moveNumber, DEF_LAYOUT } from "./schema.js";

const size = { side: 220, thumbs: 92, props: 240 };
const ctx = (shown = () => true) => ({ size, over: (n) => !!n.o, shown, narrow: false });
// the maintainer's layout of #233: a column of the folder tree and Thumbnails, beside the
// column of the Path, a toolbar and the pages
const sideCol = { d: "col", c: [{ p: "side" }, { p: "thumbs" }] };
const mainCol = { d: "col", c: [{ p: "crumbs" }, { bar: ["zoom"] }, { p: "pages" }] };
const row = { d: "row", c: [sideCol, mainCol] };

test("cellOf: a stack beside the pages has one number; with Thumbnails it is as large as the whole thumbnails that fit (5l)", () => {
  const c = cellOf(row, sideCol, 0, ctx());
  assert.deepEqual(c, { share: 0, width: 216, height: 0, grow: false, strip: false, mode: "width", hug: true }); // number 220: two thumbnails of 92 (2 * 104 + 8)
  assert.equal(cellOf(row, sideCol, 0, ctx((p) => p !== "thumbs")).width, 216); // Thumbnails closed: the same, so opening them moves nothing (#233)
  const wide = { ...size, thumbs: 300 };
  assert.equal(cellOf(row, sideCol, 0, { ...ctx(), size: wide }).width, 320); // never smaller than one thumbnail: its cell (312) and the part's edges (8)
  assert.equal(cellOf(row, sideCol, 0, { ...ctx((p) => p !== "thumbs"), size: wide }).width, 320);
  // the folder tree folded away: Thumbnails as large as their own whole thumbnails
  assert.equal(cellOf(row, sideCol, 0, ctx((p) => p !== "side")).width, 112);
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
  assert.equal(cellOf(r, r.c[2], 2, ctx()).width, 112);
  assert.equal(cellOf(r, r.c[2], 2, ctx(() => false)).width, 0);
  const strip = { d: "row", c: [{ p: "crumbs" }, { bar: ["zoom"] }] };
  assert.deepEqual(cellOf(strip, strip.c[0], 0, ctx()), { share: 0, width: 0, height: 0, grow: true, strip: true, mode: "grow", hug: false });
  assert.equal(cellOf(strip, strip.c[1], 1, ctx()).grow, false);
});

test("cellOf: a number is never beaten by a share on the way to the pages; inside a stack shares win (5l)", () => {
  const r = { d: "row", c: [{ p: "side" }, { p: "pages" }], sz: [300, 900] };
  assert.deepEqual([cellOf(r, r.c[0], 0, ctx()).share, cellOf(r, r.c[0], 0, ctx()).mode, cellOf(r, r.c[0], 0, ctx()).width], [0, "width", 220]);
  assert.deepEqual([cellOf(r, r.c[1], 1, ctx()).share, cellOf(r, r.c[1], 1, ctx()).mode], [0, "grow"]); // the pages take what is left
  const st = { d: "col", c: [{ p: "side" }, { p: "props" }], sz: [300, 100] };
  assert.equal(cellOf(st, st.c[0], 0, ctx()).share, 300);
  assert.equal(cellOf({ ...st, sz: [300] }, st.c[0], 0, ctx()).share, 0); // shares not matching the blocks: ignored
  const o = { d: "col", c: [{ p: "side", o: "drawer" }, { p: "props" }], sz: [300, 900] };
  assert.equal(cellOf(o, o.c[0], 0, ctx()).share, 0); // over the pages: none
});

test("weightsOf: inside a stack a block not drawn keeps its weight, or its usual width, never 0 (#234 1)", () => {
  const r = { d: "row", c: [{ p: "side" }, { p: "props" }] };
  assert.deepEqual(weightsOf(r, [220, 0], ctx()), [220, 240]);
  assert.deepEqual(weightsOf({ ...r, sz: [200, 150] }, [220, 0], ctx()), [220, 150]);
  const c = { d: "col", c: [{ p: "side" }, { p: "props" }] };
  assert.deepEqual(weightsOf(c, [500, 0], ctx()), [500, 200]);
  const s = { d: "row", c: [{ p: "crumbs" }, { bar: ["zoom"] }] };
  assert.deepEqual(weightsOf(s, [400, 0], ctx()), [400, 200]); // a row of strips: every block resizes
  // on the way to the pages no block has a weight: none is shared (5l)
  const p = { d: "row", c: [{ p: "side" }, { p: "pages" }, { p: "props" }] };
  assert.deepEqual(weightsOf(p, [220, 800, 240], ctx()), [0, 0, 0]);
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
  assert.equal(minOf(r, r.c[2], ctx()), 80); // one thumbnail of the smallest size: 60, its cell and the edges
  assert.equal(minOf(r, r.c[1], ctx()), 60);
  assert.equal(minOf(r, sideCol, ctx()), 160); // a box: its widest lowest part
  assert.equal(minOf(sideCol, sideCol.c[1], ctx()), 60); // heights: 60
  assert.deepEqual(moveShare([700, 110], 0, 1, 500, [60, 78]), [732, 78]);
  assert.deepEqual(moveShare([220, 800], 0, 1, -300, [160, 60]), [160, 860]);
});

test("cellOf mode: one order for the lab and the app: share, grow, width, content (#235 review 1)", () => {
  const noPages = { d: "row", c: [{ p: "side" }, { p: "props" }] };
  assert.deepEqual([cellOf(noPages, noPages.c[0], 0, ctx()).mode, cellOf(noPages, noPages.c[0], 0, ctx()).width], ["grow", 220]);
  const r = { d: "row", c: [{ p: "side" }, { p: "props" }], sz: [300, 900] };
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
  assert.equal(resizes(row, sideCol, ctx()), false); // on the way to the pages: a number, no share (5l)
  assert.equal(resizes(sideCol, sideCol.c[0], ctx()), true); // inside the stack
  assert.equal(resizes(sideCol, { p: "side", o: "drawer" }, ctx()), false);
  assert.equal(widest({ d: "col", c: [{ p: "side", o: "drawer" }, { p: "thumbs" }] }, ctx()), 112);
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
  const r = { d: "row", c: [{ p: "side" }, { p: "props" }], sz: [500] };
  assert.deepEqual(weightsOf(r, [220, 0], ctx()), [220, 240]);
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

// LAB step 5k: Thumbnails. One box, a part as large as its thumbnails on every side, never
// a share; the line beside them steps whole thumbnails.
const beside = { d: "row", c: [{ p: "thumbs" }, { p: "pages" }], sz: [1000, 760] };
const under = { d: "col", c: [{ p: "pages" }, { p: "thumbs" }] };

test("thumbnails: the box is an A4 page of the thumbnail size; the cell and the part are worked out from it", () => {
  assert.deepEqual(thumbBox(92), { width: 92, height: 130 });
  assert.deepEqual(thumbCell(92), { width: 104, height: 160 });
  // along a row the size is the box's height: the side that sets the part's size
  assert.deepEqual(thumbBox(92, true), { width: 65, height: 92 });
  assert.deepEqual(thumbCell(92, true), { width: 77, height: 122 });
  assert.deepEqual([60, 92, 180].map((w) => hugSize({ thumbs: w }, 1, false)), [80, 112, 200]); // one across
  assert.deepEqual([60, 92, 180].map((w) => hugSize({ thumbs: w }, 1, true)), [98, 130, 218]); // one row: the size, 30 and 8
  assert.equal(hugSize(size, 2, false), 216);
  assert.equal(hugSize(size, 2, true), 252);
  assert.equal(thumbVars(size, 1, true)["--t-h"], "92px");
  assert.equal(thumbVars(size, 1, true)["--t-w"], "65px");
  assert.equal(hugSize(size, 3, false, 15), 335); // the scroll bar's room is part of it
  assert.equal(acrossOf({ across: 9 }), 1);
  assert.equal(acrossOf({ across: "2" }), 1);
  assert.equal(thumbVars(size, 2)["--t-n"], "2");
  assert.equal(thumbVars(size, 1)["--t-cw"], "104px");
});

test("thumbnails beside the pages: a width, never a share, whatever shares the row has saved (#233)", () => {
  const c = cellOf(beside, beside.c[0], 0, ctx());
  assert.deepEqual(c, { share: 0, width: 112, height: 0, grow: false, strip: false, mode: "width", hug: true });
  assert.deepEqual([cellOf(beside, beside.c[1], 1, ctx()).share, cellOf(beside, beside.c[1], 1, ctx()).grow], [0, true]); // the pages take what is left
  assert.equal(resizes(beside, beside.c[0], ctx()), false);
  assert.deepEqual(weightsOf(beside, [932, 708], ctx()), [0, 0]);
  const two = { ...beside, c: [{ p: "thumbs", across: 2 }, { p: "pages" }] };
  assert.equal(cellOf(two, two.c[0], 0, ctx()).width, 216);
  assert.equal(cellOf(two, two.c[0], 0, { ...ctx(), bar: 15 }).width, 231);
  // on the other side of the pages: the same
  const right = { d: "row", c: [{ p: "pages" }, { p: "thumbs" }], sz: [300, 900] };
  assert.equal(cellOf(right, right.c[1], 1, ctx()).mode, "width");
  // not shown: nothing
  assert.equal(cellOf(beside, beside.c[0], 0, ctx(() => false)).width, 0);
});

test("thumbnails above or under the pages: one rule, a height of whole rows, never the full length (#266)", () => {
  assert.equal(runOf(under, under.c[1], null, ctx()), true);
  assert.equal(runOf(beside, beside.c[0], null, ctx()), false);
  assert.deepEqual(cellOf(under, under.c[1], 1, ctx()), { share: 0, width: 0, height: 130, grow: false, strip: false, mode: "height", hug: true });
  const above = { d: "col", c: [{ p: "thumbs", across: 2 }, { p: "pages" }], sz: [900, 100] };
  assert.equal(cellOf(above, above.c[0], 0, ctx()).height, 252);
  assert.equal(cellOf(above, above.c[0], 0, ctx()).share, 0);
  // stacked with the pages through a box of theirs too
  const deep = { d: "col", c: [{ d: "row", c: [{ p: "pages" }, { p: "props" }] }, { p: "thumbs" }] };
  assert.equal(cellOf(deep, deep.c[1], 1, ctx()).mode, "height");
});

test("thumbnails stacked with another part in a column without the pages: they fill it and share its height", () => {
  assert.equal(hugs(sideCol, sideCol.c[1], ctx()), false);
  assert.equal(cellOf(sideCol, sideCol.c[1], 1, ctx()).mode, "grow");
  assert.equal(resizes(sideCol, sideCol.c[1], ctx()), true);
  assert.equal(cellOf(row, sideCol, 0, ctx()).width, 216); // the stack: the whole thumbnails that fit in its number (5l)
  // over the pages: not in the layout's sizes at all
  assert.equal(hugs(beside, { p: "thumbs", o: "card" }, ctx()), false);
});

test("linesOf: one stepping line for Thumbnails alone, on the side that faces the pages", () => {
  assert.deepEqual(linesOf(beside, [0, 1], ctx()), [{ step: 0 }]);
  const right = { d: "row", c: [{ p: "pages" }, { p: "thumbs" }] };
  assert.deepEqual(linesOf(right, [0, 1], ctx()), [{ step: 1 }]);
  const mid = { d: "row", c: [{ p: "side" }, { p: "thumbs" }, { p: "pages" }] };
  assert.deepEqual(linesOf(mid, [0, 1, 2], ctx()), [{ size: 0 }, { step: 1 }]);
  assert.deepEqual(linesOf(under, [0, 1], ctx()), [{ step: 1 }]);
  assert.deepEqual(linesOf(sideCol, [0, 1], ctx()), [{ a: 0, b: 1 }]); // inside a stack they fill it: an ordinary line shares its height
  assert.deepEqual(linesOf(beside, [0, 1], { ...ctx(), narrow: true }), [null]);
  assert.deepEqual(linesOf(beside, [0, 1], ctx(() => false)), [null]);
  const alone = { d: "row", c: [{ p: "side" }, { p: "thumbs" }] };
  assert.deepEqual(linesOf(alone, [0, 1], ctx()), [{ a: 0, b: 1 }]); // no pages above: a stack's inside
});

test("moveSteps: whole thumbnails, at least one, never more than half of the box", () => {
  assert.equal(moveSteps({}, 104, size, false, 1648), 2);
  assert.equal(moveSteps({}, 60, size, false, 1648), 2); // past half a cell: the next whole number
  assert.equal(moveSteps({}, 40, size, false, 1648), 1);
  assert.equal(moveSteps({ across: 3 }, -500, size, false, 1648), 1);
  assert.equal(moveSteps({}, 5000, size, false, 1648), THUMB.most);
  assert.equal(moveSteps({}, 5000, size, false, 700), 3); // (350 - 8) / 104
  assert.equal(moveSteps({}, 5000, size, false, 200), 1); // a box too small for more than one
  assert.equal(moveSteps({}, 122, size, true, 742), 2); // rows of 122 px: (371 - 8) / 122
  assert.equal(moveSteps({}, 5000, size, true, 742), 2);
  assert.equal(moveSteps({}, 5000, size, true, 742, 130), 1); // the scroll bar's room counts
});

test("cleanTree: the number across is kept on Thumbnails only, from 2 to the most allowed", () => {
  const t = (across, p = "thumbs") => findPart(cleanTree({ d: "row", c: [{ p, across }, { p: "pages" }] }), p); // the check adds the top menu above
  assert.deepEqual(t(2), { p: "thumbs", across: 2 });
  assert.deepEqual(t(THUMB.most), { p: "thumbs", across: THUMB.most });
  assert.deepEqual(t(1), { p: "thumbs" });
  assert.deepEqual(t(THUMB.most + 1), { p: "thumbs" });
  assert.deepEqual(t("3"), { p: "thumbs" });
  assert.deepEqual(t(3, "side"), { p: "side" });
});

test("minOf: a box that holds Thumbnails is never made narrower than one thumbnail of the smallest size", () => {
  const r = { d: "row", c: [{ d: "col", c: [{ p: "thumbs" }] }, { p: "pages" }] };
  assert.equal(minOf(r, r.c[0], ctx()), 80);
  assert.equal(minOf(r, r.c[0], { ...ctx(), bar: 15 }), 95);
});

test("linesOf: one answer for each gap; on the way to the pages a size line or a stepping line, never a share line (5l)", () => {
  const dflt = { d: "row", c: [{ p: "thumbs" }, { p: "pages" }, { p: "props" }] };
  assert.deepEqual(linesOf(dflt, [0, 1, 2], ctx()), [{ step: 0 }, { size: 2 }]);
  // the maintainer's stacked layout: a column, Thumbnails, the pages
  const stacked = { d: "row", c: [{ d: "col", c: [{ p: "side" }, { p: "props" }] }, { p: "thumbs" }, { p: "pages" }] };
  assert.deepEqual(linesOf(stacked, [0, 1, 2], ctx()), [{ size: 0 }, { step: 1 }]);
  // Thumbnails on the far side of the pages, Properties after them
  const far = { d: "row", c: [{ p: "side" }, { p: "pages" }, { p: "thumbs" }, { p: "props" }] };
  assert.deepEqual(linesOf(far, [0, 1, 2, 3], ctx()), [{ size: 0 }, { step: 2 }, { size: 3 }]);
  // not drawn: the others as if they were not there
  assert.deepEqual(linesOf(dflt, [1, 2], ctx((p) => p !== "thumbs")), [{ size: 2 }]);
  // under the pages; and in a column without the pages, an ordinary line
  assert.deepEqual(linesOf(under, [0, 1], ctx()), [{ step: 1 }]);
  assert.deepEqual(linesOf(sideCol, [0, 1], ctx()), [{ a: 0, b: 1 }]);
  // nothing to resize beside a fixed part
  const fixed = { d: "col", c: [{ p: "crumbs" }, { p: "pages" }] };
  assert.deepEqual(linesOf(fixed, [0, 1], ctx()), [null]);
  // a phone screen: no lines
  assert.deepEqual(linesOf(dflt, [1, 2], { ...ctx(), narrow: true }), [null]);
});

test("runOf: which way Thumbnails run where the layout puts them: the drawing and the name of their size follow it", () => {
  const t = { p: "thumbs" };
  const tree = (inner) => ({ d: "col", c: [{ bar: ["zoom"] }, inner] });
  assert.equal(runOf(tree({ d: "row", c: [t, { p: "pages" }] }), t, null, ctx()), false); // beside the pages: down, the size is a width
  assert.equal(runOf(tree({ d: "col", c: [{ p: "pages" }, t] }), t, null, ctx()), true); // under them: along, the size is a height
  assert.equal(runOf(tree({ d: "row", c: [{ d: "col", c: [{ p: "side" }, t] }, { p: "pages" }] }), t, null, ctx()), false); // in the folder tree's column
  assert.equal(runOf(tree({ d: "row", c: [t, { p: "pages" }] }), t, "float", ctx()), true); // floating: one row
  assert.equal(runOf(tree({ d: "row", c: [t, { p: "pages" }] }), t, "card", ctx()), false);
  assert.equal(runOf(tree({ d: "row", c: [t, { p: "pages" }] }), t, "cover", ctx()), false);
});

// Review of the pull request of step 5k: a number across set in one place changed other
// places, where no line could set it back. It counts only where a stepping line stands.
test("acrossIn: the kept number across counts only where a stepping line can change it", () => {
  const t = { p: "thumbs", across: 3 };
  const beside = { d: "row", c: [t, { p: "pages" }] }, under = { d: "col", c: [{ p: "pages" }, t] };
  const inTree = { d: "col", c: [{ p: "side" }, t] };
  assert.equal(acrossIn(beside, t, ctx()), 3);
  assert.equal(acrossIn(under, t, ctx()), 3);
  assert.equal(acrossIn(under, t, { ...ctx(), narrow: true }), 1); // a phone screen: no line, one row
  assert.equal(acrossIn(inTree, t, ctx()), 1); // in a column it fills: as many per row as fit
  assert.equal(acrossIn(beside, { ...t, o: "cover" }, ctx()), 1); // over the pages
  assert.equal(acrossIn(null, t, ctx()), 1);
});

test("cellOf: on a phone screen Thumbnails under the pages are one row, whatever number across the layout keeps", () => {
  const t = { p: "thumbs", across: 3 }, under = { d: "col", c: [{ p: "pages" }, t] };
  assert.equal(cellOf(under, t, 1, ctx()).height, 3 * 122 + 8); // a wide screen: three rows
  const phone = cellOf(under, t, 1, { ...ctx(), narrow: true });
  assert.equal(phone.mode, "height");
  assert.equal(phone.height, hugSize(size, 1, true)); // 130: one row
});

test("cellOf: a number across kept on Thumbnails does not widen the folder tree's column", () => {
  const t = { p: "thumbs", across: 3 }, col = { d: "col", c: [{ p: "side" }, t] };
  const r = { d: "row", c: [col, { d: "col", c: [{ p: "pages" }] }] };
  assert.equal(cellOf(r, col, 0, ctx()).width, 216); // the whole thumbnails that fit in the folder tree's number (220), not the three kept (320)
  assert.equal(widest(col, ctx()), 220);
  assert.equal(partWidth(size, "thumbs"), 112); // one across unless its place counts more
  assert.equal(partWidth(size, "thumbs", 3), 320);
});

test("hugAt: which way Thumbnails run, how many across and at which size, one answer for the lab and the app", () => {
  const t = { p: "thumbs", across: 2 };
  const tree = (inner) => ({ d: "col", c: [{ bar: ["zoom"] }, inner] });
  assert.deepEqual(hugAt(tree({ d: "row", c: [t, { p: "pages" }] }), t, null, ctx()), { along: false, across: 2, size: 92 });
  assert.deepEqual(hugAt(tree({ d: "col", c: [{ p: "pages" }, t] }), t, null, ctx()), { along: true, across: 2, size: 92 });
  assert.deepEqual(hugAt(tree({ d: "col", c: [{ p: "pages" }, t] }), t, null, { ...ctx(), narrow: true }), { along: true, across: 1, size: 92 });
  // in a stack with the folder tree: as many as fit in the stack's number (220: two), the number kept on them is not used
  assert.deepEqual(hugAt(tree({ d: "row", c: [{ d: "col", c: [{ p: "side" }, t] }, { p: "pages" }] }), t, null, ctx()), { along: false, across: 2, size: 92 });
  // the stack under the pages: they run along a row (5l: their stack's place decides)
  // (number 220: one row of 92 would be 130 high, under the lower limit 160: one row, stretched to 122)
  assert.deepEqual(hugAt(tree({ d: "col", c: [{ p: "pages" }, { d: "row", c: [{ p: "side" }, t] }] }), t, null, ctx()), { along: true, across: 1, size: 122 });
  for (const over of ["float", "card", "cover"]) assert.deepEqual(hugAt(tree({ d: "row", c: [t, { p: "pages" }] }), t, over, ctx()), { along: over === "float", across: 1, size: 92 });
  assert.deepEqual(hugAt(tree({ p: "pages" }), t, null, ctx()), { along: false, across: 1, size: 92 }); // not in the tree
});

test("parentOf: where a block sits, for the lab and the app; boxOf is its row or column", () => {
  const t = { p: "thumbs" }, col = { d: "col", c: [{ p: "side" }, t] }, tree = { d: "row", c: [col, { p: "pages" }] };
  assert.deepEqual(parentOf(tree, t), [col, 1]);
  assert.deepEqual(parentOf(tree, col), [tree, 0]);
  assert.equal(parentOf(tree, { p: "props" }), null);
  assert.equal(boxOf(tree, t), col);
  assert.equal(boxOf(tree, tree), null);
});

// LAB step 5l A: one size rule for every block. A block with a size and a stack have one
// number on the way to the pages: a width beside them, a height above or under them.
const T = (c) => ({ d: "col", c: [{ bar: ["brand"] }, c] });
const at = (tree) => ({ ...ctx(), tree });

test("5l: what each block of a row or column on the way to the pages is", () => {
  const stack = { d: "col", c: [{ p: "side" }, { p: "props" }] }, bars = { d: "row", c: [{ p: "crumbs" }, { bar: ["zoom"] }] };
  const main = { d: "row", c: [stack, { p: "thumbs" }, { p: "pages" }] }, tree = { d: "col", c: [{ bar: ["brand"] }, bars, main] };
  assert.equal(standsAs(main, stack, at(tree)), "stack");
  assert.equal(standsAs(main, main.c[1], at(tree)), "block");
  assert.equal(standsAs(main, main.c[2], at(tree)), null); // the pages
  assert.equal(standsAs(tree, bars, at(tree)), null); // toolbars and the Path: as high as their controls
  assert.equal(standsAs(stack, stack.c[0], at(tree)), null); // inside a stack: nothing changes
  assert.equal(axisOf(main, at(tree)).row, true);
  assert.equal(axisOf(tree, at(tree)).row, false);
  assert.equal(axisOf(stack, at(tree)), null);
  // a block made in the lab, a stack inside another: stacks all the same
  const named = { d: "col", name: "Mine", c: [{ d: "row", c: [{ p: "side" }, { p: "props" }] }, { bar: ["zoom"] }] };
  const t2 = T({ d: "row", c: [named, { p: "pages" }] });
  assert.equal(standsAs(t2.c[1], named, at(t2)), "stack");
  // over the pages, or not shown: not there
  const t3 = T({ d: "row", c: [{ p: "side", o: "drawer" }, { p: "pages" }] });
  assert.equal(standsAs(t3.c[1], t3.c[1].c[0], at(t3)), null);
  assert.equal(standsAs(main, main.c[1], { ...ctx((p) => p !== "thumbs"), tree }), null);
});

test("5l: one size, never a share, beside the pages and above or under them", () => {
  for (const d of ["row", "col"]) for (const p of ["side", "props"]) for (const first of [true, false]) {
    const box = { d, c: first ? [{ p }, { p: "pages" }] : [{ p: "pages" }, { p }], sz: [500, 500] }, tree = T(box), i = first ? 0 : 1;
    const c = cellOf(box, box.c[i], i, at(tree));
    assert.deepEqual([c.mode, c.share, c.grow, d === "row" ? c.width : c.height], [d === "row" ? "width" : "height", 0, false, size[p]], `${p} ${d} ${first}`);
    assert.equal(cellOf(box, box.c[1 - i], 1 - i, at(tree)).mode, "grow");
    assert.deepEqual(linesOf(box, [0, 1], at(tree)), [{ size: i }]);
  }
});

test("5l: a stack has one number, within the limits its blocks share, kept in each of them, drawn now or not", () => {
  const stack = { d: "col", c: [{ p: "side" }, { p: "props" }], sz: [3, 1] }, box = { d: "row", c: [stack, { p: "pages" }] }, tree = T(box);
  assert.deepEqual(limitsOf(stack, at(tree)), [180, 360]); // folder tree 160 to 360, Properties 180 to 400
  assert.deepEqual(limitsOf(stack.c[0], at(tree)), [160, 360]);
  // should the two sizes differ (a layout from before), the larger: the stack was as wide as its widest part
  assert.equal(numberOf(stack, at(tree)), 240);
  assert.equal(numberOf(stack, { ...at(tree), size: { ...size, side: 160, props: 170 } }), 180); // brought within the stack's limits
  assert.equal(cellOf(box, stack, 0, at(tree)).width, 240);
  // the order of the two in the stack changes nothing; nor does a part closed, or not drawn (the app: Properties)
  const other = { d: "col", c: [{ p: "props" }, { p: "side" }] }, box2 = { d: "row", c: [other, { p: "pages" }] }, tree2 = T(box2);
  for (const shown of [() => true, (p) => p !== "props", (p) => p !== "side"]) {
    const c = { ...ctx(shown), tree: tree2, size: { ...size, side: 220, props: 340 } };
    assert.equal(cellOf(box2, other, 0, c).width, 340);
    assert.deepEqual(limitsOf(other, c), [180, 360]);
    assert.deepEqual(numbersFor(other, 252, c), { props: 252, side: 252 });
  }
  assert.deepEqual(numbersFor(stack, 301.4, at(tree)), { side: 301, props: 301 }); // kept in both
  assert.deepEqual(numbersFor(stack, 999, at(tree)), { side: 360, props: 360 });
  assert.deepEqual(moveNumber(stack, -100, at(tree)), { side: 180, props: 180 }); // from 240
  assert.deepEqual(moveNumber(stack.c[0], 30, at(tree)), { side: 250 });
  assert.deepEqual(numbersFor({ p: "thumbs" }, 100, at(tree)), {}); // Thumbnails: no number of px
  // inside the stack the line keeps its ratio, as before
  assert.equal(cellOf(stack, stack.c[0], 0, at(tree)).share, 3);
  assert.deepEqual(linesOf(stack, [0, 1], at(tree)), [{ a: 0, b: 1 }]);
  // side by side in one row above the pages: one height
  const rowStack = { d: "row", c: [{ p: "side" }, { p: "props" }] }, above = { d: "col", c: [rowStack, { p: "pages" }] }, t2 = T(above);
  assert.deepEqual([cellOf(above, rowStack, 0, at(t2)).mode, cellOf(above, rowStack, 0, at(t2)).height], ["height", 240]);
});

test("5l: a stack with Thumbnails is as large as the whole thumbnails that fit in its number, on every placement", () => {
  const mk = (d, first) => {
    const stack = { d: d === "row" ? "col" : "row", c: [{ p: "side" }, { p: "thumbs", across: 3 }] };
    const box = { d, c: first ? [stack, { p: "pages" }] : [{ p: "pages" }, stack] };
    return { stack, box, tree: T(box) };
  };
  for (const first of [true, false]) {
    const b = mk("row", first), u = mk("col", first), sz = (v, t = 92) => ({ ...size, side: v, thumbs: t });
    // beside the pages: a cell is 104 wide, the edges 8
    const w = (v, t) => sizeIn(b.box, b.stack, { ...at(b.tree), size: sz(v, t) });
    assert.deepEqual([w(220).kind, w(220).size, w(220).across, w(220).thumb], ["snap", 216, 2, 92]);
    assert.deepEqual([w(320).size, w(320).across], [320, 3]);
    assert.deepEqual([w(360).size, w(360).across], [320, 3]); // the room left over is given up
    assert.deepEqual([w(215).size, w(215).across, w(215).thumb], [160, 1, 140]); // one would be 112: the lower limit, the thumbnail stretched
    assert.deepEqual([w(160).size, w(160).across, w(160).thumb], [160, 1, 140]);
    assert.deepEqual([w(160, 60).size, w(160, 60).across, w(160, 60).thumb], [160, 2, 64]); // two of 60 are 152: stretched to 64
    assert.deepEqual([w(160, 180).size, w(160, 180).across, w(160, 180).thumb], [200, 1, 180]); // never smaller than one thumbnail
    // above or under the pages: a cell is 122 high (92 + the page number 18 + 12)
    const h = (v, t) => sizeIn(u.box, u.stack, { ...at(u.tree), size: sz(v, t) });
    assert.deepEqual([h(260).size, h(260).across, h(260).along], [252, 2, true]);
    assert.deepEqual([h(200).size, h(200).across, h(200).thumb], [160, 1, 122]); // one row would be 130: the lower limit, stretched
    // no room left over, whatever the number and the thumbnail size
    for (let v = 160; v <= 360; v += 7) for (let t = 60; t <= 180; t += 11) for (const [x, cellOfT] of [[w(v, t), (s) => s + 12], [h(v, t), (s) => s + 30]]) {
      assert.ok(x.size >= 160, `never under the lower limit: ${v} ${t}`);
      const left = x.size - 8 - x.across * cellOfT(x.thumb);
      assert.ok(left >= 0 && left < x.across, `no room left over: ${v} ${t} (${left})`);
    }
    // the drawing: the stack's width or height, and the thumbnails by hugAt
    assert.equal(cellOf(b.box, b.stack, first ? 0 : 1, { ...at(b.tree), size: sz(215) }).width, 160);
    assert.deepEqual(hugAt(b.tree, b.stack.c[1], null, { ...ctx(), size: sz(215) }), { along: false, across: 1, size: 140 });
    assert.deepEqual(hugAt(u.tree, u.stack.c[1], null, { ...ctx(), size: sz(260) }), { along: true, across: 2, size: 92 });
    assert.deepEqual(linesOf(b.box, [0, 1], at(b.tree)), [{ size: first ? 0 : 1 }]);
  }
});

test("5l: Thumbnails with a toolbar, no folder tree and no Properties: as large as their whole thumbnails, with the stepping line", () => {
  const t = { p: "thumbs", across: 2 };
  // a column of a toolbar and Thumbnails beside the pages: the stack is as wide as they are
  const st = { d: "col", c: [{ bar: ["zoom"] }, t] }, box = { d: "row", c: [st, { p: "pages" }] }, tree = T(box);
  assert.equal(standsAs(box, st, at(tree)), "stack");
  assert.deepEqual([sizeIn(box, st, at(tree)).kind, cellOf(box, st, 0, at(tree)).width], ["hug", 216]);
  assert.deepEqual(linesOf(box, [0, 1], at(tree)), [{ step: 0 }]);
  assert.equal(sizeIn(box, st, at(tree)).hug, t);
  assert.deepEqual(hugAt(tree, t, null, ctx()), { along: false, across: 2, size: 92 });
  // a block made in the lab, a toolbar above Thumbnails in it, above the pages: as high as
  // what it holds (Thumbnails keep their rows, the toolbar its height); the stepping line
  // stands beside the block, on its side that faces the pages, and the block takes the
  // half limit (`hug`): it is still the stack of the design
  for (const inner of [[{ bar: ["zoom"] }, t], [t, { bar: ["zoom"] }], [t]]) for (const first of [true, false]) {
    const pass = { d: "col", name: "Mine", c: inner }, up = { d: "col", c: first ? [pass, { p: "pages" }] : [{ p: "pages" }, pass] }, t2 = T(up), i = first ? 0 : 1, ti = inner.indexOf(t);
    assert.equal(standsAs(up, pass, at(t2)), "pass");
    assert.deepEqual([cellOf(up, pass, i, at(t2)).mode, cellOf(up, pass, i, at(t2)).hug], ["content", true]);
    assert.deepEqual([cellOf(pass, t, ti, at(t2)).mode, cellOf(pass, t, ti, at(t2)).height], ["height", 252]);
    assert.deepEqual(hugAt(t2, t, null, ctx()), { along: true, across: 2, size: 92 });
    assert.deepEqual(linesOf(up, [0, 1], at(t2)), [{ step: i }]);
    assert.equal(sizeIn(up, pass, at(t2)).hug, t);
    assert.deepEqual(linesOf(pass, inner.map((_, x) => x), at(t2)), inner.slice(1).map(() => null)); // none inside
  }
  // a block made in the lab holding only Thumbnails, beside the pages
  const named = { d: "col", name: "Mine", c: [t] }, b2 = { d: "row", c: [{ p: "pages" }, named] }, t4 = T(b2);
  assert.deepEqual([cellOf(b2, named, 1, at(t4)).mode, cellOf(b2, named, 1, at(t4)).width], ["width", 216]);
  assert.deepEqual(linesOf(b2, [0, 1], at(t4)), [{ step: 1 }]);
});

test("5l: a layout saved before reads its shares as numbers, once", () => {
  // the maintainer's layout: the folder tree and Properties in one column, 233 px wide
  const old = { tree: { d: "col", c: [{ bar: ["brand"] }, { d: "row", sz: [233, 1292], c: [{ d: "col", sz: [2, 1], c: [{ p: "side" }, { p: "props" }] }, { p: "pages" }] }] }, size: { side: 360, thumbs: 91, props: 323 } };
  const a = cleanLayout(old), main = a.tree.c.find((k) => hasPart(k, "pages"));
  assert.deepEqual([a.size.side, a.size.props], [233, 233]);
  assert.equal(main.sz, undefined);
  assert.deepEqual(main.c[0].sz, [2, 1]); // the ratio inside the stack is kept
  assert.deepEqual(cleanLayout(a), a); // read again: the same
  // a share of 0, or none: the number stays; out of the limits: brought within them
  const zero = cleanLayout({ tree: { d: "row", sz: [0, 900], c: [{ p: "side" }, { p: "pages" }] }, size: { side: 300 } });
  assert.equal(zero.size.side, 300);
  const big = cleanLayout({ tree: { d: "col", sz: [40, 900, 900], c: [{ bar: ["brand"] }, { p: "props" }, { p: "pages" }] }, size: {} });
  assert.equal(big.size.props, 400);
  // Thumbnails keep no number of px: their share is dropped, their size stays
  const th = cleanLayout({ tree: { d: "row", sz: [300, 900], c: [{ p: "thumbs" }, { p: "pages" }] }, size: { thumbs: 120 } });
  assert.deepEqual([th.size.thumbs, th.tree.c ? th.tree.sz : undefined], [120, undefined]);
  // a stack with no shares was as wide as its widest part: both take the larger size
  for (const [side, props, want] of [[220, 240, 240], [180, 380, 360], [300, 200, 300]]) {
    const st = cleanLayout({ tree: { d: "col", c: [{ bar: ["brand"] }, { d: "row", c: [{ d: "col", c: [{ p: "props" }, { p: "side" }] }, { p: "pages" }] }] }, size: { side, props } });
    assert.deepEqual([st.size.side, st.size.props], [want, want], `${side} and ${props}`);
    assert.deepEqual(cleanLayout(st), st);
  }
  // blocks that are not one stack keep their own sizes (the default layout: the folder tree and Properties on both sides)
  const two = cleanLayout({ size: { side: 300, props: 200 } });
  assert.deepEqual([two.size.side, two.size.props], [300, 200]);
  // a phone's layout: the folder tree is a drawer there; shares carried over from the desktop's are not its width
  const ph = { tree: { d: "col", c: [{ bar: ["brand"] }, { d: "row", sz: [330, 900], c: [{ p: "side" }, { p: "pages" }] }] }, size: { side: 220 } };
  assert.equal(cleanLayout(ph, true).size.side, 220);
  assert.equal(cleanLayout(ph, false).size.side, 330);
  assert.equal(DEF_LAYOUT.size.side, 220);
});
