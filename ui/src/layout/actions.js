// The register of what the app can do now (#256, step 2). Whoever does a thing says so here,
// once: the viewer for turning pages, the documents page for the folder tree, … A button calls
// a function by its id (functions.js) and never knows who does it or where the button sits.
import { useEffect, useRef, useSyncExternalStore } from "react";

const sources = new Map(); // name -> { now, on, off, run }
const listeners = new Set();
const merge = () => {
  const all = [...sources.values()];
  return {
    now: Object.assign({}, ...all.map((s) => s.now)), // what is there now (canRun, functions.js)
    on: new Set(all.flatMap((s) => s.on || [])), // the choices and toggles that are on
    off: new Set(all.flatMap((s) => s.off || [])), // what cannot work now for a reason of its own (the last page)
    run: Object.assign({}, ...all.map((s) => s.run)),
  };
};
let snapshot = merge();
const tell = () => { snapshot = merge(); listeners.forEach((f) => f()); };
const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f); };

// says what this component does, while it is on the screen: { now, on, off, run: { id: function } }
export function useProvide(name, what) {
  const latest = useRef(what);
  latest.current = what; // the functions are always those of the last render
  const key = JSON.stringify([what.now, what.on, what.off, Object.keys(what.run)]);
  useEffect(() => {
    const w = latest.current;
    sources.set(name, { ...w, run: Object.fromEntries(Object.keys(w.run).map((id) => [id, () => latest.current.run[id]?.()])) });
    tell();
    return () => { sources.delete(name); tell(); };
  }, [name, key]);
}

export const useActions = () => useSyncExternalStore(subscribe, () => snapshot);
