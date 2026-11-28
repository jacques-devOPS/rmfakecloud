// Zoom arithmetic of the document viewer. Pure functions, no browser APIs.

// 100 % shows a page at its printed size: 1 pt = 1/72 in, 1 CSS px = 1/96 in
export const CSS_PX_PER_PT = 96 / 72;

export const ZOOM_STEPS = [25, 33, 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400, 500];
export const MIN_ZOOM = ZOOM_STEPS[0];
export const MAX_ZOOM = ZOOM_STEPS[ZOOM_STEPS.length - 1];

// space kept around the pages and between two pages side by side, in CSS px
export const PAGE_PAD = 16;
export const PAGE_GAP = 12;

export const clampZoom = (pct) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, pct));

// next step up (dir > 0) or down (dir < 0) from any percentage
export function stepZoom(pct, dir) {
  if (dir > 0) return ZOOM_STEPS.find((s) => s > pct + 0.5) ?? MAX_ZOOM;
  return [...ZOOM_STEPS].reverse().find((s) => s < pct - 0.5) ?? MIN_ZOOM;
}

// size of a page once rotated (rotation in degrees, multiple of 90)
export const rotated = (size, rotation) =>
  rotation % 180 === 0 ? size : { w: size.h, h: size.w };

// CSS px per pt for a zoom mode
//   mode  "page" (whole page visible), "width" (page as wide as the view) or "custom"
//   page  {w, h} in pt, already rotated
//   view  {w, h} in CSS px, the scrolling area
//   cols  1, or 2 for two pages side by side
export function scaleFor(mode, pct, page, view, cols = 1) {
  if (mode === "custom" || !page || !page.w || !page.h || !view.w) {
    return (clampZoom(pct) / 100) * CSS_PX_PER_PT;
  }
  const availW = Math.max(50, view.w - 2 * PAGE_PAD - (cols - 1) * PAGE_GAP) / cols;
  const availH = Math.max(50, view.h - 2 * PAGE_PAD);
  const byWidth = availW / page.w;
  if (mode === "width") return byWidth;
  return Math.min(byWidth, availH / page.h);
}

export const percentOf = (scale) => Math.round((scale / CSS_PX_PER_PT) * 100);

// parse what the user typed in the zoom box ("150", "150%", " 80 % ")
export function parseZoom(text) {
  const n = parseFloat(String(text).replace("%", "").trim());
  return Number.isFinite(n) && n > 0 ? clampZoom(n) : null;
}

// first page of the two-page spread holding page p: 1-2, 3-4, ...
export const spreadStart = (p) => p - ((p - 1) % 2);
