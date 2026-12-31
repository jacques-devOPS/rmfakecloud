// node --test ui/src/layout/sizing.test.js: the sizing rule and the button rules shared by
// the lab and the app (schema.js, LAB steps 5b, 5c, 5f A)
import { test } from "node:test";
import assert from "node:assert/strict";
import { cellOf, minOf, weightsOf, drawnIn, dockedBars, barKey, dirOf, stripRow, resizes, widest, hasPart, sizable, moveShare, buttonShown, menuSections, barGroups, cleanLayout, cleanTree, thumbBox, thumbCell, hugSize, thumbVars, hugs, runsAlong, stepsAt, moveSteps, acrossOf, acrossIn, hugAt, parentOf, boxOf, partWidth, findPart, linesOf, runOf, THUMB } from "./schema.js";

const size = { side: 220, thumbs: 92, props: 240 };
const ctx = (shown = () => true) => ({ size, over: (n) => !!n.o, shown, narrow: false });
// the maintainer's layout of #233: a column of the folder tree and Thumbnails, beside the
// column of the Path, a toolbar and the pages
const sideCol = { d: "col", c: [{ p: "side" }, { p: "thumbs" }] };
const mainCol = { d: "col", c: [{ p: "crumbs" }, { bar: ["zoom"] }, { p: "pages" }] };
const row = { d: "row", c: [sideCol, mainCol] };

test("cellOf: a column beside the pages keeps its widest part's width, Thumbnails shown or not (#233)", () => {
  assert.deepEqual(cellOf(row, sideCol, 0, ctx()), { share: 0, width: 220, height: 0, grow: false, strip: false, mode: "width", hug: false });
  assert.equal(cellOf(row, sideCol, 0, ctx((p) => p !== "thumbs")).width, 220);
  const wide = { ...size, thumbs: 300 };
  assert.equal(cellOf(row, sideCol, 0, { ...ctx(), size: wide }).width, 320); // one thumbnail of 300: its cell (312) and the part's edges (8)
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
  assert.equal(cellOf(r, r.c[2], 2, ctx()).width, 112);
  assert.equal(cellOf(r, r.c[2], 2, ctx(() => false)).width, 0);
  const strip = { d: "row", c: [{ p: "crumbs" }, { bar: ["zoom"] }] };
  assert.deepEqual(cellOf(strip, strip.c[0], 0, ctx()), { share: 0, width: 0, height: 0, grow: true, strip: true, mode: "grow", hug: false });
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
  const r = { d: "row", c: [{ p: "side" }, { p: "pages" }, { p: "props" }] };
  assert.deepEqual(weightsOf(r, [220, 800, 0], ctx()), [220, 800, 240]);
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
  const r = { d: "row", c: [{ p: "side" }, { p: "pages" }, { p: "props" }], sz: [500, 900] };
  assert.deepEqual(weightsOf(r, [220, 800, 0], ctx()), [220, 800, 240]);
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
  assert.equal(cellOf(beside, beside.c[1], 1, ctx()).share, 760); // the pages keep theirs
  assert.equal(resizes(beside, beside.c[0], ctx()), false);
  assert.deepEqual(weightsOf(beside, [932, 708], ctx()), [0, 708]);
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
  assert.equal(runsAlong(under, ctx()), true);
  assert.equal(runsAlong(beside, ctx()), false);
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
  assert.equal(cellOf(row, sideCol, 0, ctx()).width, 220); // the column: its widest part
  // over the pages: not in the layout's sizes at all
  assert.equal(hugs(beside, { p: "thumbs", o: "card" }, ctx()), false);
});

