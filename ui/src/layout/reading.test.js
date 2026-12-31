// node --test ui/src/layout/reading.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { hideStep, makeReader, QUIET, SLACK } from "./reading.js";
import { hidesOn, setHide, cleanTree } from "./schema.js";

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

test("hidesOn: a row or column hides when every block in it does; a part opened on demand never", () => {
  assert.equal(hidesOn({ d: "col", c: [{ p: "side", hide: true }, { bar: ["prev"], hide: true }] }, false), true);
  assert.equal(hidesOn({ d: "col", c: [{ p: "side", hide: true }, { bar: ["prev"] }] }, false), false);
  assert.equal(hidesOn({ d: "row", c: [{ p: "side", hide: true }, { p: "pages" }] }, false), false);
  assert.equal(hidesOn({ p: "side", hide: true }, true), false); // a drawer on a phone screen
  assert.equal(hidesOn({ p: "props", o: "card", hide: true }, false), false);
  assert.equal(hidesOn({ p: "thumbs", o: "float", hide: true }, false), true);
});

test("setHide keeps no choice when it equals what the screen does by itself", () => {
  const bar = { bar: ["prev"] };
  setHide(bar, true, false); assert.equal(bar.hide, true);
  setHide(bar, false, false); assert.equal("hide" in bar, false); // back to none: a phone screen taking this tree still hides it
  assert.equal(hidesOn(bar, true), true);
  setHide(bar, false, true); assert.equal(bar.hide, false);
  setHide(bar, true, true); assert.equal("hide" in bar, false);
});

test("makeReader: no move within the quiet time of a change counts; show() brings the blocks back", () => {
  let t = 0; const seen = [];
  const r = makeReader((h) => seen.push(h), () => t);
  r.scroll(100); r.scroll(200);
  assert.deepEqual(seen, [true]);
  r.scroll(0); // the page area grew and the scroll moved by itself: not the reader
  assert.deepEqual(seen, [true]);
  t += QUIET + 1;
  r.scroll(300); r.scroll(200);
  assert.deepEqual(seen, [true, false]);
  t += QUIET + 1;
  r.scroll(260, false); r.scroll(400, false); // not the reader's own scrolling
  assert.deepEqual(seen, [true, false]);
  r.scroll(450); r.scroll(500);
  assert.deepEqual(seen, [true, false, true]);
  r.show();
  assert.deepEqual(seen, [true, false, true, false]);
});
