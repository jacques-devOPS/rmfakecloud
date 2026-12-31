// node --test ui/src/layout/store.test.js: the app keeps its changes in its kind of screen's
// layout (LAB step 5e, store.js), with this browser's storage stubbed
import { test } from "node:test";
import assert from "node:assert/strict";

const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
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
const signIn = (id) => { mem.currentUser = JSON.stringify({ UserID: id }); };
const fakeServer = (kept = null) => {
  const srv = { kept, calls: [] };
  srv.api = async (method, body) => {
    srv.calls.push(method);
    if (method === "PUT") { srv.kept = body; return { status: 200, json: null }; }
    return srv.kept ? { status: 200, json: srv.kept } : { status: 204, json: null };
  };
  return srv;
};
const paper = { use: "lab", preset: { format: "rmfakecloud-ui-lab/4", theme: { ac: "#556677" }, views: { desktop: {}, phone: { tree: { d: "col", c: [{ p: "pages" }] } } } } };

test("syncSettings: a change made here is sent once, then no longer pending", async () => {
  signIn("a");
  useInApp(settingsOf(cleanLayout({ theme: { ac: "#223344" } })));
  assert.equal(JSON.parse(mem[KEY]).pending, true);
  assert.equal(JSON.parse(mem[KEY]).uid, "a");
  const srv = fakeServer();
  await syncSettings(srv.api);
  assert.deepEqual(srv.calls, ["PUT"]);
  assert.equal(srv.kept.preset.theme.ac, "#223344");
  assert.equal(JSON.parse(mem[KEY]).pending, undefined);
  await syncSettings(srv.api);
  assert.deepEqual(srv.calls, ["PUT"]); // nothing pending, not at the start: no request
});

test("syncSettings at the start: the account's settings replace this browser's; a change not sent yet wins; foreign settings ignored", async () => {
  signIn("a");
  const srv = fakeServer(paper);
  await syncSettings(srv.api, { start: true });
  assert.deepEqual(srv.calls, ["GET"]);
  assert.equal(current().settings.theme.ac, "#556677");
  setUse("default");
  await syncSettings(srv.api, { start: true });
  assert.deepEqual(srv.calls, ["GET", "PUT"]);
  assert.equal(srv.kept.use, "default");
  // not this app's settings on the account: this browser's stay, nothing sent
  const before = mem[KEY];
  const bad = fakeServer({ use: "lab", preset: { format: "other" } });
  await syncSettings(bad.api, { start: true });
  assert.equal(mem[KEY], before);
  assert.deepEqual(bad.calls, ["GET"]);
});

test("syncSettings: settings kept here before 5g are carried over to an account that has none", async () => {
  signIn("a");
  mem[KEY] = JSON.stringify(paper); // no user, not pending: kept before 5g
  const srv = fakeServer();
  await syncSettings(srv.api, { start: true });
  assert.deepEqual(srv.calls, ["GET", "PUT"]);
  assert.equal(srv.kept.preset.theme.ac, "#556677");
});

test("syncSettings: another user's settings in this browser are never shown nor sent", async () => {
  signIn("a");
  useInApp(settingsOf(cleanLayout({ theme: { ac: "#aa0000" } }))); // a's change, not sent (offline)
  signIn("b"); // a signed out without a word (session ended), b signs in here
  assert.equal(current().use, "default"); // not shown to b
  const srv = fakeServer();
  await syncSettings(srv.api, { start: true });
  assert.equal(srv.calls.includes("PUT"), false); // never sent as b's
  assert.equal(mem[KEY], undefined);
});

test("syncSettings: one at a time; a change made meanwhile is sent after, the last one kept", async () => {
  signIn("a");
  let release;
  const order = [];
  const api = async (method, body) => {
    order.push(body && body.preset.theme.ac);
    if (order.length === 1) await new Promise((r) => { release = r; });
    return { status: 200, json: null };
  };
  useInApp(settingsOf(cleanLayout({ theme: { ac: "#000001" } })));
  const first = syncSettings(api);
  useInApp(settingsOf(cleanLayout({ theme: { ac: "#000002" } })));
  syncSettings(api); // while the first runs: run after it
  assert.equal(order.length, 1);
  release();
  await first;
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(order, ["#000001", "#000002"]);
  assert.equal(JSON.parse(mem[KEY]).pending, undefined);
});
