// node --test ui/src/layout/store.test.js: the app keeps its changes in its kind of screen's
// layout (LAB step 5e, store.js), with this browser's storage stubbed
import { test } from "node:test";
import assert from "node:assert/strict";

const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
globalThis.window = { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} };
globalThis.Event = class { constructor(t) { this.type = t; } };
const { keepView, useInApp, current, syncSettings, setUse } = await import("./store.js");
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

// LAB step 5g: the settings follow the account
const KEY = "rmfakecloud.layout";
const fakeServer = (kept = null) => {
  const srv = { kept, calls: [] };
  srv.api = async (method, body) => {
    srv.calls.push(method);
    if (method === "PUT") { srv.kept = body; return { status: 200, json: null }; }
    return srv.kept ? { status: 200, json: srv.kept } : { status: 204, json: null };
  };
  return srv;
};

test("syncSettings: a change made here is sent once, then no longer pending", async () => {
  useInApp(settingsOf(cleanLayout({ theme: { ac: "#223344" } })));
  assert.equal(JSON.parse(mem[KEY]).pending, true);
  const srv = fakeServer();
  await syncSettings(srv.api);
  assert.deepEqual(srv.calls, ["PUT"]);
  assert.equal(srv.kept.use, "lab");
  assert.equal(srv.kept.preset.theme.ac, "#223344");
  assert.equal(JSON.parse(mem[KEY]).pending, undefined);
  await syncSettings(srv.api);
  assert.deepEqual(srv.calls, ["PUT"]); // nothing pending, not at the start: no request
});

test("syncSettings at the start: the account's settings replace this browser's; a change not sent yet wins", async () => {
  // another device saved its settings: this browser takes them at the start
  const other = { use: "lab", preset: { format: "rmfakecloud-ui-lab/4", theme: { ac: "#556677" }, views: { desktop: {}, phone: { tree: { d: "col", c: [{ p: "pages" }] } } } } };
  const srv = fakeServer(other);
  await syncSettings(srv.api, { start: true });
  assert.deepEqual(srv.calls, ["GET"]);
  assert.equal(current().settings.theme.ac, "#556677");
  assert.equal(JSON.parse(mem[KEY]).pending, undefined);
  // a change here (the account menu's Layout) is sent, not replaced
  setUse("default");
  await syncSettings(srv.api, { start: true });
  assert.deepEqual(srv.calls, ["GET", "PUT"]);
  assert.equal(srv.kept.use, "default");
  // not this app's settings on the account: this browser's stay
  const bad = fakeServer({ use: "lab", preset: { format: "other" } });
  await syncSettings(bad.api, { start: true });
  assert.equal(current().use, "default");
});
