// One drawing for every icon name (#305): run with `node --test`
import test from "node:test";
import assert from "node:assert/strict";
import { ICONS } from "./functions.js";
import { ICON } from "./icons.js";

test("every icon a made item can have is drawn, and every drawing has a name", () => {
  assert.deepEqual(Object.keys(ICON).sort(), Object.keys(ICONS).sort());
  for (const [k, Icon] of Object.entries(ICON)) assert.equal(typeof Icon, "function", k);
});
