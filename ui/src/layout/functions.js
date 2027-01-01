// The functions of the interface (#256): what a button or a menu entry can call, each kept
// once. An item made in the lab holds a list of them (layout.menus, schema.js); several items
// may call the same one. Pure data and rules, read by the lab and by the app.
//
// A function says what it needs to work, never where its button is or which screen it belongs to
// (maintainer, 2026-12-27): Download takes a document, from any button, on any screen.
//
// - group: what it acts on; the lab lists it there
// - needs: "page": a page of a document on the screen; "open": a document open, its pages shown or
//   not; "one", "some": that many documents, the
//   open one or those selected; "files": the same, with no folder among them; "list": the list
//   of documents on the screen; "tree": the folder tree in the layout; "selection": something selected in it; none: nothing
// - trash: true: only for what is in the Trash; false: not for that
// - part: the part of the layout it shows or hides
// - set: a set of choices, one of them ticked: it stands for all of them under one heading
// - admin: for admin accounts only
// - value: it shows a value and runs nothing (#305): on the face of a button whose look is "value",
//   else as a line of its list; shown as "–" while what it needs is not there

import { ITEMS } from "./blocks.js";

// the viewer's choices and their names, for the app, the lab and the list below
export const FIT_NAMES = { page: "Whole page", width: "Width", height: "Height", actual: "Tablet size (100 %)" };
export const LAYOUT_NAMES = { single: "One page", continuous: "Continuous", spread: "Two pages" };
// the margin left on each side by "Width", in % of the page area's width (#181)
export const MARGINS = [0, 5, 7, 10, 15];
// the columns a folder's items are sorted by (sort.js), named as the list's headings
export const SORT_NAMES = { name: "Name", metadata: "Size", lastModified: "Last Modified" };
export const marginName = (m) => (m ? `${m} % a side` : "None");
const choices = (set, name, o, group = "Reading", needs = "page") => [
  { id: set, name: `${name}: all choices`, group, needs, set: Object.keys(o).map((k) => `${set}-${k}`), heading: name },
  ...Object.entries(o).map(([k, v]) => ({ id: `${set}-${k}`, name: `${name}: ${v}`, choice: v, group, needs })),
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
  { id: "myfiles", name: "My Files", group: "Documents" },
  { id: "gotrash", name: "Trash", group: "Documents" },
  { id: "search", name: "Search folders", group: "Documents", needs: "tree" },
  { id: "tree", name: "Folder tree", group: "Documents", part: "side" },
  { id: "back", name: "Back to the folder", group: "Documents", needs: "open" },
  { id: "prev", name: "Previous page", group: "Reading", needs: "page" },
  { id: "next", name: "Next page", group: "Reading", needs: "page" },
  { id: "zoomout", name: "Zoom out", group: "Reading", needs: "page" },
  { id: "zoomin", name: "Zoom in", group: "Reading", needs: "page" },
  { id: "refit", name: "Zoom: back to the fit", group: "Reading", needs: "page" },
  ...choices("fit", "Fit", FIT_NAMES),
  ...choices("margin", "Margin at Width", Object.fromEntries(MARGINS.map((m) => [m, marginName(m)]))),
  ...choices("layout", "Layout", LAYOUT_NAMES),
  { id: "rotate", name: "Rotate", group: "Reading", needs: "page" },
  { id: "thumbs", name: "Thumbnails", group: "Reading", needs: "page", part: "thumbs" },
  { id: "props", name: "Properties", group: "Reading", needs: "page", part: "props" },
  { id: "upload", name: "Upload", group: "Documents", trash: false },
  { id: "newfolder", name: "New folder", group: "Documents", trash: false },
  { id: "selectall", name: "Select all", group: "Documents", needs: "list" },
  { id: "clear", name: "Clear the selection", group: "Documents", needs: "selection" },
  { id: "rename", name: "Rename the document", group: "Document", needs: "one", trash: false },
  { id: "move", name: "Move to…", group: "Document", needs: "some", trash: false },
  { id: "trash", name: "Move to Trash", group: "Document", needs: "some", trash: false },
  { id: "restore", name: "Restore from Trash", group: "Document", needs: "some", trash: true },
  { id: "delete", name: "Delete permanently", group: "Document", needs: "some", trash: true },
  { id: "emptytrash", name: "Empty Trash", group: "Documents", trash: true },
  ...choices("sort", "Sort", SORT_NAMES, "Documents", "list"),
  { id: "list", name: "Show as list", group: "Documents", needs: "list" },
  { id: "grid", name: "Show as grid", group: "Documents", needs: "list" },
  { id: "pdf", name: "Download PDF", group: "Document", needs: "files" },
  { id: "rmdoc", name: "Download .rmdoc", group: "Document", needs: "files" },
  { id: "pagenumber", name: "Page number", group: "Shows a value", needs: "page", value: true }, // a box to type in
  { id: "pagecount", name: "Page count", group: "Shows a value", needs: "page", value: true },
  { id: "zoomvalue", name: "Zoom", group: "Shows a value", needs: "page", value: true },
  { id: "version", name: "Name and version", group: "Shows a value", value: true },
];
const BY_ID = new Map(FUNCTIONS.map((f) => [f.id, f]));

