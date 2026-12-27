// The functions of the interface (#256): what a button or a menu entry can call, each kept
// once. An item made in the lab holds a list of them (layout.menus, schema.js); several items
// may call the same one. Pure data and rules, read by the lab and, from step 2, by the app.
//
// - group: where the lab lists it
// - on: the page it works on, "viewer" or "library"; none: everywhere
// - needs: what must be selected in the library, "one", "some", or "documents" (no folder; a
//   download works on the document open in the viewer too, so it has `needs` and no `on`)
// - trash: true: only in the Trash; false: not there
// - part: the part of the layout it shows or hides
// - set: a set of choices, one of them ticked: it stands for all of them under one heading
// - admin: for admin accounts only

import { ITEMS } from "./blocks.js";

// the viewer's choices and their names, for the app, the lab and the list below
export const FIT_NAMES = { page: "Whole page", width: "Width", height: "Height", actual: "Tablet size (100 %)" };
export const LAYOUT_NAMES = { single: "One page", continuous: "Continuous", spread: "Two pages" };
// the margin left on each side by "Width", in % of the page area's width (#181)
export const MARGINS = [0, 5, 7, 10, 15];
export const marginName = (m) => (m ? `${m} % a side` : "None");
const choices = (set, name, o) => [
  { id: set, name: `${name}: all choices`, group: "Viewer", on: "viewer", set: Object.keys(o).map((k) => `${set}-${k}`), heading: name },
  ...Object.entries(o).map(([k, v]) => ({ id: `${set}-${k}`, name: `${name}: ${v}`, choice: v, group: "Viewer", on: "viewer" })),
];

// a page of the app, named as its original entry (blocks.js)
const page = (id, more) => ({ id, name: ITEMS[id], group: "Pages", ...more });

export const FUNCTIONS = [
  page("documents"),
  page("integrations"),
  page("connect"),
  page("screenshare"),
  page("admin", { admin: true }),
  page("profile"),
  page("lab"),
  { id: "use-lab", name: "Layout: From the lab", group: "Account" },
  { id: "use-default", name: "Layout: Default", group: "Account" },
  { id: "logout", name: "Log out", group: "Account" },
  { id: "tree", name: "Folder tree", group: "Viewer and library", part: "side" },
  { id: "back", name: "Back to the folder", group: "Viewer", on: "viewer" },
  { id: "prev", name: "Previous page", group: "Viewer", on: "viewer" },
  { id: "next", name: "Next page", group: "Viewer", on: "viewer" },
  { id: "zoomout", name: "Zoom out", group: "Viewer", on: "viewer" },
  { id: "zoomin", name: "Zoom in", group: "Viewer", on: "viewer" },
  { id: "refit", name: "Zoom: back to the fit", group: "Viewer", on: "viewer" },
  ...choices("fit", "Fit", FIT_NAMES),
  ...choices("margin", "Margin at Width", Object.fromEntries(MARGINS.map((m) => [m, marginName(m)]))),
  ...choices("layout", "Layout", LAYOUT_NAMES),
  { id: "rotate", name: "Rotate", group: "Viewer", on: "viewer" },
  { id: "thumbs", name: "Thumbnails", group: "Viewer", on: "viewer", part: "thumbs" },
  { id: "props", name: "Properties", group: "Viewer", on: "viewer", part: "props" },
  { id: "upload", name: "Upload", group: "Library", on: "library" },
  { id: "newfolder", name: "New folder", group: "Library", on: "library" },
  { id: "selectall", name: "Select all", group: "Library", on: "library" },
  { id: "clear", name: "Clear the selection", group: "Library", on: "library", needs: "some" },
  { id: "rename", name: "Rename the document", group: "Library", on: "library", needs: "one", trash: false },
  { id: "move", name: "Move to…", group: "Library", on: "library", needs: "some", trash: false },
  { id: "trash", name: "Move to Trash", group: "Library", on: "library", needs: "some", trash: false },
  { id: "restore", name: "Restore from Trash", group: "Library", on: "library", needs: "some", trash: true },
  { id: "delete", name: "Delete permanently", group: "Library", on: "library", needs: "some", trash: true },
  { id: "emptytrash", name: "Empty Trash", group: "Library", on: "library", trash: true },
  { id: "list", name: "Show as list", group: "Library", on: "library" },
  { id: "grid", name: "Show as grid", group: "Library", on: "library" },
  { id: "pdf", name: "Download PDF", group: "Viewer and library", needs: "documents" },
  { id: "rmdoc", name: "Download .rmdoc", group: "Viewer and library", needs: "documents" },
];
const BY_ID = new Map(FUNCTIONS.map((f) => [f.id, f]));

// In an item's list a call to a function is written "fn:<id>", so it is never taken for the
// original entry of the same name (an entry is in one place, a call may be in many)
export const callOf = (id) => `fn:${id}`;
// the function an item's list entry calls (undefined: not a call, or not a function we have)
export const fnOf = (entry) => (typeof entry === "string" && entry.startsWith("fn:") ? BY_ID.get(entry.slice(3)) : undefined);

// can it work now? `where`: { page: "viewer" | "library", selected: how many are selected,
// folders: is a folder among them, inTrash, parts: the parts that can be shown (all when absent) }
export function canRun(f, { page: at, selected = 0, folders = false, inTrash = false, parts }) {
  if (f.on && f.on !== at) return false;
  if (f.part && parts && !parts.includes(f.part)) return false;
  if (at === "viewer") return true;
  if (f.trash !== undefined && f.trash !== inTrash) return false;
  if (f.needs === "one") return selected === 1;
  if (f.needs === "some") return selected > 0;
  return f.needs !== "documents" || (selected > 0 && !folders);
}

// what pressing an item does: the one function it runs, or null when it opens its list
export function runsAlone(items) {
  const f = items.length === 1 ? fnOf(items[0]) : undefined;
  return f && !f.set ? f : null;
}

// how an item made in the lab looks, and the icons it can have (the name of each: the lab
// and the app draw them with their own icon sets)
export const LOOKS = { text: "Text", icon: "Icon", both: "Icon and text" };
export const ICONS = { grid: "Grid", list: "List", eye: "Eye", info: "Info", cog: "Gear", plus: "Plus", minus: "Minus", prev: "Left", next: "Right", up: "Up", dl: "Down", back: "Back", rotate: "Rotate", fit: "Fit", lay: "Two pages", thumbs: "Thumbnails", side: "Side panel", folder: "Folder", file: "File", docs: "Document", move: "Move", edit: "Pen", trash: "Bin", plug: "Plug", link: "Link", screen: "Screen" };
