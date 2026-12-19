// The app's layout, for React: { use, layout }, updated when the lab or another tab changes it
// (#165 step 3; store.js).
import { useSyncExternalStore } from "react";
import { current, subscribe, LAYOUT_KEY } from "./store.js";

// one snapshot per stored value, so React sees a change only when there is one
let last = { raw: undefined, value: null };
function snapshot() {
  let raw = null;
  try { raw = localStorage.getItem(LAYOUT_KEY); } catch { /* no storage: the default */ }
  if (raw !== last.raw) last = { raw, value: current() };
  return last.value;
}

export default function useAppLayout() {
  return useSyncExternalStore(subscribe, snapshot);
}
