import { useEffect } from "react";

import { EDGE, NEAR, read } from "./gestures";

// Touch gestures in the viewer's page area (#153, step 1): one page and two pages only (in
// continuous the finger scrolls). This hook follows the fingers and hands what they did to
// the rule (gestures.js); the rule names a function and the hook calls it: `actions` holds
// the viewer's page turns (the ones the buttons and the keys call), `bars` the blocks
// hidden while reading (`show`: bring them back; `turned`: the scroll that follows is the
// viewer's doing, as after a button).
//
// Touch events, not pointer events: they go on while the browser moves a page larger than
// the area under the finger, and a mouse sends none, so a mouse keeps its own meaning (a
// drag selects text). Passive: nothing of the browser's own handling is stopped.
const STILL = 100; // ms without a scroll before a page counts as still
const AREA = '[data-testid="viewer-page"]';

export default function usePageGestures(viewerEl, actions, bars) {
  useEffect(() => {
    if (!viewerEl) return undefined;
    let g = null; // the touch in progress
    let scrolled = -Infinity; // when the page area last scrolled
    const onScroll = (e) => {
      if (e.target instanceof Element && e.target.matches(AREA)) scrolled = performance.now();
    };
    const start = (e) => {
      if (g) { g.fingers = Math.max(g.fingers, e.touches.length); return; }
      const area = e.target instanceof Element ? e.target.closest(AREA) : null;
      if (!area || area.dataset.layout === "continuous") return;
      const t = e.touches[0], now = performance.now();
      const most = area.scrollWidth - area.clientWidth;
      g = {
        area, at: now, id: t.identifier, x0: t.clientX, y0: t.clientY, x1: t.clientX, y1: t.clientY, fingers: e.touches.length,
        atStart: area.scrollLeft <= NEAR, atEnd: area.scrollLeft >= most - NEAR,
        edge: t.clientX < EDGE || t.clientX > window.innerWidth - EDGE,
        moving: now - scrolled < STILL,
      };
    };
    const follow = (list) => {
      for (const t of list) if (t.identifier === g.id) { g.x1 = t.clientX; g.y1 = t.clientY; }
    };
    const move = (e) => {
      if (!g) return;
      g.fingers = Math.max(g.fingers, e.touches.length);
      follow(e.touches);
    };
    const end = (e) => {
      if (!g) return;
      follow(e.changedTouches);
      if (e.touches.length) return; // a finger is still down
      const d = g;
      g = null;
      const box = d.area.getBoundingClientRect();
      const act = read({
        x: d.x0 - box.left - d.area.clientLeft, y: d.y0 - box.top - d.area.clientTop, width: d.area.clientWidth, height: d.area.clientHeight,
        dx: d.x1 - d.x0, dy: d.y1 - d.y0, ms: performance.now() - d.at, fingers: d.fingers,
        atStart: d.atStart, atEnd: d.atEnd, edge: d.edge, moving: d.moving,
        selected: !!String(window.getSelection?.() || ""),
      });
      if (act === "show") bars.current.show();
      else if (act && actions.current[act]) {
        bars.current.turned();
        actions.current[act]();
      }
    };
    const cancel = () => { g = null; };
    const opts = { passive: true };
    viewerEl.addEventListener("scroll", onScroll, true);
    viewerEl.addEventListener("touchstart", start, opts);
    viewerEl.addEventListener("touchmove", move, opts);
    viewerEl.addEventListener("touchend", end, opts);
    viewerEl.addEventListener("touchcancel", cancel, opts);
    return () => {
      viewerEl.removeEventListener("scroll", onScroll, true);
      viewerEl.removeEventListener("touchstart", start, opts);
      viewerEl.removeEventListener("touchmove", move, opts);
      viewerEl.removeEventListener("touchend", end, opts);
      viewerEl.removeEventListener("touchcancel", cancel, opts);
    };
  }, [viewerEl]); // eslint-disable-line react-hooks/exhaustive-deps
}
