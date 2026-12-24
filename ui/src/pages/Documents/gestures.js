// Touch gestures of the viewer's page area (#153, step 1): what a finger did, and which
// function of the viewer it calls. Pure: no DOM, no React. usePageGestures.js feeds it.
//
// A tap calls the function of the zone it lands in; a swipe to the left calls "next", to
// the right "prev". The functions are the viewer's own, kept once (File.jsx, `actions`):
// "prev" and "next" are the page turns of the buttons and the arrow keys; "show" brings
// back the blocks hidden while reading.

// The zone map: the page area as seen (not the page), cut in rows and columns of equal
// size; one function per cell, row by row, "" for none. Step 1 has this one map; step 2
// (#278) lets the reader choose the zones in the lab, and replaces the map only.
export const ZONES = { rows: 1, cols: 3, cells: ["prev", "show", "next"] };

export const TAP_MOVE = 10; // px: a finger that moved less has tapped (as File.jsx, the bars' tap)
export const HOLD = 450; // ms: a finger held this long starts a text selection, not a tap
export const SWIPE_MIN = 50; // px sideways before a move is a swipe
export const SWIPE_SIDE = 2; // a swipe goes this many times further sideways than up or down
export const EDGE = 20; // px from a side of the window: a swipe starting there is the phone's own (back)
export const NEAR = 8; // px: a page this close to its edge is at its edge (a finger does not stop on a pixel)

// the function of the cell at (x, y) in an area of width × height; "" outside it
export function zoneOf(map, x, y, width, height) {
  if (!(width > 0) || !(height > 0) || x < 0 || y < 0 || x >= width || y >= height) return "";
  const col = Math.min(map.cols - 1, Math.floor((x / width) * map.cols));
  const row = Math.min(map.rows - 1, Math.floor((y / height) * map.rows));
  return map.cells[row * map.cols + col] || "";
}

// What one touch, from the first finger down to the last finger up, calls: "prev", "next",
// "show" or "" (nothing: the browser's own handling stands).
// g: {
//   x, y: where the finger went down, from the area's top left; width, height: the area;
//   dx, dy: how far it went; ms: how long it stayed down; fingers: the most down at once;
//   atStart, atEnd: the page was at its left, its right edge when the finger went down (both
//     when it fits the area); a page larger than the area moves under the finger first, and
//     a swipe turns the page only from the edge it pulls away from;
//   edge: the finger went down at a side of the window; selected: text is selected;
//   moving: the page was still scrolling when the finger went down (the tap stops it) }
export function read(g, map = ZONES) {
  if (g.fingers !== 1) return ""; // two fingers or more: the browser's (pinch)
  const ax = Math.abs(g.dx), ay = Math.abs(g.dy);
  if (Math.hypot(g.dx, g.dy) < TAP_MOVE) {
    if (g.ms >= HOLD || g.selected || g.moving) return "";
    return zoneOf(map, g.x, g.y, g.width, g.height);
  }
  if (g.edge || ax < SWIPE_MIN || ax < SWIPE_SIDE * ay) return "";
  if (g.dx < 0) return g.atEnd ? "next" : "";
  return g.atStart ? "prev" : "";
}
