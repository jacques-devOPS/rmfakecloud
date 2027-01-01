import { test } from "node:test";
import assert from "node:assert/strict";
import { evenIn, fieldColumns, rowsOf, sharedWidth } from "./fields.js";

const f = (n, name = 50, value = 50) => Array.from({ length: n }, () => [name, value]);

test("no field stands alone in a column", () => {
  const ok = (n) => Array.from({ length: n }, (_, i) => i + 1).filter((c) => evenIn(n, c));
  assert.deepEqual(ok(1), [1]);
  assert.deepEqual(ok(2), [1]);
  assert.deepEqual(ok(3), [1]);
  assert.deepEqual(ok(4), [1, 2]);
  assert.deepEqual(ok(5), [1, 2]);
  assert.deepEqual(ok(6), [1, 2, 3]);
  assert.deepEqual(ok(7), [1, 2]); // three columns would be 3, 3, 1
  assert.equal(rowsOf(7, 2), 4);
});

test("a wider block gets more columns and is never higher", () => {
  const g = [f(6), f(4)], high = ({ beside, cols }) => {
    const r = cols.map((c, i) => rowsOf(g[i].length, c) + 1);
    return beside ? Math.max(...r) : r[0] + r[1];
  };
  let last = Infinity;
  const seen = [];
  for (let room = 40; room <= 1200; room += 5) {
    const o = fieldColumns(g, room, 10), h = high(o), id = `${o.beside ? "beside" : "above"} ${o.cols}`;
    assert.ok(h <= last, `${room} px: ${h} rows after ${last}`);
    last = h;
    if (seen.at(-1) !== id) seen.push(id);
  }
  assert.deepEqual(seen, ["above 1,1", "above 2,2", "above 3,2", "beside 2,2", "beside 3,2"]);
});

test("what is chosen fits the width; narrower than one column: one column", () => {
  const g = [f(6, 80, 60), f(4, 60, 200)];
  for (let room = 290; room <= 1200; room += 7) {
    const { beside, cols } = fieldColumns(g, room, 10), w = g.map((x, i) => sharedWidth([x], [cols[i]], 10));
    assert.ok((beside ? w[0] + w[1] + 20 : sharedWidth(g, cols, 10)) <= room, `${room}`);
  }
  assert.deepEqual(fieldColumns(g, 60, 10), { beside: false, cols: [1, 1], cut: true });
});

test("a long value is cut in several columns only, and only without room for it", () => {
  assert.equal(sharedWidth([[[50, 400]]], [1], 10), 50 + 5 + 400);
  assert.equal(sharedWidth([f(4, 50, 400)], [2], 10), 2 * (50 + 5 + 85) + 12);
  const g = [[[50, 40], [50, 40], [50, 40], [50, 400]]];
  assert.deepEqual(fieldColumns(g, 300, 10), { beside: false, cols: [2], cut: true });
  assert.deepEqual(fieldColumns(g, 700, 10), { beside: false, cols: [2], cut: false });
});

test("one group: no groups next to each other", () => {
  assert.deepEqual(fieldColumns([f(6)], 2000, 10), { beside: false, cols: [3], cut: false });
});

test("groups one above the other share their columns: the longest name and value of both count", () => {
  assert.equal(sharedWidth([f(6, 80, 60), f(4, 60, 100)], [1, 1], 10), 80 + 5 + 100);
  assert.equal(sharedWidth([f(6, 80, 60), f(4, 60, 70)], [2, 2], 10), 2 * (80 + 5 + 70) + 12);
  assert.equal(sharedWidth([f(6, 80, 60), f(4, 60, 70)], [3, 2], 10), 2 * (80 + 5 + 70) + (80 + 5 + 60) + 24);
});
