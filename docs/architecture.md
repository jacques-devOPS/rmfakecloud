# How it works: module notes

What each part of the stack does, who calls it, and where it lives, on the `rebuild` branch. These are facts read from the code, not designs. The wire protocol and the stored file formats are in `docs/protocol.md`.

Files and functions are named rather than line numbers, so the notes survive edits. When you read a module to work on it, add or correct its section here in the same pull request.

## Repository layout

| Path | Role |
|---|---|
| `cmd/rmfakecloud` | Entry point. Log level from `LOGLEVEL` |
| `internal/app` | Device-facing API (tablet, desktop and mobile apps, browser extension). Routes in `routes.go`. Identical to upstream |
| `internal/ui` | Web-interface API (`/ui/api/...`), routes in `routes.go`; one backend per sync version (`backend10.go`, `backend15.go`) |
| `internal/storage` | Shared types and the library rules for web changes (`library.go`) |
| `internal/storage/fs` | Files on disk: users, sync 1.0 documents, sync 1.5 blobs and root (`blobstore.go`), web library actions (`library.go`) |
| `internal/storage/models` | Sync 1.5 index files and documents (`hashtree.go`, `hashdoc.go`), export archive (`archive.go`) |
| `internal/rmformat` | One page model for every `.rm` version; a decoder per version |
| `internal/rmscene` | Parser for firmware 3.x `.rm` (version 6), copied from rmc-go (MIT, see `NOTICE.md`) |
| `internal/storage/exporter` | PDF drawing of the page model |
| `internal/hwr` | Client for the handwriting-recognition service |
| `internal/screenshare`, `internal/mqtt` | Screen-share rooms and MQTT signalling |
| `internal/email` | SMTP sender |
| `internal/config` | All environment variables (`go run ./cmd/rmfakecloud -h` lists them) |
| `internal/app/hub` | Notification hub: the tablets' WebSockets, per-user fan-out (see "Device API and notifications") |
| `internal/app/passcodestore` | Passcode (PIN) reset requests, in memory only (lost on restart) |
| `internal/messages` | JSON shapes of the device API (requests, responses, notifications, calendar) |
| `internal/model` | The user profile (`user.go`): fields, Argon2 password hash, YAML on disk, per-user integrations |
| `internal/integrations` | Storage integrations offered to the tablet (Dropbox, FTP, WebDAV, local folder), messaging (webhook) and calendar (`ics.go`) |
| `internal/ui/viewmodel` | JSON shapes of the web API: forms, error answer, the document tree sent to the page |
| `internal/cli` | User commands run as `rmfakecloud <command>` (`listusers`, `setuser`, …); handled before the server starts |
| `cmd/history2git15`, `cmd/relinkfile15` | Recovery tools: turn `.root.history` into a git history; relink a document from an older root |
| `cmd/testclient` | A small device-API client for manual tests |
| `ui/src` | React 18, react-bootstrap, react-router 5, react-pdf, TanStack Table (file list); the folder sidebar is plain rows (`Tree.jsx`) |
| `test/e2e` | Browser tests (Playwright) against a server started with an empty data folder (`serve.sh`) |

## Sync version per user

- Two backends implement the web operations: `internal/ui/backend10.go` (sync 1.0) and `internal/ui/backend15.go` (sync 1.5).
- The per-user flag `Sync15` (`internal/model/user.go`) decides. New users get `true`. Only the CLI changes it (`setuser -s=false`, `internal/cli/managerusers.go`).
- Tablet requests: the user token gets the scope `sync:tortoise` (1.5) or `sync:default` (1.0) when it is issued (`internal/app/handlers.go`, `newUserToken`); every request is routed by reading the scope (`internal/app/middleware.go`). A change applies when the tablet renews its token.
- Web requests: the web token carries the scope `sync15` (`internal/ui/handlers.go`, login); `internal/ui/middleware.go` sets the backend version; `getBackend` picks the backend.

## Sync 1.5 storage

- Per-user blob folder; every file is a blob named by its SHA-256 (`internal/storage/fs/blobstore.go`). The root and its generation are in `.root.history` (one line per root update). Formats: `docs/protocol.md` section 4.
- The server keeps a cached copy of the library tree (`.tree`, `GetCachedTree` / `SaveCachedTree`).
- Every server-side change goes through `updateTree`: apply the change to the tree, write the root index, move the root from the cached generation. If the tablet moved the root meanwhile (`ErrorWrongGeneration`), the tree is re-read from the blobs (`Mirror`) and the change is applied again, up to 3 times.

## Web library actions (L1)

The full web API, with every route and the sign-in, is in `docs/web-api.md`.

What the web interface can do to the library, and the rules that keep the sync data safe.

- Routes (`internal/ui/routes.go`), handlers in `internal/ui/library_handlers.go`:

| Request | Body | Action |
|---|---|---|
| `PUT /ui/api/documents` | `{documentIds, name?, parentId?}` (older form: `documentId`) | Rename (one item) and/or move. Left-out field = unchanged. `parentId` `""` = My Files, `"trash"` = Trash |
| `POST /ui/api/documents/delete` | `{documentIds}` | Delete for good, with folder contents; only items in the trash |
| `DELETE /ui/api/documents/:id` | — | Same, one item |
| `DELETE /ui/api/trash` | — | Empty the trash |
| `POST /ui/api/folders` | `{name, parentId}` | Create a folder (upstream; parent normalised) |

- Answers: 200; 400 with the reason for a refused change; 404 when an item no longer exists (for example removed on the tablet); 500 otherwise. After every successful change the handler tells the tablets to sync (`libraryResponse` → `backend.Sync`). The three permanent removals (delete one, delete several, empty the trash) share `removeForGood`, which answers and then forgets the viewer positions of what is gone.
- Rules shared by both sync versions, `internal/storage/library.go`: `ItemOf` (one library item from what both ways of syncing store: id, parent, type), `PrepareChange` (before a move or rename: repeated ids dropped, a name on one item only, My Files translated), `CheckChange` and `CheckDelete` (every item checked before anything is written; built on `CheckDestination` and `CheckInTrash`), `NormalizeParent` (the page's id for My Files, `"root"`, is the empty parent in the sync data; #85), `CheckDestination` (destination exists, is a folder, is not the moved folder or inside it), `CheckInTrash`, `WithDescendants`, errors `ErrInvalidMove` and `ErrNotFound`.
- Sync 1.5, `internal/storage/fs/library.go`: each action is one `updateTree` call, so one root update however many items; every check runs inside it, so a retry after a tablet change checks again. `writeDocMetadata` writes the new metadata blob and keeps the index sizes exact.
- Sync 1.0, `backend10.go`: every item is checked before any is changed; items are then written one by one (sync 1.0 has no single library update).
- Folders stored before the fix with parent `"root"` are not rewritten; they are shown in My Files and accept moved items; moving one to My Files repairs it.
- Web page: `ui/src/pages/Documents/index.jsx` (Upload, New folder, Empty Trash), `Folder.jsx` (selection), `ActionBar.jsx` (the app's own action bar), `useItemActions.jsx` (what the actions do), `NewFolder.jsx`, `MoveDialog.jsx` (destinations: My Files and every folder except the moved ones and their contents), `FileList.jsx` (list and grid; the select column reads the selection from the table's `meta`, so its columns never change). API calls in `ui/src/services/api.service.js`.

## Web UI styles and layout (S1)

Requirement and findings: `docs/ui-styles-findings.md`. The layout only places areas;
what sits inside an area styles itself and fits the room it is given, so a theme can
remove, move or swap a piece (top bar, sidebar, toolbars) without breaking another.

- One breakpoint, `md` = 800 px, set once in Bootstrap's settings
  (`ui/src/styles/settings.scss`, `$grid-breakpoints`). Below it the phone layout, from
  it the wide one; Bootstrap's classes (the top bar's `expand="md"`) switch at the same
  width. Stylesheets use `@include media-breakpoint-up(md)`; scripts read
  `--layout-wide` (`App.scss`) through `isWide()` in `ui/src/common/layout.js`.
  Stylesheets are mobile first.
