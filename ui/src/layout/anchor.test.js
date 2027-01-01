// The anchor (#328): a property of every block, on for exactly one, in place of the top menu.
import { test } from "node:test";
import assert from "node:assert/strict";

import { DEF_LAYOUT, allOf, anchorBar, anchorOf, canAnchor, cleanLayout, cleanSettings, cleanTree, hiddenOf, hidesOn, layoutFor, setAnchor, setHide, tidy } from "./schema.js";

const col = (...c) => ({ d: "col", c });
const TOP = ["brand", "documents", "integrations", "connect", "screenshare", "admin", "account"];
const anchors = (t) => allOf(t, (n) => "anchor" in n);

test("a layout has one anchor: the first that can be it; from before the anchor, the toolbar with the name", () => {
  assert.deepEqual(anchorOf(DEF_LAYOUT.tree).bar, TOP);
  const old = cleanTree(col({ bar: ["prev"] }, { bar: TOP }, { p: "pages" }));
  assert.deepEqual(anchorOf(old).bar, TOP);
  const two = cleanTree(col({ bar: TOP }, { bar: ["prev"], anchor: true }, { p: "side", anchor: true }, { p: "pages" }));
  assert.deepEqual(anchors(two), [{ bar: ["prev"], anchor: true }]);
  // not the pages, nor a block that holds them; only true counts
  const held = cleanTree(col({ bar: TOP }, { d: "col", name: "Box", anchor: true, c: [{ p: "pages", anchor: true }, { bar: ["prev"], anchor: "yes" }] }));
  assert.deepEqual(anchors(held).map((n) => n.bar), [TOP]);
  // the name hidden and no anchor: none, the lab asks for one
  assert.equal(anchorOf(cleanLayout({ tree: col({ bar: ["documents"] }, { p: "pages" }), hidden: ["brand"] }).tree), null);
});

test("every block but the pages and what holds them can be the anchor; choosing another moves it", () => {
  const box = { d: "row", name: "Dock", c: [{ bar: ["prev"] }] };
  for (const n of [{ p: "side" }, { bar: ["next"] }, box]) assert.ok(canAnchor(n));
  for (const n of [{ p: "pages" }, { d: "row", c: [{ bar: ["prev"] }] }, { d: "row", name: "Box", c: [{ p: "pages" }] }]) assert.ok(!canAnchor(n));
  const t = col({ bar: TOP, anchor: true }, box, { p: "pages" });
  setAnchor(t, box);
  assert.deepEqual(anchors(t), [box]);
  assert.equal(anchorBar(t), box.c[0]); // where items without a place go
});

test("the anchor is kept when empty, and a saved layout read again keeps it", () => {
  assert.deepEqual(tidy(col({ bar: [], anchor: true }, { bar: [] }, { p: "pages" })).c, [{ bar: [], anchor: true }, { p: "pages" }]);
  const set = cleanSettings({ views: { desktop: { tree: col({ bar: TOP }, { d: "row", name: "Dock", anchor: true, o: "float", at: "top-left", hide: true, c: [] }, { p: "pages" }) }, phone: { tree: col({ bar: TOP }, { p: "pages" }) } } });
  const again = cleanSettings(JSON.parse(JSON.stringify(set)));
  assert.deepEqual(again, set);
  assert.deepEqual(anchorOf(layoutFor(set, "desktop").tree), { d: "row", c: [], name: "Dock", o: "float", at: "top-left", hide: true, anchor: true });
  assert.deepEqual(anchorOf(layoutFor(set, "phone").tree).bar, TOP); // each screen its own
});

test("an item that is nowhere goes into the anchor's toolbar; the name and version can be hidden", () => {
  const o = cleanLayout({ tree: col({ bar: TOP.filter((i) => i !== "admin") }, { bar: ["prev"], anchor: true }, { p: "pages" }) });
  assert.ok(anchorOf(o.tree).bar.includes("admin"));
  const l = cleanLayout({ tree: col({ bar: TOP.slice(1), anchor: true }, { p: "pages" }), hidden: ["brand"] });
  assert.deepEqual(hiddenOf(l), ["brand"]);
});

test("a block made in the lab hides as a whole, and floats; not one that holds the pages", () => {
  const box = { d: "col", name: "Dock", c: [{ bar: ["prev"] }, { p: "side" }] };
  setHide(box, true, false);
  assert.equal(box.hide, true);
  assert.ok(hidesOn(box, false));
  setHide(box, false, false);
  assert.ok(!("hide" in box) && !hidesOn(box, false));
  // it hid because all it holds did: taken back, they no longer do
  const all = { d: "col", name: "Dock", c: [{ bar: ["prev"], hide: true }] };
  setHide(all, false, false);
  assert.ok(!hidesOn(all, false));
  const held = cleanTree(col({ bar: TOP }, { d: "col", name: "Box", o: "float", hide: true, c: [{ p: "pages" }] })).c[1];
  assert.deepEqual(Object.keys(held).sort(), ["c", "d", "name"]);
});
