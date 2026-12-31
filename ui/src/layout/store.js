// Where the app finds the layout chosen in the UI lab (#165 step 3): this browser's storage
// (the copy the app sends to the user's account and takes from it, 5g, below),
// shared by the lab and the app (same site). The lab writes it ("Use in the app"); the app
// reads it, checked by the same rules as a preset file (schema.js), and the account menu
// switches between it and the default. No React here: the lab uses it too.
// Per user on the server (LAB step 5g): every change is marked `pending`; the app sends a
// pending change to the user's account (`syncSettings`), and otherwise takes the account's
// settings, so every browser and device shows the same. (The lab page makes no requests:
// the app sends what it saved.)
import { fromPreset, presetOf, settingsOf, withView } from "./schema.js";

export const LAYOUT_KEY = "rmfakecloud.layout";
const CHANGED = "rmfakecloud:layout"; // this tab's own changes (other tabs get "storage")

function read() {
  try {
    return JSON.parse(localStorage.getItem(LAYOUT_KEY)) || {};
  } catch {
    return {};
  }
}

// the signed-in user of this browser (the app keeps it as "currentUser"); null when none
function who() {
  try {
    const u = JSON.parse(localStorage.getItem("currentUser"));
    return u && typeof u.UserID === "string" ? u.UserID : null;
  } catch {
    return null;
  }
}
// a stored value of another user than the one signed in (LAB step 5g): never shown, never
// sent; a value without a user (kept before 5g) is this browser's user's
const foreign = (v) => !!v.uid && v.uid !== who();

function write(v, pending = true) {
  try {
    const uid = who();
    localStorage.setItem(LAYOUT_KEY, JSON.stringify({ use: v.use, preset: v.preset, ...(uid ? { uid } : {}), ...(pending ? { pending: true } : {}) }));
  } catch {
    return false; // storage full or refused: nothing changes
  }
  window.dispatchEvent(new Event(CHANGED));
  return true;
}

// the lab's settings (one layout per kind of screen, one theme; LAB step 5e), to be used by
// the app, for the signed-in user (sent to the account: syncSettings)
export const useInApp = (settings) => write({ use: "lab", preset: presetOf(settings) });

// the app changed the layout it shows on this kind of screen (a resize line, List or Grid):
// kept in that view of the settings in use
export function keepView(kind, layout) {
  const p = fromPreset(read().preset);
  return useInApp(withView(p ? p.settings : settingsOf(layout), kind, layout));
}

// the app: "lab" (when a lab layout is kept) or "default"
export function setUse(use) {
  const v = read();
  if (!fromPreset(v.preset)) return false;
  return write({ ...v, use: use === "lab" ? "lab" : "default" });
}

// what the app uses: { use: "lab" | "default", settings: the checked lab settings or null }
export function current() {
  const v = read();
  if (foreign(v)) return { use: "default", settings: null }; // another user's
  const p = fromPreset(v.preset);
  if (!p) return { use: "default", settings: null };
  return { use: v.use === "lab" ? "lab" : "default", settings: p.settings };
}

// calls `on` when the layout changes, in this tab or another; returns the unsubscribe
export function subscribe(on) {
  const onStorage = (e) => { if (e.key === LAYOUT_KEY || e.key === null) on(); };
  window.addEventListener(CHANGED, on);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGED, on);
    window.removeEventListener("storage", onStorage);
  };
}

// The user's settings and their account (LAB step 5g). A change made in this browser and not
// sent yet is sent (PUT). Otherwise, at the start of a session and when the app comes back
// to the front, the account's settings are taken (GET); when the account has none, this
// browser's (kept before 5g) are sent, so they are carried over. Another user's settings
// left in this browser are never shown nor sent. The last change on any device wins.
// One sync at a time: a call made while one runs is run once after it. `api(method, body)`
// answers { status, json }; given by the app (the lab makes no requests).
let running = null, again = null;
export function syncSettings(api, opts = {}) {
  if (running) {
    again = { start: !!(opts.start || (again && again.start)) };
    return running;
  }
  running = syncOnce(api, opts).finally(() => {
    running = null;
    if (again) { const o = again; again = null; syncSettings(api, o); }
  });
  return running;
}

// the current user's own value, sent; true when the account took it
async function send(api, v) {
  const r = await api("PUT", { use: v.use, preset: v.preset });
  const now = read();
  if (r.status === 200 || (r.status >= 400 && r.status < 500)) {
    // sent, or refused for good (too large, not settings): no longer pending, unless
    // changed again meanwhile (then that change is sent next)
    if (JSON.stringify(now) === JSON.stringify(v)) write(v, false);
  }
  return r.status === 200;
}

async function syncOnce(api, { start = false } = {}) {
  if (!who()) return;
  let v = read();
  if (foreign(v)) {
    try { localStorage.removeItem(LAYOUT_KEY); } catch { /* nothing kept */ }
    v = {};
  }
  if (v.pending) { await send(api, v); return; }
  if (!start) return;
  const r = await api("GET");
  if (read().pending) return; // changed here meanwhile: that one is sent next
  if (r.status === 204) {
    if (fromPreset(v.preset)) await send(api, v); // kept here before 5g: carried over
    return;
  }
  if (r.status !== 200 || !r.json || typeof r.json !== "object") return;
  if (!fromPreset(r.json.preset)) return; // not settings of this app: this browser's stay
  if (JSON.stringify({ use: r.json.use, preset: r.json.preset }) !== JSON.stringify({ use: v.use, preset: v.preset })) {
    write({ use: r.json.use === "lab" ? "lab" : "default", preset: r.json.preset }, false);
  }
}

// signing out: this browser keeps no settings of the user who left
export function forgetSettings() {
  try { localStorage.removeItem(LAYOUT_KEY); } catch { /* nothing kept */ }
  window.dispatchEvent(new Event(CHANGED));
}
