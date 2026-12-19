// The block list (LAB step 2): one place for every block, and nothing changed by moving
// them there. Run: node --test ui/src/layout/blocks.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { BLOCKS, NAMES, PARTS, SIZES, ALLBTN, ITEMS, OVER, FIXED, WIDTHS, BACK } from "./blocks.js";
import { DEFTREE, DEF_LAYOUT } from "./schema.js";

test("each block is listed once per kind", () => {
  const seen = new Set();
  for (const b of BLOCKS) {
    const key = b.kind + ":" + b.id;
    assert.ok(!seen.has(key), key);
    seen.add(key);
    assert.ok(["part", "toolbar", "button"].includes(b.kind), key);
    assert.ok(b.name && b.page, key);
  }
});

test("the default layout holds exactly the blocks of the list, each once", () => {
  const parts = [];
  const buttons = [];
  let bars = 0;
  const walk = (n) => {
    if (n.p) parts.push(n.p);
    if (n.bar) {
      bars++;
      buttons.push(...n.bar);
    }
    (n.c || []).forEach(walk);
  };
  walk(DEFTREE);
  assert.deepEqual([...parts].sort(), [...PARTS].sort());
  assert.deepEqual([...buttons].sort(), [...ALLBTN].sort());
  assert.equal(bars, BLOCKS.filter((b) => b.kind === "toolbar").length);
  assert.deepEqual(DEF_LAYOUT.size, WIDTHS);
});

// the values as they were written in schema.js and lab.js before the list (rebuild at
// 82bebe1): moving them must change nothing
test("nothing changed by moving the blocks into the list", () => {
  assert.deepEqual(NAMES, { nav: "Top menu", side: "Folder tree", crumbs: "Path", pages: "Pages", thumbs: "Thumbnails", props: "Properties" });
  assert.deepEqual(PARTS, ["nav", "side", "crumbs", "pages", "thumbs", "props"]);
  assert.deepEqual(SIZES, { side: [160, 360], thumbs: [60, 180], props: [180, 400] });
  assert.deepEqual(ALLBTN, ["thumbs", "prev", "next", "page", "count", "zminus", "zoom", "zplus", "rotate", "fitbtn", "layoutbtn", "view", "props", "export"]);
  assert.deepEqual(ITEMS, { thumbs: "Thumbnails toggle", prev: "Previous page", next: "Next page", page: "Page number", count: "Page count (/ 288)", zminus: "Zoom out", zoom: "Zoom %", zplus: "Zoom in", rotate: "Rotate", fitbtn: "Fit button", layoutbtn: "Layout button", view: "View menu", props: "Properties toggle", export: "Export" });
  assert.deepEqual(OVER, { side: { drawer: "Drawer over the pages" }, props: { card: "Card over the pages", cover: "Cover the pages" }, bar: { float: "Float over the pages" } });
  assert.deepEqual([...FIXED].sort(), ["crumbs", "nav"]);
  assert.deepEqual(BACK, { side: "left", thumbs: "left", props: "right", nav: "top", crumbs: "top" });
  assert.deepEqual(DEF_LAYOUT.size, { side: 220, thumbs: 92, props: 240 });
});
