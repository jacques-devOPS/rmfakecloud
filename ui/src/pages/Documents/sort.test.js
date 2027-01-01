// The order of a folder's items: run with `node --test`
import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SORT, nextSort, sortItems } from "./sort.js";

test("a column picked: its own first direction; picked again: turned around, as the headings", () => {
  assert.deepEqual(nextSort(DEFAULT_SORT, "name"), { id: "name", desc: true });
  assert.deepEqual(nextSort({ id: "name", desc: true }, "name"), { id: "name", desc: false });
  assert.deepEqual(nextSort(DEFAULT_SORT, "metadata"), { id: "metadata", desc: true }); // largest first
  assert.deepEqual(nextSort(DEFAULT_SORT, "lastModified"), { id: "lastModified", desc: true }); // newest first
  assert.deepEqual(nextSort({ id: "metadata", desc: true }, "name"), { id: "name", desc: false });
});

test("folders stay first in every order", () => {
  const item = (name, isLeaf, size) => ({ isLeaf, children: [], data: { name, size, lastModified: "2026-01-01" } });
  const all = [item("b", true, 1), item("z", false), item("a", true, 9)];
  const names = (sort) => sortItems(all, sort).map((i) => i.data.name).join("");
  assert.equal(names(DEFAULT_SORT), "zab");
  assert.equal(names({ id: "metadata", desc: true }), "zab");
  assert.equal(names({ id: "metadata", desc: false }), "zba");
});
