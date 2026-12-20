// node --test ui/src/layout/schema.test.js: the checks every layout from outside goes through
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanLayout, cleanTree, fromPreset, presetOf, DEF_LAYOUT, DEFTREE, PRESET_FORMAT, PRESET, PRESET_NAMES } from "./schema.js";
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
  assert.equal(o.lib.bar, "float");
  assert.equal(o.lib.card, DEF_LAYOUT.lib.card);
  assert.deepEqual(o.groups, { ...DEF_LAYOUT.groups, fit: "view" });
  assert.deepEqual(o.align, { rotate: "center" });
});

test("cleanTree: unknown parts, repeated parts and buttons go; a tree without pages is the default", () => {
  const t = cleanTree({ d: "col", c: [{ p: "pages" }, { p: "pages" }, { p: "evil" }, { bar: ["next", "next", "<x>"], o: "float" }, { p: "props", o: "evil" }] });
  assert.deepEqual(t, { d: "col", c: [{ p: "pages" }, { bar: ["next"], o: "float" }, { p: "props" }] });
  assert.deepEqual(cleanTree({ d: "row", c: [{ p: "side" }] }), DEFTREE);
  assert.deepEqual(cleanTree("x"), DEFTREE);
});

test("cleanTree: sizes kept only when whole and in range; a lone part becomes a column", () => {
  assert.deepEqual(cleanTree({ d: "row", c: [{ p: "side" }, { p: "pages" }], sz: [1, 2] }).sz, [1, 2]);
  assert.equal(cleanTree({ d: "row", c: [{ p: "side" }, { p: "pages" }], sz: [1.5, 2] }).sz, undefined);
  assert.deepEqual(cleanTree({ p: "pages" }), { d: "col", c: [{ p: "pages" }] });
});

test("cleanLayout: toolbars follow their groups' order", () => {
  const o = cleanLayout({ tree: { d: "col", c: [{ bar: ["export", "rotate", "next"] }, { p: "pages" }] }, align: { export: "right", rotate: "center" } });
  assert.deepEqual(o.tree.c[0].bar, ["next", "rotate", "export"]);
});

test("fromPreset: a preset round-trips; a /1 preset keeps its theme with the default tree; others refused", () => {
  const layout = cleanLayout({ theme: { ac: "#123456" }, align: { rotate: "center" } });
  assert.deepEqual(fromPreset(JSON.parse(JSON.stringify(presetOf(layout)))), { layout, v1: false });
  const v1 = fromPreset({ format: "rmfakecloud-ui-lab/1", theme: { ac: "#654321" }, zone: { rotate: "right" }, tree: { p: "pages" } });
  assert.equal(v1.v1, true);
  assert.equal(v1.layout.theme.ac, "#654321");
  assert.deepEqual(v1.layout.tree, cleanLayout({ align: { rotate: "right" } }).tree);
  assert.equal(v1.layout.align.rotate, "right");
  assert.equal(fromPreset({ format: "other", theme: {} }), null);
  assert.equal(fromPreset({ format: PRESET_FORMAT }), null);
  assert.equal(fromPreset(null), null);
});

// theme presets: every one named, complete, readable (WCAG contrast): text 7:1 on its
// background; text and secondary text 4.5:1 on the background, the panels and the top menu;
// the accent 3:1 on each of them
test("theme presets: named, complete, readable", () => {
  assert.equal(Object.keys(PRESET).length, 34);
  assert.deepEqual(Object.keys(PRESET_NAMES), Object.keys(PRESET));
  for (const [k, t] of Object.entries(PRESET)) {
    assert.deepEqual(Object.keys(t).sort(), Object.keys(PRESET.app).sort(), k);
    assert.deepEqual(cleanLayout({ theme: t }).theme, t, k); // every value allowed
    assert.ok(contrast(t.f1, t.b1) >= 7, `${k}: text`);
    for (const bg of ["b1", "b2", "nav"]) {
      assert.ok(contrast(t.f1, t[bg]) >= 4.5 && contrast(t.f2, t[bg]) >= 4.5, `${k}: text on ${bg}`);
      assert.ok(contrast(t.ac, t[bg]) >= 3, `${k}: accent on ${bg}`);
    }
  }
});
