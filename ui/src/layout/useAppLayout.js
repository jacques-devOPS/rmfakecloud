// The app's layout, for React: { use, layout, kind }, updated when the lab or another tab
// changes the settings, and when the screen changes kind (LAB step 5e: one layout per kind of
// screen, one theme; store.js, schema.js).
import { useSyncExternalStore } from "react";
import { current, subscribe as onSettings, LAYOUT_KEY } from "./store.js";
import { layoutFor, viewOf } from "./schema.js";

// the screen's kind changes when the width crosses a line (768 px, 1200 px)
const QUERIES = ["(min-width: 768px)", "(min-width: 1200px)"];
const kindNow = () => viewOf(typeof window === "undefined" ? 1200 : window.innerWidth);
function subscribe(on) {
  const off = onSettings(on);
  const mqs = typeof window !== "undefined" && window.matchMedia ? QUERIES.map((q) => window.matchMedia(q)) : [];
  // older Safari has only addListener
  mqs.forEach((m) => (m.addEventListener ? m.addEventListener("change", on) : m.addListener(on)));
  return () => { off(); mqs.forEach((m) => (m.removeEventListener ? m.removeEventListener("change", on) : m.removeListener(on))); };
}

// one snapshot per stored value and kind of screen, so React sees a change only when there is one
let last = { raw: undefined, kind: null, value: null };
function snapshot() {
  let raw = null;
  try { raw = localStorage.getItem(LAYOUT_KEY); } catch { /* no storage: the default */ }
  const kind = kindNow();
  if (raw !== last.raw || kind !== last.kind) {
    const c = current();
    last = { raw, kind, value: { use: c.use, kind, layout: c.settings ? layoutFor(c.settings, kind) : null } };
  }
  return last.value;
}

export default function useAppLayout() {
  return useSyncExternalStore(subscribe, snapshot);
}
