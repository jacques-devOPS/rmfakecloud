// Zoom and fit for the document viewer: pure functions, no React (unit tests:
// zoom.test.js, run with `node --test`).
//
// Page sizes are in PDF units (points, 1/72 inch). 100 % is the page's real size, as in
// PDF readers: one unit is UNIT CSS pixels (a CSS pixel is 1/96 inch). The server writes
// notebook pages at the tablet screen's real size, so at 100 % a notebook page shows about
// as big as on the tablet ("tablet size"; how big a CSS pixel really is depends on the
// screen). react-pdf draws one unit as one CSS pixel at its scale 1: give it zoom × UNIT.

export const FITS = ["page", "width", "height", "actual"];
export const LAYOUTS = ["single", "continuous", "spread"];
// the margin left on each side by "Width", in % of the page area's width (#181)
export const MARGINS = [0, 5, 7, 10, 15];

// zoom steps for − and +
export const STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
export const MIN = STEPS[0];
export const MAX = STEPS[STEPS.length - 1];

export const UNIT = 96 / 72;

const clamp = (s) => Math.min(MAX, Math.max(MIN, s));

// size in CSS px of `size` (units) at a zoom
export function shown(size, zoom) {
  return { width: size.width * zoom * UNIT, height: size.height * zoom * UNIT };
}

// a page's size in units, turned by its own rotation and the viewer's (degrees)
export function pageSize(view, rotation = 0) {
  const width = view[2] - view[0];
  const height = view[3] - view[1];
  return ((rotation % 360) + 360) % 180 === 90 ? { width: height, height: width } : { width, height };
}

// what is shown at once: one page, or two side by side with a gap between them (units)
export function spreadSize(left, right, gap) {
  if (!right) return left;
  return { width: left.width + gap + right.width, height: Math.max(left.height, right.height) };
}

// the zoom that fits `content` (size in units) into `box` (size in CSS px) for a fit mode;
// `margin` (% a side, "width" only) leaves room on both sides of the page
export function fitScale(fit, content, box, margin = 0) {
  if (!content || !box || content.width <= 0 || content.height <= 0) return 1;
  const byWidth = box.width / (content.width * UNIT);
  const m = Math.min(40, Math.max(0, margin || 0)) / 100;
  const byHeight = box.height / (content.height * UNIT);
  switch (fit) {
    case "width":
      return clamp(byWidth * (1 - 2 * m));
    case "height":
      return clamp(byHeight);
    case "actual":
      return 1;
    default: // "page": whole page
      return clamp(Math.min(byWidth, byHeight));
  }
}

// the next step up or down from any scale (a fitted scale is rarely a step)
export function zoomIn(scale) {
  return STEPS.find((s) => s > scale + 1e-6) ?? MAX;
}

export function zoomOut(scale) {
  return [...STEPS].reverse().find((s) => s < scale - 1e-6) ?? MIN;
}

export function percent(scale) {
  return `${Math.round(scale * 100)} %`;
}

// pages: the first page of the view that shows page `page` (spread: 1-2, 3-4, …)
export function viewStart(layout, page) {
  return layout === "spread" ? page - ((page - 1) % 2) : page;
}

// next and previous: by one page, or by two in a spread
export function step(layout, page, pages, by) {
  const n = layout === "spread" ? 2 * by : by;
  return Math.min(pages, Math.max(1, viewStart(layout, page) + n));
}

// whether there is a view before or after the one showing `page`
export function hasPrev(layout, page) {
  return viewStart(layout, page) > 1;
}

export function hasNext(layout, page, pages) {
  return viewStart(layout, page) + (layout === "spread" ? 2 : 1) <= pages;
}
