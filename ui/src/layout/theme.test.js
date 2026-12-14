// node --test ui/src/layout/theme.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { themeVars, schemeOf } from "./theme.js";
import { PRESET, cleanLayout } from "./schema.js";

test("themeVars: every theme value becomes a variable", () => {
  const v = themeVars(PRESET.paper);
  assert.equal(v["--app-b1"], "#faf8f3");
  assert.equal(v["--app-b1-rgb"], "250, 248, 243");
  assert.equal(v["--app-accent"], "#2f6f8f");
  assert.equal(v["--app-radius"], "10px");
  assert.equal(v["--app-control-height"], "36px");
  assert.equal(v["--app-line"], "0px");
  assert.equal(v["--app-page-shadow"], "0 2px 10px rgba(0, 0, 0, .35)");
  assert.match(v["--app-font"], /Georgia/);
  assert.equal(v["--app-hover-fill"], "color-mix(in srgb, #2a2723 8%, transparent)");
});

test("schemeOf: light backgrounds give Bootstrap's light scheme", () => {
  assert.equal(schemeOf(PRESET.app), "dark");
  assert.equal(schemeOf(PRESET.light), "light");
  assert.equal(schemeOf(PRESET.eink), "light");
  assert.equal(schemeOf(PRESET.paper), "light");
  assert.equal(schemeOf({ b1: "#999999" }), "light"); // mid-grey: dark text reads better
  assert.equal(schemeOf({ b1: "#555555" }), "dark");
});

test("a theme from outside reaches themeVars only checked", () => {
  const t = cleanLayout({ theme: { b1: "red;}", font: "evil", rad: 99 } }).theme;
  const v = themeVars(t);
  assert.equal(v["--app-b1"], PRESET.app.b1);
  assert.equal(v["--app-radius"], `${PRESET.app.rad}px`);
  assert.ok(v["--app-font"]);
});
