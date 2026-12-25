// The layout (#165): what a layout is, its defaults, and the checks that every layout from
// outside goes through. Shared by the UI lab (src/lab/lab.js) and the app (store.js), so a
// preset means the same in both and is checked the same way. Pure: no DOM, no storage.
//
// A layout: { tree, size, groups, lib, align, theme }.
// - tree: rows and columns ({d:'row'|'col', c:[...], sz?:[weights]}) whose leaves are parts
//   ({p:'side'|'crumbs'|'pages'|'thumbs'|'props', o?:over-the-pages}) and toolbars
//   ({bar:[button or menu item ids, or dropdown ids], o?:'float'}). A block made in the lab
//   is a row or column with its own name ({d, c, name}): it holds blocks and stays when
//   empty. Dropdowns (menus): the account menu and ones made in the lab ("dd1".."dd20"),
//   with their items in layout.menus ({account:{items}, dd1:{name, items}}). The top menu is a toolbar of menu items
//   (LAB step 3); a layout saved before it has a part {p:'nav'}, read as that toolbar.
// - size: widths in px; groups: where a menu's choices open; lib: the library's settings;
//   align: each button's group in its toolbar (left by default); theme: colours and sizes.
// Values reach HTML and CSS on the app's origin: nothing unchecked may pass.

