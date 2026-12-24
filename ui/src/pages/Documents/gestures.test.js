// Unit tests for gestures.js: `node --test ui/src/pages/Documents/gestures.test.js` (CI runs it)
import { test } from "node:test";
import assert from "node:assert/strict";

import { ZONES, zoneOf, read, TAP_MOVE, HOLD, SWIPE_MIN, SWIPE_SIDE } from "./gestures.js";

// a phone's page area, 396 × 420, the page fitting it; a finger down in the middle
const W = 396, H = 420;
const touch = (over = {}) => ({ x: W / 2, y: H / 2, width: W, height: H, dx: 0, dy: 0, ms: 80, fingers: 1,
  atStart: true, atEnd: true, edge: false, selected: false, moving: false, ...over });

test("zoneOf: three columns, previous, show, next; the whole height", () => {
  for (const y of [0, H / 2, H - 1]) {
    assert.equal(zoneOf(ZONES, 0, y, W, H), "prev");
    assert.equal(zoneOf(ZONES, W / 3 - 1, y, W, H), "prev");
    assert.equal(zoneOf(ZONES, W / 3, y, W, H), "show");
    assert.equal(zoneOf(ZONES, (2 * W) / 3 - 1, y, W, H), "show");
    assert.equal(zoneOf(ZONES, (2 * W) / 3, y, W, H), "next");
    assert.equal(zoneOf(ZONES, W - 1, y, W, H), "next");
  }
});

test("zoneOf: outside the area, or an area with no size: nothing", () => {
  assert.equal(zoneOf(ZONES, -1, 10, W, H), "");
  assert.equal(zoneOf(ZONES, W, 10, W, H), "");
  assert.equal(zoneOf(ZONES, 10, H, W, H), "");
  assert.equal(zoneOf(ZONES, 10, 10, 0, H), "");
});

test("zoneOf: any map of rows and columns, a cell without a function gives nothing (step 2, #278)", () => {
  const nine = { rows: 3, cols: 3, cells: ["a", "b", "c", "d", "", "f", "g", "h", "i"] };
  assert.equal(zoneOf(nine, 10, 10, 300, 300), "a");
  assert.equal(zoneOf(nine, 150, 150, 300, 300), "");
  assert.equal(zoneOf(nine, 250, 150, 300, 300), "f");
  assert.equal(zoneOf(nine, 150, 299, 300, 300), "h");
  assert.equal(zoneOf({ rows: 2, cols: 1, cells: ["up", "down"] }, 5, 299, 300, 300), "down");
});

test("a tap calls its zone's function, however short", () => {
  assert.equal(read(touch({ x: 20 })), "prev");
  assert.equal(read(touch({ x: W - 20 })), "next");
  assert.equal(read(touch()), "show");
  assert.equal(read(touch({ x: W - 20, ms: 5 })), "next"); // no shortest time
  assert.equal(read(touch({ x: W - 20, dx: TAP_MOVE - 4, dy: 3 })), "next"); // a finger never lands still
});

test("not a tap: held, two fingers, text selected, a page still scrolling", () => {
  assert.equal(read(touch({ x: W - 20, ms: HOLD })), "");
  assert.equal(read(touch({ x: W - 20, fingers: 2 })), "");
  assert.equal(read(touch({ x: W - 20, selected: true })), "");
  assert.equal(read(touch({ x: W - 20, moving: true })), "");
});

test("a swipe: left is next, right is previous, wherever it starts and however long it takes", () => {
  assert.equal(read(touch({ x: 20, dx: -SWIPE_MIN })), "next"); // from the "previous" zone
  assert.equal(read(touch({ x: W - 20, dx: SWIPE_MIN })), "prev");
  assert.equal(read(touch({ dx: -200, dy: 40, ms: 900 })), "next");
  assert.equal(read(touch({ dx: -200, selected: true })), "next");
});

test("not a swipe: too short, more up or down than sideways, two fingers, from the window's side", () => {
  assert.equal(read(touch({ dx: -(SWIPE_MIN - 1) })), "");
  assert.equal(read(touch({ dx: -60, dy: 60 / SWIPE_SIDE + 1 })), "");
  assert.equal(read(touch({ dx: 0, dy: -200 })), "");
  assert.equal(read(touch({ dx: -200, fingers: 2 })), "");
  assert.equal(read(touch({ dx: 200, edge: true })), "");
});

test("a page larger than the area: a swipe turns only from the edge it pulls away from; taps still turn", () => {
  const middle = { atStart: false, atEnd: false }, left = { atStart: true, atEnd: false }, right = { atStart: false, atEnd: true };
  assert.equal(read(touch({ ...middle, dx: -200 })), "");
  assert.equal(read(touch({ ...middle, dx: 200 })), "");
  assert.equal(read(touch({ ...left, dx: 200 })), "prev");
  assert.equal(read(touch({ ...left, dx: -200 })), ""); // the page moves under the finger
  assert.equal(read(touch({ ...right, dx: -200 })), "next");
  assert.equal(read(touch({ ...right, dx: 200 })), "");
  assert.equal(read(touch({ ...middle, x: W - 20 })), "next");
});
