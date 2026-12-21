// node --test ui/src/layout/store.test.js: the app keeps its changes in its kind of screen's
// layout (LAB step 5e, store.js), with this browser's storage stubbed
import { test } from "node:test";
import assert from "node:assert/strict";

const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
globalThis.window = { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} };
globalThis.Event = class { constructor(t) { this.type = t; } };
const { keepView, useInApp, current } = await import("./store.js");
const { cleanLayout, settingsOf, layoutFor } = await import("./schema.js");

test("keepView: a change on a phone goes to the phone view; desktop unchanged; a view shown unchanged is not made", () => {
  const desk = cleanLayout({ theme: { ac: "#112233" } });
  useInApp(settingsOf(desk));
  // the phone shows the desktop layout; kept unchanged: still not made
  keepView("phone", layoutFor(current().settings, "phone"));
  assert.deepEqual(Object.keys(current().settings.views), ["desktop"]);
  // changed on the phone (List or Grid): its own layout now
  keepView("phone", { ...layoutFor(current().settings, "phone"), lib: { ...desk.lib, view: "grid" } });
  const set = current().settings;
  assert.equal(set.views.phone.lib.view, "grid");
  assert.equal(set.views.desktop.lib.view, desk.lib.view);
  assert.equal(current().use, "lab");
});
