// Unit tests for zoom.js: `node --test ui/src/pages/Documents/zoom.test.js` (CI runs it)
import { test } from "node:test";
import assert from "node:assert/strict";

import { pageSize, spreadSize, fitScale, zoomIn, zoomOut, percent, viewStart, step, MIN, MAX } from "./zoom.js";

const a4 = { width: 595, height: 842 };

test("pageSize: turned a quarter, width and height swap", () => {
  assert.deepEqual(pageSize([0, 0, 595, 842], 0), a4);
  assert.deepEqual(pageSize([0, 0, 595, 842], 90), { width: 842, height: 595 });
  assert.deepEqual(pageSize([0, 0, 595, 842], 180), a4);
  assert.deepEqual(pageSize([0, 0, 595, 842], 270), { width: 842, height: 595 });
  assert.deepEqual(pageSize([0, 0, 595, 842], 450), { width: 842, height: 595 });
  assert.deepEqual(pageSize([10, 20, 605, 862], 0), a4); // a view that does not start at 0
});

test("spreadSize: two pages side by side with the gap; one page alone", () => {
  assert.deepEqual(spreadSize(a4, a4, 10), { width: 1200, height: 842 });
  assert.deepEqual(spreadSize(a4, { width: 595, height: 900 }, 0), { width: 1190, height: 900 });
  assert.deepEqual(spreadSize(a4, undefined, 10), a4);
});

test("fitScale: whole page takes the smaller of width and height", () => {
  const box = { width: 1190, height: 842 };
  assert.equal(fitScale("page", a4, box), 1);
  assert.equal(fitScale("width", a4, box), 2);
  assert.equal(fitScale("height", a4, box), 1);
  assert.equal(fitScale("actual", a4, box), 1);
  assert.equal(fitScale("page", a4, { width: 297.5, height: 842 }), 0.5);
});

test("fitScale: kept between the smallest and largest zoom; no size gives 100 %", () => {
  assert.equal(fitScale("width", a4, { width: 100000, height: 10 }), MAX);
  assert.equal(fitScale("page", a4, { width: 10, height: 10 }), MIN);
  assert.equal(fitScale("page", null, { width: 10, height: 10 }), 1);
  assert.equal(fitScale("page", a4, null), 1);
  assert.equal(fitScale("page", { width: 0, height: 0 }, { width: 10, height: 10 }), 1);
});

test("zoomIn and zoomOut: the next step, from a step or from between steps", () => {
  assert.equal(zoomIn(1), 1.1);
  assert.equal(zoomOut(1), 0.9);
  assert.equal(zoomIn(0.93), 1);
  assert.equal(zoomOut(0.93), 0.9);
  assert.equal(zoomIn(MAX), MAX);
  assert.equal(zoomOut(MIN), MIN);
});

test("percent: rounded", () => {
  assert.equal(percent(1), "100 %");
  assert.equal(percent(0.333333), "33 %");
  assert.equal(percent(1.006), "101 %");
});

test("viewStart and step: one page, or two in a spread", () => {
  assert.equal(viewStart("single", 4), 4);
  assert.equal(viewStart("spread", 4), 3);
  assert.equal(viewStart("spread", 3), 3);
  assert.equal(step("single", 4, 12, 1), 5);
  assert.equal(step("single", 1, 12, -1), 1);
  assert.equal(step("continuous", 12, 12, 1), 12);
  assert.equal(step("spread", 4, 12, 1), 5);
  assert.equal(step("spread", 5, 12, -1), 3);
  assert.equal(step("spread", 11, 12, 1), 12);
  assert.equal(step("spread", 1, 12, -1), 1);
});
