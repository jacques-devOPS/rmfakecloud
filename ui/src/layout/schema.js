// The layout (#165): what a layout is, its defaults, and the checks that every layout from
// outside goes through. Shared by the UI lab (src/lab/lab.js) and the app (store.js), so a
// preset means the same in both and is checked the same way. Pure: no DOM, no storage.
//
// A layout: { tree, size, groups, lib, align, theme }.
// - tree: rows and columns ({d:'row'|'col', c:[...], sz?:[weights]}) whose leaves are blocks.
//   There is one kind of block (#328): what it shows, `p` (a part, a page, or "empty":
//   blocks.js) or, for buttons, `bar` ([button or menu item ids, or dropdown ids]); and its
//   properties, the same for all: `name` (its own; none: it is called by what it shows), `o`
//   and `at` (over the pages, where), `hide` (while reading), `anchor: true` (on for one
//   block: it stays when another page opens). Blocks may show the same thing. A group made
//   before this is a row or column with a name ({d, c, name}) of two blocks or more; it has
//   the same properties. Dropdowns (menus): the account menu and the items made in the lab ("dd1".."dd99":
//   "+ New menu", "+ New button", #256), in layout.menus ({account:{items}, dd1:{name, items,
//   look?, icon?}}). `items`: the entries it holds and the functions it calls ("fn:rotate",
//   functions.js); look: text when absent. The top menu is a toolbar of menu items
//   (LAB step 3); a layout saved before it has a part {p:'nav'}, read as that toolbar.
// - hidden: the menu items, the library's buttons and the made items the user took out (in
//   Hidden buttons), written only when saved (layoutOnly). A menu item that is nowhere and not in it goes back into the top
//   menu: a layout saved before an item existed, or before items could be hidden, has them all.
//   So does a library button, into the library's toolbar (withLibrary).
// - size: widths in px; groups: where a menu's choices open; lib: the library's settings;
//   align: each button's group in its toolbar (left by default); theme: colours and sizes.
// Values reach HTML and CSS on the app's origin: nothing unchecked may pass.

import { NAMES, PARTS, SIZES, ALLBTN, LIBBTN, SELBTN, OVER, WIDTHS, MENU, ALLIDS, TOPMENU, ACCOUNT_OWN, FIXED, HUG, ITEMS, FILL } from "./blocks.js";
import { callOf, fnOf, LOOKS, ICONS } from "./functions.js";

// the blocks themselves are in blocks.js, the one list of them
export { NAMES, PARTS, SIZES, ALLBTN, OVER };
export const GROUPS = { fit: "Fit", layout: "Layout", rotate: "Rotate", thumbs: "Thumbnails", props: "Properties" };
export const WHERE = { view: "View menu", zoom: "Zoom %", count: "Page count", button: "Own button", hidden: "Hidden" };
export const ALIGN = { left: "Left", center: "Centre", right: "Right" };
export const GORD = { left: 0, center: 1, right: 2 };

