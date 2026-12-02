// Zoom and fit for the document viewer: pure functions, no React (unit tests:
// zoom.test.js, run with `node --test`).
//
// Sizes are in PDF units at 100 %: one unit is one CSS pixel. A notebook page rendered by
// the server is the tablet's own size in pixels, so 100 % shows it at "tablet size".

export const FITS = ["page", "width", "height", "actual"];
export const LAYOUTS = ["single", "continuous", "spread"];

// zoom steps for − and +
export const STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
export const MIN = STEPS[0];
export const MAX = STEPS[STEPS.length - 1];

const clamp = (s) => Math.min(MAX, Math.max(MIN, s));

// a page's size at 100 %, turned by its own rotation and the viewer's (degrees)
export function pageSize(view, rotation = 0) {
  const width = view[2] - view[0];
  const height = view[3] - view[1];
  return ((rotation % 360) + 360) % 180 === 90 ? { width: height, height: width } : { width, height };
}

// what is shown at once: one page, or two side by side with a gap between them
export function spreadSize(left, right, gap) {
  if (!right) return left;
  return { width: left.width + gap + right.width, height: Math.max(left.height, right.height) };
}

// the scale that fits `content` (size at 100 %) into `box` (size in px) for a fit mode
export function fitScale(fit, content, box) {
  if (!content || !box || content.width <= 0 || content.height <= 0) return 1;
  const byWidth = box.width / content.width;
  const byHeight = box.height / content.height;
  switch (fit) {
    case "width":
      return clamp(byWidth);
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
