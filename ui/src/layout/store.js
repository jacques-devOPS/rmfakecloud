// Where the app finds the layout chosen in the UI lab (#165 step 3): this browser's storage,
// shared by the lab and the app (same site). The lab writes it ("Use in the app"); the app
// reads it, checked by the same rules as a preset file (schema.js), and the account menu
// switches between it and the default. No React here: the lab uses it too.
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

function write(v) {
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(v));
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
