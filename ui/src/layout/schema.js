// The layout (#165): what a layout is, its defaults, and the checks that every layout from
// outside goes through. Shared by the UI lab (src/lab/lab.js) and the app (store.js), so a
// preset means the same in both and is checked the same way. Pure: no DOM, no storage.
//
// A layout: { tree, size, groups, lib, align, theme }.
// - tree: rows and columns ({d:'row'|'col', c:[...], sz?:[weights]}) whose leaves are parts
//   ({p:'nav'|'side'|'crumbs'|'pages'|'thumbs'|'props', o?:over-the-pages}) and toolbars
//   ({bar:[button ids], o?:'float'}).
// - size: widths in px; groups: where a menu's choices open; lib: the library's settings;
//   align: each button's group in its toolbar (left by default); theme: colours and sizes.
// Values reach HTML and CSS on the app's origin: nothing unchecked may pass.

import { NAMES, PARTS, SIZES, ALLBTN, OVER, WIDTHS } from "./blocks.js";

// the blocks themselves are in blocks.js, the one list of them
export { NAMES, PARTS, SIZES, ALLBTN, OVER };
export const GROUPS = { fit: "Fit", layout: "Layout", rotate: "Rotate", thumbs: "Thumbnails", props: "Properties" };
export const WHERE = { view: "View menu", zoom: "Zoom %", count: "Page count", button: "Own button", hidden: "Hidden" };
export const ALIGN = { left: "Left", center: "Centre", right: "Right" };
export const GORD = { left: 0, center: 1, right: 2 };