export const PRESET = {
  app: { b1: "#212529", b2: "#0f0f0f", f1: "#f8f7f6", f2: "#e8e3d9", ac: "#ee7b30", cv: "#212529", nav: "#0f0f0f", hov: 12, ring: 2, rad: 4, h: 32, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  light: { b1: "#ffffff", b2: "#f1efea", f1: "#1d1f22", f2: "#4a4e55", ac: "#d9621a", cv: "#eceae5", nav: "#e8e8e8", hov: 8, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "inter", lines: 1, shadow: 1 },
  eink: { b1: "#ecebe6", b2: "#d6d4cc", f1: "#111111", f2: "#333333", ac: "#111111", cv: "#d9d7d0", nav: "#d6d5d0", hov: 10, ring: 3, rad: 2, h: 36, fs: 15, style: "filled", font: "system", lines: 1, shadow: 0 },
  paper: { b1: "#faf8f3", b2: "#efe9dc", f1: "#2a2723", f2: "#6b645a", ac: "#2f6f8f", cv: "#e9e4d8", nav: "#e3e2dd", hov: 8, ring: 2, rad: 10, h: 36, fs: 15, style: "ghost", font: "serif", lines: 0, shadow: 1 },
  // 30 more theme presets, inspired by editor colour schemes and desktop themes, with names
  // of their own. Every preset keeps text readable (schema.test.js).
  "arctic-night": { b1: "#2e3440", b2: "#3b4252", f1: "#eceff4", f2: "#d8dee9", ac: "#88c0d0", cv: "#272c36", nav: "#21252e", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "harvest": { b1: "#282828", b2: "#3c3836", f1: "#fbf1c7", f2: "#d5c4a1", ac: "#fabd2f", cv: "#1d2021", nav: "#161616", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "vampire": { b1: "#282a36", b2: "#44475a", f1: "#f8f8f2", f2: "#c2c5d9", ac: "#bd93f9", cv: "#21222c", nav: "#181a21", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "solar-dark": { b1: "#002b36", b2: "#073642", f1: "#fdf6e3", f2: "#93a1a1", ac: "#b58900", cv: "#00212b", nav: "#00171d", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "mocha": { b1: "#1e1e2e", b2: "#313244", f1: "#cdd6f4", f2: "#bac2de", ac: "#cba6f7", cv: "#181825", nav: "#07070b", hov: 12, ring: 2, rad: 10, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "night-city": { b1: "#1a1b26", b2: "#24283b", f1: "#c0caf5", f2: "#a9b1d6", ac: "#7aa2f7", cv: "#16161e", nav: "#010102", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "deep-forest": { b1: "#2d353b", b2: "#343f44", f1: "#d3c6aa", f2: "#a7b3aa", ac: "#a7c080", cv: "#232a2e", nav: "#21262b", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "pine-night": { b1: "#191724", b2: "#1f1d2e", f1: "#e0def4", f2: "#908caa", ac: "#ebbcba", cv: "#12101a", nav: "#000000", hov: 12, ring: 2, rad: 10, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "great-wave": { b1: "#1f1f28", b2: "#2a2a37", f1: "#dcd7ba", f2: "#c8c093", ac: "#7e9cd8", cv: "#16161d", nav: "#08080b", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "atom": { b1: "#282c34", b2: "#21252b", f1: "#dcdfe4", f2: "#abb2bf", ac: "#61afef", cv: "#1e2127", nav: "#191c21", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "mirage": { b1: "#1f2430", b2: "#242936", f1: "#dfdcd3", f2: "#b8b5ad", ac: "#ffcc66", cv: "#1a1f29", nav: "#0e1016", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "lime-night": { b1: "#272822", b2: "#3e3d32", f1: "#f8f8f2", f2: "#cfcfc2", ac: "#a6e22e", cv: "#1e1f1c", nav: "#151613", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "mono", lines: 1, shadow: 0 },
  "zen": { b1: "#3f3f3f", b2: "#4f4f4f", f1: "#f6f3e8", f2: "#cfcbb0", ac: "#f0dfaf", cv: "#383838", nav: "#2b2b2b", hov: 12, ring: 2, rad: 2, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "studio": { b1: "#2b2b2b", b2: "#3c3f41", f1: "#e4e4e4", f2: "#a9b7c6", ac: "#cc7832", cv: "#232323", nav: "#1a1a1a", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "oblivion": { b1: "#2e3436", b2: "#3b4143", f1: "#eeeeec", f2: "#d3d7cf", ac: "#729fcf", cv: "#262b2d", nav: "#212527", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "cobalt": { b1: "#002240", b2: "#00345a", f1: "#ffffff", f2: "#d0e4ff", ac: "#ffc600", cv: "#001b33", nav: "#000c17", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "filled", font: "system", lines: 1, shadow: 0 },
  "phosphor": { b1: "#0a0f0a", b2: "#111a11", f1: "#7cff7c", f2: "#4fcf4f", ac: "#33ff33", cv: "#152015", nav: "#000000", hov: 12, ring: 2, rad: 0, h: 34, fs: 14, style: "ghost", font: "mono", lines: 1, shadow: 0 },
  "amber": { b1: "#120c02", b2: "#1c1405", f1: "#ffb000", f2: "#d99a1c", ac: "#ffcc4d", cv: "#21170a", nav: "#000000", hov: 12, ring: 2, rad: 0, h: 34, fs: 14, style: "ghost", font: "mono", lines: 1, shadow: 0 },
  "neon": { b1: "#262335", b2: "#34294f", f1: "#f8f8ff", f2: "#d6c4f0", ac: "#ff7edb", cv: "#1e1a2b", nav: "#13111a", hov: 12, ring: 2, rad: 10, h: 34, fs: 14, style: "filled", font: "system", lines: 1, shadow: 0 },
  "deep-sea": { b1: "#0f111a", b2: "#1a1c25", f1: "#d7dae5", f2: "#a6accd", ac: "#84ffff", cv: "#1a1d2b", nav: "#000000", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "arctic-day": { b1: "#eceff4", b2: "#e5e9f0", f1: "#2e3440", f2: "#434c5e", ac: "#5e81ac", cv: "#d8dee9", nav: "#dddfe4", hov: 8, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 1 },
  "harvest-light": { b1: "#fbf1c7", b2: "#ebdbb2", f1: "#282828", f2: "#504945", ac: "#af3a03", cv: "#ebdbb2", nav: "#e4dbb5", hov: 8, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 1 },
  "solar-light": { b1: "#fdf6e3", b2: "#eee8d5", f1: "#073642", f2: "#4f646a", ac: "#268bd2", cv: "#eee8d5", nav: "#eee8d5", hov: 8, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 1 },
  "latte": { b1: "#eff1f5", b2: "#e6e9ef", f1: "#4c4f69", f2: "#5c5f77", ac: "#8839ef", cv: "#dce0e8", nav: "#d9dbdf", hov: 8, ring: 2, rad: 10, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 1 },
  "meadow": { b1: "#fdf6e3", b2: "#f4f0d9", f1: "#3f4a50", f2: "#5c6a72", ac: "#2f86b5", cv: "#efebd4", nav: "#eee7d5", hov: 8, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 1 },
  "dawn": { b1: "#faf4ed", b2: "#fffaf3", f1: "#4a4568", f2: "#6a6684", ac: "#b4637a", cv: "#f2e9e1", nav: "#efe9e2", hov: 8, ring: 2, rad: 10, h: 34, fs: 14, style: "outline", font: "serif", lines: 1, shadow: 1 },
  "tango": { b1: "#ffffff", b2: "#eeeeec", f1: "#2e3436", f2: "#555753", ac: "#3465a4", cv: "#d3d7cf", nav: "#e8e8e8", hov: 8, ring: 2, rad: 3, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 1 },
  "clean": { b1: "#ffffff", b2: "#f6f8fa", f1: "#1f2328", f2: "#59636e", ac: "#0969da", cv: "#eaeef2", nav: "#e8e8e8", hov: 8, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "inter", lines: 1, shadow: 1 },
  "sepia": { b1: "#f4ecd8", b2: "#e9dfc4", f1: "#3b2f20", f2: "#5f4b32", ac: "#8b4513", cv: "#e4d8bb", nav: "#ddd6c3", hov: 8, ring: 2, rad: 10, h: 34, fs: 14, style: "ghost", font: "serif", lines: 0, shadow: 1 },
  "lotus": { b1: "#f2ecbc", b2: "#e7dba0", f1: "#43434f", f2: "#5c5c6b", ac: "#4d699b", cv: "#e5ddb0", nav: "#ddd8ac", hov: 8, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 1 },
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
  "lime-night": ["Lime Night", "dark"],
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

export const DEFTREE = { d: "col", c: [{ bar: [...TOPMENU], anchor: true }, { d: "row", c: [{ p: "side" }, { d: "col", c: [{ p: "crumbs" }, { bar: [...ALLBTN] }, { bar: [...LIBBTN] }, { d: "row", c: [{ p: "thumbs" }, { p: "pages" }, { p: "props" }] }] }] }] };
export const DEF_LAYOUT = {
  tree: DEFTREE,
  size: { ...WIDTHS },
  groups: { fit: "zoom", layout: "count", rotate: "button", thumbs: "button", props: "button" },
  lib: { view: "list", card: 130 },
  align: { props: "right", export: "right", account: "right", list: "right", grid: "right" },
  menus: { account: { items: [...ACCOUNT_OWN] } },
  theme: { ...PRESET.app },
};

// where a floating block sits over the pages: nine places; bottom centre by default
export const PLACES = ["top-left", "top-center", "top-right", "middle-left", "middle-center", "middle-right", "bottom-left", "bottom-center", "bottom-right"];
export const placeOf = (n) => (PLACES.includes(n.at) ? n.at : "bottom-center");

// an item made in the lab (a menu or a button): dd1 to dd99
export const isDropdown = (id) => typeof id === "string" && /^dd[1-9][0-9]?$/.test(id);
export const MOST_MADE = 99;
// a name given in the lab: text only, short
export const cleanName = (v) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 40) : "");

// the file format of presets; /1 presets (lab step 1) carry no tree; /2 presets (before
// LAB step 3) have the top menu as one part
export const PRESET_FORMAT = "rmfakecloud-ui-lab/4";
const PRESET_V3 = "rmfakecloud-ui-lab/3";
const PRESET_V2 = "rmfakecloud-ui-lab/2";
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

// where block `k` sits in the tree `n`: [the row or column that holds it, its place there]
// (null: nowhere). One function for the lab and the app
export function parentOf(n, k) {
  for (let i = 0; i < (n.c || []).length; i++) {
    if (n.c[i] === k) return [n, i];
    const f = parentOf(n.c[i], k);
    if (f) return f;
  }
  return null;
}
// the row or column that holds block `k` in the tree `n` (null: none)
export const boxOf = (n, k) => (parentOf(n, k) || [null])[0];

// every node of a tree that passes test, in drawing order
export function allOf(n, test, out = []) {
  if (test(n)) out.push(n);
  (n.c || []).forEach((k) => allOf(k, test, out));
  return out;
}
// every toolbar; every group (a named row or column)
export const allBars = (n) => allOf(n, (k) => !!k.bar);
export const allNamed = (n) => allOf(n, (k) => !!(k.name && k.c));

// The blocks of a tree, in drawing order: the leaves, and the groups (named boxes)
export const isBlock = (n) => !!(n.p || n.bar || (n.c && n.name));
export const blocksOf = (tree) => allOf(tree, isBlock);
// does a block over the pages (`o`) close when something is picked in it: a cover hides what was
// picked, a card or a floating block does not (plan step 5l, part B)
export const closesOnPick = (o) => o === "cover";
// what a block shows: an id of blocks.js, "bar" for buttons (none: a row, a column, a group)
export const showsOf = (n) => (n.bar ? "bar" : n.p);
// a block made to show something else: its name, its anchor and its place stay, but a way over
// the pages that the new thing does not have. `bar`: the buttons, when it shows buttons
export function showIn(n, what, bar = []) {
  delete n.p;
  delete n.bar;
  delete n.across;
  if (what === "pages") delete n.hide;
  if (what === "bar") n.bar = [...bar];
  else n.p = what;
  if (n.o && !Object.hasOwn(OVER[what] || {}, n.o)) { delete n.o; delete n.at; }
}

// The anchor (#328): a property of every block, on for exactly one in a layout: that block stays
// when another page opens, as the top menu of the original does.
export const anchorOf = (tree) => allOf(tree, (n) => n.anchor === true)[0] || null;
export function setAnchor(tree, n) {
  allOf(tree, (k) => !!k.anchor).forEach((k) => delete k.anchor);
  if (n) n.anchor = true;
}
// a tree from outside: the first block that says it is the anchor and can be; else the toolbar
// with the name and version (a layout saved before the anchor existed); else none
const settleAnchor = (tree) => setAnchor(tree, allOf(tree, (n) => n.anchor === true && isBlock(n))[0] || allBars(tree).find((b) => b.bar.includes("brand")));
// the anchor's toolbar, or the first one in it: where items without a place go (null: none)
export const anchorBar = (tree) => { const a = anchorOf(tree); return (a && allBars(a)[0]) || null; };

// a group left with one block is that block, with the group's properties; with none, an empty one
function lone(g) {
  const k = g.c[0] || { p: "empty" };
  const { d, c, sz, ...own } = g;
  const o = { ...k, ...own };
  return o.p === "pages" ? { p: "pages", name: o.name, ...(o.anchor ? { anchor: true } : {}) } : o;
}

// no empty boxes, no box of one, no row inside a row (or column in a column); sizes go when
// a box's children change. A block stays, also when it shows nothing
export function tidy(n) {
  if (!n.c) return n;
  const c = [];
  let same = true;
  for (let k of n.c) {
    k = tidy(k);
    // a group (named) of several blocks stays as it is, beside its parent
    if (k.c && k.name && (!k.c.length || (k.c.length === 1 && isBlock(k.c[0]) && !k.c[0].name))) k = lone(k);
    if (k.c && !k.c.length) { same = false; continue; }
    if (k.name && k.c && hasPart(k, "pages")) { delete k.o; delete k.at; delete k.hide; } // the Page viewer neither floats nor hides
    if (k.c && k.c.length === 1 && !k.name) k = k.c[0];
    if (k.d && k.d === n.d && !k.name) { c.push(...k.c); same = false; } else c.push(k);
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

export const cleanTree = (t) => cleanTreeAdding(t, {}).tree;

// what the user took out of a layout: the menu items, the library's buttons and the made items that are in no
// toolbar and in no menu
export function hiddenOf(layout) {
  const menus = obj(layout.menus);
  const placed = new Set([...allBars(layout.tree).flatMap((b) => b.bar), ...Object.values(menus).flatMap((m) => m.items)]);
  return [...MENU, ...LIBBTN, ...Object.keys(menus).filter(isDropdown)].filter((i) => !placed.has(i));
}

// the ways out that no button of a layout leads to, by name: signing out, the lab, the layout
// choice. A button counts when it is in a toolbar, or in a menu that is
export function noWayOut(layout) {
  const menus = obj(layout.menus), bars = new Set(allBars(layout.tree).flatMap((b) => b.bar));
  const holder = (id) => Object.keys(menus).find((m) => menus[m].items.includes(id));
  const there = (id) => !!id && (bars.has(id) || there(holder(id)));
  const called = (f) => Object.keys(menus).some((m) => there(m) && menus[m].items.includes(callOf(f)));
  return [["logout", "logout"], ["lab", "lab"], ["layout", "use-default"]].filter(([id, f]) => !there(id) && !called(f)).map(([id]) => ITEMS[id]);
}

// the properties every block has (#328), read from outside onto `o`: its name, the ways over the
// pages of what it shows (`over`) and where, hide while reading (#251; never with the Page
// viewer in it), the anchor
function properties(n, o, over = {}) {
  const name = cleanName(n.name);
  if (name) o.name = name;
  if (typeof n.o === "string" && Object.hasOwn(over, n.o)) o.o = n.o;
  if (o.o === "float" && PLACES.includes(n.at) && n.at !== "bottom-center") o.at = n.at;
  if (typeof n.hide === "boolean" && !hasPart(o, "pages")) o.hide = n.hide;
  if (n.anchor === true) o.anchor = true;
  return o;
}

// the tree, and the menu items it had to add (none placed, or a tree that fell back to the
// default): cleanLayout puts an added account menu on the right, as the top menu had it
function cleanTreeAdding(t, menus, hidden) {
  const seenB = new Set(), fromNav = new Set();
  const src = obj(menus), dds = new Set(Object.keys(src).filter(isDropdown));
  const taken = new Set(Array.isArray(hidden) ? hidden : []); // taken out by the user
  const walk = (n, depth) => {
    n = obj(n);
    if (n.p === "nav") { // before LAB step 3: the top menu as one part
      const ids = TOPMENU.filter((i) => !seenB.has(i));
      ids.forEach((i) => fromNav.add(i));
      return walk({ bar: ids }, depth);
    }
    if (typeof n.p === "string") {
      if (!Object.hasOwn(NAMES, n.p)) return null;
      const o = properties(n, { p: n.p }, OVER[n.p]);
      if (HUG.has(n.p) && intIn(n.across, 2, THUMB.most)) o.across = n.across; // thumbnails across (LAB step 5k); one: not kept
      return o;
    }
    if (Array.isArray(n.bar)) {
      const ids = n.bar.filter((i) => {
        if (typeof i !== "string" || !(ALLIDS.includes(i) || dds.has(i)) || seenB.has(i)) return false;
        seenB.add(i);
        return true;
      });
      // saved without buttons: a block that waits for them; nothing left of what it had: none
      if (!ids.length && n.bar.length && n.anchor !== true) return null;
      return properties(n, { bar: ids }, OVER.bar);
    }
    if ((n.d === "row" || n.d === "col") && Array.isArray(n.c) && depth < 8) {
      const c = n.c.slice(0, 24).map((k) => walk(k, depth + 1)).filter(Boolean);
      const name = cleanName(n.name);
      if (!c.length && !name) return null;
      const o = { d: n.d, c };
      if (name) properties(n, o, OVER.bar);
      if (Array.isArray(n.sz) && n.sz.length === c.length && c.length === n.c.length && n.sz.every((v) => intIn(v, 0, 100000))) o.sz = [...n.sz];
      return o;
    }
    return null;
  };
  let r = walk(t, 0);
  if (!r) return { tree: clone(DEFTREE), added: [...MENU], menus: clone(DEF_LAYOUT.menus) };
  if (!r.d) r = { d: "col", c: [r] };
  // the dropdowns in the tree, and what they hold: items not placed elsewhere
  const out = {};
  // (a made item may sit in another's list: it is read once its holder is; `todo` grows)
  const todo = ["account", ...[...dds].filter((id) => seenB.has(id) || taken.has(id))]; // the account menu is never lost
  for (const id of todo) {
    const m = obj(src[id]), items = [];
    for (const i of Array.isArray(m.items) ? m.items : []) {
      if (id !== "account" && fnOf(i)) { // a call: once in this item, in as many items as wanted
        if (!items.includes(i)) items.push(i);
        continue;
      }
      if (dds.has(i) && !seenB.has(i) && !todo.includes(i)) { seenB.add(i); items.push(i); todo.push(i); continue; }
      if (typeof i !== "string" || !ALLIDS.includes(i) || i === "account" || i === "brand" || seenB.has(i)) continue;
      seenB.add(i);
      items.push(i);
    }
    const name = cleanName(m.name);
    if (id === "account") out.account = { items };
    else {
      out[id] = { name: name || "Menu", items };
      if (typeof m.look === "string" && m.look !== "text" && Object.hasOwn(LOOKS, m.look)) out[id].look = m.look;
      if (typeof m.icon === "string" && Object.hasOwn(ICONS, m.icon)) out[id].icon = m.icon;
    }
  }
  // an account entry left out goes back into the account menu, in its place by default
  for (const i of ACCOUNT_OWN) if (!seenB.has(i) && !taken.has(i)) { seenB.add(i); out.account.items.push(i); }
  // a dropdown id in a toolbar without its entry: no dropdown
  const gone = (n) => { if (n.bar) n.bar = n.bar.filter((i) => !isDropdown(i) || out[i]); (n.c || []).forEach(gone); };
  gone(r);
  const missing = MENU.filter((i) => !seenB.has(i) && !taken.has(i));
  const tree = keepMenu(r, missing);
  settleAnchor(tree);
  return { tree: tidy(tree), added: [...missing, ...fromNav], menus: out };
}

// a menu item that is nowhere, and that the user did not take out, goes back into the anchor's
// toolbar, the one holding the name, or a new toolbar at the top
function keepMenu(r, missing) {
  if (!missing.length) return r;
  const bars = allBars(r);
  const home = anchorBar(r) || bars.find((b) => b.bar.includes("brand")) || bars.find((b) => b.bar.some((i) => MENU.includes(i)));
  if (home) home.bar.push(...missing);
  else r = r.d === "col" ? { ...r, c: [{ bar: missing }, ...r.c] } : { d: "col", c: [{ bar: missing }, r] };
  return r;
}

// The library's buttons that are nowhere in a layout from outside (`src`), and that the user did
// not take out, go back: beside the others, or, when all are missing, into a toolbar of their
// own. A layout saved before they were blocks (#256) says where that toolbar was (`old.bar`: at
// the top of the pages, at the bottom, floating) and whether it had the selection's actions
// (`old.sel`): it keeps its look.
function withLibrary(o, old, src) {
  const all = () => allBars(o.tree);
  if (!src.tree && (["bottom", "float"].includes(old.bar) || old.sel === "none")) all().filter(isLibraryBar).forEach((b) => { const [box, i] = parentOf(o.tree, b); box.c.splice(i, 1); });
  const placed = new Set([...all().flatMap((b) => b.bar), ...Object.values(o.menus).flatMap((m) => m.items)]);
  const out = new Set(Array.isArray(src.hidden) ? src.hidden : []);
  let ids = LIBBTN.filter((i) => !placed.has(i) && !out.has(i));
  if (!ids.length) return;
  for (const i of ["list", "grid"]) if (ids.includes(i) && !Object.hasOwn(obj(src.align), i)) o.align[i] = "right";
  const home = all().find((b) => b.bar.some((i) => LIBBTN.includes(i)));
  if (home) { home.bar.push(...ids); return; }
  if (old.sel === "none") ids = ids.filter((i) => i !== "selectall" && !SELBTN.includes(i));
  const pages = findPart(o.tree, "pages"), bar = { bar: ids, ...(old.bar === "float" ? { o: "float" } : {}) };
  const [box, at] = (pages && parentOf(o.tree, pages)) || [], after = old.bar === "bottom";
  if (box && box.d === "col") {
    box.c.splice(after ? at + 1 : at, 0, bar);
    if (box.sz) box.sz.splice(after ? at + 1 : at, 0, 0); // a toolbar has no share
  } else if (box && depthOf(o.tree, pages) < 8) box.c[at] = { d: "col", c: after ? [pages, bar] : [bar, pages] };
  else o.tree = { d: "col", c: o.tree.d === "col" ? [...o.tree.c, bar] : [o.tree, bar] };
  o.tree = tidy(o.tree);
}
// how deep a block sits in a tree (the tree itself: 0)
const depthOf = (t, k) => { const b = boxOf(t, k); return b ? depthOf(t, b) + 1 : 0; };

// a layout from outside (storage, a preset file): only known keys with allowed values are
// taken; anything else keeps its default
export function cleanLayout(src) {
  const o = clone(DEF_LAYOUT);
  if (!src || typeof src !== "object") return o;
  let added = [...MENU]; // no tree: the default one, every menu item added
  if (src.tree) ({ tree: o.tree, added, menus: o.menus } = cleanTreeAdding(src.tree, src.menus, src.hidden));
  for (const [r, v] of Object.entries(obj(src.size))) if (Object.hasOwn(SIZES, r) && intIn(v, ...SIZES[r])) o.size[r] = v;
  for (const [g, v] of Object.entries(obj(src.groups))) if (Object.hasOwn(GROUPS, g) && Object.hasOwn(WHERE, v)) o.groups[g] = v;
  const l = obj(src.lib);
  if (["list", "grid"].includes(l.view)) o.lib.view = l.view;
  if (intIn(l.card, 90, 220)) o.lib.card = l.card;
  if (src.align) {
    o.align = {};
    for (const [i, v] of Object.entries(obj(src.align))) if ((ALLIDS.includes(i) || Object.hasOwn(o.menus, i)) && (v === "center" || v === "right")) o.align[i] = v;
    if (added.includes("account") && !Object.hasOwn(o.align, "account")) o.align.account = "right";
  }
  withLibrary(o, l, src);
  for (const [k, v] of Object.entries(obj(src.theme))) {
    if (["b1", "b2", "f1", "f2", "ac", "cv", "nav"].includes(k)) { if (typeof v === "string" && HEX.test(v)) o.theme[k] = v.toLowerCase(); }
    else if (THEME_NUM[k]) { if (intIn(v, ...THEME_NUM[k])) o.theme[k] = v; }
    else if (THEME_SET[k]) { if (THEME_SET[k].includes(v)) o.theme[k] = v; }
  }
  sortBars(o.tree, o.align);
  return o;
}

// a block whose size a resize line changes (LAB step 5c, shared by the lab and the app):
// a part that is not of fixed size, or a row or column holding one; a block drawn over the
// pages is not (`over` says which are: the lab passes its own rule)
export function sizable(k, over = (n) => !!n.o) {
  if (over(k)) return false;
  return k.c ? k.c.some((c) => sizable(c, over)) : !!(k.p && !FIXED.has(k.p));
}

// a resize line moved by `delta` px: the two blocks beside it share their sizes, neither
// under 60 px (or half of both); the others keep theirs (shared by the lab and the app)
export function moveShare(sz, a, b, delta, mins = [60, 60]) {
  const out = [...sz], tot = out[a] + out[b];
  const ma = Math.min(mins[0], Math.floor(tot / 2)), mb = Math.min(mins[1], Math.floor(tot / 2));
  out[a] = Math.round(Math.max(ma, Math.min(tot - mb, out[a] + delta)));
  out[b] = tot - out[a];
  return out;
}

// The one sizing rule of a row or column (LAB step 5f A), shared by the lab and the app.
// `ctx`: { size: the layout's sizes, over(n): drawn over the pages, shown(p): the part is
// drawn now, narrow: the lab's phone screen (rows stacked as columns) }.
export const hasPart = (n, p) => n.p === p || (n.c || []).some((k) => hasPart(k, p));
// it is, or holds, something that takes the room left (the Page viewer, another page)
export const fills = (n) => FILL.has(n.p) || (n.c || []).some(fills);
// on a phone screen (LAB step 5e, shared by the lab and the app): the folder tree is a drawer
// and Properties a cover over the pages, whatever the layout says; else the block's own
export const overOn = (n, narrow) => (narrow && n.p === "side" ? "drawer" : narrow && n.p === "props" ? "cover" : n.o || null);
// hide while reading (#251, reading.js; shared by the lab and the app): a part (never the
// pages) or a toolbar folds away while the reader scrolls the pages down. The block's own
// choice (`hide`); with none, on a phone screen the docked toolbars (the top menu is one)
// and the Path hide, as the app did before the choice existed (#180)
// A row or column hides when every block in it does: else it would keep its room, empty. A
// group can also be told to, as a whole; not one that holds the pages. A part opened on demand over the pages (drawer, card, cover) is not
// part of the reading view and does not take the choice.
export const hidesOn = (n, narrow) => {
  if (n.c) return n.name && n.hide === true && !hasPart(n, "pages") ? true : n.c.length > 0 && n.c.every((k) => hidesOn(k, narrow));
  if (!(n.p || n.bar) || n.p === "pages") return false;
  const over = overOn(n, narrow);
  if (over && over !== "float") return false;
  return typeof n.hide === "boolean" ? n.hide : !!narrow && (!!n.bar || n.p === "crumbs") && !over;
};
// the choice as kept in the tree: none when it equals what the screen does by itself, so a
// screen that takes its layout from another keeps its own default
export const setHide = (n, on, narrow) => {
  delete n.hide;
  if (hidesOn(n, narrow) === on) return;
  if (n.c && !on) n.c.forEach((k) => setHide(k, false, narrow)); // it hid because all it holds did
  else n.hide = on;
};
// on a phone screen Thumbnails beside the pages are not drawn (no room)
export const hiddenOn = (n, k, ctx) => !!ctx.narrow && n.d === "row" && k.p === "thumbs";
// a row turns into a column on the phone screen
export const dirOf = (n, ctx) => (ctx.narrow && n.d === "row" ? "col" : n.d);
// Thumbnails (LAB step 5k): one rule for every place they are put, read by the lab and the
// app; the stylesheets take these numbers (`thumbVars`) and write none of their own.
// - The box: every thumbnail is drawn in the same box, an A4 page (210 by 297). The layout's
//   thumbnail size (`size.thumbs`) is the box's side across the way the thumbnails run: its
//   width when they run down a column, its height when they run along a row (`along`). The
//   other side follows. The page is fitted inside the box.
// - The cell: the box, `room` px around it (the current page's outline is drawn there) and
//   its page number under it (`num` px).
// - The part: whole cells across the way the thumbnails run, plus `edge` px on both sides
//   and the scroll bar's room. Across: columns when they run down (beside the pages), rows
//   when they run along a row (above or under the pages). Never a share.
// - `across` on the block: how many, kept with the layout (one when not kept). The kept
//   number counts only where a stepping line can change it (`acrossIn`): everywhere else
//   the part is one across.
export const THUMB = { room: 6, num: 18, edge: 4, most: 6 };
export const thumbBox = (s, along) => (along ? { width: Math.round((s * 210) / 297), height: s } : { width: s, height: Math.round((s * 297) / 210) });
export const thumbCell = (s, along) => { const b = thumbBox(s, along); return { width: b.width + 2 * THUMB.room, height: b.height + THUMB.num + 2 * THUMB.room }; };
// the number across kept on the block (one when none is kept)
export const acrossOf = (k) => (k && intIn(k.across, 1, THUMB.most) ? k.across : 1);
// the part's size across the way its items run, for `across` of them (`along`: they run
// along a row, so this is a height); `bar`: the scroll bar's thickness where it is drawn
// (0 when none takes room)
export const hugSize = (size, across, along, bar = 0) => {
  const c = thumbCell(size.thumbs, along);
  return across * (along ? c.height : c.width) + 2 * THUMB.edge + bar;
};
// what the stylesheets read, for the lab and the app alike
export const thumbVars = (size, across, along) => {
  const b = thumbBox(size.thumbs, along), c = thumbCell(size.thumbs, along);
  return { "--t-w": `${b.width}px`, "--t-h": `${b.height}px`, "--t-cw": `${c.width}px`, "--t-ch": `${c.height}px`,
    "--t-room": `${THUMB.room}px`, "--t-num": `${THUMB.num}px`, "--t-edge": `${THUMB.edge}px`, "--t-n": String(across) };
};
// which way a hug part's items run in its box `n`: along a row when it is stacked with the
// pages (above or under them) and on a phone screen; else down a column
export const runsAlong = (n, ctx) => dirOf(n, ctx) === "col" && (hasPart(n, "pages") || !!ctx.narrow);
// a hug part sets its own size in its box `n`: its width in a row, its height when its
// items run along a row. Stacked with other parts in a column without the pages, it fills
// that column instead (as many items per row as fit) and shares the column's height
export const hugs = (n, k, ctx) => !!k.p && HUG.has(k.p) && !ctx.over(k) && (dirOf(n, ctx) === "row" || runsAlong(n, ctx));
// how many across are in effect for the hug part `k` in its box `n`: the number kept on
// the block only where a stepping line can change it, that is where the part sets its own
// size and the screen is not a phone's (no line there). Everywhere else one: on a phone,
// in a column the part fills, over the pages. So a number set in one place never changes
// another place, where nothing could set it back
export const acrossIn = (n, k, ctx) => (n && !ctx.narrow && hugs(n, k, ctx) ? acrossOf(k) : 1);
// how a hug part `k` is drawn where the layout `tree` puts it: which way its items run
// (`along`: along a row) and how many across. Over the pages (`over`: how, or none): along
// a row when it floats, else down, one across; in the layout: by its box. One answer for
// the lab and the app: the drawing, and the size's name
export function hugAt(tree, k, over, ctx) {
  if (over) return { along: over === "float", across: 1 };
  const b = boxOf(tree, k);
  return { along: !!b && runsAlong(b, ctx), across: b ? acrossIn(b, k, ctx) : 1 };
}
export const runOf = (tree, k, over, ctx) => hugAt(tree, k, over, ctx).along;
// the width a part takes beside others, and as a card over the pages (a hug part: for
// `across` items, one unless its place counts more)
export const partWidth = (size, p, across = 1, bar = 0) => (HUG.has(p) ? hugSize(size, across, false, bar) : size[p] || 0);
// a block's width beside others: its widest part drawn now, not over the pages (a hug part
// inside the block fills it: one across)
export function widest(n, ctx) {
  if (ctx.over(n)) return 0;
  if (n.p) return SIZES[n.p] && ctx.shown(n.p) ? partWidth(ctx.size, n.p, 1, ctx.bar) : 0;
  return Math.max(0, ...(n.c || []).map((k) => widest(k, ctx)));
}
// a row of strips only (the Path, toolbars, menus): it sets no height of its own
export const stripRow = (n, ctx) => dirOf(n, ctx) === "row" && !sizable(n, ctx.over);
// a block whose share of its box a resize line changes: a sizable one, or any block of a
// row of strips beside another
// (none on a phone screen: blocks are stacked, shares are not used; none for a hug part
// that sets its own size: it is as large as its items, never a share)
export const resizes = (n, k, ctx) => !ctx.narrow && !ctx.over(k) && !hugs(n, k, ctx) && (sizable(k, ctx.over) || stripRow(n, ctx));
// how block `k` (index `i`) sits in its row or column `n`: `share`, the weight a resize
// line gave it; else `width`, its own width beside others (a part's size, or a box's
// widest part; never for a box holding the pages); `grow`, it takes the room left (the
// pages; in a box without the pages, boxes and parts with a size); `height`, a hug part
// whose items run along a row; none: its content's size. `hug`: the block sets its own
// size (never more than half of its box: the drawing's limit)
// a box's stored shares, only when they match its blocks (else none)
const sharesOf = (n) => (Array.isArray(n.sz) && n.sz.length === n.c.length ? n.sz : null);
export function cellOf(n, k, i, ctx) {
  const row = dirOf(n, ctx) === "row", strip = stripRow(n, ctx), sz = sharesOf(n);
  const hug = hugs(n, k, ctx) && ctx.shown(k.p);
  const share = sz && !ctx.narrow && resizes(n, k, ctx) ? Math.max(1, sz[i] || 0) : 0;
  const width = share || !row || strip ? 0
    : k.c ? (fills(k) ? 0 : widest(k, ctx))
    : k.p && ctx.shown(k.p) ? partWidth(ctx.size, k.p, acrossIn(n, k, ctx), ctx.bar) : 0;
  const height = hug && !row ? hugSize(ctx.size, acrossIn(n, k, ctx), true, ctx.bar) : 0;
  const grow = !hug && (!!share || fills(k)
    || (strip ? FIXED.has(k.p) : !ctx.narrow && !fills(n) && (!!k.c || k.p === "empty" || Object.hasOwn(SIZES, k.p || ""))));
  // how the block is drawn, in this order for the lab and the app: its share; else it grows
  // (a part with a width keeps that width inside, as the lab draws it); else its width;
  // else its height; else its content's size
  const mode = share ? "share" : grow ? "grow" : width ? "width" : height ? "height" : "content";
  return { share, width, height, grow, strip, mode, hug };
}
// the narrowest a block may be made by a resize line: in a row, its parts' lowest allowed
// width (the lab's limits, SIZES; a hug part: one item of its smallest size), so none is
// crushed; otherwise, or with no such part, 60 px
export function minOf(n, k, ctx) {
  const low = (x) => (ctx.over(x) ? 0 : x.p ? (SIZES[x.p] && ctx.shown(x.p) ? partWidth({ [x.p]: SIZES[x.p][0] }, x.p, 1, ctx.bar) : 0)
    : Math.max(0, ...(x.c || []).map(low)));
  if (dirOf(n, ctx) !== "row") return 60;
  // in a row of strips the Path never goes under 120 px (a toolbar: its buttons, measured
  // where it is drawn)
  return stripRow(n, ctx) ? (FIXED.has(k.p) ? 120 : 60) : Math.max(60, low(k));
}

// what the app draws of a layout block (LAB step 5f A): not the top menu (the app's own)
// nor a block over the pages (drawn by the pages); a part with an element now
// (`hasEl(p)`); a toolbar with buttons in this screen (`barShown(bar)`); a box with
// something drawn in it (a box with nothing in it takes no space)
export function drawnIn(k, hasEl, barShown, over = (n) => n.o) {
  if (over(k) || (k.bar && k.bar.includes("brand"))) return false;
  if (k.p) return !!hasEl(k.p);
  if (k.bar) return !!barShown(k);
  return (k.c || []).some((c) => drawnIn(c, hasEl, barShown, over));
}
// the place of a docked toolbar in the page drawn once (LAB step 5f B), by its path in the tree
export const barKey = (path) => `bar:${path.join(".")}`;
// the docked toolbars of a layout with their places, in the tree's order: not the top menu
// (the app's own), not floating ones (drawn over the pages)
export function dockedBars(layout) {
  const out = [];
  const walk = (n, path) => {
    if (n.o || (n.bar && n.bar.includes("brand"))) return;
    if (n.bar) out.push({ bar: n, key: barKey(path) });
    (n.c || []).forEach((k, i) => walk(k, [...path, i]));
  };
  walk(layout.tree, []);
  return out;
}

// the weights of a row's or column's blocks when a resize line is taken: as drawn now
// (`measured`, px, 0 when not drawn); a block not drawn now keeps its weight, or gets its
// usual width, so it never comes back squeezed to nothing (never 0 for a block that resizes)
export function weightsOf(n, measured, ctx) {
  return n.c.map((k, i) => {
    if (!resizes(n, k, ctx)) return 0;
    if (measured[i] > 0) return measured[i];
    const sz = sharesOf(n);
    if (sz && sz[i] > 0) return sz[i];
    const w = dirOf(n, ctx) === "row" && k.p ? partWidth(ctx.size, k.p, acrossIn(n, k, ctx), ctx.bar) : 0;
    return w || 200;
  });
}

// The line beside a hug part that sets its own size (LAB step 5k): it steps whole items.
// Between the blocks `a` and `b` of box `n` (drawn side by side): the index of the hug
// block that line steps, or -1. One line for a hug block, on its side that faces the pages
// (with no pages in the box: after it, or before it when it is last). None on a phone screen.
export function stepsAt(n, a, b, ctx) {
  if (ctx.narrow) return -1;
  for (const [i, other] of [[a, b], [b, a]]) {
    const k = n.c[i];
    if (!hugs(n, k, ctx) || !ctx.shown(k.p)) continue;
    const j = n.c.findIndex((x) => hasPart(x, "pages"));
    const after = j >= 0 ? j > i : i < n.c.length - 1;
    if (after === other > i) return i;
  }
  return -1;
}
// The lines between the drawn blocks of a row or column (`drawn`: their indexes, in order),
// one answer for each gap between two neighbours, for the lab and the app: a stepping line
// ({ step }: the hug block it steps); a share line ({ a, b }: the two blocks whose shares it
// changes: the nearest block that resizes on each side, so a hug block standing between
// them is stepped over and the blocks around it can still be resized). The library's toolbar
// belongs to the pages: it is stepped over too, with no line between the two. Or null.
export function linesOf(n, drawn, ctx) {
  const lib = (i) => isLibraryBar(n.c[i]), pages = (i) => hasPart(n.c[i], "pages");
  const res = (i) => resizes(n, n.c[i], ctx), hug = (i) => hugs(n, n.c[i], ctx) || lib(i);
  return drawn.slice(1).map((next, g) => {
    const step = stepsAt(n, drawn[g], next, ctx);
    if (step >= 0) return { step };
    if ((lib(next) && pages(drawn[g])) || (lib(drawn[g]) && pages(next))) return null;
    let l = g, r = g + 1;
    while (l >= 0 && hug(drawn[l])) l--;
    while (r < drawn.length && hug(drawn[r])) r++;
    return l >= 0 && r < drawn.length && res(drawn[l]) && res(drawn[r]) ? { a: drawn[l], b: drawn[r] } : null;
  });
}
// that line moved by `delta` px away from the hug block `k` (towards the pages): how many
// items across, whole; at least one, at most THUMB.most, and never more than leaves the
// other blocks half of the box (`room`, px, the box's size that way)
export function moveSteps(k, delta, size, along, room, bar = 0) {
  const c = thumbCell(size.thumbs, along), cell = along ? c.height : c.width;
  const most = Math.max(1, Math.min(THUMB.most, Math.floor((room / 2 - 2 * THUMB.edge - bar) / cell)));
  return Math.max(1, Math.min(most, Math.round((acrossOf(k) * cell + delta) / cell)));
}

// a viewer button of a layout: whether it is drawn (LAB step 5b, shared by the lab and the
// app). The Menus choices decide: a choice with its own button shows that button; the View
// menu shows when a choice opens from it; the Thumbnails and Properties toggles need their
// part in the tree.
export function buttonShown(layout, id) {
  const g = layout.groups, has = (p) => allOf(layout.tree, (k) => k.p === p).length > 0;
  if (id === "thumbs") return g.thumbs === "button" && has("thumbs");
  if (id === "props") return g.props === "button" && has("props");
  if (id === "rotate") return g.rotate === "button";
  if (id === "fitbtn") return g.fit === "button";
  if (id === "layoutbtn") return g.layout === "button";
  if (id === "view") return Object.values(g).includes("view");
  return true;
}

// What a toolbar holding `ids` shows on a screen, for the lab and the app. The viewer's buttons:
// with a document open (`viewing`). The library's: with the list on the screen, those of a
// selection only when something is selected (`selected`); with a document open, only in a toolbar
// that is there for something else too (Upload in the top menu), and none of the selection's; in
// the Trash (`trash`) nothing is uploaded, made or renamed. Menu items and made items: always.
// `all`: the lab's Edit, where every button can be dragged
export function shownOn(layout, ids, { viewing = false, selected = 0, trash = false, all = false }) {
  const lib = (i) => LIBBTN.includes(i), btn = (i) => ALLBTN.includes(i) && !!viewing && buttonShown(layout, i);
  const other = ids.some((i) => !lib(i) && (!ALLBTN.includes(i) || btn(i)));
  const library = (i) => (trash && NOTRASH.includes(i) ? false : viewing ? other && !SELBTN.includes(i) : all || selected > 0 || !SELBTN.includes(i));
  return ids.filter((i) => (lib(i) ? library(i) : ALLBTN.includes(i) ? btn(i) : true));
}
const NOTRASH = ["upload", "newfolder", "rename"];
// a toolbar of the library's buttons only: its name, and no place in the viewer
export const isLibraryBar = (n) => !!n.bar && n.bar.length > 0 && n.bar.every((i) => LIBBTN.includes(i));
// a box of the pages and the library's toolbar: named "Pages", as the pages alone
export const isPagesBox = (n) => !!n.c && hasPart(n, "pages") && n.c.every((k) => k.p === "pages" || isLibraryBar(k));

// the library's toolbar of a layout: the one holding most of its buttons; when none does, the
// one with the name (the top menu), so Empty Trash always has a place
export function libraryBar(layout) {
  const n = (b) => b.bar.filter((i) => LIBBTN.includes(i)).length;
  const bars = allBars(layout.tree);
  return bars.filter(n).sort((a, b) => n(b) - n(a))[0] || bars.find((b) => b.bar.includes("brand"));
}
// what a toolbar of the layout shows in the app: shownOn, and Empty Trash first in the library's
// toolbar while the Trash itself is on show (`emptying`)
export const barShows = (layout, bar, on) => [...(on.emptying && !on.viewing && bar === libraryBar(layout) ? ["emptytrash"] : []), ...shownOn(layout, bar.bar, on)];

// what a viewer menu holds, in order (LAB step 5b, shared): for the menu that opens from
// `anchor` ("view", "zoom", "count", "fitbtn", "layoutbtn"): "fit", "layout", then the
// one-line choices "rotate", "thumbs", "props"
export function menuSections(groups, anchor) {
  if (anchor === "fitbtn") return ["fit"];
  if (anchor === "layoutbtn") return ["layout"];
  return ["fit", "layout", "rotate", "thumbs", "props"].filter((k) => groups[k] === anchor);
}

// the groups of one toolbar: its ids that `keep` allows, left, centre and right, in order
export function barGroups(layout, ids, keep = () => true) {
  const g = { left: [], center: [], right: [] };
  for (const i of ids) if (keep(i)) g[layout.align[i] || "left"].push(i);
  return g;
}

// is this id a menu item or an item made in the lab (not a button of the viewer)
export const isItem = (layout, i) => MENU.includes(i) || Object.hasOwn(layout.menus || {}, i);
// the app's top menu from a layout (LAB step 3): the items of the toolbar holding the name, left,
// centre and right, in order. `all`: with those of the other toolbars, at the end of their group
// (for a page that draws no toolbars). `on`: what is on the screen (shownOn), for the library's
// buttons placed in it
export function menuGroups(layout, all = true, on = {}) {
  const bars = allBars(layout.tree), items = (b) => b.bar.filter((i) => isItem(layout, i));
  const home = bars.find((b) => b.bar.includes("brand")) || { bar: [] };
  return barGroups(layout, [...barShows(layout, home, on).filter((i) => !ALLBTN.includes(i)), ...(all ? bars.filter((b) => b !== home).flatMap(items) : [])]);
}

// One layout per kind of screen, one theme (LAB step 5e, #227). The saved settings:
// { theme, views: { desktop, tablet?, phone? } }, each view a layout without its theme. A
// view never made shows the desktop layout; it gets its own once edited in that view.
export const VIEWS = ["desktop", "tablet", "phone"];
// the kind of screen for a width, the same rule in the lab and the app
export const viewOf = (width) => (width < 768 ? "phone" : width < 1200 ? "tablet" : "desktop");
// a layout without its theme (what a view holds)
const layoutOnly = (l) => {
  const hidden = hiddenOf(l);
  return { tree: l.tree, size: l.size, groups: l.groups, lib: l.lib, align: l.align, menus: l.menus, ...(hidden.length ? { hidden } : {}) };
};
// settings read from outside: the theme once, each view's layout checked (cleanLayout)
export function cleanSettings(src) {
  const s = obj(src), v = obj(s.views);
  const out = { theme: cleanLayout({ theme: s.theme }).theme, views: { desktop: layoutOnly(cleanLayout(v.desktop)) } };
  // a tablet or phone view without a tree of its own is not made: it shows the desktop one
  for (const k of ["tablet", "phone"]) if (obj(v[k]).tree) out.views[k] = layoutOnly(cleanLayout(v[k]));
  return out;
}
// settings holding one layout (with its theme) for every view: an older preset, the default
export const settingsOf = (layout) => ({ theme: clone(layout.theme), views: { desktop: layoutOnly(clone(layout)) } });
// what is drawn for a kind of screen: its layout (or the desktop one) with the theme
export const layoutFor = (set, kind) => ({ ...clone(set.views[kind] || set.views.desktop), theme: clone(set.theme) });
// the settings with a view's layout changed (its theme is everyone's); a view never made
// stays so while its layout is the desktop one
export function withView(set, kind, layout) {
  const out = { theme: clone(layout.theme), views: clone(set.views) };
  const mine = layoutOnly(clone(layout));
  if (kind === "desktop" || out.views[kind] || JSON.stringify(mine) !== JSON.stringify(out.views.desktop)) out.views[kind] = mine;
  return out;
}

// settings as a preset (the file the lab saves, and what the lab hands to the app)
export const presetOf = (set) => ({ format: PRESET_FORMAT, theme: set.theme, views: set.views });

// a preset read from outside: { settings, v1 } when it is one, null when it is not; an older
// preset's one layout becomes the desktop one (the other views show it until edited)
export function fromPreset(p) {
  if (!p || typeof p !== "object" || !p.theme) return null;
  if (p.format === PRESET_FORMAT) return { settings: cleanSettings(p), v1: false };
  if (p.format === PRESET_V3 || p.format === PRESET_V2) return { settings: settingsOf(cleanLayout(p)), v1: false };
  if (p.format === PRESET_V1) {
    // a step 1 preset: its theme, menus, sizes, library and toolbar groups; the default layout
    const zone = p.zone && typeof p.zone === "object" && !Array.isArray(p.zone) ? p.zone : undefined;
    return { settings: settingsOf(cleanLayout({ size: p.size, groups: p.groups, lib: p.lib, theme: p.theme, align: zone })), v1: true };
  }
  return null;
}
