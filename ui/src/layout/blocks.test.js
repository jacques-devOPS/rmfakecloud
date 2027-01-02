// The block list (LAB step 2): one place for every block, and nothing changed by moving
// them there. Run: node --test ui/src/layout/blocks.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { BLOCKS, NAMES, PARTS, SIZES, ALLBTN, ITEMS, OVER, FIXED, FILL, SHOWS, WIDTHS, MENU, ALLIDS, TOPMENU, ACCOUNT_OWN } from "./blocks.js";
import { DEFTREE, DEF_LAYOUT } from "./schema.js";

test("each block is listed once per kind", () => {
  const seen = new Set();
  for (const b of BLOCKS) {
    const key = b.kind + ":" + b.id;
    assert.ok(!seen.has(key), key);
    seen.add(key);
    assert.ok(["part", "site", "empty", "toolbar", "button", "item"].includes(b.kind), key);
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
  buttons.push(...DEF_LAYOUT.menus.account.items); // the account menu's own entries
  assert.deepEqual([...parts].sort(), [...PARTS].sort());
  assert.deepEqual([...buttons].sort(), [...ALLIDS].sort());
  // three toolbars by default: the top menu (menu items), the viewer's and the library's
  assert.equal(bars, 3);
  assert.deepEqual(DEF_LAYOUT.size, WIDTHS);
});

// the values as they were written in schema.js and lab.js before the list (rebuild at
// 82bebe1), but for the top menu: since LAB step 3 it is no part but menu items
test("nothing changed by moving the blocks into the list", () => {
  assert.deepEqual(NAMES, { side: "Folder tree", crumbs: "Path", pages: "Page viewer", thumbs: "Thumbnails", props: "Properties", integrations: "Integrations", connect: "Connect", screenshare: "Screen Share", admin: "Admin", profile: "Profile", empty: "Empty block" });
  assert.deepEqual(PARTS, ["side", "crumbs", "pages", "thumbs", "props"]);
  assert.deepEqual(TOPMENU, ["brand", "documents", "integrations", "connect", "screenshare", "admin", "account"]);
  assert.deepEqual(ACCOUNT_OWN, ["profile", "lab", "layout", "logout"]); // in the account menu, in this order
  assert.deepEqual(MENU, [...TOPMENU, ...ACCOUNT_OWN]);
  assert.deepEqual(SIZES, { side: [160, 360], thumbs: [60, 180], props: [180, 400] });
  assert.deepEqual(ALLBTN, ["thumbs", "prev", "next", "page", "count", "zminus", "zoom", "zplus", "rotate", "fitbtn", "layoutbtn", "view", "props", "export"]);
  assert.deepEqual(Object.fromEntries(ALLBTN.map((i) => [i, ITEMS[i]])), { thumbs: "Thumbnails toggle", prev: "Previous page", next: "Next page", page: "Page number", count: "Page count (/ 288)", zminus: "Zoom out", zoom: "Zoom %", zplus: "Zoom in", rotate: "Rotate", fitbtn: "Fit button", layoutbtn: "Layout button", view: "View menu", props: "Properties toggle", export: "Export" });
  // every block can float, but the Page viewer (#328); some have other ways over the pages
  const float = { float: "Float over the pages" }, card = { card: "Card over the pages", cover: "Cover the pages" };
  const plain = Object.fromEntries(["crumbs", "integrations", "connect", "screenshare", "admin", "profile", "empty", "bar"].map((i) => [i, float]));
  assert.deepEqual(OVER, { ...plain, side: { ...float, drawer: "Drawer over the pages" }, thumbs: { ...float, ...card }, props: { ...float, ...card } });
  assert.deepEqual([...FIXED].sort(), ["crumbs"]);
  assert.deepEqual(DEF_LAYOUT.size, { side: 220, thumbs: 92, props: 240 });
});

// what a block can show (#328): every part and page once, and buttons
test("the choices of a block's Shows", () => {
  assert.deepEqual(Object.values(SHOWS.Pages), ["Page viewer", "Integrations", "Connect", "Screen Share", "Admin", "Profile"]);
  assert.deepEqual(Object.values(SHOWS.Parts), ["Buttons", "Folder tree", "Path", "Thumbnails", "Properties"]);
  assert.deepEqual([...FILL], Object.keys(SHOWS.Pages)); // a page takes the room left
});
