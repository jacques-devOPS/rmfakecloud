// The block list (#165, LAB design step 2): every block the interface has, in one place.
// The lab and the app read it; nothing else names blocks. Pure data: no DOM, no storage.
//
// - kind: "part" (a block of a page), "toolbar" (a row of buttons or menu items, a block
//   of its own), "button" (a toolbar button of the viewer, or of the library) or "item" (a menu item: the top
//   menu's parts, LAB step 3). Buttons and items go in toolbars, in any order and place.
//   Menu items are the original entries of rmfakecloud, with fixed names: the default layout
//   has them all, and the user can take any of them out, but the name and version (#256).
// - page: the page the block belongs to ("all": on every page; a button: "documents", the
//   viewer's, or "library", which has the id of the function it calls, functions.js).
// - selection: the button shows in its toolbar only while something is selected.
// - resize: "fixed" (keeps its size: no resize line next to it), "fill" (takes the room
//   left, shared with its neighbours by dragging) or [min, max] (a width in px, dragged).
// - width: its width in the default layout (for [min, max] blocks).
// - hug: the part is as large as the items it holds, across the way they run (Thumbnails:
//   whole thumbnails, LAB step 5k). `resize` is then the range of one item's size, `width`
//   that size by default. It takes no share of its row; the line beside it steps whole items.
// - back: the side of the pages it comes back on when shown again after being hidden.
// - over: how it may go over the pages instead of in the layout.
// Where each block sits in the default layout is DEFTREE (schema.js): a place is a
// position in a tree, not a field; a test checks that the two hold the same blocks.

export const BLOCKS = [
  { id: "side", kind: "part", page: "documents", name: "Folder tree", resize: [160, 360], width: 220, back: "left", over: { drawer: "Drawer over the pages" } },
  { id: "crumbs", kind: "part", page: "documents", name: "Path", resize: "fixed", back: "top" },
  { id: "pages", kind: "part", page: "documents", name: "Pages", resize: "fill" },
  { id: "thumbs", kind: "part", page: "documents", name: "Thumbnails", resize: [60, 180], width: 92, hug: true, back: "left", over: { float: "Float over the pages", card: "Card over the pages", cover: "Cover the pages" } },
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
  { id: "upload", kind: "button", page: "library", name: "Upload" },
  { id: "newfolder", kind: "button", page: "library", name: "New folder" },
  { id: "selectall", kind: "button", page: "library", name: "Select all" },
  { id: "rename", kind: "button", page: "library", name: "Rename", selection: true },
  { id: "move", kind: "button", page: "library", name: "Move to…", selection: true },
  { id: "trash", kind: "button", page: "library", name: "Move to Trash", selection: true },
  { id: "list", kind: "button", page: "library", name: "Show as list" },
  { id: "grid", kind: "button", page: "library", name: "Show as grid" },
  { id: "brand", kind: "item", page: "all", name: "Name and version" },
  { id: "documents", kind: "item", page: "all", name: "Documents" },
  { id: "integrations", kind: "item", page: "all", name: "Integrations" },
  { id: "connect", kind: "item", page: "all", name: "Connect" },
  { id: "screenshare", kind: "item", page: "all", name: "Screen Share" },
  { id: "admin", kind: "item", page: "all", name: "Admin", admin: true },
  { id: "account", kind: "item", page: "all", name: "Account menu" },
  // the account menu's own entries: menu items too, in the account menu by default
  { id: "profile", kind: "item", page: "all", name: "Profile", home: "account" },
  { id: "lab", kind: "item", page: "all", name: "Appearance lab", home: "account" },
  { id: "layout", kind: "item", page: "all", name: "Layout", home: "account" },
  { id: "logout", kind: "item", page: "all", name: "Log out", home: "account" },
];

const of = (kind) => BLOCKS.filter((b) => b.kind === kind);

// what the rest of the code reads, all from the list above
export const NAMES = Object.fromEntries(of("part").map((b) => [b.id, b.name]));
export const PARTS = Object.keys(NAMES);
export const SIZES = Object.fromEntries(of("part").filter((b) => Array.isArray(b.resize)).map((b) => [b.id, b.resize]));
export const WIDTHS = Object.fromEntries(of("part").filter((b) => b.width).map((b) => [b.id, b.width]));
export const ALLBTN = of("button").filter((b) => b.page !== "library").map((b) => b.id); // the viewer's
export const LIBBTN = of("button").filter((b) => b.page === "library").map((b) => b.id); // the library's
export const SELBTN = of("button").filter((b) => b.selection).map((b) => b.id);
// the menu items; those of the top menu and of the account menu by default
export const MENU = of("item").map((b) => b.id);
export const TOPMENU = of("item").filter((b) => !b.home).map((b) => b.id);
export const ACCOUNT_OWN = of("item").filter((b) => b.home === "account").map((b) => b.id);
// what a toolbar may hold: the viewer's buttons, the library's and the menu items
export const ALLIDS = [...MENU, ...ALLBTN, ...LIBBTN];
export const ITEMS = Object.fromEntries([...of("button"), ...of("item")].map((b) => [b.id, b.name]));
export const OVER = Object.fromEntries(BLOCKS.filter((b) => b.over && b.kind !== "button").map((b) => [b.kind === "toolbar" ? "bar" : b.id, b.over]));
// the side of the pages a hidden part comes back on
export const BACK = Object.fromEntries(of("part").filter((b) => b.back).map((b) => [b.id, b.back]));
// parts that keep their size: no resize line beside them
export const FIXED = new Set(of("part").filter((b) => b.resize === "fixed").map((b) => b.id));
// parts as large as the items they hold (hug, above)
export const HUG = new Set(of("part").filter((b) => b.hug).map((b) => b.id));
