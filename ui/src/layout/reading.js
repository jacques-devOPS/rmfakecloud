// Hide while reading (#251): the one piece shared by the lab and the app. A block of the
// layout tree may carry `hide` (schema.js, hidesOn); its element then carries `data-hide`
// and folds away, height and width. While the reader scrolls the pages down,
// an ancestor carries data-viewer-bars="hidden" (<html> in the app, the mock in the lab) and
// every such element folds away over 200 ms; scrolling up brings them back. Pure: no DOM
// but the style element it adds.

export const SLACK = 24; // px of scrolling in one direction before the blocks move

// one scroll move of the page area: `s` = { last: the scroll position before, run: px gone
// in one direction }. Returns the new state and `hide`: true (fold), false (show) or null
// (no change yet). At the top the blocks always show.
export function hideStep(s, top, slack = SLACK) {
  const delta = s.last === null || s.last === undefined ? 0 : top - s.last;
  if (top <= 0) return { last: top, run: 0, hide: false };
  const run = Math.sign(delta) === Math.sign(s.run) ? s.run + delta : delta;
  return { last: top, run, hide: run > slack ? true : run < -slack ? false : null };
}

// Hiding the blocks makes the page area taller, which can refit the pages and move the
// scroll by itself: no move within QUIET ms of a change counts (without it the blocks fold
// and come back for ever at the end of a document).
export const QUIET = 400;

// The reader of one page area, for the lab and the app: `apply(hidden)` is called on each
// change. scroll(top, counts): a move of the page area; `counts` false for a move that is
// not the reader's own. show(): bring the blocks back (a tap, Tab, leaving the pages).
export function makeReader(apply, now = () => performance.now()) {
  let step = { last: null, run: 0 }, quietUntil = 0, hidden = false;
  const set = (h) => {
    if (h === hidden) return;
    hidden = h;
    step = { last: step.last, run: 0 };
    quietUntil = now() + QUIET;
    apply(h);
  };
  return {
    scroll(top, counts = true) {
      if (!counts || now() < quietUntil) { step = { last: top, run: 0 }; return; }
      step = hideStep(step, top);
      if (step.hide !== null) set(step.hide);
    },
    show() { step = { last: null, run: 0 }; set(false); },
  };
}

// the look, once, for the lab and the app. A folded block gives up its height and its
// width, whatever row or column holds it, and the resize line beside it goes with it (a
// line next to nothing would resize blind). The caps while shown carry no weight (:where),
// so a block's own cap (floating Thumbnails) keeps the say; they are fixed lengths, not a
// share of the window: a cap that follows the window would itself move over 200 ms on a
// resize. `--hmin` lets a cell's own lowest width (min-width: var(--hmin, …), set by the
// sizing rule) give way while folded.
export const HIDE_CSS = `
:where([data-viewer-bars] [data-hide]){max-height:4000px;max-width:8000px}
[data-viewer-bars] [data-hide]{transition:max-height .2s ease,max-width .2s ease,opacity .2s ease,padding .2s ease,visibility 0s}
[data-viewer-bars="hidden"] [data-hide]{max-height:0;max-width:0;min-height:0;min-width:0;padding:0;opacity:0;overflow:hidden;visibility:hidden;--hmin:0px;transition:max-height .2s ease,max-width .2s ease,opacity .2s ease,padding .2s ease,visibility 0s .2s}
[data-viewer-bars="hidden"] [data-hide]+[data-split],[data-viewer-bars="hidden"] [data-split]:has(+[data-hide]){display:none}
@media (prefers-reduced-motion:reduce){[data-viewer-bars] [data-hide],[data-viewer-bars="hidden"] [data-hide]{transition:none}}
`;

export function installHideStyle(doc = document) {
  if (doc.getElementById("hide-while-reading")) return;
  const el = doc.createElement("style");
  el.id = "hide-while-reading";
  el.textContent = HIDE_CSS;
  doc.head.appendChild(el);
}
