// Hide while reading (#251): the one piece shared by the lab and the app. A block of the
// layout tree may carry `hide` (schema.js, hidesOn); its element then carries `data-hide`
// ("col": it folds its height; "row": its width). While the reader scrolls the pages down,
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

// the look, once, for the lab and the app. The caps while shown are fixed lengths, not a
// share of the window: a cap that follows the window would itself move over 200 ms on a resize. `--hmin` lets a cell's own lowest width
// (min-width: var(--hmin, …), set by the sizing rule) give way while folded.
export const HIDE_CSS = `
[data-viewer-bars] [data-hide]{max-height:4000px;max-width:8000px;transition:max-height .2s ease,max-width .2s ease,opacity .2s ease,padding .2s ease,visibility 0s}
[data-viewer-bars="hidden"] [data-hide]{opacity:0;overflow:hidden;visibility:hidden;--hmin:0px;transition:max-height .2s ease,max-width .2s ease,opacity .2s ease,padding .2s ease,visibility 0s .2s}
[data-viewer-bars="hidden"] [data-hide="col"]{max-height:0;min-height:0;padding-block:0}
[data-viewer-bars="hidden"] [data-hide="row"]{max-width:0;min-width:0;padding-inline:0}
@media (prefers-reduced-motion:reduce){[data-viewer-bars] [data-hide],[data-viewer-bars="hidden"] [data-hide]{transition:none}}
`;

export function installHideStyle(doc = document) {
  if (doc.getElementById("hide-while-reading")) return;
  const el = doc.createElement("style");
  el.id = "hide-while-reading";
  el.textContent = HIDE_CSS;
  doc.head.appendChild(el);
}
