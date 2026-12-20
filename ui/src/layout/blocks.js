// The block list (#165, LAB design step 2): every block the interface has, in one place.
// The lab and the app read it; nothing else names blocks. Pure data: no DOM, no storage.
//
// - kind: "part" (a block of a page), "toolbar" (a row of buttons, a block of its own) or
//   "button" (a toolbar button).
// - page: the page the block belongs to ("all": on every page).
// - resize: "fixed" (keeps its size: no resize line next to it), "fill" (takes the room
//   left, shared with its neighbours by dragging) or [min, max] (a width in px, dragged).
// - width: its width in the default layout (for [min, max] blocks).
// - back: the side of the pages it comes back on when shown again after being hidden.
// - over: how it may go over the pages instead of in the layout.
// Where each block sits in the default layout is DEFTREE (schema.js): a place is a
// position in a tree, not a field; a test checks that the two hold the same blocks.

export const BLOCKS = [
  { id: "nav", kind: "part", page: "all", name: "Top menu", resize: "fixed", back: "top" },
  { id: "side", kind: "part", page: "documents", name: "Folder tree", resize: [160, 360], width: 220, back: "left", over: { drawer: "Drawer over the pages" } },
  { id: "crumbs", kind: "part", page: "documents", name: "Path", resize: "fixed", back: "top" },
  { id: "pages", kind: "part", page: "documents", name: "Pages", resize: "fill" },
  { id: "thumbs", kind: "part", page: "documents", name: "Thumbnails", resize: [60, 180], width: 92, back: "left" },
  { id: "props", kind: "part", page: "documents", name: "Properties", resize: [180, 400], width: 240, back: "right", over: { card: "Card over the pages", cover: "Cover the pages" } },
  { id: "bar", kind: "toolbar", page: "documents", name: "Toolbar", resize: "fixed", over: { float: "Float over the pages" } },
  { id: "thumbs", kind: "button", page: "documents", name: "Thumbnails toggle" },
  { id: "prev", kind: "button", page: "documents", name: "Previous page" },
  { id: "next", kind: "button", page: "documents", name: "Next page" },
  { id: "page", kind: "button", page: "documents", name: "Page number" },
  { id: "count", kind: "button", page: "documents", name: "Page count (/ 288)" },
  { id: "zminus", kind: "button", page: "documents", name: "Zoom out" },
  { id: "zoom", kind: "button", page: "documents", name: "Zoom %" },
  { id: "zplus", kind: "button", page: "documents", name: "Zoom in" },
  { id: "rotate", kind: "button", page: "documents", name: "Rotate" },
  { id: "fitbtn", kind: "button", page: "documents", name: "Fit button" },
  { id: "layoutbtn", kind: "button", page: "documents", name: "Layout button" },
  { id: "view", kind: "button", page: "documents", name: "View menu" },
  { id: "props", kind: "button", page: "documents", name: "Properties toggle" },
  { id: "export", kind: "button", page: "documents", name: "Export" },
];

const of = (kind) => BLOCKS.filter((b) => b.kind === kind);

// what the rest of the code reads, all from the list above
export const NAMES = Object.fromEntries(of("part").map((b) => [b.id, b.name]));
export const PARTS = Object.keys(NAMES);
export const SIZES = Object.fromEntries(of("part").filter((b) => Array.isArray(b.resize)).map((b) => [b.id, b.resize]));
export const WIDTHS = Object.fromEntries(of("part").filter((b) => b.width).map((b) => [b.id, b.width]));
export const ALLBTN = of("button").map((b) => b.id);
export const ITEMS = Object.fromEntries(of("button").map((b) => [b.id, b.name]));
export const OVER = Object.fromEntries(BLOCKS.filter((b) => b.over && b.kind !== "button").map((b) => [b.kind === "toolbar" ? "bar" : b.id, b.over]));
// the side of the pages a hidden part comes back on
export const BACK = Object.fromEntries(of("part").filter((b) => b.back).map((b) => [b.id, b.back]));
// parts that keep their size: no resize line beside them
export const FIXED = new Set(of("part").filter((b) => b.resize === "fixed").map((b) => b.id));