import { NAMES, PARTS, SIZES, ALLBTN, OVER, WIDTHS, MENU, ALLIDS, TOPMENU, ACCOUNT_OWN, FIXED, HUG } from "./blocks.js";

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
  // 30 more theme presets, inspired by editor colour schemes and desktop themes, with names
  // of their own. Every preset keeps text readable (schema.test.js).
  "arctic-night": { b1: "#2e3440", b2: "#3b4252", f1: "#eceff4", f2: "#d8dee9", ac: "#88c0d0", cv: "#272c36", nav: "#3b4252", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "harvest": { b1: "#282828", b2: "#3c3836", f1: "#fbf1c7", f2: "#d5c4a1", ac: "#fabd2f", cv: "#1d2021", nav: "#32302f", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "vampire": { b1: "#282a36", b2: "#44475a", f1: "#f8f8f2", f2: "#c2c5d9", ac: "#bd93f9", cv: "#21222c", nav: "#21222c", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "solar-dark": { b1: "#002b36", b2: "#073642", f1: "#fdf6e3", f2: "#93a1a1", ac: "#b58900", cv: "#00212b", nav: "#073642", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "mocha": { b1: "#1e1e2e", b2: "#313244", f1: "#cdd6f4", f2: "#bac2de", ac: "#cba6f7", cv: "#181825", nav: "#11111b", hov: 12, ring: 2, rad: 10, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "night-city": { b1: "#1a1b26", b2: "#24283b", f1: "#c0caf5", f2: "#a9b1d6", ac: "#7aa2f7", cv: "#16161e", nav: "#16161e", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "deep-forest": { b1: "#2d353b", b2: "#343f44", f1: "#d3c6aa", f2: "#a7b3aa", ac: "#a7c080", cv: "#232a2e", nav: "#343f44", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "pine-night": { b1: "#191724", b2: "#1f1d2e", f1: "#e0def4", f2: "#908caa", ac: "#ebbcba", cv: "#12101a", nav: "#1f1d2e", hov: 12, ring: 2, rad: 10, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "great-wave": { b1: "#1f1f28", b2: "#2a2a37", f1: "#dcd7ba", f2: "#c8c093", ac: "#7e9cd8", cv: "#16161d", nav: "#16161d", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "atom": { b1: "#282c34", b2: "#21252b", f1: "#dcdfe4", f2: "#abb2bf", ac: "#61afef", cv: "#1e2127", nav: "#21252b", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "mirage": { b1: "#1f2430", b2: "#242936", f1: "#dfdcd3", f2: "#b8b5ad", ac: "#ffcc66", cv: "#1a1f29", nav: "#171b24", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "lime-night": { b1: "#272822", b2: "#3e3d32", f1: "#f8f8f2", f2: "#cfcfc2", ac: "#a6e22e", cv: "#1e1f1c", nav: "#1e1f1c", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "mono", lines: 1, shadow: 0 },
  "zen": { b1: "#3f3f3f", b2: "#4f4f4f", f1: "#f6f3e8", f2: "#cfcbb0", ac: "#f0dfaf", cv: "#383838", nav: "#2b2b2b", hov: 12, ring: 2, rad: 2, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "studio": { b1: "#2b2b2b", b2: "#3c3f41", f1: "#e4e4e4", f2: "#a9b7c6", ac: "#cc7832", cv: "#232323", nav: "#3c3f41", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "oblivion": { b1: "#2e3436", b2: "#3b4143", f1: "#eeeeec", f2: "#d3d7cf", ac: "#729fcf", cv: "#262b2d", nav: "#252a2b", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "cobalt": { b1: "#002240", b2: "#00345a", f1: "#ffffff", f2: "#d0e4ff", ac: "#ffc600", cv: "#001b33", nav: "#001b33", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "filled", font: "system", lines: 1, shadow: 0 },
  "phosphor": { b1: "#0a0f0a", b2: "#111a11", f1: "#7cff7c", f2: "#4fcf4f", ac: "#33ff33", cv: "#152015", nav: "#0a0f0a", hov: 12, ring: 2, rad: 0, h: 34, fs: 14, style: "ghost", font: "mono", lines: 1, shadow: 0 },
  "amber": { b1: "#120c02", b2: "#1c1405", f1: "#ffb000", f2: "#d99a1c", ac: "#ffcc4d", cv: "#21170a", nav: "#120c02", hov: 12, ring: 2, rad: 0, h: 34, fs: 14, style: "ghost", font: "mono", lines: 1, shadow: 0 },
  "neon": { b1: "#262335", b2: "#34294f", f1: "#f8f8ff", f2: "#d6c4f0", ac: "#ff7edb", cv: "#1e1a2b", nav: "#241b2f", hov: 12, ring: 2, rad: 10, h: 34, fs: 14, style: "filled", font: "system", lines: 1, shadow: 0 },
  "deep-sea": { b1: "#0f111a", b2: "#1a1c25", f1: "#d7dae5", f2: "#a6accd", ac: "#84ffff", cv: "#1a1d2b", nav: "#090b10", hov: 12, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 0 },
  "arctic-day": { b1: "#eceff4", b2: "#e5e9f0", f1: "#2e3440", f2: "#434c5e", ac: "#5e81ac", cv: "#d8dee9", nav: "#e5e9f0", hov: 8, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 1 },
  "harvest-light": { b1: "#fbf1c7", b2: "#ebdbb2", f1: "#282828", f2: "#504945", ac: "#af3a03", cv: "#ebdbb2", nav: "#f2e5bc", hov: 8, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 1 },
  "solar-light": { b1: "#fdf6e3", b2: "#eee8d5", f1: "#073642", f2: "#4f646a", ac: "#268bd2", cv: "#eee8d5", nav: "#eee8d5", hov: 8, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 1 },
  "latte": { b1: "#eff1f5", b2: "#e6e9ef", f1: "#4c4f69", f2: "#5c5f77", ac: "#8839ef", cv: "#dce0e8", nav: "#e6e9ef", hov: 8, ring: 2, rad: 10, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 1 },
  "meadow": { b1: "#fdf6e3", b2: "#f4f0d9", f1: "#3f4a50", f2: "#5c6a72", ac: "#2f86b5", cv: "#efebd4", nav: "#f4f0d9", hov: 8, ring: 2, rad: 6, h: 34, fs: 14, style: "outline", font: "system", lines: 1, shadow: 1 },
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

export const DEFTREE = { d: "col", c: [{ bar: [...TOPMENU] }, { d: "row", c: [{ p: "side" }, { d: "col", c: [{ p: "crumbs" }, { bar: [...ALLBTN] }, { d: "row", c: [{ p: "thumbs" }, { p: "pages" }, { p: "props" }] }] }] }] };
export const DEF_LAYOUT = {
  tree: DEFTREE,
  size: { ...WIDTHS },
  groups: { fit: "zoom", layout: "count", rotate: "button", thumbs: "button", props: "button" },
  lib: { view: "list", bar: "top", card: 130, sel: "bar" },
  align: { props: "right", export: "right", account: "right" },
  menus: { account: { items: [...ACCOUNT_OWN] } },
  theme: { ...PRESET.app },
};

// where a floating block sits over the pages: nine places; bottom centre by default
export const PLACES = ["top-left", "top-center", "top-right", "middle-left", "middle-center", "middle-right", "bottom-left", "bottom-center", "bottom-right"];
export const placeOf = (n) => (PLACES.includes(n.at) ? n.at : "bottom-center");

// a dropdown made in the lab: dd1 to dd20
export const isDropdown = (id) => typeof id === "string" && /^dd([1-9]|1[0-9]|20)$/.test(id);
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
// every toolbar; every block made in the lab (a named row or column)
export const allBars = (n) => allOf(n, (k) => !!k.bar);
export const allNamed = (n) => allOf(n, (k) => !!(k.name && k.c));

// no empty boxes, no box of one, no row inside a row (or column in a column); sizes go when
// a box's children change
export function tidy(n) {
  if (!n.c) return n;
  const c = [];
  let same = true;
  for (let k of n.c) {
    k = tidy(k);
    // a block made in the lab (named) stays as it is: empty, of one block, beside its parent
    if ((k.c && !k.c.length && !k.name) || (k.bar && !k.bar.length)) { same = false; continue; }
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

// the tree, and the menu items it had to add (none placed, or a tree that fell back to the
// default): cleanLayout puts an added account menu on the right, as the top menu had it
function cleanTreeAdding(t, menus) {
  const seenP = new Set(), seenB = new Set(), fromNav = new Set();
  const src = obj(menus), dds = new Set(Object.keys(src).filter(isDropdown));
  const walk = (n, depth) => {
    n = obj(n);
    if (n.p === "nav") { // before LAB step 3: the top menu as one part
      const ids = TOPMENU.filter((i) => !seenB.has(i));
      ids.forEach((i) => fromNav.add(i));
      return walk({ bar: ids }, depth);
    }
    if (typeof n.p === "string") {
      if (!Object.hasOwn(NAMES, n.p) || seenP.has(n.p)) return null;
      seenP.add(n.p);
      const o = { p: n.p };
      if (OVER[n.p] && typeof n.o === "string" && Object.hasOwn(OVER[n.p], n.o)) o.o = n.o;
      if (o.o === "float" && PLACES.includes(n.at) && n.at !== "bottom-center") o.at = n.at;
      if (n.p !== "pages" && typeof n.hide === "boolean") o.hide = n.hide; // hide while reading (#251)
      if (HUG.has(n.p) && intIn(n.across, 2, THUMB.most)) o.across = n.across; // thumbnails across (LAB step 5k); one: not kept
      return o;
    }
    if (Array.isArray(n.bar)) {
      const ids = n.bar.filter((i) => {
        if (typeof i !== "string" || !(ALLIDS.includes(i) || dds.has(i)) || seenB.has(i)) return false;
        seenB.add(i);
        return true;
      });
      // a named toolbar (second version of LAB step 3): a named block holding it
      const name = cleanName(n.name);
      const o = { bar: ids };
      if (n.o === "float") o.o = "float";
      if (n.o === "float" && PLACES.includes(n.at) && n.at !== "bottom-center") o.at = n.at;
      if (typeof n.hide === "boolean") o.hide = n.hide; // hide while reading (#251)
      if (name) return { d: "col", name, c: ids.length ? [o] : [] };
      if (!ids.length) return null;
      return o;
    }
    if ((n.d === "row" || n.d === "col") && Array.isArray(n.c) && depth < 8) {
      const c = n.c.slice(0, 16).map((k) => walk(k, depth + 1)).filter(Boolean);
      const name = cleanName(n.name); // a block made in the lab: kept when empty
      if (!c.length && !name) return null;
      const o = { d: n.d, c };
      if (name) o.name = name;
      if (Array.isArray(n.sz) && n.sz.length === c.length && c.length === n.c.length && n.sz.every((v) => intIn(v, 0, 100000))) o.sz = [...n.sz];
      return o;
    }
    return null;
  };
  let r = walk(t, 0);
  if (!r || !seenP.has("pages")) return { tree: clone(DEFTREE), added: [...MENU], menus: clone(DEF_LAYOUT.menus) };
  if (!r.d) r = { d: "col", c: [r] };
  // the dropdowns in the tree, and what they hold: items not placed elsewhere
  const out = {};
  for (const id of ["account", ...dds]) {
    if (id !== "account" && !seenB.has(id)) continue; // the account menu is never lost
    const m = obj(src[id]), items = [];
    for (const i of Array.isArray(m.items) ? m.items : []) {
      if (typeof i !== "string" || !ALLIDS.includes(i) || i === "account" || i === "brand" || seenB.has(i)) continue;
      seenB.add(i);
      items.push(i);
    }
    const name = cleanName(m.name);
    if (id === "account") out.account = { items };
    else out[id] = { name: name || "Menu", items };
  }
  // an account entry left out goes back into the account menu, in its place by default
  for (const i of ACCOUNT_OWN) if (!seenB.has(i)) { seenB.add(i); out.account.items.push(i); }
  // a dropdown id in a toolbar without its entry: no dropdown
  const gone = (n) => { if (n.bar) n.bar = n.bar.filter((i) => !isDropdown(i) || out[i]); (n.c || []).forEach(gone); };
  gone(r);
  const missing = MENU.filter((i) => !seenB.has(i));
  return { tree: tidy(keepMenu(r, missing)), added: [...missing, ...fromNav], menus: out };
}

// every menu item is somewhere: one missing goes back into the toolbar holding the name,
// or into a new toolbar at the top
function keepMenu(r, missing) {
  if (!missing.length) return r;
  const bars = allBars(r);
  const home = bars.find((b) => b.bar.includes("brand")) || bars.find((b) => b.bar.some((i) => MENU.includes(i)));
  if (home) home.bar.push(...missing);
  else r = r.d === "col" ? { ...r, c: [{ bar: missing }, ...r.c] } : { d: "col", c: [{ bar: missing }, r] };
  return r;
}


// a layout from outside (storage, a preset file): only known keys with allowed values are
// taken; anything else keeps its default
export function cleanLayout(src, narrow = false) {
  const o = clone(DEF_LAYOUT);
  if (!src || typeof src !== "object") return o;
  let added = [...MENU]; // no tree: the default one, every menu item added
  if (src.tree) ({ tree: o.tree, added, menus: o.menus } = cleanTreeAdding(src.tree, src.menus));
  for (const [r, v] of Object.entries(obj(src.size))) if (Object.hasOwn(SIZES, r) && intIn(v, ...SIZES[r])) o.size[r] = v;
  for (const [g, v] of Object.entries(obj(src.groups))) if (Object.hasOwn(GROUPS, g) && Object.hasOwn(WHERE, v)) o.groups[g] = v;
  const l = obj(src.lib);
  if (["list", "grid"].includes(l.view)) o.lib.view = l.view;
  if (["top", "bottom", "float"].includes(l.bar)) o.lib.bar = l.bar;
  if (["bar", "none"].includes(l.sel)) o.lib.sel = l.sel;
  if (intIn(l.card, 90, 220)) o.lib.card = l.card;
  if (src.align) {
    o.align = {};
    for (const [i, v] of Object.entries(obj(src.align))) if ((ALLIDS.includes(i) || Object.hasOwn(o.menus, i)) && (v === "center" || v === "right")) o.align[i] = v;
    if (added.includes("account") && !Object.hasOwn(o.align, "account")) o.align.account = "right";
  }
  for (const [k, v] of Object.entries(obj(src.theme))) {
    if (["b1", "b2", "f1", "f2", "ac", "cv", "nav"].includes(k)) { if (typeof v === "string" && HEX.test(v)) o.theme[k] = v.toLowerCase(); }
    else if (THEME_NUM[k]) { if (intIn(v, ...THEME_NUM[k])) o.theme[k] = v; }
    else if (THEME_SET[k]) { if (THEME_SET[k].includes(v)) o.theme[k] = v; }
  }
  oneNumber(o, narrow);
  sortBars(o.tree, o.align);
  return o;
}
// One number for each block with a size and each stack on the way to the pages (LAB step
// 5l A), also in a layout saved before:
// - such a layout kept shares in a row or column on the way to the pages (the sizes the
//   lab measured, in px): a block or a stack whose share is above 0 takes it as its
//   number, within its limits; the shares of that row or column are then dropped;
// - a stack was drawn as wide as its widest part: the folder tree and Properties of one
//   stack take the larger of their two sizes (numberOf), so the stack is drawn as before.
// Read again, the result is the same. `narrow`: the layout of a phone screen, where the
// folder tree and Properties are over the pages and keep their own sizes.
function oneNumber(o, narrow) {
  const ctx = { size: o.size, over: (n) => !!overOn(n, narrow), shown: () => true, narrow, tree: o.tree };
  const walk = (n) => {
    if (!n.c) return;
    if (axisOf(n, ctx)) {
      const sz = Array.isArray(n.sz) && n.sz.length === n.c.length ? n.sz : null;
      n.c.forEach((k, i) => {
        const as = kindOn(axisOf(n, ctx).row, k, ctx); // not the block that holds the pages
        if ((as === "block" || as === "stack") && limitsOf(k, ctx)) Object.assign(o.size, numbersFor(k, sz && sz[i] > 0 ? sz[i] : numberOf(k, ctx), ctx));
      });
      delete n.sz;
    }
    n.c.forEach(walk);
  };
  walk(o.tree);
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
// on a phone screen (LAB step 5e, shared by the lab and the app): the folder tree is a drawer
// and Properties a cover over the pages, whatever the layout says; else the block's own
export const overOn = (n, narrow) => (narrow && n.p === "side" ? "drawer" : narrow && n.p === "props" ? "cover" : n.o || null);
// hide while reading (#251, reading.js; shared by the lab and the app): a part (never the
// pages) or a toolbar folds away while the reader scrolls the pages down. The block's own
// choice (`hide`); with none, on a phone screen the docked toolbars (the top menu is one)
// and the Path hide, as the app did before the choice existed (#180)
// A row or column (a named block too) hides when every block in it does: else it would
// keep its room, empty. A part opened on demand over the pages (drawer, card, cover) is not
// part of the reading view and does not take the choice.
export const hidesOn = (n, narrow) => {
  if (n.c) return n.c.length > 0 && n.c.every((k) => hidesOn(k, narrow));
  if (!(n.p || n.bar) || n.p === "pages") return false;
  const over = overOn(n, narrow);
  if (over && over !== "float") return false;
  return typeof n.hide === "boolean" ? n.hide : !!narrow && (!!n.bar || n.p === "crumbs") && !over;
};
// the choice as kept in the tree: none when it equals what the screen does by itself, so a
// screen that takes its layout from another keeps its own default
export const setHide = (n, on, narrow) => {
  delete n.hide;
  if (hidesOn(n, narrow) !== on) n.hide = on;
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
// One size rule for every block (LAB step 5l A), shared by the lab and the app.
// Follow the layout from the whole window down to the pages. A row or column on that way
// holds the pages; each of its other blocks is one of:
// - toolbars, the Path, the top menu: as high as their controls (no size here);
// - "block": a block with a size, alone: the folder tree, Properties or Thumbnails;
// - "stack": a row or column of its own that holds at least one block with a size;
// - "pass": a row or column that holds Thumbnails but neither the folder tree nor
//   Properties, and lies the same way as the row or column it is in (a block made in the
//   lab with a toolbar above Thumbnails, above the pages). It is as large as what it
//   holds: Thumbnails keep their own size in it, the toolbar its own height. It is still
//   the stack of the design: the stepping line stands on its side that faces the pages,
//   and it never takes more than half of the row or column that holds the pages.
// A block and a stack have one number: a width beside the pages, a height above or under
// them. Never a share. `ctx.tree`: the layout's tree (without it, the box itself).
export function pathTo(n, k, acc = []) {
  if (n === k) return [...acc, n];
  for (const c of n.c || []) { const f = pathTo(c, k, [...acc, n]); if (f) return f; }
  return null;
}
const shownIn = (ctx, p) => (ctx.shown ? ctx.shown(p) : true);
// the blocks with a size drawn now in block `k`, none over the pages
export const sizedIn = (k, ctx) => (ctx.over(k) ? [] : k.p ? (Object.hasOwn(SIZES, k.p) && shownIn(ctx, k.p) ? [k] : []) : (k.c || []).flatMap((c) => sizedIn(c, ctx)));
// the folder tree and Properties placed in block `k` (their size is a number of px), drawn
// now or not, none over the pages: a block's number is kept in each of them, so closing one
// loses nothing and the lab and the app, which does not draw Properties yet, read the same
const plainIn = (k, ctx) => (ctx.over(k) ? [] : k.p ? (Object.hasOwn(SIZES, k.p) && !HUG.has(k.p) ? [k] : []) : (k.c || []).flatMap((c) => plainIn(c, ctx)));
function kindOn(row, k, ctx) {
  if (ctx.over(k) || hasPart(k, "pages")) return null;
  const s = sizedIn(k, ctx);
  if (!s.length) return null;
  if (k.p) return "block";
  if (s.some((x) => !HUG.has(x.p))) return "stack";
  return (dirOf(k, ctx) === "row") === row ? "pass" : "stack";
}
// the row or column `n` is on the way to the pages (it holds them, or is a "pass" of one
// that is): which way its blocks' sizes run (`row`: widths) and whether the pages lie after
// its block `i` (`after`); else none: `n` is inside a stack, or holds no block with a size
export function axisOf(n, ctx) {
  const path = (ctx.tree && pathTo(ctx.tree, n)) || [n];
  let cur = null;
  for (let j = 0; j < path.length; j++) {
    const x = path[j];
    if (!x.c) return null;
    if (hasPart(x, "pages")) {
      const pj = x.c.findIndex((c) => hasPart(c, "pages"));
      cur = { row: dirOf(x, ctx) === "row", after: (i) => pj > i };
    } else if (cur && kindOn(cur.row, x, ctx) === "pass") {
      const aft = cur.after(path[j - 1].c.indexOf(x));
      cur = { row: cur.row, after: () => aft, pass: true };
    } else return null;
  }
  return cur;
}
// what block `k` of the row or column `n` is: "block", "stack", "pass", or none
export function standsAs(n, k, ctx) {
  const a = axisOf(n, ctx);
  return a ? kindOn(a.row, k, ctx) : null;
}
// the limits of a block's or a stack's number: those its folder tree and Properties all
// allow; none when it holds neither
export function limitsOf(k, ctx) {
  const ps = plainIn(k, ctx);
  if (!ps.length) return null;
  const lo = Math.max(...ps.map((x) => SIZES[x.p][0]));
  return [lo, Math.max(lo, Math.min(...ps.map((x) => SIZES[x.p][1])))];
}
// that number: kept as the size of the folder tree and of Properties (the same in both
// when a stack holds both; should they differ, the larger: a stack was as wide as its
// widest part before), within the limits
export function numberOf(k, ctx) {
  const lim = limitsOf(k, ctx);
  if (!lim) return 0;
  const vs = plainIn(k, ctx).map((x) => ctx.size[x.p]).filter(Number.isFinite);
  return Math.max(lim[0], Math.min(lim[1], vs.length ? Math.max(...vs) : lim[0]));
}
// the sizes to keep when that number is set to `v`: one entry for each of its parts
export function numbersFor(k, v, ctx) {
  const lim = limitsOf(k, ctx);
  if (!lim) return {};
  const n = Math.round(Math.max(lim[0], Math.min(lim[1], v)));
  return Object.fromEntries(plainIn(k, ctx).map((x) => [x.p, n]));
}
// the hug part that takes the whole size of the stack `k` (`row`: that size is a width):
// every box from the stack down to it lies the other way; else none. `placed`: also when
// it is not drawn now
function hugSpan(k, row, ctx, placed = false) {
  if (ctx.over(k)) return null;
  if (k.p) return HUG.has(k.p) && (placed || shownIn(ctx, k.p)) ? k : null;
  if (!k.c || (dirOf(k, ctx) === "row") === row) return null;
  for (const c of k.c) { const h = hugSpan(c, row, ctx, placed); if (h) return h; }
  return null;
}
// the size of block `k` of the row or column `n` on the way to the pages, or none (not
// such a block). `kind`:
// - "plain": the folder tree or Properties, or a stack of them: its number;
// - "hug": Thumbnails alone, or a stack that holds them with neither the folder tree nor
//   Properties: as large as its whole thumbnails (`across` of them, kept on the block);
//   A "pass" is of this kind too, with no size of its own (`size` 0, `pass`): its content's;
// - "snap": a stack that holds Thumbnails with the folder tree or Properties: as large as
//   the whole thumbnails that fit in its number; never under the lower limit, where the
//   thumbnails stretch to fill it instead (`thumb`: the size one is drawn at). Also while
//   Thumbnails are closed: opening them moves nothing (#233).
// `along`: the size is a height (the items of a hug part run along a row)
export function sizeIn(n, k, ctx) {
  const a = axisOf(n, ctx), as = a ? kindOn(a.row, k, ctx) : null;
  if (!as) return null;
  const along = !a.row, bar = ctx.bar || 0;
  // the folder tree or Properties drawn now in it: else it is as large as its thumbnails
  const lim = sizedIn(k, ctx).some((x) => !HUG.has(x.p)) ? limitsOf(k, ctx) : null;
  const hug = as === "pass" ? sizedIn(k, ctx).find((x) => HUG.has(x.p)) : k.p ? (HUG.has(k.p) ? k : null) : hugSpan(k, a.row, ctx, !!lim);
  if (!lim) {
    if (!hug) return null;
    const across = ctx.narrow ? 1 : acrossOf(hug);
    if (as === "pass") return { kind: "hug", pass: true, size: 0, across, thumb: ctx.size.thumbs, hug, along };
    return { kind: "hug", size: hugSize(ctx.size, across, along, bar), across, thumb: ctx.size.thumbs, hug, along };
  }
  const number = numberOf(k, ctx);
  if (!hug) return { kind: "plain", size: number, number, lim, along };
  const c = thumbCell(ctx.size.thumbs, along), cell = along ? c.height : c.width, pad = 2 * THUMB.edge + bar;
  let across = Math.max(1, Math.floor((number - pad) / cell)), size = across * cell + pad, thumb = ctx.size.thumbs;
  if (size < lim[0]) {
    size = lim[0];
    across = Math.max(1, Math.floor((size - pad) / cell));
    thumb = Math.floor((size - pad) / across) - 2 * THUMB.room - (along ? THUMB.num : 0);
  }
  return { kind: "snap", size, number, lim, across, thumb, hug, along };
}
// a hug part sets its own size in its box `n`: it stands alone on the way to the pages
// (inside a stack it fills the room the stack gives it)
export const hugs = (n, k, ctx) => !!k.p && HUG.has(k.p) && !ctx.over(k) && !!axisOf(n, ctx);
// how many across are in effect for the hug part `k` in its box `n`: the number kept on
// the block only where a stepping line can change it, that is where the part sets its own
// size and the screen is not a phone's (no line there). Everywhere else one: on a phone,
// in a column the part fills, over the pages. So a number set in one place never changes
// another place, where nothing could set it back
export const acrossIn = (n, k, ctx) => (n && !ctx.narrow && hugs(n, k, ctx) ? acrossOf(k) : 1);
// how a hug part `k` is drawn where the layout `tree` puts it: which way its items run
// (`along`: along a row), how many across, and the size one item is drawn at (`size`).
// Over the pages (`over`: how, or none): along a row when it floats, else down, one across.
// In the layout: along a row when it, or its stack, is above or under the pages, down a
// column when beside them; nothing else decides it. One answer for the lab and the app
export function hugAt(tree, k, over, ctx) {
  const size = ctx.size ? ctx.size.thumbs : undefined;
  if (over) return { along: over === "float", across: 1, size };
  const c = { ...ctx, tree }, path = pathTo(tree, k);
  if (!path || path.length < 2) return { along: false, across: 1, size };
  const a = axisOf(path[path.length - 2], c);
  if (a) return { along: !a.row, across: c.narrow ? 1 : acrossOf(k), size };
  for (let j = 1; j < path.length - 1; j++) {
    const up = axisOf(path[j - 1], c);
    if (!up || axisOf(path[j], c)) continue;
    const s = c.size ? sizeIn(path[j - 1], path[j], c) : null, mine = !!s && s.hug === k;
    return { along: !up.row, across: mine ? s.across : 1, size: mine ? s.thumb : size };
  }
  return { along: false, across: 1, size };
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
// row of strips beside another. None on a phone screen (blocks are stacked, shares are not
// used) and none in a row or column on the way to the pages: there a block has a number
export const resizes = (n, k, ctx) => !ctx.narrow && !ctx.over(k) && !axisOf(n, ctx) && (sizable(k, ctx.over) || stripRow(n, ctx));
// how block `k` (index `i`) sits in its row or column `n`:
// - on the way to the pages, a block with a size and a stack: `width` or `height`, its own
//   size (sizeIn; never more than half of its box: the drawing's limit, `hug`);
// - `share`, the weight a resize line gave it (inside a stack, in a row of strips);
// - `width`, its own width beside others (a part's size, or a box's widest part);
// - `grow`, it takes the room left (the pages; in a box without the pages, boxes and parts
//   with a size);
// - none: its content's size.
// a box's stored shares, only when they match its blocks (else none)
const sharesOf = (n) => (Array.isArray(n.sz) && n.sz.length === n.c.length ? n.sz : null);
export function cellOf(n, k, i, ctx) {
  const row = dirOf(n, ctx) === "row", strip = stripRow(n, ctx), sz = sharesOf(n);
  const own = sizeIn(n, k, ctx);
  const share = !own && sz && !ctx.narrow && resizes(n, k, ctx) ? Math.max(1, sz[i] || 0) : 0;
  const width = own ? (row ? own.size : 0) : share || !row || strip ? 0
    : k.c ? (hasPart(k, "pages") ? 0 : widest(k, ctx))
    : k.p && shownIn(ctx, k.p) ? partWidth(ctx.size, k.p, 1, ctx.bar) : 0;
  const height = own && !row ? own.size : 0;
  const grow = !own && (!!share || hasPart(k, "pages")
    || (strip ? FIXED.has(k.p) : !ctx.narrow && !hasPart(n, "pages") && (!!k.c || Object.hasOwn(SIZES, k.p || ""))));
  // how the block is drawn, in this order for the lab and the app: its share; else it grows
  // (a part with a width keeps that width inside, as the lab draws it); else its width;
  // else its height; else its content's size
  const mode = share ? "share" : grow ? "grow" : width ? "width" : height ? "height" : "content";
  return { share, width, height, grow, strip, mode, hug: !!own };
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

// The lines between the drawn blocks of a row or column (`drawn`: their indexes, in order),
// one answer for each gap between two neighbours, for the lab and the app:
// - on the way to the pages, on the side of a block or stack that faces the pages: a size
//   line ({ size }: the block whose number it moves), or a stepping line ({ step }: the
//   block as large as its whole thumbnails, which it steps). None on a phone screen;
// - inside a stack and in a row of strips: a share line ({ a, b }: the two blocks whose
//   shares it changes);
// - or null.
export function linesOf(n, drawn, ctx) {
  const a = axisOf(n, ctx);
  if (a) return drawn.slice(1).map((next, g) => {
    // none on a phone screen; none inside a "pass": its line stands beside it, in the row
    // or column above
    if (ctx.narrow || a.pass) return null;
    for (const [i, other] of [[drawn[g], next], [next, drawn[g]]]) {
      const s = sizeIn(n, n.c[i], ctx);
      if (s && a.after(i) === other > i) return s.kind === "hug" ? { step: i } : { size: i };
    }
    return null;
  });
  const res = (i) => resizes(n, n.c[i], ctx);
  return drawn.slice(1).map((next, g) => (res(drawn[g]) && res(next) ? { a: drawn[g], b: next } : null));
}
// a size line moved by `delta` px away from its block `k` (towards the pages): the sizes
// to keep (numbersFor), within the block's limits
export const moveNumber = (k, delta, ctx) => numbersFor(k, numberOf(k, ctx) + delta, ctx);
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

// the app's top menu from a layout (LAB step 3): the menu items in their groups, left, centre
// and right, in the order of the toolbar holding the name. A menu item put in another toolbar
// shows here too, at the end of its group, until the app draws that toolbar (LAB step 5).
export function menuGroups(layout) {
  const bars = allBars(layout.tree);
  const home = bars.find((b) => b.bar.includes("brand")) || { bar: [] };
  const menu = (i) => MENU.includes(i) || Object.hasOwn(layout.menus || {}, i);
  const ids = [...home.bar.filter(menu), ...bars.filter((b) => b !== home).flatMap((b) => b.bar.filter(menu))];
  return barGroups(layout, ids);
}

// One layout per kind of screen, one theme (LAB step 5e, #227). The saved settings:
// { theme, views: { desktop, tablet?, phone? } }, each view a layout without its theme. A
// view never made shows the desktop layout; it gets its own once edited in that view.
export const VIEWS = ["desktop", "tablet", "phone"];
// the kind of screen for a width, the same rule in the lab and the app
export const viewOf = (width) => (width < 768 ? "phone" : width < 1200 ? "tablet" : "desktop");
// a layout without its theme (what a view holds)
const layoutOnly = (l) => ({ tree: l.tree, size: l.size, groups: l.groups, lib: l.lib, align: l.align, menus: l.menus });
// settings read from outside: the theme once, each view's layout checked (cleanLayout)
export function cleanSettings(src) {
  const s = obj(src), v = obj(s.views);
  const out = { theme: cleanLayout({ theme: s.theme }).theme, views: { desktop: layoutOnly(cleanLayout(v.desktop)) } };
  // a tablet or phone view without a tree of its own is not made: it shows the desktop one
  for (const k of ["tablet", "phone"]) if (obj(v[k]).tree) out.views[k] = layoutOnly(cleanLayout(v[k], k === "phone"));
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
