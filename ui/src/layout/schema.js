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

import { NAMES, PARTS, SIZES, ALLBTN, OVER, WIDTHS, MENU, ALLIDS, TOPMENU, ACCOUNT_OWN } from "./blocks.js";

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
export const PRESET_FORMAT = "rmfakecloud-ui-lab/3";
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
export function cleanLayout(src) {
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
  sortBars(o.tree, o.align);
  return o;
}

// the app's top menu from a layout (LAB step 3): the menu items in their groups, left, centre
// and right, in the order of the toolbar holding the name. A menu item put in another toolbar
// shows here too, at the end of its group, until the app draws that toolbar (LAB step 5).
export function menuGroups(layout) {
  const bars = allBars(layout.tree);
  const home = bars.find((b) => b.bar.includes("brand")) || { bar: [] };
  const menu = (i) => MENU.includes(i) || Object.hasOwn(layout.menus || {}, i);
  const ids = [...home.bar.filter(menu), ...bars.filter((b) => b !== home).flatMap((b) => b.bar.filter(menu))];
  const g = { left: [], center: [], right: [] };
  for (const i of ids) g[layout.align[i] || "left"].push(i);
  return g;
}

// a layout as a preset (the file the lab saves, and what the lab hands to the app)
export const presetOf = (layout) => ({ format: PRESET_FORMAT, tree: layout.tree, size: layout.size, groups: layout.groups, lib: layout.lib, align: layout.align, menus: layout.menus, theme: layout.theme });

// a preset read from outside: { layout, v1 } when it is one, null when it is not
export function fromPreset(p) {
  if (!p || typeof p !== "object" || !p.theme) return null;
  if (p.format === PRESET_FORMAT || p.format === PRESET_V2) return { layout: cleanLayout(p), v1: false };
  if (p.format === PRESET_V1) {
    // a step 1 preset: its theme, menus, sizes, library and toolbar groups; the default layout
    const zone = p.zone && typeof p.zone === "object" && !Array.isArray(p.zone) ? p.zone : undefined;
    return { layout: cleanLayout({ size: p.size, groups: p.groups, lib: p.lib, theme: p.theme, align: zone }), v1: true };
  }
  return null;
}