test("stepsAt: one stepping line for Thumbnails, on the side that faces the pages", () => {
  assert.equal(stepsAt(beside, 0, 1, ctx()), 0);
  const right = { d: "row", c: [{ p: "pages" }, { p: "thumbs" }] };
  assert.equal(stepsAt(right, 0, 1, ctx()), 1);
  const mid = { d: "row", c: [{ p: "side" }, { p: "thumbs" }, { p: "pages" }] };
  assert.equal(stepsAt(mid, 0, 1, ctx()), -1);
  assert.equal(stepsAt(mid, 1, 2, ctx()), 1);
  assert.equal(stepsAt(under, 0, 1, ctx()), 1);
  assert.equal(stepsAt(sideCol, 0, 1, ctx()), -1); // they fill the column: an ordinary line shares its height
  assert.equal(stepsAt(beside, 0, 1, { ...ctx(), narrow: true }), -1);
  assert.equal(stepsAt(beside, 0, 1, ctx(() => false)), -1);
  const alone = { d: "row", c: [{ p: "side" }, { p: "thumbs" }] };
  assert.equal(stepsAt(alone, 0, 1, ctx()), 1); // no pages in the box, Thumbnails last: before them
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

test("linesOf: one answer for each gap; a share line steps over Thumbnails, so the blocks around them still resize", () => {
  const dflt = { d: "row", c: [{ p: "thumbs" }, { p: "pages" }, { p: "props" }] };
  assert.deepEqual(linesOf(dflt, [0, 1, 2], ctx()), [{ step: 0 }, { a: 1, b: 2 }]);
  // the maintainer's stacked layout: a column, Thumbnails, the pages
  const stacked = { d: "row", c: [{ d: "col", c: [{ p: "side" }, { p: "props" }] }, { p: "thumbs" }, { p: "pages" }] };
  assert.deepEqual(linesOf(stacked, [0, 1, 2], ctx()), [{ a: 0, b: 2 }, { step: 1 }]);
  // Thumbnails on the far side of the pages, Properties after them
  const far = { d: "row", c: [{ p: "side" }, { p: "pages" }, { p: "thumbs" }, { p: "props" }] };
  assert.deepEqual(linesOf(far, [0, 1, 2, 3], ctx()), [{ a: 0, b: 1 }, { step: 2 }, { a: 1, b: 3 }]);
  // not drawn: the others as if they were not there
  assert.deepEqual(linesOf(dflt, [1, 2], ctx((p) => p !== "thumbs")), [{ a: 1, b: 2 }]);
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
  assert.equal(cellOf(r, col, 0, ctx()).width, 220); // the folder tree's width, not three thumbnails (320)
  assert.equal(widest(col, ctx()), 220);
  assert.equal(partWidth(size, "thumbs"), 112); // one across unless its place counts more
  assert.equal(partWidth(size, "thumbs", 3), 320);
});

test("hugAt: which way Thumbnails run and how many across, one answer for the lab and the app", () => {
  const t = { p: "thumbs", across: 2 };
  const tree = (inner) => ({ d: "col", c: [{ bar: ["zoom"] }, inner] });
  assert.deepEqual(hugAt(tree({ d: "row", c: [t, { p: "pages" }] }), t, null, ctx()), { along: false, across: 2 });
  assert.deepEqual(hugAt(tree({ d: "col", c: [{ p: "pages" }, t] }), t, null, ctx()), { along: true, across: 2 });
  assert.deepEqual(hugAt(tree({ d: "col", c: [{ p: "pages" }, t] }), t, null, { ...ctx(), narrow: true }), { along: true, across: 1 });
  assert.deepEqual(hugAt(tree({ d: "row", c: [{ d: "col", c: [{ p: "side" }, t] }, { p: "pages" }] }), t, null, ctx()), { along: false, across: 1 });
  for (const over of ["float", "card", "cover"]) assert.deepEqual(hugAt(tree({ d: "row", c: [t, { p: "pages" }] }), t, over, ctx()), { along: over === "float", across: 1 });
  assert.deepEqual(hugAt(tree({ p: "pages" }), t, null, ctx()), { along: false, across: 1 }); // not in the tree
});

test("parentOf: where a block sits, for the lab and the app; boxOf is its row or column", () => {
  const t = { p: "thumbs" }, col = { d: "col", c: [{ p: "side" }, t] }, tree = { d: "row", c: [col, { p: "pages" }] };
  assert.deepEqual(parentOf(tree, t), [col, 1]);
  assert.deepEqual(parentOf(tree, col), [tree, 0]);
  assert.equal(parentOf(tree, { p: "props" }), null);
  assert.equal(boxOf(tree, t), col);
  assert.equal(boxOf(tree, tree), null);
});