- Stylesheets, in load order (react-toastify's comes first, upstream's `ui/src/index.css`,
  the font and a `canvas { max-width: 100% }`, last):
  | File | Holds |
  |---|---|
  | `ui/src/styles/settings.scss` | Colours (`theme.scss`) and Bootstrap's settings: breakpoint, dark colours, disabled fields. Emits no CSS; any stylesheet imports it |
  | `ui/src/App.scss` | Base: Bootstrap, the theme's variables, hover and focus of every button and field, the colours of Bootstrap's buttons and menus, plain elements. Imported first, in `index.jsx`, so every component stylesheet comes after it and wins at equal specificity (before S1 it came after them, which is why 14 rules needed `!important`) |
  | `ui/src/Frame.module.scss` | App frame (`App.jsx`): top bar, then the page area, which scrolls when a page is taller than the window (#78) |
  | `ui/src/components/Navigation.module.scss` | Top bar |
  | `ui/src/pages/Documents/Layout.module.scss` | Documents page: sidebar (column or drawer), its edge, the content area |
  | `ui/src/pages/Documents/Documents.module.scss` | Parts of a folder and of the viewer: top line, breadcrumb, folder buttons, action bar, marks |
  | `ui/src/pages/Documents/FileList.scss`, `Tree.scss`, `Viewer.module.scss` | The list and grid, the sidebar's rows, the viewer |
  | `ui/src/pages/Connect/Connect.module.scss` | Connect page |
- Hover and focus (#141): one look for every button and field, from the theme.
  `theme.scss` has `$app-accent`, `$app-hover-fill`, `$app-focus-ring-width` (named `app-*`:
  Bootstrap has settings of its own); `App.scss` writes them as `--app-accent`,
  `--app-hover-fill`, `--app-focus-ring-width`, and the ring is built where it is used, so
  a theme may set the accent on part of the page. A theme changes these three only.
  - Hover: a control keeps its own colours and text colour, with the hover fill laid
    over it (`background-image`), and an accent border; in a group (`.input-group`,
    `.btn-group`) the hovered control is drawn above its neighbours (`z-index` 4; a
    focused one stays above at 5). Covers every `.btn` variant (Bootstrap's hover
    variables), toggle buttons (`.btn-check + .btn`), `.btn-close`, the top bar's
    `.navbar-toggler`, the viewer's thumbnails, and fields (`.form-control`,
    `.form-select`: fill and border; `.form-check-input`: border).
  - Focus: an accent ring. Buttons, close buttons, the menu button, menu items (inset),
    thumbnails and checkboxes show it for the keyboard (`:focus-visible`); text fields
    while they take typing (`:focus`), with an accent border.
  - Checked and partly checked checkboxes are the accent. The list's and grid's
    checkboxes are Bootstrap checkboxes (`form-check-input`), like Select all.
  - Other accent uses read `--app-accent` too: the selected menu item, the sorted column
    header on hover, the drop target, the last-viewed mark, the sidebar's edge. Bootstrap's
    code colour stays a Sass setting (`settings.scss`).
  - Bootstrap fades borders and rings over 0.15 s: tests poll for the final colour, or
    wait for the control's animations to finish before checking that a ring is absent.
- No `!important` in the app's stylesheets. Bootstrap is changed through its settings
  (Sass variables) or, for buttons, its CSS variables (`App.scss`), not overridden.
- Frame (`App.jsx`): `.app` column of the full height; `.page` (`data-testid="page"`)
  fills the rest and scrolls. A page that scrolls inside itself (Documents) is exactly
  as tall as `.page`.
- Top bar (`Navigation.jsx`): `Navbar expand="md" collapseOnSelect`; below 800 px the
  links fold into a menu button (`label="Menu"`), and a pick closes it (each link has an
  `eventKey`). It sits above the page (`z-index: $zindex-sticky`), so its menus open over
  the folder's pinned bars.
- Documents page (`index.jsx`): `.documents` places the sidebar (`Sidebar.jsx`) and
  `.content` (`data-testid="content"`, scrolls on its own; the folder or the viewer).
  Each page starts its top line with the sidebar's button (`SidebarButton`, passed as
  `lead`), so the sidebar can be folded or left out and every folder is still reached
  through the breadcrumb and the list; drops work on the list and the folder page.
