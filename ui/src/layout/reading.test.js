// node --test ui/src/layout/reading.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { hideStep, SLACK } from "./reading.js";
import { hidesOn, cleanTree } from "./schema.js";

test("hideStep: folds after SLACK px down, shows after SLACK px up, always shows at the top", () => {
  let s = { last: null, run: 0 };
  s = hideStep(s, 100); assert.equal(s.hide, null);
  s = hideStep(s, 100 + SLACK); assert.equal(s.hide, null);
  s = hideStep(s, 101 + SLACK); assert.equal(s.hide, true);
  s = hideStep(s, 100 + SLACK); assert.equal(s.hide, null); // a turn starts a new run
  s = hideStep(s, 70); assert.equal(s.hide, false);
  s = hideStep({ last: 500, run: 300 }, 0); assert.equal(s.hide, false);
});

test("hidesOn: the block's own choice; else on a phone screen the docked toolbars and the Path", () => {
  assert.equal(hidesOn({ p: "pages", hide: true }, true), false); // never the pages
  assert.equal(hidesOn({ bar: ["prev"] }, true), true);
  assert.equal(hidesOn({ bar: ["prev"] }, false), false);
  assert.equal(hidesOn({ p: "crumbs" }, true), true);
  assert.equal(hidesOn({ p: "side" }, true), false);
  assert.equal(hidesOn({ bar: ["prev"], o: "float" }, true), false);
  assert.equal(hidesOn({ p: "side", hide: true }, false), true);
  assert.equal(hidesOn({ bar: ["prev"], hide: false }, true), false);
  assert.equal(hidesOn({ d: "row", c: [], hide: true }, true), false); // blocks only
});

test("cleanTree keeps hide only as true or false, on parts and toolbars, not on the pages", () => {
  const t = cleanTree({ d: "col", c: [{ bar: ["prev"], hide: true }, { p: "crumbs", hide: false }, { p: "side", hide: "yes" }, { p: "pages", hide: true }] });
  const flat = [];
  const walk = (n) => { if (n.p || n.bar) flat.push(n); (n.c || []).forEach(walk); };
  walk(t);
  assert.equal(flat.find((n) => n.bar && n.bar.includes("prev")).hide, true);
  assert.equal(flat.find((n) => n.p === "crumbs").hide, false);
  assert.equal("hide" in flat.find((n) => n.p === "side"), false);
  assert.equal("hide" in flat.find((n) => n.p === "pages"), false);
});
