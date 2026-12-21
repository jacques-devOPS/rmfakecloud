// Where the app finds the layout chosen in the UI lab (#165 step 3): this browser's storage,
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

function write(v, pending = true) {
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify({ use: v.use, preset: v.preset, ...(pending ? { pending: true } : {}) }));
  } catch {
    return false; // storage full or refused: nothing changes
  }
  window.dispatchEvent(new Event(CHANGED));
  return true;
}

// the lab's settings (one layout per kind of screen, one theme; LAB step 5e), to be used by
// the app in this browser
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

// The user's settings and their account (LAB step 5g): a change made in this browser and not
// sent yet is sent (PUT); otherwise, at the start, the account's settings are taken (GET), so
// the last "Use in the app" on any device is what every device shows. `api(method, body)`
// answers { status, json }; given by the app (the lab makes no requests).
export async function syncSettings(api, { start = false } = {}) {
  const v = read();
  if (v.pending) {
    const r = await api("PUT", { use: v.use, preset: v.preset });
    if (r.status === 200 && JSON.stringify(read()) === JSON.stringify(v)) write(v, false);
    return;
  }
  if (!start) return;
  const r = await api("GET");
  if (r.status !== 200 || !r.json || typeof r.json !== "object") return;
  if (!fromPreset(r.json.preset)) return; // not settings of this app: this browser's stay
  if (read().pending) return; // changed here meanwhile: that one is sent next
  if (JSON.stringify({ use: r.json.use, preset: r.json.preset }) !== JSON.stringify({ use: v.use, preset: v.preset })) {
    write({ use: r.json.use === "lab" ? "lab" : "default", preset: r.json.preset }, false);
  }
}
