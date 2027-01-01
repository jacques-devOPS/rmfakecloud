import { useRef, useState } from "react";

// A panel: a part of the page that is shown and hidden (the folder tree, Thumbnails,
// Properties), with its own content. This is the one place that says how; every button,
// menu choice and ✕ calls `toggle` or `close` of its panel.
// - Beside or around the pages: open at the start, then as last left, kept in this browser
//   (localStorage `rmfakecloud.<id>`, `folded`; the folder tree keeps its width there too).
// - Over the pages (a drawer, a card, a cover; always on a phone): opened on demand, closed
//   at the start, not kept: it would hide every document on opening.
// `over`: is it over the pages now. `start`: open when nothing is kept yet.

const keyOf = (id) => `rmfakecloud.${id}`;

function load(id) {
  try {
    const v = JSON.parse(localStorage.getItem(keyOf(id)));
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

function store(id, v) {
  try {
    localStorage.setItem(keyOf(id), JSON.stringify(v));
  } catch {
    // storage refused: the choice lasts until the page is reloaded
  }
}

export function usePanel(id, { over = false, start = true } = {}) {
  const [saved, setSaved] = useState(() => load(id));
  const [onDemand, setOnDemand] = useState(false);
  const latest = useRef(saved);
  // a change of what is kept; `lasting` false: on the screen only (while an edge is dragged)
  const keep = (change, lasting = true) => {
    latest.current = { ...latest.current, ...change };
    setSaved(latest.current);
    if (lasting) store(id, latest.current);
  };
  const folded = typeof saved.folded === "boolean" ? saved.folded : !start;
  const shown = over ? onDemand : !folded;
  const show = (on) => (over ? setOnDemand(on) : keep({ folded: !on }));
  return { shown, folded, onDemand, saved, keep, toggle: () => show(!shown), close: () => show(false), dismiss: () => setOnDemand(false) };
}