// In an item's list a call to a function is written "fn:<id>", so it is never taken for the
// original entry of the same name (an entry is in one place, a call may be in many)
export const callOf = (id) => `fn:${id}`;
// the function an item's list entry calls (undefined: not a call, or not a function we have)
export const fnOf = (entry) => (typeof entry === "string" && entry.startsWith("fn:") ? BY_ID.get(entry.slice(3)) : undefined);

// can it work now? `now`: { open: a document is open, page: its pages are shown, selected: how many are selected, folders:
// is a folder among them, list: the list of documents is on the screen, inTrash, parts: the parts
// that can be shown (all when absent) }
export function canRun(f, { open = false, page: shown = false, selected = 0, folders = false, list = false, inTrash = false, parts }) {
  if (f.part && parts && !parts.includes(f.part)) return false;
  if (f.trash !== undefined && f.trash !== inTrash) return false;
  const n = open ? 1 : selected;
  switch (f.needs) {
    case "page": return shown;
    case "open": return open;
    case "one": return n === 1;
    case "some": return n > 0;
    case "files": return n > 0 && (open || !folders);
    case "list": return list;
    case "tree": return !parts || parts.includes("side");
    case "selection": return list && selected > 0;
    default: return true;
  }
}

// what pressing an item does: the one function it runs, or null when it opens its list
export function runsAlone(items) {
  const f = items.length === 1 ? fnOf(items[0]) : undefined;
  return f && !f.set && !f.value ? f : null;
}
// a made item as a button: the value on its face (`face`, with the look "value": the first value
// it holds, or null), what pressing it does: the one function it runs (`run`, or null), or the
// list it opens (`opens`) of what else it holds (`rest`). A value alone: pressing does nothing
export function pressOf({ look, items }) {
  const face = (look === "value" && items.map(fnOf).find((f) => f?.value)) || null;
  const rest = face ? items.filter((i) => i !== callOf(face.id)) : items, run = runsAlone(rest);
  return { face, rest, run, opens: !run && (!face || rest.length > 0) };
}

// how an item made in the lab looks, and the icons it can have (the name of each;
// the drawings, one set for the lab and the app, are in icons.js)
export const LOOKS = { text: "Text", icon: "Icon", both: "Icon and text", value: "Value" };
export const ICONS = { grid: "Grid", list: "List", eye: "Eye", info: "Info", cog: "Gear", plus: "Plus", minus: "Minus", prev: "Left", next: "Right", up: "Up", dl: "Down", back: "Back", rotate: "Rotate", fit: "Fit", lay: "Two pages", thumbs: "Thumbnails", side: "Side panel", folder: "Folder", file: "File", docs: "Document", move: "Move", edit: "Pen", trash: "Bin", plug: "Plug", link: "Link", screen: "Screen", search: "Magnifying glass", sort: "Sort", home: "House", check: "Tickbox", close: "Cross", newfolder: "New folder", zoomin: "Zoom in", zoomout: "Zoom out", restore: "Turn back", logout: "Way out", person: "Person", menu: "Three lines", more: "Three dots", numbers: "Numbered list", book: "Book", bookmark: "Bookmark", star: "Star", tag: "Tag" };