- Panels (#330, `ui/src/hooks/usePanel.js`): the one show/hide, used by the folder tree,
  Thumbnails and Properties; every button, menu choice and ✕ calls its `toggle` or `close`.
  Beside or around the pages: open at the start, then as last left, kept in the browser
  (`localStorage` keys `rmfakecloud.sidebar`, `.thumbs`, `.props`, field `folded`). Over the
  pages (drawer, card, cover; always on a phone): closed at the start and not kept. The
  default layout starts without Thumbnails until they are opened once. A new panel calls
  `usePanel` and brings its own content.
- Sidebar (`Sidebar.jsx`, `useSidebar`): wide layout: a column, width set by dragging its
  edge (`role="separator"`, pointer or arrow keys; while dragging, window listeners follow the pointer; 160 px to 60 % of the page)
  and folded by the button; a dragged width and the fold are kept in the browser
  (`localStorage` key `rmfakecloud.sidebar`). Until dragged, the width fits the longest
  folder name of the whole library, closed folders included (`measure`: indent
  `INDENT` × depth + the icon + the name in the tree's font, by canvas `measureText`, plus
  the sidebar's padding, the tree's scroll bar room (`scrollbar-gutter: stable`) and
  16 px), worked out once when the page opens, in the wide layout only (after the fonts
  load; if folded then, when first shown; on a phone, when the window first becomes
  wide). Until then, or if it cannot be measured, the width is a third of the page.
  Browsing, reloads of the library and new folders do not change it. A double-click on
  the edge, or Enter on it, forgets the dragged width and fits again. A click on the edge
  without moving changes and keeps nothing. Widths dragged before this change are kept. Phone layout: the same element is a drawer
  over the list (CSS only; `role="dialog"` while open), closed by default, closed by a
  pick, Esc, the close button, the backdrop or any change of the item on show (Back); it
  opens at the top with the focus in it (#79) and gives the focus back on close. The
  width is saved when the edge is let go, not while it moves. Esc in the drawer is
  marked handled (`preventDefault`), and the viewer's Esc ignores handled keys.
- Folder (`Folder.jsx`): its bars go to `FileList` in two parts: `top` (top line, folder
  buttons) and `head` (the action bar). The action bar and the column headers form
  `.filelist-head`, sticky at the top of the scrolling area at every width. Wide: the folder
  page is a full-height column and only `.filelist-scroll` (`data-testid="list-scroll"`)
  scrolls, so `top` stays above it. Phone: the content area scrolls, so `top` goes away and
  the head stays (maintainer's choice on #125, option A). The document just viewed is
  scrolled into view below the head (`scroll-margin-top` = the head's height).
- List (`FileList.jsx`, `FileList.scss`): rows and headers are CSS grids; each cell has
  `filelist-cell-<column>` and its place comes from `grid-template-areas`. Phone: the
  name on one line, size and date on a small line below; headers on one line. Wide: one
  line, size and date columns. Column widths are in the stylesheet, not in the column
  definitions.
- Breadcrumb (`NameTag.jsx`): one line in `.crumbs`; the folders above shrink first
  (`flex-shrink: 100`, at least 2.5em), then the item's own name; names end with "…".
- Viewer (V1; `File.jsx`, `ViewerToolbar.jsx`, `PageView.jsx`, `zoom.js`,
  `Viewer.module.scss`): `.viewer` column: top line, the toolbar
  (`data-testid="viewer-toolbar"`), then the body (react-pdf's `<Document>` for the export; a plain block page by page): the
  thumbnails column when shown, beside the pages (`data-testid="viewer-page"`).
  - Toolbar: one control height for every button, field and text cell, set once
    (`--control-height` in `.toolbar`, `Viewer.module.scss`); the page controls are one
    joined group (previous, next, page box, "/ n" as an `InputGroup.Text`). While the file
    loads every control is in place and off, and the page area says "Loading notebook…",
    "Loading PDF…" or "Loading EPUB…" from the item's `type` ("document" when unknown: a
    fresh upload reports its name as its type, #140). The pages and zoom part
    (`data-testid="viewer-strip"`: the page group, −, %, +) scrolls sideways if it ever holds more than fits, with no visible
    scroll bar, so the page never moves; the View menu (`role="menu"`: Fit and Layout
    groups, Rotate, Thumbnails) and the download menu sit outside it, so their menus open
    under their buttons (S1's `strategy: "fixed"` placed them at the window's edge;
    removed). Clicking % goes back to the fit. Previous / Next are off on the first / last
    view (two pages: 1-2 and the last pair), − / + at 25 % / 400 %. The page box has 16 px
    text (iPhones zoom the page on a smaller field).
  - Position (#162, `File.jsx`): the viewer starts on the page in the address (`?page=`: a
    reload, Back/Forward to an earlier visit, a copied link; it wins over the server's),
    else on the page the server kept (`GET /ui/api/documents/:docid/position`, asked for
    while the PDF loads; the document is shown once the start is known), else 1. The page
    shown is written to the address at once (`history.replaceState`) and sent to the
    server 2 s after the last change; a page not yet sent goes at once when the viewer
    closes, the tab is hidden (`visibilitychange`) or the browser leaves the page
    (`pagehide`), with `keepalive`. A broken `.viewer.json` is read as empty and replaced
    by the next save. The server keeps it in `users/<id>/.viewer.json`, outside the library
    (`internal/storage/fs/viewerpositions.go`; routes in `internal/ui/position_handlers.go`;
    `docs/web-api.md` 3.6). Browser tests `position.spec.js` (desktop and phones).
  - State (`File.jsx`): page and `jump` (a page to show; continuous scrolls to it), fit,
    layout and the Width margin (kept in the browser, `localStorage` key `rmfakecloud.viewer`;
    the margin, View menu "Margin at Width", one of `MARGINS` % a side, is stored only once chosen; until
    then 7 with a fine pointer and 0 on a touch screen, #181), manual zoom,
    rotation and thumbnails (per document: `File` is keyed by the document id). One pdf.js
    worker per open document, destroyed when the viewer closes.
  - Hide while reading (#180, #251): a block of the layout (any part but the pages, any
    toolbar, the top menu and floating ones included) may carry `hide` in the layout's tree,
    per kind of screen. `hidesOn` (`ui/src/layout/schema.js`) is the one rule, read by the
    lab and the app: the block's own choice; with none, on a phone screen the docked
    toolbars (the top menu is one) and the Path hide, nothing elsewhere. A row or column
    hides when every block in it does; a group also when told to as a whole. A part opened on demand over
    the pages (drawer, card, cover) never takes the choice. `setHide` keeps no choice when
    it equals what the screen does by itself, so a screen that takes its layout from another
    keeps its own default. The element of such a block carries `data-hide`: the cell of the
    layout's tree (`LayoutTree.jsx`), a floating toolbar or Thumbnails, the top menu
    (`Navigation.jsx`), and in the default layout the Path line and the toolbar. One style
    rule folds them, height and width (`HIDE_CSS`, `ui/src/layout/reading.js`, added once
    by `installHideStyle` in the app and in the lab) while an ancestor carries
    `data-viewer-bars="hidden"`: `<html>` in the app, the mock in the lab. The resize line
    beside a folded block (`data-split`) goes with it, and no line of that row or column
    resizes while one of its blocks is folded (`Split`, `measure`). A cell's lowest width
    is written as `min-width: var(--hmin, …)` so it gives way while folded. When:
    `makeReader` (`reading.js`), one for the app (`useHidingBars` in `File.jsx`) and one for
    the lab's Try (scrolling the mock's pages): 24 px in one direction folds or shows
    (`hideStep`), the top always shows, and no move within 400 ms of a change counts
    (folding makes the page area taller, which moves the scroll by itself). Also shown on a
    tap on the pages (no drag, no text selected) or on Tab; in the lab on any change to the mock.
    In the app only the reader's scrolling counts: a wheel or touch in the page area, a scrolling key
    with the focus there, or a press on its scroll bar, opens 1.5 s in which scrolls count,
    ended by a press outside the page area or another key; scrolls the viewer makes itself
    (next page, zoom, a typed page, thumbnails) move no block. They
    fold and fade over 200 ms (height, width, padding, opacity; then `visibility: hidden`, so no
    hidden control takes the focus), with no motion under `prefers-reduced-motion`. Hiding
    makes the area taller and can refit the page: no scroll within 400 ms of a change
    counts, the top included. A screen on which no block hides (`hidesOn`) shows everything, always.
  - While a document is open (`data-viewer-open` on `<html>`, set by `File.jsx`), only the
    page area's text, fields, dialogs and toasts can be selected (`App.scss`, #184): Select
    all, from the keyboard or a phone's selection menu, takes the document's text, not the
    top menu, folder tree, path or toolbar.
  - `zoom.js`, pure, unit-tested (`zoom.test.js`, `node --test`, in CI). Sizes in PDF units
    (1/72 inch); zoom 1 (100 %) is the real size, as in PDF readers: one unit is `UNIT` =
    96/72 CSS px, and react-pdf gets `zoom × UNIT`. The server writes notebook pages at the
    tablet screen's real size (`exporter/pdf.go`), so at 100 % they show about as big as on
    the tablet ("Tablet size"). Also: rotation, two pages with the gap, the zoom for each
    fit (whole page, width less its margin on each side, height, 100 %) kept between 25 % and 400 %, zoom steps, page
    steps (by two in two-page layout), first and last view.
  - **Where the pages come from** (design DC, step DC2; `File.jsx`, `PageView.jsx`). The viewer has two kinds of source, and everything below works the same on both:
    - **The export** (`mode` "whole", source `{ pdf }`): one PDF holding every page, loaded by react-pdf's `<Document>` around the page area. Used for PDFs, EPUBs and every document the server does not give page by page. A document whose library type is `pdf` or `epub` goes here without asking.
    - **Page by page** (`mode` "pages", source `{ list, url, options, changed, arrived, ahead }`): for any other document `File.jsx` asks for the page list (`apiservice.getPageList`, `docs/web-api.md` 3.7) while it asks for the last page read. `byPage` true with at least one page: the viewer never loads the export. Each page is its own small PDF (`OwnPage` in `PageView.jsx`: a react-pdf `<Document>` per page, keyed by the page's address, sharing the one pdf.js worker), asked for only when it is drawn. `byPage` false, a notebook without a page, or a failed request: the export, as before.
    - **Sizes** come from the page list at once (`listInfo`), so the boxes of Continuous, the page thumbnails and the largest-page fit (#169, `useLargestPage`) need no page to have arrived.
    - **What is asked for:** One page, the page shown; Two pages, the two shown; Continuous and the page thumbnails, the pages near the window (`useNear`, as for the export). In One page and Two pages, once the pages on screen have arrived (`onSettled`, by address, so a new page list does not undo it), the pages a page turn would show are asked for ahead (`source.ahead`: a plain request; the answer may be kept by the browser, so the turn finds it there): the page after and before, or the pair after and before.
    - **Failures:** a page the list marks `unreadable` is not asked for and shows "This page could not be shown" in its box; so does a page whose request fails. The other pages are not affected. An answer "changed" (`409`: the tablet wrote on the page since the list was sent) makes `File.jsx` ask for the page list again (`source.changed`), once at a time and once per page until that page arrives (`source.arrived`); a page still "changed" after that shows the line, so a page the tablet keeps writing on cannot make the viewer ask without end, and a page that arrived and changes again later is asked for anew.
    - `File.jsx` turns the toolbar on (`setSource`) only after the page count and the starting page are in place.
    - The drawing of a page (`PageCanvas`), the line "This page could not be shown" and the thumbnails and pages (`body` in `File.jsx`) are each written once and used by both sources. The line is not a live region, so several failed pages are not each announced.
    - Server side: several page requests at the same moment are safe since #202 (root reads and moves wait for each other).
    - Browser tests: `test/e2e/tests/pages.spec.js` (what is asked for in each view; sizes from the list; each fit; a typed page number; the last page read; page thumbnails; an unreadable page; a page the server cannot give; a changed page; a page with nothing written; a PDF loaded as before), on desktop and phone sizes; the text selection tests (`textselect.spec.js`) pass unchanged on notebooks, which now go page by page.
  - `PageView.jsx`: each page is react-pdf's `<Page>` with its text layer on (`TextLayer.css` imported there; the annotation layer stays off; `Viewer.module.scss` keeps the text layer's text transparent when selected, so only the selection's colour shows; line breaks stay untinted, #168), so a PDF's own text and a notebook's typed text can be selected and copied; thumbnails have no text layer (`PdfPage` prop `text`) (#159; browser tests `textselect.spec.js`). Handwriting that was not converted has no text to select. One `ResizeObserver` on the page area (#121). The fit is worked out
    from the page shown (one page), or from the largest page box of the document
    (continuous, and two pages side by side: one zoom for every page, so the widest and
    the tallest page must fit; `useLargestPage` takes every page's box from the page list page by page, and for the export asks pdf.js for it once per document,
    for the view upright and turned, and leaves out a page whose box cannot be read; page
    1 if none can; nothing is drawn until the boxes are read, #169). A page's box and rotation are otherwise asked from pdf.js only
    when needed (a page near the window, the page shown, the pages next to it, asked
    ahead) and kept per document. Until the next page's size is known, the page
    shown keeps its zoom and size, so the area never empties on a page turn. Page boxes
    (`[data-page]`) get their size before drawing; continuous draws only pages within one
    window's height (`IntersectionObserver`), reports the page at the top while scrolling,
    and keeps an anchor (a page and how far into it) so a new zoom or rotation keeps the
    same place. The page area keeps its scroll bar's room (`scrollbar-gutter: stable`).
  - Thumbnails (`Thumbnails`, `File.jsx`; LAB step 5k): every page in the same box, an A4
    page whose side across the way they run is the layout's thumbnail size (92 px with no
    design from the lab), its
    page fitted and centred inside (`PdfPage`'s `inside`), not turned by the viewer's
    rotation; drawn when near; a click shows the page; the pages shown are marked
    (`aria-current`, both pages of a pair; the outline is on the box) and scrolled into
    view. They run down a column or along a row; every size comes from the shared rule
    (below, "Thumbnails, one rule").
  - The layout no longer sizes every `canvas`; only upstream's `max-width: 100%` in
    `index.css` stays.
- Tables of records (`App.scss`, `.cardtable`; Users in `pages/Admin/UserList.jsx`,
  Integrations in `pages/Integrations/index.tsx`): below 800 px each row is a card, one
  "label: value" line per cell (label from `data-label`, drawn by `::before`); the header
  row shows only its last cell (the New button); cells marked `data-card-hide` (the row
  number) are left out. The wide layout is the plain table (maintainer's choice on #125).

## Web library: selection by address, sidebar, drag and drop (L2)

- The address is the only record of the item on show: `/documents` is My Files, `/documents/<id>` any folder or document, `trash` included. `ui/src/pages/Documents/index.jsx` indexes the library once per load (`indexEntries`: id → entry and parent) and builds the item on show from it (`makeNode`: `{id, data, isLeaf, children, parent}`; `parent` is the chain for the breadcrumb). Every page selects by id (`onSelect(id)` pushes the address), so reload, Back and Forward need no extra code. An unknown id returns to My Files.
- Sidebar, `Tree.jsx`: folders only (documents are in the list), plain rows (`role="treeitem"`), no library. The folder on show and the folders above it are open; a click on the open folder on show closes it. Search keeps the folders whose name matches and the folders above them.
- Drag and drop is native HTML5, in `dnd.js`: `dragItems` (sources: list rows and grid items; a selected item takes the whole selection; ids travel under the type `application/x-rmfakecloud-items`), `dropTarget(folderId, onDrop)` (folder rows, grid folders, sidebar folders and the folder page; the innermost target takes the drop and alone is highlighted with `drop-over`), `dropped` (items or files).
- One handler, `onDrop` in `index.jsx`: items → `moveInto` (a drop on a dragged item itself or where the items already are does nothing; `updateDocuments` with the L1 server checks); files → `uploadInto` (refused in the Trash; types and size from `upload.js`), also used by the Upload button. Files, links and images dropped outside a target are ignored by the page (a window listener stops the browser opening them).
- Upload, `upload.js`: `acceptedFiles` (PDF, EPUB, `.rmdoc`, `.zip`, up to 1 GB), `uploadFiles` (100 files per request, each `.rmdoc` alone). An `.rmdoc` keeps its document id; uploading one already in the library answers 409, and Overwrite moves the existing copy to the trash and deletes it for good (the L1 calls) before sending that file again. The server stores a request's files one by one up to a refusal, so only a one-file request can be sent again without storing a file twice.
- react-arborist and react-dropzone were removed: arborist's drag-and-drop layer (react-dnd) listens on the whole window even with drag and drop turned off and cancels drags it did not start.

## Web library: order and names (L3)

- Order, `ui/src/pages/Documents/sort.js`: `sortItems(items, {id, desc})` for the list and the grid alike: folders first, then by name (`Intl.Collator`, numeric: "2" before "10", case and accents ignored), size (folders by item count) or last change. Equal sizes or dates: by name, A to Z, both directions. Default: name, A to Z. `nextSort(sort, column)` is the order after a column is picked, as the headings do it. The lab's sample list is sorted by the same code; it keeps no choice. The last choice is kept in the browser (`localStorage` key `rmfakecloud.sort`; `loadSort`/`saveSort` fall back to the default when storage is refused; the choice then lasts until the list is opened again). `Folder.jsx` holds the order; `FileList.jsx` passes the sorted rows to TanStack Table with `manualSorting`; the table only keeps the header state.
- Names on one line with "…" and the full name on hover (`.filename` in `ui/src/pages/Documents/FileList.scss`; the list cells have `min-width: 0` so the name column can shrink).
- Rename in place, one component, `Rename.jsx` (`RenameInput`): Enter, Tab or a click elsewhere on the page saves (a `pointerdown` listener while the box is open); Esc keeps the old name; leaving the window does not save, so a name can be pasted from another app. One `updateDocuments` call, then the library reloads; the old name shows meanwhile, and a refused name is reported in a toast. Opened by a right-click on a name (list and grid), by Rename in the action bar (it no longer has a dialog), or by a click on the item's own name in the breadcrumb (`NameTag.jsx`, viewer and folder). Never in the Trash, nor for My Files. The item stays selected. List rows are keyed by item id (`getRowId`), so a reload does not close an open box. Touch: iOS has no long-press right-click; Rename in the action bar works on every device.
- Breadcrumb names are one line with "…" too (`.crumb`), the full name on hover. Folders in the list are bold (the old check read a field nodes do not have).

## Web library: back to the folder (L4)

- Viewer (`File.jsx`): a back arrow (`aria-label` "Back to the folder") and Esc open the document's folder (`file.parent`). All the viewer's keys are one `keydown` listener on the window in the capture phase (it looks before react-bootstrap's menu button, which keeps Esc even once its menu is closed), added once while the viewer is open. Where the focus is decides: a key typed in a field (rename box, page box, sidebar search) belongs to the field and a key in an open menu to the menu; plain keys in the folder sidebar (`#folders`, e.g. the phone's drawer) belong to the sidebar, while Ctrl/Cmd zoom keys still work there. Keys: Esc, ← →, Page Up / Down (in continuous they scroll a window, the browser's way), Ctrl/Cmd + − 0.
- The arrow sits in a fixed slot (`.backslot`) that folders keep empty, so the breadcrumb starts at the same place in the viewer and in a folder.
- Browser Back and Forward need nothing: the address is the item on show (L2).
- Mark (`index.jsx`): when the item on show changes from a document to that document's folder, by any route, the document's id becomes `lastViewed` (worked out during render, so the folder's first paint has it); any other change clears it. `FileList.jsx` puts `data-last-viewed` on that row or grid item (accent bar: `box-shadow: inset 3px 0 0`, `Documents.module.scss`) and scrolls it into view before paint (`useLayoutEffect`, `block: "nearest"`) when the folder opens and when switching list/grid.
- The list/grid choice is not kept when a document is opened: the folder comes back as a list (#117).

## PDF export and rendering

- Web entry: `GET /ui/api/documents/:docid?type=pdf|rmdoc`, handler `getDocument` (`internal/ui/handlers.go`).
- Sync 1.5: `backend15.Export` → `FileSystemStorage.Export` (`blobstore.go`): `models.ArchiveFromHashDoc` builds the archive, then `exporter.RenderRmapi` writes the PDF through a pipe. A panic while drawing fails that export only (`recover`, then `crash.Error`). `type=rmdoc` → `ExportRmDoc`.
- Sync 1.0: `backend10.Export` → `fs/documents.go` builds a `MyArchive` and calls `exporter.RenderRmapi`.
- `models.ArchiveFromHashDoc` (`archive.go`): the page list and device come from `rmformat.ParseContent` (old `pages` or firmware 3.x `cPages`, deleted pages skipped, PDF page per page); each `.rm` page is decoded with `rmformat.Decode` into the page model. The document's list of files is sorted by kind once, by `filesOf` (`.content` file, document file, page files), which the page source for display uses too; every stored file of the document is read by `readBlob`, cut one byte past `rmformat.MaxPageSize`, and `rmformat.Decode` is the one place that refuses a page file over that size.
- `internal/rmformat`: `format.go` (page model, `Decode` picks the decoder from the file header; an unknown version is tried with the nearest decoder), `v3v5.go` (firmware 2.x, through rmapi's reader), `v6.go` (strokes, pens, colours, highlights), `v6text.go` (typed text layout: paragraph styles, headings, lists), `fonts.go` (Go fonts), `content.go` (`ParseContent`; the screens `DeviceRM2` and `DeviceRMPP`, the only place their numbers are written; `Device.OrRM2`, the one rule for an unknown screen).
- `internal/crash`: `crash.Error`, the one helper that turns a crash caught by `recover` into an error and logs it with the stack; used by display, the export and the page reader. Imports nothing of this repository.
- Drawing: `exporter.RenderRmapi` → `PdfGenerator.Generate` (`pdf.go`): the original PDF pages as background (`initBackgroundPages`, `addBackgroundPage`), then each page model drawn by `pageDrawer` (`draw.go`); fonts embedded and subset (`exporter/fonts.go`). Typed text is real PDF text (`BT`/`Tf`/`Tj` in `pageDrawer.text`), in composite fonts made from TTF; it reads back as the same characters, accents included (Go tests `internal/storage/models/text_select_test.go`, #159). A PDF with nothing drawn is returned unchanged.
- `internal/rmscene` (file layout in `docs/protocol.md` section 7.3): `datastream.go` (primitives), `block_reader.go` (blocks, tags, subblocks, LWW values), `scene_stream.go` (`ReadSceneTree`: one reader per block type, unknown blocks skipped silently, failing blocks logged at debug level with their partial effects kept), `crdt_order.go` (`Ordered`, sequence order), `types.go` (pen, colour and style ids). `text.go` (`BuildTextDocument`) and `content.go` have no caller; typed text is assembled in `internal/rmformat/v6text.go` (`textParagraphs`, per-character ids).
- Known limits, documented in protocol section 7.3.4: group items are never attached, because `HasSubblock` needs 10 bytes to peek and their subblock is 9 (#131); layers reach their parent only through the scene-tree block; the line's move id is never read (tag type checked as subblock); a tree node whose id no earlier block referenced loses its anchor.
- Server-made files: `.metadata` from `createMetadataFile`, `.content` from `createContent` (`internal/storage/fs/documentcreator.go`); `.rmdoc` in `ExportRmDoc` / `createFromRmDoc` (`blobstore.go`). On import, `createFromRmDoc` writes the upload's folder into the stored `.metadata` bytes through `setMetadataKeys`, which keeps the archive's other keys (#130; tests `rmdoc_import_test.go`).
- In the browser, PDFs are drawn with react-pdf (`ui/src/pages/Documents/File.jsx`); worker `ui/public/pdf.worker.js`.

## Document properties (V2)

- Web entry: `GET /ui/api/documents/:docid/metadata`, handler `getDocumentMetadata` (`internal/ui/handlers.go`); answer in `docs/web-api.md` section 3.8.
- Sync 1.5: `backend15.DocumentInfo` → `FileSystemStorage.DocumentInfo` (`blobstore.go`, finds the document in the cached tree; unknown id: `storage.ErrNotFound`, answered `404`) → `models.DocumentInfo` (`internal/storage/models/docinfo.go`).
- `models.DocumentInfo` reads the document's files once: `.content` (page list and device through `rmformat.ParseContent`, as for export; the other keys in its own `infoContent`), `.pagedata` (firmware 2.x templates), the header of every `.rm` file (`rmformat.Detect` for the versions), up to 300 whole version 6+ files of live pages (`rmformat.Decode` for typed text), the PDF (unipdf, opened lazily; a panic is recovered) or the EPUB (`META-INF/container.xml`, then the package file). "Page files" (`pagesWithInk`) counts live pages that have a `.rm` file. Nothing is guessed: no device, no paper name, no type without `.content` `fileType` or a PDF/EPUB. Nothing is written.
- Sync 1.0: `backend10.DocumentInfo` answers from the metadata only; an unknown id is `storage.ErrNotFound`.
- Page: `ui/src/pages/Documents/Properties.jsx`, the block Properties of the lab's layout: drawn by the viewer (`File.jsx`) in the place the layout gives it (`Fill`), or over the pages as a card or a cover (always a cover on a phone). Opened and closed by the Properties button, the View menu when the layout puts the choice there, a made button (function `props`), or its own ✕ (`usePanel`, #330); only with a document open. Its columns and look are shared with the lab (`layFields`, `FIELDS_CSS`, `ui/src/layout/fields.js`). Without the lab's layout in use there is no Properties. Sizes: `ui/src/common/size.js` (`formatBytes`, shared with the file list).

### One page at a time (design DC, step DC1)

- Words and the rule "Storing and display": `docs/START-HERE.md`. Design: `docs/rebuild-plan.md`, DC. Answers: `docs/web-api.md` section 3.7.
- **The doorway.** `internal/doorway/doorway.go`: `PageSource`, all that display code may ask about one stored document: `IsNotebook`, `ContentFile` (the `.content` file), `PageFile(pageID)`, `PageFingerprint(pageID)`. The largest page file is `rmformat.MaxPageSize`, checked once, by the page reader. What the two sides agree on beyond the methods is written there: one page source answers from one moment of the library; it only reads; `PageFingerprint` is cheap and cannot fail. The package imports nothing.
- **Storing side, sync 1.5.** `internal/storage/models/pagesource.go`: `NewPageSource(doc, rs)` sorts the document's list of files once (`filesOf`, shared with the export); the fingerprint of a page file is the hash it is stored under. `internal/storage/fs/pages.go`: `PageSource(uid, docid)` looks the document up in the user's library (`storage.ErrNotFound` when it is not there). Sync 1.0 has no page source yet.
- **Display side.** `internal/display/pages.go`: `PageList(src)` and `PageCopy(src, pageID, version)`. A document that is not a notebook gives `ErrNotByPage`. A page's version (`versionOf`) is worked out from three things: `DrawingVersion`, the page file's fingerprint and the screen. **Raise `DrawingVersion` in any change that makes a page look different**; a test holds a record of how six test pages are drawn (drawing commands, page size, opacity) per drawing version and fails when the drawing changes while the number stays. Two kinds of failure: `PageUnreadableError` (the page's fault: damaged, unknown format, too large, or reading ran out of time, then `Retry` is true, from `rmformat.ErrTimeout`) and `ErrPageNotLoaded` (the server's fault: the storing side could not give a file, making the PDF failed, or a crash, which both functions catch and write to the log with where it happened). In the page list a page that fails either way is marked, with the screen's size.
- A display copy is `exporter.RenderRmapi` on an archive holding that one page, so a page looks the same in the export and on its own. The size of a notebook page is `exporter.NotebookPageSize` (`exporter/pagesize.go`), used by the export (`pdf.go`) and by the page list.
- **Web routes.** `internal/ui/page_handlers.go`: `getPageList`, `getPageCopy` ask the signed-in user's backend for a page source and hand it to `internal/display`. Which backend can is in `internal/ui/backend_pages.go`: `backend15` has a `PageSource` method (through `blobHandler`, which gained that one method in `ui.go`); `backend10` has none, so a sync 1.0 user gets `byPage: false`. The page routes name no way of syncing.
- **Kept (step DC3a).** `PageList(src, store)` and `PageCopy(src, store, pageID, version)` take a `doorway.CopyStore`, or nil to keep nothing (`internal/display/kept.go`):
  - a page's size is kept and taken from the store; a page with nothing written, or one whose file could not be read, keeps no size;
  - a display copy is kept and given as it is; a page with nothing written is not kept;
  - a page whose file is damaged or in an unknown format goes on the user's list of failed pages with its reason, and is answered from it without being read again, until its version changes; a page that only ran out of time is not listed;
  - one version is built once at a time (`once`): a second request waits for the first and gets its result, an error too if the build crashed;
  - `Versions(src)` gives a notebook's page versions without reading a page file; `RemoveUnused(store, library)` removes what no page of the library uses, never a file kept less than `KeepAtLeast` (one hour) ago. A document whose `.content` file the storing side could not give stops the removal (its pages are unknown); one whose page order cannot be read is skipped and logged (its pages cannot be shown, so its copies cannot be used).
- **The store, storing side.** `internal/storage/fs/displaycopies.go`: `DisplayCopies(uid)`, a folder `display-copies` in the user's folder, apart from the synced files: `<version>.pdf` (display copy), `<version>.size` (width and height), `failed.json` (version → reason; read once per user and kept in memory, since only this server writes it). Only names that are a version (16 hex characters) are read or written. Written with `common.WriteFileSafely`. The disk guard: below 10 % free on the data disk (`diskfree_unix.go`; elsewhere it cannot be read and does nothing, said once in the log) no new copy is kept; sizes still are. `RemoveUnused` removes only copies and sizes, and entries of the list.
- **Removal.** `internal/ui/display_copies.go`: at start-up and every 24 hours, for every user on sync 1.5, `display.RemoveUnused` with the whole library (`PageSources(uid)`, one reading of it). A document in the trash is still in the library, so its copies stay.
- Not yet: the setting to turn keeping off (DC3b), pages made ahead (DC4).
- Tests: `display/imports_test.go` (the rule, both ways, by asking Go for every dependency); `display/pages_test.go` (display from a document held in memory, with no sync structure; the version and its three parts; the two kinds of failure; a crash; the drawing record); `rmformat/format_test.go` (running out of time is reported as such, for a format with its own reader and for one without); `exporter/pagesize_test.go` (page sizes as numbers); `internal/pagetests` (both sides together: each page's display copy against that page of the export, on two screens; a page with nothing written; a page that cannot be read; a page file missing from storage; unknown page; changed version; PDFs and folders; an uploaded notebook through the real storage); `ui/page_handlers_test.go` (each answer and its `Cache-Control`; a backend of another way of syncing that has a page source is used as is).

## Handwriting recognition (Convert to text)

- Tablet: `POST /convert/v1/handwriting` (and `/api/v1/page`) → `handleHwr` (`internal/app/handlers.go`) → `hwr.HWRClient.SendRequest` (`internal/hwr/client.go`). The body is forwarded unchanged; the reply is JIIX.
- Signed with HMAC-SHA512 (application key + HMAC key); sent to `<RMAPI_HWR_HOST or https://cloud.myscript.com>/api/v4.0/iink/batch`. `RMAPI_HWR_LANG_OVERRIDE` rewrites `configuration.lang`.
- The tablet is offered the feature only when both keys are set (scopes `hwcmail:-1 hwc`, `newUserToken`). No web route yet (#96).

## Email

- `RM_SMTP_*` variables in `internal/config/config.go`. Without a server: log `smtp not configured`, no `mail:-1` scope for the tablet.
- Tablet: `POST /api/v2/document`, `POST /share/v1/email` → `sendEmail` (`internal/app/handlers.go`), multipart form `to`, `from`, `subject`, `html`, `attachment`.
- `internal/email/smtp.go`: TLS from the start by default; with `RM_SMTP_FROM` set, that is `From:` and the account email goes into `Reply-To`.
- Wire format and answers: `docs/protocol.md` section 9.2. Other device services (passcode reset, Read on reMarkable, integrations, sync 1.0) are in sections 5 and 9; integration providers live in `internal/integrations` (one file per provider; `integrations.go` maps provider names and lists folders with `visitDir`).

## Screen share

- The firmware's own screen share. Rooms: `internal/screenshare/rooms.go` (`RoomManager`). Tablet signalling over REST (`/screenshare/v1/rooms/...`, `internal/app/handlers.go`) and MQTT (`internal/mqtt/broker.go`).
- Web: group `/ui/api/screenshare` (`internal/ui/routes.go`), handlers in `internal/ui/handlers.go`, relayed to the tablet through `hub.NotifyScreenshare`.
- Browser: `ui/src/pages/ScreenShare/index.jsx`; frames over a WebRTC data channel, reassembled (`FrameAssembler`) and inflated with `pako`. Wire format in `docs/protocol.md` section 10.

## Web interface: layout, theme, icons

- Navigation bar: `ui/src/components/Navigation.jsx`, react-bootstrap `Navbar`, build version next to the brand; layout in "Web UI styles and layout (S1)".
- Screen Share (`ui/src/pages/ScreenShare/index.jsx`, `ScreenShare.module.scss`): not in fullscreen, the page fills the page area as a column and the tablet's screen fits the box that is left, whole (`container-type: size`; the canvas's `max-width` / `max-height` in `cqw` / `cqh`, swapped when turned a quarter), so the page never scrolls for it. Fullscreen covers the whole window and keeps its own sizes (`topPad` and `pad` are room for its own buttons); neither mode depends on the top bar's height. Fit options: #126. Test: `screenshare.spec.js` replaces WebRTC with a stand-in tablet that sends its opening message (screen size).
- Documents page: folder sidebar and content; see "Web UI styles and layout (S1)".
- Colours: the app's own theme is in `ui/src/theme.scss` (dark; accent `$action`), compiled in as the defaults of the `--app-*` CSS variables every stylesheet reads, so a theme from the lab can replace them while the app runs (below). Font: system stack, as `--bs-body-font-family` (`ui/src/index.css`). Icons: `react-icons`; file and folder icons in `ui/src/pages/Documents/FileIcon.jsx`.
- Pages: `ui/src/pages/` Documents, Integrations, Connect, ScreenShare, Admin, Profile, Login, Home.
- UI lab (#165): `ui/ui-lab.html` with its script `ui/src/lab/lab.js`, a second page of the web build (no React), served at `/ui-lab.html` (`internal/ui/routes.go`), opened from the account menu ("Appearance lab", new tab). It previews the layout, menus and theme on a mock of the app. The layout is a tree of rows and columns whose leaves are blocks: what a block shows, its name, its place and the anchor are its properties ("Blocks and anchor", below, #328); in Edit mode (switch above the preview; Try uses the preview as the app; Full screen hides the controls) a block is dropped by its handle on an arrow of the dock compass of another block (left, above, below, right; a block's compass shows while the pointer is over it, when tapped, or when an arrow has the focus), and the half where it lands is shaded first; a button or menu item is dragged by itself (pointer, mouse or touch; `placeAt`, `placeItem`, `slide` in `lab.js`): a copy follows the pointer, the preview is drawn again with the item where it would land and the others glide aside. Where it would land is read from the places as they were when the drag began (`mapPlaces`, kept in `drag.map`: the hidden buttons, every toolbar with its groups and items, every dropdown's name, every empty block and group, the lists that are open), never from the preview, which moves the blocks under the pointer (#237: read from the preview, an item held on a menu's name ended beside the menu); a list the preview opens is added as it is first drawn (`noteList`), and the few px between a name and that list belong to the menu; when the page scrolls or changes size under a drag the places are recorded again; dropped outside any toolbar it goes back, on "Hidden buttons" (controls panel) a button leaves the preview and waits there to be dragged back; arrow keys move the focused item, Delete hides a button, Esc cancels. "+ New block" adds an empty block that asks what it shows. The compass of an empty block, of a group, and of a toolbar for a toolbar, has a centre button, "Inside" (an empty block takes over what the moved block shows); the compass of the Page viewer offers the over-the-pages choices of the block being moved. "+ New menu" adds a dropdown ("dd1".."dd99" in a toolbar, its name and items in `layout.menus`, with the account menu's items); `Navigation.jsx` draws dropdowns and the pages in them, items in the account menu above its own entries. Tray: "Hidden buttons". The account menu's own entries (Profile, Appearance lab, Layout, Log out) are menu items kept in `layout.menus.account` by default (`ACCOUNT_OWN`). The items list in the controls says where each item is (`locOf`), shows it (`flash`) and is a place to drag from. A dropdown is named in a box that opens when it is made; it and any block are renamed in place (✎ beside its name, double click or F2; `startRename`, `cleanName` checks it). In Edit every block but the anchor has a × in its handle (`removeBlock`: a toolbar's buttons to Hidden buttons, its menu items and dropdowns into the anchor's toolbar; a group undone, its blocks kept). A row of strips (Path, toolbars, menus) has resize lines like the others (`resizes`, `measure`, `moveSplit`; share in `sz`), a toolbar at least as wide as its buttons, the Path at least 120 px. Shared helpers in `schema.js`: `allOf`, `allBars`, `allNamed`, `cleanName`. The line between two neighbouring blocks that can be sized (parts, and rows or columns of parts; not toolbars, so not the top menu, or the path) is dragged, or moved with the arrow keys, to resize them; the sizes are kept per row or column as weights (`sz`), checked by `cleanTree()`, and dropped when that row or column changes. A row of only toolbars, the top menu and the path is one strip: nothing in it turns vertical, and the top menu and the path fill the rest. In Edit, a field in a toolbar item (the page box) takes no input, so it drags like a button. A block can also go over the pages instead of in the tree (`o` on its node, chosen on the compass of the Page viewer, changed or taken back in the list "Over the pages"): every block but the Page viewer floats (`OVER`), drawn in one stack per place (nine places, `at` on the node, bottom centre by default; dragged by the handle, that list or arrow keys), Properties and Thumbnails also as a card or a cover, the folder tree as a drawer opened by a Folders button (on the path, or in the pages' corner). On the Phone view, as in the app, the folder tree is a drawer, Properties a cover and a thumbnail column beside the pages hides. Each button sits in the left, centre or right group of its toolbar (`align`; a button dropped on a mark joins its neighbour's group). These came back from step 1 after being dropped by mistake (#179) (#165 step 2). Under its title the lab shows its step and its build ("Step 3 (top menu) · build …"): `import.meta.env.VITE_APP_VERSION`, as the app's top bar; "dev" without one (#186); the mock's top menu shows the same build (`BUILD`), never a made-up one. It keeps its settings in the browser (`rmf-ui-lab-3`), and saves and loads presets as JSON files (`format: rmfakecloud-ui-lab/4`: the theme and a layout per kind of screen, LAB step 5e; a `/3` preset's layout becomes the Desktop view; a `/2` preset loads whole, its top menu as the toolbar of menu items; a `/1` preset loads its theme, menus, sizes, library settings and toolbar groups, not its layout). On the lab's Phone view rows are stacked as columns; Desktop, Tablet and Phone each edit their own layout (LAB step 5e). Every value read from a preset file or from the browser's storage is checked by `cleanLayout()` (`ui/src/layout/schema.js`, shared with the app; unit tests `schema.test.js`) against what it may be (colours `#rrggbb`, numbers within the inputs' limits, keys and choices from the known lists); anything else keeps its default, because values reach HTML and CSS on the app's origin. The route sends a Content-Security-Policy (`uiLabCSP`): scripts only from this server (`script-src 'self'`), no requests, nothing loaded from anywhere. It loads nothing from outside the server. It changes the app only through "Use in the app" (below), for the user's account. Browser tests `ui_lab.spec.js`.
- Properties, its columns (#155): name and value side by side, the values at the right of their column, in as many columns as the block's width allows; the columns fill the width; letters and spacing do not change. The rule is shared, `ui/src/layout/fields.js` (`fieldColumns`: columns filled from the top down and equally long, or the last a field shorter; the groups one above the other, sharing their columns so that their values line up, or next to each other; the lowest block that fits; unit tests `fields.test.js`); `layFields` measures the text as drawn and writes the columns, on every render and, by a `ResizeObserver`, while a line is dragged. With several columns and no room a long value is cut at 8.5 em; the whole value is in the field's title. The app draws the same ("Document properties" above).
- Undo and Redo in the lab (beside Edit and Try, and Ctrl+Z, Ctrl+Y): `change` records a step of the design (`hist`, `fut`, 60 at most, not kept over a reload) when something changed; `look` (Edit or Try, the screen, the kind of screen) records none. In Try, Thumbnails that cover the pages close when a page is picked in them (`closesOnPick`, `schema.js`; plan step 5l, part B; the app does not do this yet); Edit opens them again (`editMode`).
- Blocks and anchor (#328): one kind of block, the leaf of a layout's tree, with properties. What it shows: `p`, a part (`PARTS`), another page (`SITES`: Integrations, Connect, Screen Share, Admin, Profile) or `empty`; or `bar`, its buttons. `name`, when the user gives one (else it is called by what it shows); `o` and `at`, over the pages; `hide`; `anchor: true`. The choices are one list, `SHOWS` (`blocks.js`). Blocks may show the same thing, and a layout may have no Page viewer (`p: "pages"`, where the menu opens a page) or several, which show the same page; the lab warns, it does not refuse. `schema.js`: `blocksOf`, `showsOf`, `showIn` (a block shows something else: its name, place and anchor stay), `properties` (the checks, the same for every block), `fills` (the Page viewer and the other pages take the room left). A named row or column (`{d, c, name}`, a block made in the lab before) is read as the block in it, as an empty block, or, of several, as a group, which floats and hides as a whole.
  - The anchor is on for one block (`anchorOf`, `setAnchor`, `anchorBar`: its toolbar, where items without a place go): it stays when another page opens. A layout read from outside keeps the first one; with none, the toolbar holding the name and version, so older layouts keep their top menu. The theme's `nav` is its colour.
  - In the lab: the list "Blocks" (`ROWS`: Shows, Anchor; a row points at its block), the same choice in an empty block (`showsSelect`, `setShows`), and in Try the menu opens sample pages (`openSite`, `UI.site`; `stays`: with a page not about documents open, only the Page viewers and the anchor show; a page that a block shows already is not opened again).
  - The app does not read this yet: it takes the toolbar holding the name and version as its top menu and draws it at the top (`Navigation.jsx`, `LayoutTree.jsx`, `LayoutBars.jsx`), opens the other pages at their own address, leaves out a block that shows one, draws a part that shows twice in one place only, and does not draw a floating folder tree, Path, Properties or group.
- Theme presets (`PRESET`, names and kinds in `PRESET_NAMES`, `ui/src/layout/schema.js`, shared with the app): the lab's first four and 30 more, shown as cards with their colours, dark then light, the one in use marked. `schema.test.js` checks each is complete, allowed by `cleanLayout`, and readable with `contrast` (`ui/src/layout/theme.js`): text 7:1 on its background; text and secondary text 4.5:1, accent 3:1 on the background, panels and top menu (the anchor's colour); that colour darker than the background, clearly so (1.2:1) or as far as the other limits allow.
- The viewer from the layout (LAB step 5b): with "Use in the app" on (`useAppLayout`), `FileViewer` (`File.jsx`) draws the layout's toolbars (`Bar` in each toolbar's place, `FloatingBars`, `ui/src/pages/Documents/LayoutBars.jsx`) in place of `ViewerToolbar`: every toolbar but the top menu, its viewer buttons in order and in their groups (`barGroups`), runs joined as in the lab; floating toolbars in one stack per place over the pages (`.stage`). Which buttons show and what each menu holds come from `buttonShown` and `menuSections` (`schema.js`), shared with the lab; the buttons are the viewer's own (`PageBox`, `Choices`, the handlers of `File.jsx`, exported from `ViewerToolbar.jsx`, whose View menu uses `Choices` too). Not yet: the Properties button (#155), viewer buttons in the top menu (5f D). Without the lab's layout the viewer is unchanged.
- The page from the layout (LAB step 5c): with the lab's layout in use the page is drawn from the layout's tree (`LayoutTree`, `ui/src/pages/Documents/LayoutTree.jsx`): rows and columns, each part in its place (folder tree: `Sidebar`, its own edge hidden; Path: the top line; Pages with floating toolbars and Thumbnails over the pages; Thumbnails as a part), parts sized as in the lab (`size`, `sz`), resize lines between blocks that resize, by mouse or arrow keys (`sizable`, `moveShare` in `schema.js`, shared with the lab); a line let go keeps the new shares in the layout in use (`useInApp`, in `LayoutTree`). One page, one tree (LAB step 5f B): `index.jsx` draws the tree once (`LayoutHost`, `Slot`: an empty place for the Path, the pages, Thumbnails and each docked toolbar, `barKey` and `dockedBars` in `schema.js`; Properties), with the folder tree in its place (not drawn while folded: no empty column); the folder (`Folder.jsx`) or the viewer (`File.jsx`) fills the places (`Fill`, a React portal), so the tree, the folder tree, its search and the Path are not rebuilt when a PDF finishes loading or a folder or a document opens. The viewer tells the page when Thumbnails are shown as a part (`setShown`). The Path and the docked toolbars are filled outside react-pdf's document, so they are not rebuilt when a PDF finishes loading; Thumbnails and the pages inside it (portals keep its context); the document has no box of its own (`.ldoc`: `display: contents`). The viewer's sliding bars on a phone follow its element once drawn (`useHidingBars` takes the element, a callback ref). Not yet: Properties (#155), the folder tree as a drawer over the pages, phone rules (5e).
- One sizing rule (LAB step 5f A): how each block sits in its row or column (`cellOf`: the share a resize line gave it, its own width beside others (a part's size, a box's widest part, `widest`), grows, or its content's size) and the weights of a resize line (`weightsOf`: a block not drawn keeps its weight or its usual width, never 0) and the lowest width a resize line leaves a block (`minOf`: its parts' lowest width, the lab's `SIZES`) are pure functions in `ui/src/layout/schema.js`, used by the lab (`lab.js`) and the app (`LayoutTree.jsx`); neither has its own copy. Both draw a block in one order (`cellOf`'s `mode`: its share, else it grows, a part keeping its own width inside, else its width, else its content's size); the lab's part width comes from `cellOf`. What the app draws is `drawnIn` (`schema.js`): not the top menu (the app's own), not a block over the pages, a part with an element, a toolbar with buttons, a box with something drawn in it; a box with nothing drawn takes no space. Unit tests: `ui/src/layout/sizing.test.js`.
- Thumbnails, one rule (LAB step 5k, `ui/src/layout/schema.js`, read by the lab and the app): the block list marks Thumbnails `hug` (a part as large as the items it holds). `THUMB`, `thumbBox`, `thumbCell` and `hugSize` give the box, the cell and the part's size across the way the thumbnails run; `thumbVars` hands the numbers to both stylesheets (`ui/ui-lab.html`, `Viewer.module.scss`), which write none. `runsAlong`: along a row when stacked with the pages (above or under them) or on a phone, else down a column. `acrossIn`: the number across kept on the block counts only where a stepping line can change it (the part sets its own size and the screen is not a phone's); else one. `hugAt` answers both, which way and how many across, for the block where the layout puts it, over the pages too: the lab and the app read that one answer. Where a block sits is `parentOf` (its row or column and its place there), one function for both. The thumbnail size is the box's side across that way (`thumbBox(size, along)`), and the lab names its slider for that side (`sizeSide`, `lab.js`); the slider is live (`sliding`: the controls are not drawn again while it moves; `slideEnd` ends a slide, with no timer: the pointer let go or taken away, a key, the focus leaving) and keeps the keyboard (the controls, drawn again, give the focus back to the control that had it). `hugs` and `resizes`: such a part takes no share where it sets its own size; `cellOf` gives it a width, or a height (mode "height"), and marks it `hug` (the drawings keep it under half of its box). Stacked with another part in a column without the pages it fills the column instead (as many per row as fit, the column no wider for a number across kept elsewhere) and shares the column's height. Over the pages the room around the thumbnails is the rule's edge in both stylesheets, and a card's width is the rule's (`partWidth`), on the card itself. Not reached by the rule (plan step 5k, "Known limits"): Thumbnails held with other blocks in a row or a block of their own. `linesOf` says which line stands in each gap between two drawn blocks: a share line (and the two blocks it changes: a hug part between them is stepped over), a stepping line beside a hug part (on its side that faces the pages), or none; `moveSteps` gives the whole number across for a stepping line (never more than half of the box, at most six). The number is `across` on the block in the layout's tree (`cleanTree`). `ui/src/layout/scrollbar.js` (`barWidth`) measures the thickness of a scroll bar that takes room; the rule adds it to the part (`ctx.bar`), and the thumbnails' scroll bar is always there (`overflow: scroll`). The lab (`leafHTML`, `nodeHTML`, the `.split.step` handlers, `lab.js`) and the app (`LayoutTree.jsx`: `StepLine`, `Split` with the blocks it is given; `File.jsx`: `Thumbnails`) draw what the rule says. Tests: `ui/src/layout/sizing.test.js`; `test/e2e/tests/thumbs.spec.js` (lab and app on each side of the pages, the app at a desktop's, a tablet's and a phone's width, run in Chromium with and without scroll bars shown: project `chromium_bars`, a job of its own).
- The library from the layout (LAB step 5d): with the lab's layout in use and a folder open, `Folder` (`Folder.jsx`) fills the same tree (the viewer's buttons are not shown there; the library's toolbar is, below): the Path in its place, the folder in the pages' place. The layout's `lib`: List or Grid (the switch writes it into the layout in use); the grid's card width (`card`, `FileList.scss` `.filegrid-sized`). Without the lab's layout the library is unchanged.
- The library's toolbar (#256, step 2, second part): the library's buttons are blocks (`LIBBTN` in `blocks.js`, page `library`), each with the id of the function it calls; `SELBTN` are those of a selection. They sit in a toolbar of the tree (`DEFTREE`), go in any toolbar or menu, and are kept in `hidden` when taken out. `shownOn` (`schema.js`) says what a toolbar shows on each screen (the library's toolbar only with the list on the screen; Upload placed in another toolbar also with a document open; a selection's buttons with a selection, always in the lab's Edit). `withLibrary` reads an older layout: its `lib.bar` (top, bottom, float) becomes the place of that toolbar, its `lib.sel` "none" hides the selection's buttons; `lib` now holds `view` and `card` only. The lab draws it (`item`, `lab.js`). The app draws it like any toolbar (`barIds` in `LayoutBars.jsx`, `library` in `MenuItems.jsx`), and so are its buttons in the top menu or in a menu; `barShows` adds Empty Trash to it while the Trash is on show (to the top menu when no toolbar has a library button); in the Trash, Move to… is Restore and Move to Trash is Delete permanently, in a toolbar and as a line of a menu. A floating one: `useFloatRoom` keeps the room under the list for the last items.
- Who does the library's functions (#256, register `ui/src/layout/actions.js`), each written once: the documents page (`index.jsx`) for Upload, New folder (`NewFolder.jsx`) and Empty Trash, into the folder on show or the open document's; `Folder.jsx` for the selection and list or grid; `File.jsx` for the open document (Rename opens its name in the Path; after Move to Trash its folder shows). Move, Trash, Restore and Delete are one hook, `useItemActions.jsx`, for both. The app's own bars (`Folder.jsx`, `ActionBar.jsx`, without the lab's layout) call the same code.
- The block list (LAB design step 2, `ui/src/layout/blocks.js`): every block the interface has, one entry each: id, kind (part, toolbar, button, menu item), page, name, resize (`fixed`, `fill`, or a width range), default width, the side a hidden part comes back on, over-the-pages choices. The names, sizes, toolbar buttons, over-the-pages choices, "which blocks keep their size" and "where a part comes back" that `schema.js` and the lab read are made from it; nothing else names blocks. Where each block sits by default stays `DEFTREE` in `schema.js` (a place is a position in a tree); `blocks.test.js` checks that the two hold the same blocks and that moving the values into the list changed none of them. The lab's icons stay in `lab.js`: they draw the mock, and most are not blocks. Since LAB step 3 the top menu is a toolbar of the seven menu items (`MENU`); a toolbar holds buttons and menu items alike (`ALLIDS`); `cleanTree` reads a top menu saved as one part (`{p:'nav'}`) as that toolbar and puts back any menu item left out (`keepMenu`), but those the user hid in the lab (`hidden`); `menuGroups(layout)` gives the app's top menu (`Navigation.jsx`) its items in order and in their left, centre and right groups.
- The functions of the interface (#256, `ui/src/layout/functions.js`): the one list of what a button or a menu entry can call (id, name, group, what it needs to work: a page, a document, the list; never a screen or a place), with `canRun` (grey or not), `runsAlone` (runs, or opens a list), `pressOf` (a made item as a button: the value on its face, what pressing it does), the looks and the icon names. Each icon is drawn once (#305), in `ui/src/layout/icons.js`, from the package `react-icons`: the app draws them as components (`MenuItems.jsx`), the lab gets them as text made at build time (`virtual:icon-text`, `ui/vite.config.ts`), so it needs no React; `icons.test.js` checks that names and drawings match. My Files, Trash, Search folders and Sort (#316) are what the folder tree and the list's headings do, by the same code: `index.jsx` and `useSidebar` (`Sidebar.jsx`) for the first three, `Folder.jsx` for Sort, which holds the order for the headings too. Search folders shows the folder tree when it is hidden. A function with `value` shows something and runs nothing (#305); without what it needs it shows "–". The lab draws values (`faceHTML`, `valueRow`); the app does not yet: such an item shows its name. An item made in the lab (`layout.menus.dd1` to `dd99`) has `name`, `look`, `icon` and `items`: the menu items dragged into it and the functions it calls, written `fn:<id>`. `items` may hold another made item's id too (`dd2`), as may the account menu's list: a made item is in one place, never in itself (`schema.js`), and is drawn there as a line (`line` in `MenuItems.jsx`, `madeLine` in the lab): its name runs its one function, or stands over its several. A menu item is in one place; a call may be in many items. `hiddenOf` (`schema.js`) says what the user took out; it is saved with each view as `hidden`, so a layout saved before that list existed gets every menu item back. In the lab: `madeSettings`, and `runFn` for what its mock can do. In the app: whoever does a function registers it once with `useProvide` (`ui/src/layout/actions.js`): the viewer (`File.jsx`), the documents page (`index.jsx`), a folder (`Folder.jsx`): the list is above, "Who does the library's functions"; pages, the lab, the layout choice and signing out work everywhere (`ui/src/components/MenuItems.jsx`). `useMenuItems` draws menu items and made items, the same in the top menu (`Navigation.jsx`) and in any toolbar (`LayoutBars.jsx`), in the viewer and in the library; a page without toolbars shows the toolbars' items in the top menu. A function nobody registered now is grey. The names of the fit, margin and page layout choices are in the same file, for the viewer, the lab and the list. `noWayOut` (`schema.js`) says when a layout has no button left for signing out, the lab or the layout choice.
- The layout in the app (#165 step 3, `ui/src/layout/`): `schema.js` is what a layout is (tree, sizes, menus, library, toolbar groups, theme), its default (`DEF_LAYOUT`), its checks (`cleanTree`, `cleanLayout`) and its preset file format (`presetOf`, `fromPreset`; format `/4`: one theme and a layout per kind of screen, `{theme, views: {desktop, tablet, phone}}`; `/3`, `/2` and `/1` presets give their one layout to desktop); pure, shared by the lab and the app. `store.js` keeps the layout the lab hands to the app in this browser (`localStorage` `rmfakecloud.layout`: `{use: "lab" | "default", preset}`), written by the lab's "Use in the app" and by the account menu's Layout choice, read back through `fromPreset`, so a broken or foreign value is ignored and the default stays; changes reach other tabs (`storage` event) and this one (`rmfakecloud:layout` event). `useAppLayout.js` gives React `{use, kind, layout}`: the kind of screen by width (`viewOf`: phone under 768 px, tablet to 1199 px, desktop from 1200 px), followed as the width crosses a line, and that view's layout with the theme (`layoutFor`; a view never made shows the desktop one). The app keeps its own changes (a resize line, List or Grid) in its view (`keepView`, `withView`). LAB step 5e, #227: in the lab, Desktop, Tablet and Phone pick the view edited (`showView`, `settings()` in `lab.js`); the lab opened on a phone starts on its Phone view and its controls open over the preview (Settings), #239. On a phone screen the app follows the lab's Phone view, with the rules shared in `schema.js`: rows stacked as columns (`dirOf`), the folder tree a drawer and Properties a cover (`overOn`), no Thumbnails beside the pages (`hiddenOn`), no resize lines (`resizes`); the screen's kind is read once (`useAppLayout`) and handed to `LayoutTree` (`kind`). A tablet or phone view without a tree of its own is not made (`cleanSettings`). Loading a one-layout preset in the lab says its layout became the Desktop view. Shown: "lab layout" beside the version in the top bar, `data-layout` on `<html>`. Stage 2, the theme: the app's colours and sizes are CSS variables, read by every stylesheet: `--app-b1`, `--app-b2`, `--app-f1`, `--app-f2`, `--app-nav`, `--app-canvas`, `--app-accent`, `--app-hover-fill`, `--app-row-hover`, `--app-focus-ring-width`, `--app-line`, `--app-page-shadow` (defaults in `App.scss` `:root`, from `theme.scss`), `--app-control-height` (default `2rem` where it is read, `Viewer.module.scss`); the font is Bootstrap's `--bs-body-font-family` (`index.css`); `--app-radius`, `--app-font`, `--app-font-size` and the `-rgb` variants exist only with a lab theme; with the lab layout on, `applyTheme.js` writes the lab's values on `<html>` (`theme.js`, pure, unit tests `theme.test.js`; values already checked by `cleanLayout`), sets Bootstrap's scheme from the background's brightness (`data-bs-theme`) and the button style (`data-btn-style`: outline, filled, ghost); `App.scss` maps Bootstrap's colours, corners, font and text size to them under `html[data-layout="lab"]`. Default takes all of it off: the app's own look, unchanged. Fonts are the device's (no outside service): Inter and Source Serif fall back when not installed. The viewer and the library follow the layout since LAB step 5 (below), Properties too. Per user (LAB step 5g): every change is marked pending in this browser and sent by the app to the user's account (`syncSettings` in `store.js`, `useSettingsSync.js`, in `App.jsx` once signed in; server: `uisettings_handlers.go`, `internal/storage/fs/uisettings.go`); at the start of a signed-in session the app takes the account's settings unless a change made here is not sent yet; the lab page makes no requests (its CSP stays), the app sends what it saved. The copy in a browser carries its user (`uid`): another user's is never shown nor sent, sign-out removes it (`forgetSettings`); one sync at a time; settings kept before 5g are sent to an account that has none; the account's are taken again on focus, `visibilitychange` and `online`.

## Device API and notifications

Read on `rebuild` for documentation pass 1 (2026-12-02). The wire format is in `docs/protocol.md` sections 2–6.

- Start: `cmd/rmfakecloud/main.go` reads the config, lets `internal/cli` handle a command if one is given, else `app.NewApp` then `Start`. `NewApp` (`internal/app/app.go`) builds the file storage (`fs.NewStorage`), the notification hub (`hub.NewHub`), the passcode store, the pairing-code store (`NewCodeConnector`), the screen-share rooms, the MQTT broker, and registers three route sets on one gin router: device API (`internal/app/routes.go`), web API (`internal/ui`), signed-URL blob routes (`fs.NewApp`, `internal/storage/fs/app.go`).
- Auth: `authMiddleware` (`internal/app/middleware.go`) parses the user token (`getUserClaims`, `handlers.go`), strips `auth0|` from the user id and stores user id, device id and sync version in the request context. Handlers read them with `userID(c)` and `c.GetString(deviceIDKey)`.
- Tokens: `newDevice` (pairing code → device token), `newUserToken` (device token → user token, scopes from config and the user profile), both in `internal/app/handlers.go`; claim types in `claims.go`; signing in `internal/common/common.go` (`SignClaims`, `ClaimsFromToken`).
- Sync 1.5 calls: `syncGetRootV3`, `syncGetRootV4`, `syncUpdateRootV3`, `blobStorageRead`, `blobStorageWrite` (`handlers.go`) go to `FileSystemStorage.LoadBlob` / `StoreBlob` (`internal/storage/fs/blobstore.go`); `checkFilesPresence` only signs URLs (`GetBlobURL`) and never touches the blobs. `StoreBlob` with the id `root` is the root move: lock `.root.history`, compare generations, append a line, write the `root` file. There is no separate root store. Root reads and moves take `lockRoot` (`internal/storage/fs/rootlock.go`): the requests of this server wait for each other, then a file lock that never waits keeps out another program (#199). The library list cache `.tree` and the viewer positions file are written with `common.WriteFileSafely` (`internal/common/writefile.go`: a temporary file, then a rename), so a reader never meets half a file.
- Server-side changes (web, uploads, Read on reMarkable): `updateTree` (`blobstore.go`) on the cached tree (`GetCachedTree`: `.tree` JSON, refreshed with `HashTree.Mirror`); writes the root index (`HashTree.RootIndex`), then the root move through `LocalBlobStorage.WriteRootIndex`.
- Index files: `internal/storage/models` `hashtree.go` (root index, `parseIndex`, `Mirror`, `RootIndex`), `hashdoc.go` (document index, `IndexReader`, `Line`), `hashentry.go`, `fieldreader.go`.
- Notifications: `hub.Hub` (`internal/app/hub/hub.go`) runs one goroutine (`start`) that owns the client maps and takes additions, removals and notifications from channels (notification channel buffer 5). `connectWebSocket` (`handlers.go`) upgrades the request and calls `ConnectWs`, which runs a reader (ignores input) and a writer (64-message queue, 10 s write timeout) per connection. Senders: `NotifySync` (root moves with `broadcast`, `sync-complete`, device uploads in `saveUpload`, web changes through `backend15.Sync`, `GET /ui/api/sync`), `Notify` (sync 1.0 `DocAdded` / `DocDeleted`), `NotifyPasscodeReset`, `NotifyScreenshare` / `NotifyScreenshareTo`.
- Known issue: in `Hub.send`, a client whose connection is closing can end the loop with `return`, so the other devices of that user may miss that one notification (#128).