export const PRESET = {
  app: { b1: "#212529", b2: "#0f0f0f", f1: "#f8f7f6", f2: "#e8e3d9", ac: "#ee7b30", cv: "#212529", nav: "#212529", hov: 12, ring: 2, rad: 4, h: 32, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  light: { b1: "#ffffff", b2: "#f1efea", f1: "#1d1f22", f2: "#4a4e55", ac: "#d9621a", cv: "#eceae5", nav: "#ffffff", hov: 8, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "inter", lines: 1, shadow: 1 },
  eink: { b1: "#ecebe6", b2: "#d6d4cc", f1: "#111111", f2: "#333333", ac: "#111111", cv: "#d9d7d0", nav: "#ecebe6", hov: 10, ring: 3, rad: 2, h: 36, fs: 15, style: "filled", font: "system", lines: 1, shadow: 0 },
  paper: { b1: "#faf8f3", b2: "#efe9dc", f1: "#2a2723", f2: "#6b645a", ac: "#2f6f8f", cv: "#e9e4d8", nav: "#f1ece1", hov: 8, ring: 2, rad: 10, h: 36, fs: 15, style: "ghost", font: "serif", lines: 0, shadow: 1 },
  // 30 theme presets (2026-12-20), inspired by editor colour schemes (Geany's among them)
  // and desktop themes; own names. Every one keeps text readable (schema.test.js).
  "arctic-night": { b1: "#2e3440", b2: "#3b4252", f1: "#eceff4", f2: "#d8dee9", ac: "#88c0d0", cv: "#272c36", nav: "#3b4252", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "harvest": { b1: "#282828", b2: "#3c3836", f1: "#fbf1c7", f2: "#d5c4a1", ac: "#fabd2f", cv: "#1d2021", nav: "#32302f", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "vampire": { b1: "#282a36", b2: "#44475a", f1: "#f8f8f2", f2: "#c2c5d9", ac: "#bd93f9", cv: "#21222c", nav: "#21222c", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "solar-dark": { b1: "#002b36", b2: "#073642", f1: "#fdf6e3", f2: "#93a1a1", ac: "#b58900", cv: "#00212b", nav: "#073642", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "mocha": { b1: "#1e1e2e", b2: "#313244", f1: "#cdd6f4", f2: "#bac2de", ac: "#cba6f7", cv: "#181825", nav: "#11111b", hov: 12, ring: 2, rad: 10, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "night-city": { b1: "#1a1b26", b2: "#24283b", f1: "#c0caf5", f2: "#a9b1d6", ac: "#7aa2f7", cv: "#16161e", nav: "#16161e", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "deep-forest": { b1: "#2d353b", b2: "#343f44", f1: "#d3c6aa", f2: "#9da9a0", ac: "#a7c080", cv: "#232a2e", nav: "#343f44", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "pine-night": { b1: "#191724", b2: "#1f1d2e", f1: "#e0def4", f2: "#908caa", ac: "#ebbcba", cv: "#12101a", nav: "#1f1d2e", hov: 12, ring: 2, rad: 10, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "great-wave": { b1: "#1f1f28", b2: "#2a2a37", f1: "#dcd7ba", f2: "#c8c093", ac: "#7e9cd8", cv: "#16161d", nav: "#16161d", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "atom": { b1: "#282c34", b2: "#21252b", f1: "#dcdfe4", f2: "#abb2bf", ac: "#61afef", cv: "#1e2127", nav: "#21252b", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "mirage": { b1: "#1f2430", b2: "#242936", f1: "#dfdcd3", f2: "#b8b5ad", ac: "#ffcc66", cv: "#1a1f29", nav: "#171b24", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "molokai": { b1: "#272822", b2: "#3e3d32", f1: "#f8f8f2", f2: "#cfcfc2", ac: "#a6e22e", cv: "#1e1f1c", nav: "#1e1f1c", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "mono", lines: 1, shadow: 0 },
  "zen": { b1: "#3f3f3f", b2: "#4f4f4f", f1: "#f6f3e8", f2: "#cfcbb0", ac: "#f0dfaf", cv: "#383838", nav: "#2b2b2b", hov: 12, ring: 2, rad: 2, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "studio": { b1: "#2b2b2b", b2: "#3c3f41", f1: "#e4e4e4", f2: "#a9b7c6", ac: "#cc7832", cv: "#232323", nav: "#3c3f41", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "oblivion": { b1: "#2e3436", b2: "#3b4143", f1: "#eeeeec", f2: "#d3d7cf", ac: "#729fcf", cv: "#262b2d", nav: "#252a2b", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "cobalt": { b1: "#002240", b2: "#00345a", f1: "#ffffff", f2: "#d0e4ff", ac: "#ffc600", cv: "#001b33", nav: "#001b33", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "filled", font: "system", lines: 1, shadow: 0 },
  "phosphor": { b1: "#0a0f0a", b2: "#111a11", f1: "#7cff7c", f2: "#4fcf4f", ac: "#33ff33", cv: "#050805", nav: "#0a0f0a", hov: 12, ring: 2, rad: 0, h: 34, fs: 14, style: "ghost", font: "mono", lines: 0, shadow: 0 },
  "amber": { b1: "#120c02", b2: "#1c1405", f1: "#ffb000", f2: "#d99a1c", ac: "#ffcc4d", cv: "#0b0701", nav: "#120c02", hov: 12, ring: 2, rad: 0, h: 34, fs: 14, style: "ghost", font: "mono", lines: 0, shadow: 0 },
  "neon": { b1: "#262335", b2: "#34294f", f1: "#f8f8ff", f2: "#d6c4f0", ac: "#ff7edb", cv: "#1e1a2b", nav: "#241b2f", hov: 12, ring: 2, rad: 10, h: 34, fs: 14, style: "filled", font: "system", lines: 1, shadow: 0 },
  "deep-sea": { b1: "#0f111a", b2: "#1a1c25", f1: "#d7dae5", f2: "#a6accd", ac: "#84ffff", cv: "#090b10", nav: "#090b10", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "arctic-day": { b1: "#eceff4", b2: "#e5e9f0", f1: "#2e3440", f2: "#434c5e", ac: "#5e81ac", cv: "#d8dee9", nav: "#e5e9f0", hov: 8, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 1 },
  "harvest-light": { b1: "#fbf1c7", b2: "#ebdbb2", f1: "#282828", f2: "#504945", ac: "#af3a03", cv: "#ebdbb2", nav: "#f2e5bc", hov: 8, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 1 },
  "solar-light": { b1: "#fdf6e3", b2: "#eee8d5", f1: "#073642", f2: "#586e75", ac: "#268bd2", cv: "#eee8d5", nav: "#eee8d5", hov: 8, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 1 },
  "latte": { b1: "#eff1f5", b2: "#e6e9ef", f1: "#4c4f69", f2: "#5c5f77", ac: "#8839ef", cv: "#dce0e8", nav: "#e6e9ef", hov: 8, ring: 2, rad: 10, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 1 },
  "meadow": { b1: "#fdf6e3", b2: "#f4f0d9", f1: "#3f4a50", f2: "#5c6a72", ac: "#3a94c5", cv: "#efebd4", nav: "#f4f0d9", hov: 8, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 1 },
  "dawn": { b1: "#faf4ed", b2: "#fffaf3", f1: "#4a4568", f2: "#6a6684", ac: "#b4637a", cv: "#f2e9e1", nav: "#fffaf3", hov: 8, ring: 2, rad: 10, h: 34, fs: 14, style: "outline", font: "serif", lines: 1, shadow: 1 },
  "tango": { b1: "#ffffff", b2: "#eeeeec", f1: "#2e3436", f2: "#555753", ac: "#3465a4", cv: "#d3d7cf", nav: "#eeeeec", hov: 8, ring: 2, rad: 3, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 1 },
  "clean": { b1: "#ffffff", b2: "#f6f8fa", f1: "#1f2328", f2: "#59636e", ac: "#0969da", cv: "#eaeef2", nav: "#f6f8fa", hov: 8, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "inter", lines: 1, shadow: 1 },
  "sepia": { b1: "#f4ecd8", b2: "#e9dfc4", f1: "#3b2f20", f2: "#5f4b32", ac: "#8b4513", cv: "#e4d8bb", nav: "#ede3c9", hov: 8, ring: 2, rad: 10, h: 34, fs: 14, style: "ghost", font: "serif", lines: 0, shadow: 1 },
  "lotus": { b1: "#f2ecbc", b2: "#e7dba0", f1: "#43434f", f2: "#5c5c6b", ac: "#4d699b", cv: "#e5ddb0", nav: "#e7dba0", hov: 8, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 1 },
};
// the presets' names and kinds, in the order the lab shows them
export const PRESET_NAMES = {
  app: ["Current app", "dark"],
  light: ["Light", "light"],
  eink: ["E-ink", "light"],
  paper: ["Paper", "light"],
  "arctic-night": ["Arctic Night", "dark"],
  "harvest": ["Harvest", "dark"],
  "vampire": ["Vampire", "dark"],
  "solar-dark": ["Solar Dark", "dark"],
  "mocha": ["Mocha", "dark"],
  "night-city": ["Night City", "dark"],
  "deep-forest": ["Deep Forest", "dark"],
  "pine-night": ["Pine Night", "dark"],
  "great-wave": ["Great Wave", "dark"],
  "atom": ["Atom", "dark"],
  "mirage": ["Mirage", "dark"],
  "molokai": ["Molokai", "dark"],
  "zen": ["Zen", "dark"],
  "studio": ["Studio", "dark"],
  "oblivion": ["Oblivion", "dark"],
  "cobalt": ["Cobalt", "dark"],
  "phosphor": ["Phosphor", "dark"],
  "amber": ["Amber", "dark"],
  "neon": ["Neon", "dark"],
  "deep-sea": ["Deep Sea", "dark"],
  "arctic-day": ["Arctic Day", "light"],
  "harvest-light": ["Harvest Light", "light"],
  "solar-light": ["Solar Light", "light"],
  "latte": ["Latte", "light"],
  "meadow": ["Meadow", "light"],
  "dawn": ["Dawn", "light"],
  "tango": ["Tango", "light"],
  "clean": ["Clean", "light"],
  "sepia": ["Sepia", "light"],
  "lotus": ["Lotus", "light"]
};
export const FONTS = { system: 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif', inter: "Inter,system-ui,sans-serif", serif: '"Source Serif 4",Georgia,serif', mono: "ui-monospace,Menlo,monospace" };

export const DEFTREE = { d: "col", c: [{ p: "nav" }, { d: "row", c: [{ p: "side" }, { d: "col", c: [{ p: "crumbs" }, { bar: [...ALLBTN] }, { d: "row", c: [{ p: "thumbs" }, { p: "pages" }, { p: "props" }] }] }] }] };
export const DEF_LAYOUT = {
  tree: DEFTREE,
  size: { ...WIDTHS },
  groups: { fit: "zoom", layout: "count", rotate: "button", thumbs: "button", props: "button" },
  lib: { view: "list", bar: "top", card: 130, sel: "bar" },
  align: { props: "right", export: "right" },
  theme: { ...PRESET.app },
};

// the file format of presets; /1 presets (lab step 1) carry no tree
export const PRESET_FORMAT = "rmfakecloud-ui-lab/2";
const PRESET_V1 = "rmfakecloud-ui-lab/1";

export const clone = (o) => JSON.parse(JSON.stringify(o));
const obj = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
const intIn = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
export const HEX = /^#[0-9a-fA-F]{6}$/; // a colour: #rrggbb
const THEME_NUM = { hov: [0, 40], ring: [1, 5], rad: [0, 18], h: [24, 48], fs: [12, 18] };
const THEME_SET = { style: ["outline", "filled", "ghost"], font: Object.keys(FONTS), lines: [0, 1], shadow: [0, 1] };

export function findPart(n, p) {
  if (n.p === p) return n;
  for (const k of n.c || []) {
    const f = findPart(k, p);
    if (f) return f;
  }
  return null;
}

// no empty boxes, no box of one, no row inside a row (or column in a column); sizes go when
// a box's children change
export function tidy(n) {
  if (!n.c) return n;
  const c = [];
  let same = true;
  for (let k of n.c) {
    k = tidy(k);
    if ((k.c && !k.c.length) || (k.bar && !k.bar.length)) { same = false; continue; }
    if (k.c && k.c.length === 1) k = k.c[0];
    if (k.d && k.d === n.d) { c.push(...k.c); same = false; } else c.push(k);
  }
  n.c = c;
  if (!same || (n.sz && n.sz.length !== c.length)) delete n.sz;
  return n;
}

// a toolbar's list follows its drawn order: left group, centre, right
export function sortBars(n, align) {
  const g = (id) => GORD[align[id] || "left"];
  if (n.bar) n.bar.sort((a, b) => g(a) - g(b));
  (n.c || []).forEach((k) => sortBars(k, align));
}

export function cleanTree(t) {
  const seenP = new Set(), seenB = new Set();
  const walk = (n, depth) => {
    n = obj(n);
    if (typeof n.p === "string") {
      if (!Object.hasOwn(NAMES, n.p) || seenP.has(n.p)) return null;
      seenP.add(n.p);
      const o = { p: n.p };
      if (OVER[n.p] && typeof n.o === "string" && Object.hasOwn(OVER[n.p], n.o)) o.o = n.o;
      return o;
    }
    if (Array.isArray(n.bar)) {
      const ids = n.bar.filter((i) => {
        if (typeof i !== "string" || !ALLBTN.includes(i) || seenB.has(i)) return false;
        seenB.add(i);
        return true;
      });
      if (!ids.length) return null;
      const o = { bar: ids };
      if (n.o === "float") o.o = "float";
      return o;
    }
    if ((n.d === "row" || n.d === "col") && Array.isArray(n.c) && depth < 8) {
      const c = n.c.slice(0, 16).map((k) => walk(k, depth + 1)).filter(Boolean);
      if (!c.length) return null;
      const o = { d: n.d, c };
      if (Array.isArray(n.sz) && n.sz.length === c.length && c.length === n.c.length && n.sz.every((v) => intIn(v, 0, 100000))) o.sz = [...n.sz];
      return o;
    }
    return null;
  };
  let r = walk(t, 0);
  if (!r || !seenP.has("pages")) return clone(DEFTREE);
  if (!r.d) r = { d: "col", c: [r] };
  return tidy(r);
}

// a layout from outside (storage, a preset file): only known keys with allowed values are
// taken; anything else keeps its default
export function cleanLayout(src) {
  const o = clone(DEF_LAYOUT);
  if (!src || typeof src !== "object") return o;
  if (src.tree) o.tree = cleanTree(src.tree);
  for (const [r, v] of Object.entries(obj(src.size))) if (Object.hasOwn(SIZES, r) && intIn(v, ...SIZES[r])) o.size[r] = v;
  for (const [g, v] of Object.entries(obj(src.groups))) if (Object.hasOwn(GROUPS, g) && Object.hasOwn(WHERE, v)) o.groups[g] = v;
  const l = obj(src.lib);
  if (["list", "grid"].includes(l.view)) o.lib.view = l.view;
  if (["top", "bottom", "float"].includes(l.bar)) o.lib.bar = l.bar;
  if (["bar", "none"].includes(l.sel)) o.lib.sel = l.sel;
  if (intIn(l.card, 90, 220)) o.lib.card = l.card;
  if (src.align) {
    o.align = {};
    for (const [i, v] of Object.entries(obj(src.align))) if (ALLBTN.includes(i) && (v === "center" || v === "right")) o.align[i] = v;
  }
  for (const [k, v] of Object.entries(obj(src.theme))) {
    if (["b1", "b2", "f1", "f2", "ac", "cv", "nav"].includes(k)) { if (typeof v === "string" && HEX.test(v)) o.theme[k] = v.toLowerCase(); }
    else if (THEME_NUM[k]) { if (intIn(v, ...THEME_NUM[k])) o.theme[k] = v; }
    else if (THEME_SET[k]) { if (THEME_SET[k].includes(v)) o.theme[k] = v; }
  }
  sortBars(o.tree, o.align);
  return o;
}

// a layout as a preset (the file the lab saves, and what the lab hands to the app)
export const presetOf = (layout) => ({ format: PRESET_FORMAT, tree: layout.tree, size: layout.size, groups: layout.groups, lib: layout.lib, align: layout.align, theme: layout.theme });

// a preset read from outside: { layout, v1 } when it is one, null when it is not
export function fromPreset(p) {
  if (!p || typeof p !== "object" || !p.theme) return null;
  if (p.format === PRESET_FORMAT) return { layout: cleanLayout(p), v1: false };
  if (p.format === PRESET_V1) {
    // a step 1 preset: its theme, menus, sizes, library and toolbar groups; the default layout
    const zone = p.zone && typeof p.zone === "object" && !Array.isArray(p.zone) ? p.zone : undefined;
    return { layout: cleanLayout({ size: p.size, groups: p.groups, lib: p.lib, theme: p.theme, align: zone }), v1: true };
  }
  return null;
}
