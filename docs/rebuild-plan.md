# Rebuild plan

Everything added to this copy since upstream `962a73b` is treated as **not implemented**.
Each item below is a design to approve before any code is written. Approved designs are
rebuilt on a new branch, `rebuild`, started from upstream, one pull request at a time.

Current state, for reference: 30 merged changes, +9,391 / −613 lines; `ui/src/App.scss`
grew from 276 to 724 lines; the browser tests (`scripts/e2e`) never run on GitHub.

## Rules

1. **Design first.** Every change starts as a design in this file or its issue: what the
   user sees, the approach, files touched, what is removed, tests. The
   maintainer approves it before code is written.
2. **The maintainer merges.** Pull requests are opened, not merged, by the assistant,
   unless the maintainer asks for the merge.
3. **Measured by results, not lines.** Line budgets were dropped by the maintainer
   (2026-11-30). A change is judged by file size (download, binary, image), resources
   (memory idle and under load, build memory), speed and reliability; a change that makes
   them worse needs a stated reason.
4. **Independent review.** Each pull request is reviewed by an agent that did not write
   it; findings are posted on the pull request before the maintainer reviews. Pull
   requests that follow one another are reviewed together in one run (START-HERE rule 3).
5. **Tests on GitHub.** Go tests and browser tests (Chrome, Firefox, WebKit) run on every
   pull request; nothing merges unless they pass.
6. **Stop rule.** If a fix needs a workaround (a special case, an `!important`, a
   timing delay, a "check if a dialog is open"), stop and revise the design instead.
7. **Replace, do not stack.** When an upstream rule or component is in the way, change or
   remove it; do not add an override on top.
8. **One change, one purpose.** No pull request mixes features. Commit messages state
   cause, fix and tests.
9. **The lab first.** The web app's look and layout are designed and built in the UI lab,
   then drawn by the app (START-HERE rule 9 has the details).

## Order

Since 2026-12-22 the order of the work in hand is in START-HERE, Status, "Order of work": guards, then the skeleton, before more features ([#261](https://github.com/jacques-devOPS/rmfakecloud/issues/261), strengthening first). Changed on 2026-12-23 (maintainer): the viewer's thumbnails come before both (LAB step 5k). The table below is the order in which the plan's items were taken up, and stays as the record.

| Step | Item | Why first |
|---|---|---|
| 0 | P1 Process and CI | Rules 4 and 5 need it |
| 1 | R1 Firmware 3.x rendering | Core value; upstream candidate |
| 2 | B1 Bug fixes found in upstream | Closed 2026-12-01: items moved or settled, see B1 |
| 3 | L1–L4 Library | Daily use |
| 4 | S1 Layout (one stylesheet design) | Before more screens are added |
| 5 | V1–V4 Viewer | Depends on S1 |
| 6 | E1 Export pages | Depends on V1 |
| 7 | T1 Thumbnails | Depends on L1 and E1 |
| 8 | DC1–DC4 Display copies, each page on its own | Design approved (#197 merged 2026-12-17), item 1 of "To approve or change"; items 2 to 8 are settled before DC3 and DC4. Found while measuring slow loading (#192) |
| 8b | PP The order the viewer draws in, and thumbnails drawn once (#283) | Cut to its two viewer steps by the maintainer on 2026-12-26; built in #284. Its third step is withdrawn: #285 (small pictures made once and kept), later |
| 9 | LAB Every part of the interface is a block of the lab (#165) | Approved 2026-12-19 (#212); step 1 done (#189, #190). Before DC3b, so that its setting is built as a block from the start |


---

## P1 — Process and CI

- **User sees:** the build version in the navigation bar; failed jobs no longer email.
- **Approach:** remove the five upstream workflows that cannot run here (Go on master, mkdocs,
  CodeQL, Docker Hub, release). One workflow: Go build and test, web build, browser tests in
  Chrome, Firefox and WebKit, with a line count per pull request. Version from git at build
  time. Issue templates. README section on this copy.
- **Files:** `.github/workflows/*`, `.github/ISSUE_TEMPLATE/*`, `Dockerfile` (Node 24,
  version), `Makefile`, `ui/src/components/Navigation.jsx`, `test/e2e/*`, `README.md`.
- **Removes:** 5 workflows and the CodeQL config.
- **Tests:** the workflow itself; a deliberately failing test blocks a pull request.

## R1 — Firmware 3.x notebooks and annotated PDFs render

- **User sees:** notebooks and annotated PDFs from firmware 3.x show in the viewer and in
  PDF export: strokes with pressure, highlighter, highlighted text, typed text; Paper Pro
  page size. PDFs with nothing drawn are passed through unchanged.
- **Approach:** copy the v6 parser (rmc-go, MIT, credited). Scene renderer that draws
  strokes, highlights and typed text with unipdf (already a dependency). Page list from
  `pages` or `cPages`. Device size from `customZoomPage*`.
- **Files:** `internal/rmscene/*` (copied), `internal/storage/exporter/{scene,text,fonts,pdf}.go`,
  `internal/storage/models/archive.go`.
- **Removes:** `logrus.Fatal` in export (returns an error instead).
- **Tests:** render tests on real files from the tablet (notebook, typed text, highlights,
  annotated PDF, Paper Pro); unchanged PDF bytes for passthrough.
- **Upstream candidate:** yes, as its own pull request.

## B1 — Upstream bugs found during use

Reviewed on 2026-12-01 against `rebuild` at `268f0e6` (CT 110, Paper Pro, firmware 3.27.1).
None needs its own pull request now.

| Bug | Status |
|---|---|
| Folders created in My Files cannot receive moved items (#85) | Moved to L1. The cause is still present (`parentId: "root"` stored as is) but only shows once move exists; fixed and checked with L1 |
| Folder tree capped at 25 % height below 769 px (#79) | Moved to S1. On `rebuild` the tree is stacked above the list on narrow screens and the cap keeps the list visible; it goes with the drawer |
| Large PDFs stall in the viewer behind slow proxies | Shelved. A 252-page, 48 MB PDF and the PDF that stalled before both open on CT 110. Reopen if it comes back |
| Upload/convert crash (`logrus.Fatal`) | Done in R1 (#95). The remaining `Fatal` calls run at start-up or in the CLI, none in a request |

## L1 — Selection and actions

- **User sees:** checkboxes easy to hit; select all in list and grid; an action bar for the
  selection: Rename, Move to…, Download, Move to trash; in Trash: Restore, Delete
  permanently, Empty trash. Keyboard shortcuts moved to keyboard navigation (#62).
- **Approach:** one selection model shared by list and grid; one action bar component.
  Server: rename and move in one update call that validates the destination (exists, is a
  folder, not inside itself) and notifies the tablet.
- **Files:** `Folder.jsx`, `FileList.jsx`, new `ActionBar.jsx`, `api.service.js`;
  `internal/ui/handlers.go`, `internal/storage/fs/blobstore.go`.
- **Includes #85:** the server treats `"root"` as My Files wherever a parent is set or
  walked. Check: a folder created in My Files from the web, before and after the fix,
  accepts moved items and shows on the tablet. Folders already stored with parent
  `"root"` are not rewritten; moving one to My Files repairs it.
- **Safety:** permanent delete only for items in the trash; every check runs inside the
  root update, so a change on the tablet at the same moment is checked again.
- **Removes:** upstream's delete-only bar.
- **Tests:** browser: select, select all (list and grid), each action; Go: move validation.

## L2 — Drag and drop

- **User sees:** dropping files from the computer uploads them; dropping items moves them;
  same gesture on the list, the grid, the folder page and the sidebar. Upload button.
  The folder on show is open in the sidebar.
- **Approach:** one drop handler; native drag-and-drop on rows and sidebar folders; moves
  use L1's update call and checks (no server change). The address is the only record of
  the item on show (taken from L4: the sidebar no longer holds documents, so selection
  had to be rebuilt).
- **Removes:** the permanent drop zone; documents in the sidebar (folders only, so the
  sidebar search finds folders only); react-arborist (its react-dnd layer listens on the
  whole window and cancels other drags even when turned off) and react-dropzone.
- **Fixes:** Overwrite after uploading an `.rmdoc` already in the library (broken by L1's
  trash-only delete): the copy goes to the trash, then is deleted.
- **Tests:** browser: upload by drop on the page and on a folder, refused in the Trash;
  move by drop on a list row, a grid folder and a sidebar folder; selection moved
  together; folder onto itself and into its own folder refused; `.rmdoc` overwrite;
  address kept on reload and Back.

## L3 — Order and names

- **User sees:** folders first whatever the sort; name order by default, natural (2 before
  10), last choice remembered; long names on one line with "…"; rename in place
  (right-click a name, or click the name in the viewer).
- **Approach:** one sort for list and grid (`sort.js`); one rename box used everywhere
  (`Rename.jsx`); the breadcrumb moves next to the pages that use it.
- **Removes:** the rename dialog (Rename in the action bar edits in place); the table's
  own sort functions.
- **Tests:** browser: sort cases; rename in place in list, grid, viewer.

## L4 — Back to the folder

- **User sees:** from a document: back arrow, Esc, browser Back; the list returns to the
  document, highlighted.
- **Approach:** the address is already the only source of the current item (done in L2),
  so Back/Forward work without special handling. Back arrow and Esc in the viewer open
  the document's folder (Esc in a rename box only cancels the rename). The document just
  left for its folder gets an accent bar on the left (no change of size) and is scrolled
  into view; opening anything else forgets it.
- **Tests:** browser: arrow, Esc, Esc while renaming, Back, Forward, mark in list and
  grid, scrolled into view.

## S1 — Layout and stylesheet

**Design approved by the maintainer on 2026-12-01. Built on branch `s1/layout`** (how it
works: `docs/architecture.md`, "Web UI styles and layout (S1)"). Choices made while
building, for the maintainer to confirm: the sidebar button sits at the start of the
top line of a folder and of the viewer (one button: folds the column in the wide layout,
opens the drawer on a phone); the viewer's resize watcher is rewritten with the page
sizing (#121). Decided by the maintainer after testing #125 on the phone: the action bar
and column headers stay pinned at every width (option A); tables of records (Users,
Integrations) become cards below 800 px (option A). Open after
the review of #125: (a) Screen Share's canvas lost the global height cap and now follows
its own inline sizes (up to 600 px wide, no height cap); the maintainer asked for fit
options in both the viewer and Screen Share instead: #126, with V1; (b) where scroll bars
take room (classic scroll bars on a desktop), a full viewer toolbar gets a scroll bar and
the page moves down by its height; decided 2026-12-02: nothing changes in S1, settled in
V1 (the maintainer leans to no visible scroll bar: the strip scrolls by swipe, trackpad
or Shift + wheel). Inputs: `docs/ui-styles-findings.md`
(every `!important`, inline style, unstyled button and colour, with file:line), #76, #78,
#79 (phone findings from the earlier line, with causes and checks).

- **Requirement (maintainer):** the UI is made of pieces: top bar, menu, sidebar, viewer
  toolbar, action bar. A theme may remove, move or swap any piece (examples: no sidebar,
  a sliding sidebar, no top bar, a reorganised menu) without breaking any function or any
  other piece. The layout only places areas; what sits inside an area styles itself and
  fits the room it is given.
- **User sees, 800 px and wider:** sidebar resizable (drag its edge) and foldable (a
  button); breadcrumb, action bar and list headers stay at the top while the list
  scrolls; side margins small (the 50 px margins go: the list gains about 100 px).
- **User sees, below 800 px** (all four Fold states): top bar becomes a menu button;
  sidebar becomes a drawer over the list, closed by default, closed after picking a
  folder, always opening with "My Files" fully visible (#79); list rows: the name on one
  line, then size and date on a small line below (option B); no sideways scroll anywhere.
- **Viewer:** the toolbar is its own strip; when it holds more controls than fit, the
  strip scrolls sideways and the page layout does not move. V1 adds buttons inside it.
- **Every page:** pages taller than the window scroll (#78).
- **Approach:** one breakpoint, 800 px, set once in Bootstrap's settings (`md`), so
  Bootstrap and the layout switch together. Stylesheet split by area (frame, top bar,
  sidebar, content; each component's own module). Every function stays reachable without
  the sidebar (breadcrumb and list open folders; drops work on the list and the page).
- **Removes:** the 14 `!important` rules; the inline styles used for layout (including
  both `marginLeft: -12px`); the size rule applied to every `canvas` on every page (scoped
  to the viewer instead); the 25 % sidebar cap (#79); fixed column widths.
- **Not in S1:** colours and button looks: the 12 buttons that look like plain text get
  the fixed look with the themes work (#101); screen share internals.
- **Sizes measured on the maintainer's main phone** (Galaxy Z Fold 8, Brave; #76), browser
  area in CSS px: folded 396 × 532, folded landscape 593 × 312, unfolded 586 × 685,
  unfolded landscape 777 × 494. All are below 800 px.
- **Constraint:** the sizes are checks, not a reason for special cases: one mobile-first
  stylesheet, one breakpoint, nothing per device. Desktop changes only as approved above.
- **Tests:** browser at the four Fold sizes, an iPhone size in WebKit (touch), 1300 and
  1900 px: no sideways scroll; items visible on a phone (≥ 8 where the height allows, at
  least some at 312 px); drawer; pinned bars; a check that fills the viewer toolbar with
  extra buttons and asserts the page layout does not move. Phone projects (Chromium with
  touch, WebKit with touch) are added to CI here. Emulation is not the real browser: the
  check on the phone stays the last step.

### S1 follow-up — sidebar fits the folder names

**Approved by the maintainer on 2026-12-02 (option B).** Wide layout, until the edge is
dragged: the sidebar is as wide as the longest folder name in the whole library (closed
folders included) plus a small margin, between 160 px and 60 % of the page. Worked out
once when the Documents page opens; nothing while browsing changes it (no moving width).
A dragged width wins and is kept; a double-click on the edge fits again. Caveat
(maintainer): very long folder names, to be discussed when it comes up; today they are
capped at 60 % of the page, where names are cut with "…".

## V1 — Viewer toolbar

**Design approved by the maintainer on 2026-12-02** (toolbar option B of the mockups;
Focus mode considered and declined). Built on branch `v1/viewer-toolbar`.

**After testing #135 (2026-12-02):** a revision with visible grouped buttons in two bars
and a hide button was drawn in several mockups; the maintainer kept the approved design
(the short toolbar with the View menu). Two findings from that test are fixed in V1:
every toolbar control has one height, set in one place, and "/ n" is a cell of the page
group (not loose text); the loading text names the file's kind ("Loading notebook…"),
with every control already in place and off, so nothing moves when the file arrives.

The revision is kept below as a layout for future themes and layouts (#101): the pieces,
their places, and the rules a layout must keep.

#### Alternative layout for themes (not built): viewer pieces and their places

| Piece | What it holds |
|---|---|
| Top line | Sidebar button, hide button, back arrow, breadcrumb (always shown) |
| Pages | ‹ › page box "/ n" (always shown, also when hidden) |
| Zoom | − % + (% goes back to the fit) |
| Fit | Whole page, width, height, 1:1 (tablet size, 100 % = real size) |
| Export | Download menu (PDF, .rmdoc) |
| Layout | One page, continuous, two pages |
| Thumbnails | Side column of small pages, on / off |
| Rotate | 90° left, 90° right |
| Page area | The pages; takes all the room left |

| Place | Desktop (800 px and wider) | Phone |
|---|---|---|
| Top bar | Pages, Zoom, Fit, then Export at the right end; group names above the buttons | Pages, Zoom, Export; no names |
| Bottom bar (under the page) | Layout, Thumbnails, Rotate; group names under the buttons (mirror of the top) | Fit, Layout, Thumbnails, Rotate; no names |
| Hidden (hide button on) | Pages only; no bottom bar | Pages only; no bottom bar |
| Loading | Every control in place, off; text names the kind ("Loading notebook…") | Same |

Rules:
- **Shared columns (desktop):** the two bars share one set of columns. Layout starts at
  the same x as Pages, Thumbnails as Zoom, Rotate as Fit. Each column is as wide as
  the wider of its two groups; Export keeps the right end.
- **One control:** every control (button, page box, "/ n", %) has the same height and
  style. A group is controls joined edge to edge; text inside a group ("/ 28") is a cell
  of the group, never loose text.
- **The choice in use** (fit, layout, thumbnails on) is highlighted.
- **Hide button:** at every width, kept after a reload and between documents, like the
  sidebar button.
- **For themes:** each group has a named place (grid area) and the places are set in one
  stylesheet. A theme moves a group to another bar or column, or leaves it out, by
  changing the places only; the groups themselves do not change.
- **Other layouts drawn and declined in V1** (for themes to offer): one long strip
  (option A); controls in a bottom bar on a phone, within thumb reach (option C);
  floating controls over the page (option D); Focus mode, a button that hides the
  toolbar and leaves a floating page counter (declined: "phone focus looks odd").

- **User sees:** the top line (sidebar button, back arrow, breadcrumb) unchanged; one
  toolbar: previous / next, page box ("3 / 12", type a number), zoom − % + (% goes back
  to the fit), a View menu, then export at the end. View menu: Fit (whole page, width,
  height, tablet size 100 %), Layout (one page, continuous, two pages), Rotate,
  Thumbnails (a side column of small pages; a click jumps). 100 % is the page's real size
  (as in PDF readers), so a notebook page shows about as big as on the tablet (settled in
  the review of #135: the first build drew one PDF point as one pixel, about three
  quarters of the real size). Fit and layout are kept in the
  browser. Keys: Ctrl/Cmd + − zoom, Ctrl/Cmd 0 fits, arrows turn pages, Esc back to the
  folder; a key typed in a field belongs to the field. Same toolbar at every width; it
  fits a phone, and if it ever overflows it scrolls with no visible scroll bar (decided
  in S1), so the page never moves.
- **Not in V1:** properties (V2); Screen Share fit options (#126, a small step after
  V1, reusing `zoom.js`); Focus mode (declined).
- **Approach:** `File.jsx` split into `ViewerToolbar`, `PageView` (one page, two pages,
  continuous with only nearby pages drawn) and `zoom.js` (pure functions, unit-tested).
  Fit computed once per document in continuous and two-page layouts. Keyboard in one
  place that decides by where the focus is (no "dialog open" checks).
- **Tests:** unit: zoom and fit; browser: each control, the layouts, the keys, the
  thumbnails, at a phone size and a desktop size.

## V2 — Properties panel

- **User sees:** type, size, pages, dates, folder, tags; book and PDF metadata; tablet
  model, templates, typed text, formats.
- **Approach:** server fills the existing metadata endpoint; panel shows rows that have a
  value.
- **Tests:** Go on a notebook, PDF, EPUB; browser: panel rows.

## V3 — Thumbnail strip — included in V1.

## V4 — Phone viewer — included in S1 and V1 (toolbar on one row, menu within the screen).

## E1 — Export pages

- **User sees:** menu grouped as Whole document (PDF for reading anywhere, .rmdoc editable)
  and Pages (Copy pages to a new document…, Download pages…). Copy creates an editable
  notebook in the same folder that reaches the tablet.
- **Approach:** server: page selection parser; PDF extraction; `.rmdoc` extraction that
  keeps strokes, typed text and templates, cuts the PDF to the pages used.
- **Tests:** Go: selections, notebook page, annotated PDF re-ordered, PDF without page list;
  browser: each menu entry.
- **Not verified yet:** an extracted notebook opened and edited on the tablet.

## T1 — Thumbnails

- **User sees:** page 1 in the grid and, small, in the list.
- **Approach:** the tablet does not upload its thumbnails. The browser draws page 1 from a
  page-1 export and sends the JPEG to the server, which keeps one per document (keyed on
  its pages) for every device; removed on permanent deletion.
- **Tests:** Go: store, key, delete; browser: second device draws nothing.

## DC — Display copies, page by page (#192)

**Approved by the maintainer on 2026-12-17 as far as the four steps and their order (item 1 of "To approve or change"); items 2 to 8 approved on 2026-12-19, as proposed. Built so far: DC1 (merged, #198), DC2 (merged, #200), DC3a (pull request).** It answers
issue #192 (opening a notebook with a lot of handwriting is slow). The project's own
words (in ***bold italics*** where they first matter) each have a line in
`docs/START-HERE.md`, "Words"; ordinary technical words (address, setting, status line,
environment variable) do not. That section came with pull request #196 (the project's
words), now merged. Exact answer formats, field names and
file names are not fixed here: each step's pull request fixes its own and writes them in
`docs/web-api.md`.

### In plain words

- **Today.** Someone opens a notebook in the web viewer. The server compiles a large
  PDF holding all the pages of the relevant notebook (the ***export***), and sends all of
  it to the browser. Only when the whole PDF has arrived can the browser show a page. A notebook of
  36 handwritten pages takes over two seconds and 8 MB, to show one page.
- **With this design.** The browser asks two kinds of questions instead:
  1. "Which pages does this notebook have?" The server answers with the ***page list***.
  2. "Send me this page." The server answers with that page alone, as its own small PDF
     (a ***display copy***). The browser asks this for each page it shows, and for the
     pages just before and after, so that a page turn is ready: in the One page view
     that is 3 requests (the page, the one before, the one after), in the Two pages view
     6, in Continuous a few.
- **The page list** is a short list with one line per page, in reading order. Each line
  holds the page's id, its width and height, and its version. It is **not a table of
  contents** (no titles, no chapters). It also gives the page count (the number of
  lines), and the sizes let the browser lay the view out before any page has arrived.
  Example, a notebook of 3 pages:

  | Page id | Width | Height | Version |
  |---|---|---|---|
  | `fd4c…` | 447 pt | 648 pt | `9a41…` |
  | `0b7e…` | 447 pt | 956 pt | `e07c…` |
  | `c21a…` | 482 pt | 688 pt | `51bd…` |

  The sizes differ because a notebook page grows when the writer goes past the edge of
  the screen. The ***version*** is a short name that changes whenever the page would look
  different; a browser that already holds a page with that version need not ask again.
- **Two more things come after.** The server keeps each display copy once it is made, so
  the second open of a page needs no building, only sending (step DC3). And it makes display copies by
  itself after the tablet has synced, so that in most cases even the first open finds
  them ready (step DC4, the ***background pass***). A page asked for before the
  background pass has reached it is made at that moment (***built on open***).

### Measurements

One real notebook: 36 pages, about 500,000 recorded pen positions. The build 5052987.
Server and browser on the same machine. The browser was Chrome run by a test script,
with a page area of 1911 × 900 pixels.

| What was opened | Server starts answering after | Size sent | Page on screen after |
|---|---|---|---|
| The whole notebook, as today | 1.8 to 2.3 s | 8,045 kB | 2.3 to 2.6 s |
| One page alone, built on open: a page of typed text | 0.04 s | 21 kB | 0.13 to 0.22 s |
| One page alone, built on open: a page of heavy handwriting | 0.15 s | 508 kB | 0.39 to 0.42 s |
| One page alone, built on open: the tallest page | 0.23 s | 700 kB | 0.60 s |
| Any of those three pages, its display copy already kept | 0.003 s | 21 to 700 kB | 0.08 to 0.31 s |
| The page list, worked out by reading all 36 page files | 0.40 s | 3.6 kB | not applicable |
| The page list, already kept | 0.004 s | 3.6 kB | not applicable |

- The "one page alone" rows come from a throwaway experiment, not from merged code: a
  test address that built one page, and could keep the result on disk for the "already
  kept" rows. It showed one page by itself: page turns, the Two pages view, Continuous and page
  thumbnails were not tested.
- The page list takes longer than one page the first time (0.40 s), because every page
  file has to be read to learn its size. Until it is kept (DC3) or made ahead (DC4), the
  first open of a notebook pays that once.
- For comparison, when the whole export is already in the browser (today's flow), a page
  of this notebook draws in 0.05 to 0.37 s. So the browser's drawing is not the slow
  part; building and sending the whole export is.

### Facts the design rests on

Checked in the code on `rebuild`. The code places are for whoever builds the steps.

1. **Each file of a document is stored on its own, under its hash.** A changed page has
   another hash; an unchanged page keeps its hash. The tablet works the hash out and the
   server does not check it. If a tablet ever sent changed content under an old hash, a
   kept display copy of that page would show the old content; this design does not guard
   against that. (Code: `StoreBlob` in `internal/storage/fs/blobstore.go`;
   `internal/storage/models/archive.go`.)
2. **How large a page is.** A page written by firmware 3.x grows with what is written
   beside or below the screen: in the measured notebook, 31 different sizes in 36 pages,
   heights from 596 to 2,447 pt. The size of such a page is known only after reading its
   page file, and also depends on the screen recorded in the document's details. A page
   written by firmware 2.x has one fixed size, 445 × 594 pt, close to the first tablets'
   screen. A page with nothing written has
   no page file and has the screen's size. A PDF's page sizes come from the document
   file. (Code: `internal/storage/exporter/pdf.go`; `Bounds` in
   `internal/rmformat/format.go`; `internal/rmformat/content.go`.)
3. **Every change to a library ends in one place in the code.** A tablet's sync and
   every change from the web (upload, rename, move, delete) end with a root update, and
   all root updates are stored by the same function. How many root updates one sync makes
   is not known. (Code: `StoreBlob` with the name `root`; `updateTree`;
   `docs/protocol.md`, "Gaps".)
4. **A PDF with nothing written on it is sent as the document file, untouched.** (Code:
   `PdfGenerator.Generate`.)
5. **A page file that cannot be read is drawn as an empty page in the export**, with a
   line in the server's log. There are two kinds: the file is damaged or in a format the
   server does not know (it will fail every time), or reading it took longer than the
   server's limit of 10 seconds per page (it may succeed on a quieter server). (Code: `archive.go`; `internal/rmformat/format.go`.)
6. **The server never deletes a synced file.** Deleting a document for good, or emptying
   the trash, takes it out of the library list only. The data folder therefore already
   holds every earlier version of every page. (Code: `internal/storage/fs/library.go`;
   `docs/protocol.md` section 4.3.)
7. **Settings are read from environment variables only**, when the server starts. The
   Admin page holds only the list of users. (Code: `internal/config`.)
8. **Only sync 1.5 stores each page on its own.** Sync 1.0 keeps one packed file per
   document and already keeps its export after the first open. (Code:
   `internal/storage/fs/documents.go`.)

### Decided by the maintainer (2026-12-17)

- The server is a sync tool first. It never changes a page file or a document file, and
  nothing is ever read back from a display copy into them.
- Display copies hold the same coordinates, to the same number of decimals, as the export
  does today. (A change that rounded them to make the PDF smaller, pull request #194,
  was closed.)
- Display copies are made soon after pages arrive on the server; waiting until someone
  opens a page is only the fallback. (This holds once DC4 is built and while the setting
  is on.) The background pass must not overwhelm the server.
- Keeping display copies is an option, and the option says that it takes space.
- Storing and display are separate, and the dependency goes one way: display reads what
  was stored through one doorway and never the other way round, so that a change in how
  tablets sync does not reach the viewer (`docs/START-HERE.md`, "Storing and display").
  Every step of this design is held to it.

### What the user sees when all four steps are built

- **Opening a notebook** (sync 1.5): the page shows in a fraction of a second where
  today it takes seconds (up to about one second in the worst case measured: a first
  open before the background pass has reached a heavy notebook). This holds for the first page and for the last page read
  (#162, keep the page after a reload). Expected from the measurements above; to be
  measured in DC2, also on a phone.
- **PDFs, EPUBs and all sync 1.0 documents** open as today.
- **Download PDF and Download .rmdoc** are unchanged.
- **Admin** gains, for the whole server (not per user):
  - from DC3, a setting, **Keep display copies of pages** (on / off). Text under it:
    "Pages open faster. The server then needs more disk space: for handwritten pages,
    about as much as the page files already take (measured on one notebook)."
  - from DC4, a status line. While the background pass has work:
    `Background pass: 212 / 480 notebooks (3,140 / 7,900 pages). Display copies: 1.2 GB.`
    When it has none, the first part reads `Background pass: up to date.` Pages that
    could not be built are counted in a third part (`3 pages could not be built.`) and
    do not hold "up to date" back. The numbers are for all users together. A notebook
    counts as done when each of its written pages has a kept display copy or is counted
    as "could not be built"; pages with nothing written are not counted. With the
    setting off the line reads `Background pass: off.`; while the disk guard holds,
    `Background pass: paused, the disk is nearly full.`

### The steps (one pull request each, in this order)

**DC1 — The server can send the page list of a notebook, and any single page of it.**

- What a person gets: nothing changes on screen. Two new addresses exist for DC2 to use.
- `GET /ui/api/documents/:docid/pages` answers with `byPage` and, when it is true, the
  page list. `byPage` is true for a notebook of a sync 1.5 user. It is false for a PDF,
  an EPUB and every document of a sync 1.0 user: those keep today's flow.
- `GET /ui/api/documents/:docid/pages/:pageid?v=:version` answers with the display copy
  of that page. The address carries the page's id (not its number in the notebook) and
  its version, both taken from the page list.
  - If a sync has changed the page since the list was sent, the version no longer
    matches: the server answers "changed", and the viewer asks for the page list again.
  - A successful answer at one address is always the same picture, so a browser may keep
    a successful answer for as long as it likes. "Changed", "not found" and errors must
    not be kept by a browser.
- The version of a page is worked out, not stored: a short fingerprint of three things,
  the hash of its page file, the screen, and the ***drawing version*** (a number in the
  code, raised by hand whenever a change makes pages look different). For a page with
  nothing written: of the screen and the drawing version. Nothing else changes how a
  page is drawn today; if that ever changes (for example page templates drawn behind
  the handwriting), the new thing joins the version. Two pages with the same version
  look the same.
- In the page list, a page whose file cannot be read has the screen's size and is marked
  as unreadable; the list itself still succeeds.
- A display copy is made by the same code that makes the export, given one page. For a
  page whose file can be read, it looks the same as that page of the export.
- A page whose file cannot be read: the address answers with an error and the reason. It
  never answers with an empty page. (The export keeps drawing such a page empty, fact 5;
  that difference is intended: a single page can say "failed", a PDF compiled from all the pages cannot.)
- An unknown page id: "not found".
- Nothing is kept yet: each request builds its answer.
- Files, as built: the doorway, `internal/doorway` (a package that imports nothing);
  the display code in a new package `internal/display`; the sync 1.5 side of the doorway
  in `internal/storage/models/pagesource.go` and `internal/storage/fs/pages.go`; the
  routes in `internal/ui/page_handlers.go`, which backend can open documents for display
  in `internal/ui/backend_pages.go`; tests that need both sides in `internal/pagetests`.
  In upstream files: two lines in `internal/ui/routes.go`; one method added to an
  interface in `internal/ui/ui.go`; and the lines that work out the size of a notebook
  page moved out of `internal/storage/exporter/pdf.go` into
  `internal/storage/exporter/pagesize.go`, unchanged in what they do, so that the export
  and the page list share them. Also `rmformat.ErrTimeout`; `docs/web-api.md`;
  `docs/architecture.md`; `docs/START-HERE.md` ("Storing and display").
- Tests (Go): for each readable page of a notebook, the display copy has the same page
  size and the same drawing commands as that page of the export; the page list has the
  export's page sizes; a page with nothing written; an unknown page id; a version that
  no longer matches; a page that cannot be read; `byPage` false for a PDF and for a
  sync 1.0 document.

**DC2 — For notebooks, the viewer asks only for the pages it shows.**

- What a person gets: a notebook opens quickly in every view.
- The viewer asks for the page list. If `byPage` is false it works as today. If true:
  - It asks for the last page read as it does today
    (`GET /ui/api/documents/:docid/position`), at the same time as the page list, and
    lays the view out from the page list.
  - It asks for the pages on screen: one in One page, two in Two pages (both at the same
    time), and in Continuous the pages inside the visible area plus one visible-area
    height above and below (as today's viewer already draws).
  - It asks ahead for the pages a page turn would show: in One page, the page before and
    the page after; in Two pages, the pair before and the pair after (pairs are formed as
    today: pages 1–2, 3–4, and so on). Pages asked ahead are ordinary page requests.
  - Page thumbnails use the same display copies, drawn small: each thumbnail in view
    asks for its page, unless the browser already holds it.
  - A page that answers with an error shows "This page could not be shown" in its place;
    the other pages are not affected.
- The largest-page fit (#169: in Two pages and Continuous the zoom fits the widest and
  tallest page) is worked out from the page list, instead of asking every page.
- Selecting and copying text (#159) and Select all (#184) keep working exactly as today,
  including across the pages on screen in Continuous. The existing browser tests for it
  (`textselect.spec.js`) must pass without being changed. This is expected to hold
  because the browser selects text across the whole page area, whichever PDF each page
  came from; if the tests do not pass, this step is not merged and the design comes back.
- Removed: for notebooks of sync 1.5 users, loading the whole export in the viewer.
- As built, beyond the lines above:
  - A document whose library type is `pdf` or `epub` is not asked about: it loads the
    export at once, with no extra request. Any other document is asked for its page list.
  - A notebook without a page, and a page list that cannot be fetched, fall back to the
    export, as before.
  - The pages asked ahead are asked for only once the pages on screen have arrived, the
    page after before the page before, so they never compete with the page being shown.
  - Each page is a document of its own in the viewer. A quick page turn right after
    opening crashed the first version (the viewer swapped the file under a page still
    being drawn); the tests found it, and each page now has its own instance.
  - On a page turn the new page's box is empty until its PDF is drawn (0.13 to 0.16 s
    measured on a desktop when asked ahead). The box keeps its size, so nothing moves.
  - Several page requests at the same moment read the library list safely since #202
    (root reads and moves wait for each other; the review of #200, this step, found the real cause).
  - A page still "changed" after the page list was asked for again shows the line: a
    page the tablet keeps writing on cannot make the viewer ask without end. Once a page
    has arrived, a later change to it is asked for anew.
- Measured with the real 36-page notebook, the viewer of this step against the build
  before it (first page on screen after the click):

  | | Before (the export) | DC2 |
  |---|---|---|
  | Desktop, fast network connection, page 1 | 2.3 to 2.6 s | 0.6 to 0.7 s |
  | Desktop, the last page read is page 35 | 2.3 to 2.6 s | 0.6 s |
  | Desktop, the last page read is a heavy page | 2.3 to 2.6 s | 0.9 s |
  | Desktop, Two pages; Continuous | not measured | 0.8 s |
  | Phone conditions (sharp screen, slow processor), 7 Mbit/s | 12.9 s | 2.2 to 3.1 s |
  | Phone conditions, fast network connection | 2.4 s | 0.7 s |
  | A page turn (One page) | not measured | 0.13 to 0.16 s desktop; 0.27 to 0.54 s phone conditions |
  | Sent to the browser to show the first page | 8,045 kB | 235 kB (page 1) plus 5 kB (the page list) |

  Phone conditions are emulated in a desktop browser, not a real phone. Nothing is kept
  on the server yet (DC3), so each page is still built when asked for.
- Files: `ui/src/pages/Documents/File.jsx`, `PageView.jsx`; `docs/architecture.md`.
- Tests (browser, desktop and phone sizes): a notebook with pages of different sizes in
  each view and each fit; going to a page by typing its number; opening at the last page
  read; page thumbnails; text selection; a page that answers with an error; that only
  the pages listed above are asked for. The test also writes the time from the click to
  the first page into its report, so the gain is on record.

**DC3 — The server keeps display copies.**

- What a person gets: a page opened once opens almost at once from then on, on every
  device; and the setting in Admin.
- What is kept, in the user's folder: one file per display copy, and one small file per
  page holding its size (the page list is put together from these; a size file is a few
  bytes). Each is stored under the page's version alone, so two pages that look the same
  share one copy. So a page whose page file changed, a notebook moved to another
  screen, and a server upgrade that draws differently each lead to a new copy; the old
  one is no longer used.
- A page with nothing written is not kept: making it takes almost no time.
- The size of a page that could not be read (it is in the page list with the screen's
  size) is not kept either: under the same version, the page may be read next time.
- A page that could not be built is never kept. If its file is damaged or in an unknown
  format, its version is written, with the reason, to a small list in the user's folder.
  While it is on that list the server answers with the stored error without trying
  again, so a bad page is not rebuilt at every open. A new version (the page changed, or
  an upgrade raised the drawing version) is tried afresh. A page that failed only
  because reading took longer than the time limit is **not** put on the list: it is
  tried again the next time it is asked for or the background pass runs. This list is
  the one thing that exists whether the setting is on or off; the removal below also
  drops its entries that belong to no page any more.
- A page is never built twice at the same time: a second request for a page that is
  being built waits for the first and receives its result.
- Files are written under a temporary name and then renamed, so a half-written file is
  never read.
- **The setting "Keep display copies of pages".** On: as described above. Off: no display
  copy and no size is kept, every page and every page list is built on open, and those
  already kept are deleted for all users, in the background after the setting is saved,
  so the disk space comes back. Proposed default: on.
- **Removing copies that are no longer used.** At start-up, and once every 24 hours, the
  server deletes the kept display copies and sizes whose version belongs to no page of
  any document in that user's library. A document in the trash is still in the library,
  so its copies stay until it is deleted for good. A copy stored less than an hour ago
  is never removed, so a page that arrived a moment before is safe. This deletes display copies only; it
  never deletes a synced file. It is the first code in this server that deletes files
  because nothing uses them, so its tests are listed one by one below.
- **The disk guard** (always on, no setting of its own): while less than 10 % of the disk
  that holds the data folder is free, no new display copy is kept (sizes, a few bytes
  each, still are). The free space is read before each copy is stored. Copies already
  kept stay and are used; a page without a kept copy is built on open. The disk guard
  only stops display copies from filling the disk; it cannot promise that a sync never
  runs out of space. On a system where the
  server cannot read the free space, the disk guard does nothing, and the server's log
  says so once.
- Files: new files in `internal/storage/fs`; in `internal/ui`, two addresses to read and
  to save the setting, described in `docs/web-api.md`; the setting in
  `ui/src/pages/Admin`.
- Tests (Go): a copy is stored and used again; a changed page file, another screen and a
  raised drawing version each give a new copy; a failed page is not kept and not built
  again, then is built again under a new version; two requests at once lead to one
  build; removal deletes a copy no page uses, keeps a copy used by a document in the
  trash, and never touches a synced file; the disk guard, with the free-space reading
  replaced by the test; turning the setting off deletes the copies. Test (browser): the
  setting in Admin.

- As built, DC3 is two pull requests (approved 2026-12-19): DC3a keeps display copies,
  always on; DC3b adds the setting in Admin and the file it is saved in.
  - One build per version at a time is a few lines of this project's own (`once` in
    `internal/display/kept.go`), not `golang.org/x/sync/singleflight` as approved: the
    module's checksums cannot be fetched from the environment the pull request was
    written in, and a dependency without its official checksums would fail the build.
  - Removal runs at start-up and every 24 hours; "after each background pass" comes
    with DC4.

**DC4 — The background pass: display copies are made ahead.**

- What a person gets: a notebook synced from the tablet opens quickly the first time
  too; and the status line in Admin.
- **When it starts:** for each user, 5 seconds after that user's root update, counted
  again from each further root update of that user, so the several root updates of one
  sync start it once. A root update that comes during a run is handled the same way
  when its 5 seconds are over. Also at start-up
  and when the setting is turned on, which is how the notebooks already stored are
  covered and how work lost in a restart is picked up. One "run" lasts until the queue is empty.
- **What a run does:** for every sync 1.5 user, it compares the versions of the pages in
  the library with the versions kept, and puts in the queue the pages that should have a
  kept copy and have none. Pages with nothing written (never kept) and pages on the
  list of failed pages are left out. One worker for the whole server builds them one page at a time.
- **Order of the queue:**
  1. The sizes of every page of every notebook. This reads each page file once (about a
     hundredth of a second per page in the measurements) and makes every page list ready.
  2. The display copy of page 1 of every notebook.
  3. All remaining display copies.
  Within each of the three, notebooks go by the date they were last changed, the most
  recent first, and the worker takes one notebook from each user in turn, so one user's
  large library does not hold up the others.
- **A reader always comes first.** A page that the viewer asks for (shown or asked
  ahead) is not put in the queue: it is built by the request itself, at once. The worker
  does not stop for it; both run side by side. The one case where a reader waits is
  when the worker is building that very page: the request then waits for it (a fraction
  of a second) instead of building it twice. The rest of that notebook then moves to the
  very front of the queue, ahead of all three parts of the order above.
- **A tablet always comes first.** While the server is answering a tablet's sync request,
  the worker starts no new page (the page in hand, a fraction of a second, is finished).
  A sync never waits for the background pass and never fails because of it. So that
  many tablets syncing without a break cannot stop the pass for good, the worker waits
  at most 2 seconds at a time and then builds one page before waiting again.
- A page that cannot be built is put on the list of DC3 and skipped.
- The background pass runs only while "Keep display copies of pages" is on, and stops
  while the disk guard is holding. While stopped by the disk guard it looks at the free
  space again every 10 minutes and goes on when there is room.
- The removal of DC3 also runs at the end of each run.
- Where it attaches to the existing code: one call in the function that stores the root
  (fact 3), and one counter where tablet requests enter the server
  (`internal/app/routes.go`). Apart from the address lines each step adds to
  `internal/ui/routes.go`, the changes of DC1 listed there (one method in
  `internal/ui/ui.go`, the page-size lines moved out of
  `internal/storage/exporter/pdf.go`), and the viewer's files in DC2, these two are the
  only changes to upstream files. Both are on the storing side: they must only tell the
  background pass that something happened, through a notice that knows nothing about
  display ("Storing and display").
- Files: new files in `internal/storage/fs` and `internal/ui` (an address for the status
  line, described in `docs/web-api.md`); the status line in `ui/src/pages/Admin`.
- Tests (Go): the order of the queue; several root updates start one run; no new page
  starts during a tablet's request; a failing page; a restart; two users in turn; a page
  opened during a run is answered without waiting for the queue. Test (browser): the
  status line.

### Later, each needing its own design

- **PDFs with handwriting.** Idea: per page, a handwriting layer drawn over the page
  taken from the document file, so that the document file is not copied into the cache.
  Not tested.
- **Library thumbnails** (plan step T1, where the browser draws page 1 and gives the
  picture to the server): the display copy of page 1 could be what the browser draws
  from.
- More than one worker; a limit, in GB, on the space display copies may use.

### Estimated cost of the background pass

The background pass has never run; these are estimates. Building single pages of the
measured notebook took 10 ms for the lightest page, 55 ms for a median page and 205 ms
for the slowest (inside the server, without sending). At the median, that is about one
minute per 1,000 pages on one processor core. Memory is expected to be that of one page
at a time; not measured.

### To approve or change

All eight approved: item 1 on 2026-12-17, items 2 to 8 on 2026-12-19, as written below.

1. The four steps and their order; notebooks of sync 1.5 users first, PDFs with
   handwriting later.
2. **Where the setting is saved.** It would be the first setting that can be changed
   while the server runs. Proposed: a small file in the data folder, written when the
   setting is changed in Admin. An environment variable gives the value only as long as
   that file does not exist.
3. The setting's text; its default (proposed: on); that turning it off deletes the kept
   display copies.
4. The disk guard at 10 % free, in place of a limit in GB.
5. The background pass: one worker for the whole server, the order of the queue, and
   that it starts 5 seconds after a root update.
6. **A page that cannot be built** is not tried again until it changes or the server is
   upgraded, unless it failed only by running out of time, in which case it is tried
   again. In the viewer it shows "This page could not be shown"; in Download PDF it stays
   an empty page, as today.
7. **The worker gives way to tablets, but not for ever:** it waits at most 2 seconds at a
   time, then builds one page.
8. Unused display copies are removed at start-up, every 24 hours and after each run of
   the background pass; never one stored less than an hour ago.

### Open points

- **Disk space.** "About as much as the page files already take" comes from one notebook
  (about 8 MB of display copies for about 8 MB of page files). Other pens and typed text
  are not measured. The server also holds every earlier version of every page
  (fact 6), and display copies exist for the current pages only; so on a server that has
  been syncing for a long time, the display copies are a small part of the data folder.
- **Page thumbnails of heavy pages.** A thumbnail uses the full display copy, up to
  700 kB for the heaviest page measured. Whether that is acceptable for a long notebook
  with thumbnails open is to be measured in DC2.
- **The tablet may record a page's size itself**, in a part of the page file that the
  server skips today ("scene info", `docs/protocol.md` section 7.3). If so, page sizes
  could be read faster. A guess, to check on real files.
- **Reading a user's library list.** The function that reads it may rewrite a small
  file, and nothing stopped two readers from doing so at once. The main cause, a root
  lock that never waited, is fixed by #202 (root reads and moves wait for each other); what is left is on #199 (library list
  cache), to settle before DC4, whose background pass reads the list too.
- **Raising the drawing version** rests on a person; a test (`internal/display`) fails
  when fixed test pages are drawn differently while the number stays (their drawing
  commands, size or opacity). It does not see a change in how the embedded fonts are
  written, and it also fails when the same picture is written with other commands (for
  example after an upgrade of the PDF library): the cost is one needless raise.
- **Pull request #195** (the export's pages are compressed several at a time): still
  useful for Download PDF. It has nothing to do with the background pass.
- **Not measured:** a phone, a slow connection, page turns, the Two pages view,
  Continuous, a large library, PDFs with handwriting.

## PP — The order the viewer draws in, and thumbnails drawn once (#283)

**State (2026-12-26).** Proposed and approved by the maintainer ("approved"), then
reviewed by an agent that did not write it (report and answers on
[#284](https://github.com/jacques-devOPS/rmfakecloud/pull/284)). After the review and the
findings of the same day, the maintainer cut it to its two viewer steps ("YEs", to
"build step 1 and step 2", shown to him as before-and-after pictures). Both are built
in #284, and were corrected after the independent review of the code ("As built").

The third step of the first text is withdrawn. It had the server keep pictures that a
browser drew. The review showed it could keep a wrong picture (findings 1 to 4), and the
idea under it was wrong: a browser drawing a whole page to make a thumbnail. What
replaces it is
[#285 (page thumbnails are whole pages drawn by the browser; no small picture is made once and kept)](https://github.com/jacques-devOPS/rmfakecloud/issues/285),
logged for a later iteration on the maintainer's word. Until then a thumbnail is still
drawn by the browser from the page, but once, a few at a time, after the page shown.

It answers issue
[#283 (the page shown stays white for seconds when Thumbnails are being drawn at the same moment)](https://github.com/jacques-devOPS/rmfakecloud/issues/283).
The words are in `docs/START-HERE.md`, "Words" (***page picture***).

### In plain words

- **Before.** The viewer turned a page's file into a picture each time it needed one,
  and kept none.
  - With the fit "Width", closing or opening the folder tree changes the zoom. The page's
    picture was removed first, then made again: the page was white meanwhile.
  - Opening Thumbnails drew every thumbnail near the window, all at once (44 on a wide
    screen). Closed and opened again, all were drawn again.
  - The page and the thumbnails were drawn in turns, a slice each. The page shown had no
    priority and, being the largest, was done last.
  - To draw one small thumbnail of a scanned page, the whole scan is unpacked. 44 at
    once took the browser tab from 0.3 GB to 3.4 GB of memory.
- **With this step.**
  1. **The page shown is drawn first.** Thumbnails wait while a page is being drawn, and
     are then drawn two at a time, the ones on screen first.
  2. **The page's last drawing stays.** While a page is drawn again at another zoom or
     turned, its last drawing stays on screen, stretched or turned to the new place,
     until the new one is ready.
  3. **A thumbnail is drawn once.** Its picture (a ***page picture***) is held by the
     browser for as long as the document is open. Closing and opening Thumbnails, or
     changing their size, shows them at once.
- **What it is not.**
  - Nothing is kept after the document is closed, and nothing goes to the server. The
    next opening draws the thumbnails again (once). Removing that is #285.
  - No picture of the full-size page is kept. A page is drawn once for each zoom it is
    shown at, with its last drawing on screen meanwhile.
  - It does not change how a document is loaded.

### Measurements

Before: build `8ffe5fa`. One document of the maintainer's (a PDF of 276 pages, 15.7 MB,
each page one large scan, pen strokes on 11 pages), his layout (the folder tree beside
the pages, Thumbnails in a row under them, thumbnails of 92 px). Chrome run by a script,
window 1900 by 900, screen density 1, a machine with two processor cores. The logs of
the "before" rows are with the throwaway scripts, not in the repository; the times are
in #283.

| What | Before | With this step |
|---|---|---|
| The page drawn again after the Folders button, nothing else being drawn (page 16, with pen strokes) | 0.36 to 0.58 s, white meanwhile | 0.37 to 0.80 s, its last drawing on screen meanwhile |
| The same at the moment Thumbnails are opened for the first time (page 16) | 5.7 to 7.5 s, white meanwhile | 0.8 to 1.2 s, its last drawing on screen meanwhile |
| The same, page 3 | 0.8 to 1.3 s, white meanwhile | 0.7 to 1.1 s, its last drawing on screen meanwhile |
| The same with Thumbnails open and drawn (page 16) | 0.35 to 0.48 s, white meanwhile | 0.37 to 0.52 s, its last drawing on screen meanwhile |
| Thumbnails near the window, drawn after Thumbnails open (44) | all at once, 6.3 to 6.6 s, every time they open | two at a time, the ones on screen first, 5.6 to 8.0 s over four runs, once |
| Memory of the tab while they are drawn (0.5 GB with only the page shown, before the browser cleans up) | up to 3.4 GB; the test browser was killed three times | 1.0 to 1.3 GB |
| Thumbnails closed and opened again | all drawn again, 6.3 s | shown after 0.05 s or less, none drawn |

- "Its last drawing on screen meanwhile" is read from screenshots taken while the page
  was being drawn again (five were caught on this document): the part of the page's box
  that is not plain white was 12.7 to 15.6 %, against 11.8 to 14.4 % for the page once
  drawn. A white page gives 0 %. The first build of this step kept the last drawing but
  left it covered by a white box: the page was as white as before (found by the review
  of the code; "As built").
- The wait of the page depended on the page: the heavier its content, the later it was
  done (page 16 last of all, page 3 early).
- The thumbnails themselves are not faster: 5.6 to 8.0 s for 44 over four runs (two of
  them the reviewer's), where all at once took 6.3 to 6.6 s. A thumbnail still costs
  about 0.15 to 0.2 s here because its page's whole scan is unpacked to draw it:
  removing that is #285.
- A page picture of this document at screen density 1: 169 by 256 px, 3,100 to 17,900
  characters as held (11,100 in the middle), so about 3 MB of text for all 276 pages if
  every thumbnail is scrolled to. At density 2 or more a picture has four times the dots.
- Not measured: Firefox and WebKit; the maintainer's own machine; a phone.

### Facts the design rests on

Checked in the code on `rebuild` at `1c4533b`.

1. **The viewer gave its drawings no order.** A thumbnail was drawn as soon as it was
   within one window of the row (`ui/src/pages/Documents/File.jsx`, `useNear` and
   `PdfPage` in `Thumbnails`); the page shown was drawn by the same `PdfPage`
   (`PageView.jsx`). The PDF engine draws on the browser's main thread and gives every
   drawing in progress a slice in turn.
2. **The page's picture was replaced, not kept, when the zoom changed.** The zoom follows
   the pages' area with a fit (`PageView.jsx`, the watcher of the area and `fitScale`).
   The PDF component (react-pdf's `Page`) makes a new canvas (the surface a page is
   drawn on) for every zoom and rotation and hides it until it is drawn. It has no queue: a drawing starts when its page is put
   on screen and is stopped only by taking it away.
3. **Thumbnails existed only while open** (`File.jsx`, `thumbsEl`), and each was the
   whole page drawn small.
4. **The PDF engine lets go of a heavy page's unpacked images only 5 s after drawing it**
   (pdf.js, `_maybeCleanupAfterRender` and its delayed clean-up). With 44 drawn at once,
   all 44 scans were held together. Asked to, it lets go at once (`cleanup()`).

### The steps

Both in one pull request (#284), viewer only: no server change, no change of look or
layout (so nothing for the lab, rule 9).

**PP1 — The page shown is drawn first; its last drawing stays.**
- What a person gets: after the Folders or the Thumbnails button, the page is sharp
  again in about the time it takes alone, whatever else is waiting; it is never white
  while it is drawn again; thumbnails fill in from the ones on screen.
- How:
  - **Turns.** One place hands out turns to draw (`drawTurns.js`). A page of the page
    area takes its turn at once, always. A thumbnail gets a turn only while no page is
    being drawn, two at a time, the thumbnails on screen before those only near. A
    thumbnail already being drawn is not stopped: the page then shares the engine with
    at most two small drawings.
  - **The last drawing stays.** A page keeps its last finished drawing on screen, over
    the new one, until the new one is drawn; it is stretched, and turned when the
    rotation changed, to fill the page's new box. Over, not under: while it is drawn,
    the PDF component's page is a white box with its canvas hidden, and covers what is
    under it. Nothing is copied: the old canvas itself stays.
  - **Page turn** (One page, Two pages): another page is another drawing; the drawing of
    the page left is not shown over the new page. The box stays, empty, until the new
    page is drawn (as before). A page turned back to is drawn as any other: first.
  - **Two quick changes** (a drag of the folder tree's edge): the last *finished*
    drawing stays through all of them; drawings overtaken by a newer zoom are stopped.
  - **Continuous:** every page near the window counts as a page (before thumbnails);
    each keeps its own last drawing.
  - **Memory:** when a thumbnail is drawn, the engine is told to let go of that page's
    unpacked images at once.
- Tests: below.

**PP2 — A thumbnail is drawn once for as long as the document is open.**
- What a person gets: Thumbnails closed and opened again, scrolled away and back, or
  made larger or smaller, show at once.
- How:
  - A thumbnail is not a page of the page area any more. Its picture is drawn off
    screen straight by the PDF engine, at one size whatever the thumbnail's size on
    screen: 256 px on the longer side, times the screen's density (up to 2). That is
    the largest thumbnail the layout allows, so a picture is never stretched up.
  - The picture is held compressed (JPEG) in the browser's memory, by page, for as long
    as the document is open; the thumbnail shows it as an image. Leaving the document
    lets go of all of them.
  - A notebook shown page by page: a page that changed on the tablet has another
    address, so another picture; the old one is let go with the rest.
  - A page that cannot be drawn shows the line "This page could not be shown" in its
    thumbnail, as before. A failed drawing is not held: it is tried again when the
    thumbnail is wanted again (scrolled back to, Thumbnails opened again).
- Tests: below.

**Tests** (browser, on made-up PDFs heavy enough to show the faults: 60 pages, each one
large picture under 4,000 pen strokes; and 3 pages of 60,000 strokes that take long to
draw; the maintainer's document is not in the repository):
- While a page is drawn again, a screenshot of its box shows its last drawing, not a
  white page (another zoom, a rotation). Read from the screen's own dots: a canvas can be
  in the page and still be covered.
- The page shown is drawn again before the thumbnails are done (order, not seconds, so
  a slow machine does not change the result).
- A page being drawn always holds its turn, also a page turned back to before the next
  one was drawn.
- Thumbnails opened again show every picture they had, at once, and ask the engine for
  nothing.
- At most two thumbnails are being drawn at any moment.
- Page by page (a notebook): a page that cannot be loaded gives its turn back; a
  thumbnail whose request failed once is tried again.
- Unit tests of the turns (order, two at a time, a page first, a job taken away).
- Chrome's memory is recorded by a throwaway script, not by a test (see "As built").
- The existing tests of thumbnails and pages keep passing in Chrome, Firefox and WebKit,
  phone sizes included.

### As built (2026-12-26, #284)

- Files: `ui/src/pages/Documents/drawTurns.js` (the turns, pure, with its unit tests),
  `pictures.js` (a page picture: drawn, held, let go), `PageView.jsx` (`PdfPage`: the last
  drawing over the new one; the page's turn), `File.jsx` (`ThumbPage`, the store of
  pictures of the open document), `Viewer.module.scss` (the two layers, the picture).
  Described in `docs/architecture.md`, "What is drawn, and in which order".
- **How many at a time**, measured on the same document (page 16, Thumbnails opened for
  the first time and the folder tree folded at the same moment):

  | Thumbnails at a time | The page sharp again after | All 49 thumbnails near the window after |
  |---|---|---|
  | 1 | 1.0 s | 15.6 s |
  | 2 (built) | 1.0 s | 10.6 s |
  | 4 | 1.6 s | 8.7 s |

- **The picture is held as a data address**, made at once when the drawing ends
  (`toDataURL`). A first build asked the browser for a file (`toBlob`): its answer waited
  behind the next drawing's work, and the turn with it (58 ms a picture on average).
- **Memory is measured by a throwaway script**, not by a test: the figure a test browser
  gives depends on the machine. The tests check what causes it: at most two pictures
  being drawn at once.
- **Tests** (as first built; see "After the independent review" below):
  `test/e2e/tests/drawing.spec.js` (six, on `heavyPdf`), `drawTurns.test.js`
  (nine). Run on the code before: five of the six browser tests fail on their fault (44
  thumbnails drawn while the page was; frames with nothing in the page area; 30 drawings
  started when Thumbnails were opened again; 16 when scrolled back; Continuous pages done
  last). The sixth passes there too: it guards the new code against showing the page left
  under the page turned to. The existing tests name a page's drawing once
  (`drawing(page, k)`, `helpers.js`: its newest canvas, since a box can now hold two) and
  look for a thumbnail's image where they looked for its canvas.
- **WebKit** draws the heavy test document several times slower than Chrome (seen on
  GitHub: two of the new tests ran past 30 s while waiting for some fifty thumbnails;
  what they check had passed). The new tests have 90 s, and the first waits for a few
  thumbnails after the page, not for all fifty. Not measured: how long a thumbnail takes
  in Safari on a real document.
- **After the independent review of the code** (2026-12-26, on `8538027`; its report and
  the answer to each finding are on #284). It found the step not good to merge. Fixed:
  - *The page was still white while drawn again* (blocking). The last drawing was kept
    under the new one, and react-pdf paints the new page's box white while its canvas is
    hidden: it covered the last drawing. The last drawing now lies over the new one until
    that is drawn (`.oldpic` over `.newpic`). The first test only asked whether a canvas
    was in the page and not hidden, so it passed on a white page: a new test reads a
    screenshot of the page's box while the page is drawn (plain white under 10 %), and
    fails on the reviewed build (100 % white).
  - *A page turned back to before the next one was drawn was drawn with no turn*
    (blocking): the box still remembered its last finished drawing after its canvas was
    gone, so it took the page for drawn. What a box remembers now belongs to the page it
    shows, and is dropped when another page is shown. A test presses Next, then Previous
    one frame later, and checks that the page holds its turn (on the reviewed build: 22
    frames drawn with no turn).
  - *A thumbnail that failed once stayed failed until the document was closed* (should
    fix): a failed drawing is no longer held; it is tried again when the thumbnail is
    wanted again. A test fails one request of a notebook page (the reviewed build never
    tries again).
  - The screen's density is part of a drawing (react-pdf draws again by itself when it
    changes; that drawing had no turn). Stopping a picture of a notebook page also ends
    its load. Words: "last drawing" for what stays on screen, "page picture" only for a
    thumbnail's; "turn" has a line in START-HERE.
  - The pull request's text on GitHub was still the first design's: the calls that were
    to replace it had changed only its title. Replaced, and read back.
  - Tests are now ten in `drawing.spec.js`. On the code before, nine fail (two of them,
    the notebook ones, only because a thumbnail was not an image there) and one passes
    (the guard of the page turn). On the reviewed build the three new ones fail on
    their faults.
  - One run of the turned-back test failed locally, once in some hundred, and its
    message was not kept. The likely cause, removed: the tests counted a thumbnail as
    drawn when its image had loaded, a moment after its drawing ended, so a thumbnail
    finished just before the page began could be counted after. They now read the
    box's own state, and allow four where the rule gives two (the code before gives
    some forty; the exact rule is in the unit tests). Not seen again in 60 runs, 30 of
    them with the processor kept busy.
  - **Not explained:** on GitHub, in Chrome, one run of "the page shown is drawn again
    before the thumbnails" found no thumbnail drawn within 5 s of opening Thumbnails
    (`bee4543`; Firefox, WebKit and the phone sizes passed, and so had Chrome on the three
    commits before). Not reproduced here: 40 openings by a script (the first thumbnail
    after 0.14 to 0.27 s) and 60 runs of the three tests that open Thumbnails this way.
    The test's trace could not be fetched from here. The tests now wait 20 s and, if no
    thumbnail comes, say what the page was doing (a page still being drawn, thumbnails
    waiting or being drawn). Data needed: that message, if it happens again.
  - Not done, listed: no test at phone sizes or in Two pages for the new checks; no
    test that pictures are let go when the document is left; a failed thumbnail is not
    asked again merely because the page area shows its page.
- **Known limits.** The first drawing of a page (a page turn, a page scrolled to) still
  shows an empty box until it is drawn. Thumbnails are not faster in all than before (above).
  The new tests do not run at phone sizes. Nothing is kept after the document is closed.

### Decided

1. Two steps, one pull request, viewer only (maintainer, 2026-12-26).
2. Two thumbnails at a time (measured against one and four: "As built").
3. A page picture: JPEG, 256 px on the longer side times the screen's density (up to 2),
   held in the browser while the document is open. Nothing kept after, nothing sent.
4. No full-size picture of a page is kept.

### Later, not in this step

- Small pictures made once and kept for every opening and every device: #285.
- A page's small picture shown, stretched, while the page itself is being drawn after a
  page turn.
- PDFs with handwriting shown page by page, and the background pass (DC4): design DC.
- Library thumbnails (T1): its text still says "the browser draws"; #285 reopens it.

## LAB — Every part of the interface is a block of the lab (#165)

**Approved by the maintainer on 2026-12-19 (#212). Step 1 done: #189 and #190 merged.** It widens the design approved on 2026-12-14 on
#165 ("Use in the app", stages 1 to 5), which covered only the documents page.

### In plain words

- **The lab** is the page where any user (START-HERE, "What this is") arranges the interface and its look on a
  working copy of the app (a mock), then hands the result to the real app ("Use in the
  app", #189). Today it knows six parts: the top menu, the folder tree, the path, the
  pages, the thumbnails and Properties.
- **The aim** (maintainer, 2026-12-19): every part of the interface can be placed
  anywhere, so the maintainer can try layouts freely and pick a smooth one. That
  includes each item of the top menu (Documents, Integrations, Connect, Screen Share,
  Admin, the account menu), the parts of every page, and anything added later.
- **The rule that follows:** a new part of the interface is a block from the day it is
  built. Where its pull request puts it is only its place in the default layout.

### Words

Lab, mock, block, layout, default layout, block list, "Use in the app", preset and path
have their lines in `docs/START-HERE.md`, "Words" ("The lab and the layout").

### The design of 2026-12-14, in short

Approved on #165 (Appearance editor), for the documents page only, per browser (per account since 5g): (1) the
lab hands its layout to the app (#189); (2) the lab's theme colours the app (#190); (3)
the viewer is drawn from the layout; (4) the library's action bar and menus follow it;
(5) Properties follows it. Steps 1 and 2 are built and open.

### Facts (`rebuild` at `6034dcc`)

- The top menu is one fixed component (`ui/src/components/Navigation.jsx`): the name and
  version, Documents, Integrations, Connect, Screen Share, Admin, then the account menu.
  The lab shows it as one block, "Top menu", which cannot be split.
- The app has seven pages: Documents (library and viewer), Integrations, Connect, Screen
  Share, Admin, Profile, Login. The lab's mock shows only Documents.
- The blocks are named in the lab itself (`NAMES`, `ui/public/ui-lab.html` line 291).
  #189 (open) moves the layout's checks into `ui/src/layout/schema.js`, shared by the lab
  and the app; the names stay in the lab.
- Resizing works between two blocks that can both change size; the top menu, the path
  and toolbars keep their size. The resize line is invisible until pointed at. The
  maintainer reported borders that do not resize (2026-12-19); which ones is found from
  the maintainer's preset of that layout.
- #189 (layout handed to the app) and #190 (theme) are open and pass their tests; #189
  must be brought up to date with `rebuild`: both changed the status table of
  `docs/START-HERE.md`.

### Proposal, in this order (one pull request each, tested and approved before the next)

1. **Bring #189 and #190 up to date and merge them.** Already approved on 2026-12-14;
   not part of the approval asked here.
2. **The block list.** One list in `ui/src/layout/blocks.js`, read by the lab and the
   app; the names and rules the lab holds in its own code today move into it. From then
   on, the default layout is written there, and matches today's screens. No change on
   screen.
3. **The top menu splits.** Each item is a block: name and version, Documents,
   Integrations, Connect, Screen Share, Admin, account menu. In the lab they can be
   placed anywhere (another strip, the side, a corner), like any block. In the app
   they follow the layout once "Use in the app" is pressed (for the account since 5g).
   - The lab refuses a layout that leaves no way to reach a page or the account menu
     (sign out): those blocks can move, not disappear.
   - On a phone, the phone rules of the lab apply to them as to any block (strips and
     drawers).
   - Admin shows only to admin accounts, wherever it is placed, as today.
   - As built (pull request of step 2): the lab's icons stay in `lab.js`, since they draw
     the mock and most are not blocks; each button's icon is still chosen there. The
     default place of each block stays the default tree in `schema.js`, checked against
     the list by a test, since a place is a position in a tree. The resize report: not
     reproduced with the maintainer's preset (all three lines move); a browser test now
     drags every line of the default layout and of that preset. The default look: the
     app's pages with the default layout, compared by screenshots on the build before
     #190 and on this one: the same, but for a user's creation time and Connect's code,
     which change each time.
   - As built (pull request of step 3): the top menu is a toolbar of seven menu items
     (kind `item` in the block list); a toolbar may hold buttons and menu items alike, so
     an item moves like a button, into any toolbar, and a toolbar goes anywhere (a strip,
     the side, over the pages). The lab's list of buttons offers no "Hidden" for a menu
     item; a layout that leaves one out (an old file, a hand-made one) gets it back in
     the toolbar holding the name, or in a new toolbar at the top: nothing is refused,
     nothing is lost. Layouts and presets of step 2 (top menu as one part) load as the
     toolbar of the seven items, account menu on the right; presets are now
     `rmfakecloud-ui-lab/3`, `/2` still read. In the app, this step does the order and
     the left, centre or right group of the items, in the top menu; an item put in
     another toolbar shows at the end of its group there until step 5. The name stays
     outside the phone's folding menu when it comes first, as today. The default look:
     the app's top menu, wide, phone, and phone menu open, compared by screenshots with
     the build before: the same.
   - Moving, approved 2026-12-19 after the maintainer's test of the first version (items
     landed each in a strip of its own; drop marks hard to hit): a button or menu item is
     dragged by itself; a copy follows the pointer and the others slide aside to show
     where it lands; dropped in a toolbar or block, it joins it there; dropped outside any,
     it goes back. It never makes a strip by accident. Arrow keys move the focused item
     one place (across its toolbar's groups), Esc cancels a drag. The drop marks between
     buttons are gone (one piece of code moves buttons and menu items); blocks still move
     by their handle and the arrows. "+ New block" in the controls panel makes an empty
     block with its own name, above the pages; it is moved by its handle like any block,
     items are dragged into it, it stays when empty and goes with its ×. "Put aside" in
     the controls panel (asked by the maintainer the same day): a toolbar button dropped
     there leaves the preview and waits there, to be dragged back into any toolbar or
     block later (Delete and Enter do the same by keyboard); a menu item dropped there
     goes back, since it is never hidden. Inspired by the smooth dragging of Open WebUI's
     sidebar, not its look.
   - Third version, approved and built 2026-12-19 (after the maintainer's test of the
     second: blocks could only go beside another block, never inside; float and card
     hard to find; Thumbnails had no over-the-pages choice). As built: a block made with
     "+ New block" is a named row or column (`{d, c, name}`), kept when empty or of one
     block; a named toolbar of the second version loads as one holding it. Dropdowns
     made in the lab are "dd1" to "dd20" in toolbars, their names and items, and the
     account menu's items, in `layout.menus`; the name and version cannot go in a
     dropdown. An item dragged over a toolbar the preview made inside a new block lands
     in that block.
   - Account entries, approved 2026-12-20 (the maintainer's test of the third version:
     Profile, Appearance lab, Layout and Log out could not be moved): they become menu
     items (kind `item`, default place the account menu, in today's order), so they go
     into any dropdown or toolbar like the others and are never hidden; one left out of
     a layout goes back into the account menu. The account menu's list is then only its
     items (`layout.menus.account.items`, the four by default); with none it still shows
     the user name. In a dropdown, Layout is its header and two choices, and Log out has
     a line above it, as today; in a toolbar, Layout is a small dropdown. A dropdown in
     the right group opens towards the left, in the lab and in the app (found in the
     test: "Menu" at the right edge opened past the window). Tests: an account entry
     moved into another dropdown and drawn by the app; Log out reachable; the default
     account menu unchanged; the right-hand dropdown inside the window.
   - Floating, approved and built 2026-12-20 (as below; floating blocks drawn in one
     stack per place, `at` kept only when not bottom centre; a "Floating" list in the
     controls panel; in a stack shared with Thumbnails only Thumbnails stretch) (the maintainer's test: a floating toolbar of two
     arrows, set to the centre, showed at the left; asked to choose where a floating
     block sits). Found in the lab with the maintainer's layout: a floating toolbar keeps
     a fixed width (612 px), so its buttons are not in the middle; the floating
     Thumbnails strip covers it (same place); a block made in the lab that holds only
     floating blocks still takes a strip. As proposed (and built):
     1. A floating block is as wide as what it holds (a toolbar of two arrows is two
        arrows wide), never wider than the pages.
     2. Its place over the pages: one of nine (top, middle, bottom × left, centre,
        right); default bottom centre (Thumbnails: bottom, the whole width). Chosen by
        dragging it by its handle over the pages: it snaps to the nearest place, shown
        while dragging; also a "Place" list beside it in the Parts list, and arrow keys
        on its handle. Kept in the layout (`at`, e.g. "bottom-center").
     3. Two floating blocks at the same place stack (the later one above), never
        cover each other.
     4. A block made in the lab whose blocks all float takes no room; its handle shows
        in Edit only.
     5. In the app, at step 5 with the viewer (the lab only now).
     Tests: two-arrow toolbar centred and two arrows wide; each of the nine places;
     two floats at one place both visible; a block of floats takes no room; kept after
     a reload.
   - Items list, approved and built 2026-12-20 (the maintainer's test: "Next page" seemed lost; it
     had gone into the top menu, and the list only said "Toolbar, centre", not which
     toolbar): each row of "Toolbar buttons and menu items" says where the item is
     (which toolbar or dropdown, which group, or Hidden) and can be dragged into the
     preview with the same dragging as the Hidden buttons; clicking a row's name shows
     the item in the preview (outline for a moment). The left/centre/right choice stays.
   - Rename, approved 2026-12-20: a dropdown or a block made in the lab is renamed in
     place: double-click its name in Edit, or F2 on it (Enter on a handle already picks
     the block, so F2, the usual key for renaming); Enter or leaving the box keeps the
     name, Esc keeps the old one; an empty name keeps the old one. Same rules as at
     creation (text only, 40 characters).
   - Named at once and a visible rename, approved 2026-12-20 (the maintainer's test: no
     rename to be seen; a new menu always "Menu"): "+ New menu" and "+ New block" open the
     name box on the new menu or block at once (Enter keeps the name, Esc keeps "Menu" or
     "Block"); the separate "Name" box goes; in Edit a ✎ beside each dropdown's name and
     each new block's handle opens the same box. One rename code for all (`startRename`).
   - Resize line between strips, approved 2026-12-20 (the maintainer: a toolbar beside the
     Path could not be resized): a row of strips (Path, toolbars, menus) gets resize lines
     between them, with the same code as the other lines (`measure`, `moveSplit`), its
     share kept in `sz`; a toolbar is never narrower than its buttons, the Path never under
     120 px. The app's thumbnail column: step 5.
   - Remove any block, approved 2026-12-20 (the maintainer: a toolbar holding only a menu
     item, or a floating toolbar, could not be deleted): in Edit every block has a ×
     (one remove code, `removeBlock`): a toolbar's buttons go to Hidden buttons, its menu
     items and dropdowns back into the top menu (never hidden); a part is hidden (as
     "Hidden" in the Parts list); a block made in the lab is undone, what it holds
     staying in place. No × on the top menu (it holds the name and the account menu) nor
     on Pages. Undo brings it back.
     1. Arrows stay. Each compass gets a centre button, "Inside <block>", on a block that
        can hold others: a block made with "+ New block", and a toolbar (a toolbar
        dropped inside a toolbar gives it its items). A block dropped inside goes at
        the end; its order inside is then changed by dragging.
     2. The centre button on Pages offers the over-the-pages choices of the block being
        moved (float, card, cover, drawer), as buttons around it, each with its words.
        The bar above the preview that offers them today goes: one place to look.
     3. Thumbnails get "Float over the pages" (a strip of pages along the bottom of the
        pages), "Card over the pages" (a panel in a corner) and "Cover the pages" (all
        thumbnails as a grid over the pages). In the lab now; in the app at step 5.
     4. "+ New menu" (controls panel): a dropdown with its own name, like the account
        menu. An item dragged onto a dropdown goes into its list, at the place under the
        pointer; the list opens while the pointer is over it. The account menu takes
        items the same way (for example Admin); its own entries (Profile, Appearance lab,
        Layout, Log out) stay, in their order, under the items put in it. A dropdown
        moves like an item. In the app, the top menu draws dropdowns and the items in
        them (menu items only; toolbar buttons in a dropdown wait for step 5). A
        dropdown removed while holding items gives them back to its toolbar. A menu item
        in a dropdown is still never hidden.
     5. "Put aside" is renamed "Hidden buttons": "Drag a button here to hide it. Drag it
        back to show it."
     Tests: centre button for each kind of block that holds others; each over choice of
     Thumbnails drawn; an item into and out of a dropdown and Account, kept after a
     reload and drawn by the app; Admin in Account still admin-only; old layouts still
     load. Docs: this item marked as built; Words "Dropdown", "Hidden buttons" (in place
     of "Put aside").
4. **Every page in the lab.** The lab's mock gains the five other pages a signed-in
   person sees (Integrations, Connect, Screen Share, Admin, Profile), each with its own
   blocks, and a way to switch between them. The app draws those pages from the layout.
5. **Viewer, library and Properties** follow the layout (stages 3 to 5 of the design of
   2026-12-14).
   Moved before step 4 by the maintainer (2026-12-20): the app does what the lab does.
   Approved 2026-12-20. Facts (`lab/top-menu-blocks` at
   `5f58c98`): the app's viewer is fixed code (`FileViewer`, `ui/src/pages/Documents/File.jsx`
   line 157; `ViewerToolbar`, `ViewerToolbar.jsx` line 58; `Thumbnails`, `File.jsx` line
   134; `Sidebar`, `Sidebar.jsx` line 81, with its own width store, line 17); only the top
   menu and the theme follow the layout (`useAppLayout`, `menuGroups`). Properties exists
   only in the open pull request #155 (branch `v2/properties-panel`, 23 files, two weeks
   behind). In five pull requests, each with its review and tests:
   - 5a. Properties: #155 brought up to date with `rebuild` (its server answer and panel),
     reviewed again, merged. The lab's Properties block needs it in the app.
   - 5b (built 2026-12-20, its pull request: the viewer's toolbars and floating ones; the
     top menu was already drawn from the layout by `menuGroups`, now on `barGroups`;
     buttons in a dropdown of the top menu and the Properties button wait). Toolbars from
     the layout: one component per button (the ids of the block list),
     taken out of `ViewerToolbar` with their handlers unchanged; one toolbar drawer for
     every toolbar of the layout, the top menu included (`Navigation.jsx` moves onto it;
     `menuGroups` becomes the groups of any toolbar): order, left/centre/right, hidden
     buttons, the "Menus" choices (a choice as a menu or its own button), buttons in
     dropdowns, floating toolbars at their nine places.
   - 5c (built 2026-12-20, its pull request: the viewer drawn from the tree; not yet the
     folder tree as a drawer over the pages, Properties with #155; the lab's resize lines
     keep their DOM code, the arithmetic and the rule are shared). Parts from the layout: rows, columns and blocks made in the lab drawn from the
     tree, with their sizes and resize lines; the lab's resize arithmetic (`measure`,
     `moveSplit`, `lab.js`) moved to `ui/src/layout/resize.js` and used by the lab and
     the app (one piece of code); over the pages (drawer, card, cover, float). Each part
     is the existing component: folder tree `Sidebar`, Path (taken out of `index.jsx`),
     Pages `PageView`, Thumbnails, Properties (5a). The sidebar's own width store goes:
     its width comes from the layout (default 220 px).
   - 5d (built 2026-12-20, [#232](https://github.com/jacques-devOPS/rmfakecloud/pull/232); the floating action bar
     held at the bottom of the items, the last items scroll above it, after its review). Library from the layout: list or grid, action bar at the top or bottom, card
     size, selection bar (`lib`), on `FileList` and `ActionBar`; folder tree and Path
     placed by the same tree as in the viewer.
   - 5e (redesigned 2026-12-21, maintainer; approved 2026-12-21; built 2026-12-21, its pull
     request). One layout per kind of
     screen, one theme ([#227](https://github.com/jacques-devOPS/rmfakecloud/issues/227)),
     and the lab usable on a phone ([#239](https://github.com/jacques-devOPS/rmfakecloud/issues/239)).
     Facts, read in the code at `9e2832b`: a layout is one object (`tree`, `size`, `groups`,
     `lib`, `align`, `menus`, `theme`), checked by `cleanLayout`, saved as a preset
     (`presetOf`, `fromPreset`, format `/3`); every reader (the lab's drawing, `LayoutTree`,
     `Navigation`, `File`, `Folder`, the shared rules of `schema.js`) takes one such layout.
     The lab's Desktop, Tablet and Phone buttons change only the preview's width (`S.vp`);
     the lab stacks rows only in its Phone view (`narrow`), never from the real screen.
     - **The saved settings:** one theme and three layouts: `{theme, views: {desktop,
       tablet, phone}}` (preset format `/4`). Each view holds a layout without the theme;
       the theme holds for all three. Checked by `cleanLayout` for each view, the theme once.
     - **Which view:** by the screen's width, the same rule in the lab and the app: phone
       under 768 px, tablet from 768 to 1199 px, desktop from 1200 px. The app changes
       layout when the width crosses a line (a window resized, a tablet turned).
     - **One plain layout for every reader:** what the app and the lab draw is the view's
       layout with the theme (`layoutFor(settings, kind)`), the same object as today, so
       the drawing code, `LayoutTree` and the shared rules do not change. The phone view
       stacks rows as columns (`narrow`) in the app too, as the lab's Phone view does.
     - **A view never made:** shows the desktop layout until it is edited in that view;
       the first edit starts from what it shows. Older presets (`/3`, `/2`, `/1`) give
       their one layout to desktop, so they keep working everywhere.
     - **The lab:** its Desktop, Tablet and Phone buttons pick the view being edited (its
       layout, the preview's width); "Use in the app", Copy settings and the preset file
       carry all three views and the theme. Opened on a phone it starts on its Phone view;
       its editing panel opens over the preview instead of beside it.
     Tests: unit (the settings checked; old presets read; the view for a width; the phone
     rules; keepView), browser (the library's view and the phone rules at each width,
     767/768 px; the lab's views, Undo across them; the lab on a phone screen).
   - 5j (maintainer, 2026-12-21; asked for on 2026-12-13 in
     [#180 (phone: bars hide while reading)](https://github.com/jacques-devOPS/rmfakecloud/issues/180), whose approved proposal said "tried first in the UI lab as a
     setting, then in the app"; [#183 (phone bars hide)](https://github.com/jacques-devOPS/rmfakecloud/pull/183) built it in the app only, fixed in code, and the
     lab's layout then lost it for the Path and the toolbars:
     [#251 (only the top menu hides)](https://github.com/jacques-devOPS/rmfakecloud/issues/251)). Hide while reading is a property of a block, set
     in the lab: any part but the pages, any toolbar (the top menu, floating ones), per kind
     of screen. One rule (`hidesOn`, `setHide`, `schema.js`), one look and one scroll rule
     (`ui/src/layout/reading.js`: `HIDE_CSS`, `makeReader`), read by the lab and the app; the
     two earlier style rules are removed. Lab first: a "Hide while reading" list in the
     controls, and in Try scrolling the mock's pages folds the chosen blocks. With no choice
     a phone screen hides the docked toolbars and the Path, as before. Changed: a wide touch
     screen (a tablet) no longer hides them by itself; the Tablet screen's layout says so
     ([#252 (after hide while reading)](https://github.com/jacques-devOPS/rmfakecloud/issues/252)).
   - 5g (maintainer, 2026-12-21: "they need to be carried over"; built 2026-12-21,
     [#242](https://github.com/jacques-devOPS/rmfakecloud/pull/242)). The settings follow the account: the server keeps one settings file per user
     (`<data>/users/<user id>/.ui-settings.json`, outside the library, `GET` and `PUT
     /ui/api/ui-settings`, a JSON object of at most 256 KiB, kept as given; the web app checks
     every value when it reads it). Every change made in a browser (the lab's "Use in the
     app", the account menu's Layout, a resize line, List or Grid) is marked pending and sent
     by the app; at the start of a signed-in session the app takes the account's settings
     unless this browser has a change not sent yet. The lab page makes no requests: the app
     sends what it saved. Before this step the settings were kept per browser only, so a
     phone never saw what the desktop's lab saved. Settings kept in a browser before this step are carried
     over to an account that has none; the copy in a browser is tied to its user and removed
     at sign-out; one sync at a time; the account's settings are taken again when the app
     comes back to the front or online. The last change wins (whole settings).
   - 5k (maintainer, 2026-12-23: the viewer's thumbnails come first, before the guards and
     the skeleton). **Design settled with the maintainer on 2026-12-23, in discussion with
     mockups; "let's do that for now". Built in this step's pull request, the lab first.
     Merged on 2026-12-24, after the maintainer's first tests of `9e56fc2`.**
     Every thumbnail in one box, and a Thumbnails part as large as its thumbnails on every
     side of the pages, where they sit directly beside, above or under them (not inside a
     row or a block of their own with other blocks: "Known limits"). Reviewed on 2026-12-23,
     its findings answered on 2026-12-24 ("After the independent review"). It replaces 5f C
     below;
     [#244 (thumbnails, one A4 box each)](https://github.com/jacques-devOPS/rmfakecloud/pull/244)
     is not merged. Issues:
     [#233 (thumbnails, outline, parts moving)](https://github.com/jacques-devOPS/rmfakecloud/issues/233),
     [#220 (current-page outline)](https://github.com/jacques-devOPS/rmfakecloud/issues/220),
     [#221 (thumbnails per page size)](https://github.com/jacques-devOPS/rmfakecloud/issues/221),
     [#203 (thumbnail cut at the column's edge)](https://github.com/jacques-devOPS/rmfakecloud/issues/203),
     and the Thumbnails row of
     [#266 (parts stacked with the pages grow)](https://github.com/jacques-devOPS/rmfakecloud/issues/266),
     for Thumbnails directly above or under the pages.

     **What the maintainer said:**
     - 2026-12-20: every thumbnail is an A4 page (210 wide by 297 tall), scaled to the
       thumbnails' width, for every document; the page fitted and centred inside it; the
       current page's outline on the box; thumbnails not turned by the viewer's rotation.
     - 2026-12-20 and 21: thumbnails keep a lowest width, so they are never crushed; when
       the width is large enough, thumbnails sit side by side.
     - 2026-12-23: the Thumbnails part takes a few pixels more than the thumbnails' width
       when they run down a column, or than their height when they run along a row. It
       never takes a share of the row.
     - 2026-12-23, on the mockups: the thumbnail size is set in the lab, with a slider. The
       line beside Thumbnails shows more thumbnails of that size; it does not set the size
       (a line that did was shown and dropped: it changed the size the lab had set). The
       same must hold with Thumbnails under the pages, in a row: one rule, not a case for
       one placement. "For now": he has not ruled out other things the line may do later.
     - 2026-12-23, after testing the first build (`b8150f6`): when the thumbnails run along a
       row, it is their height that matters, so the size must be their height there, and
       its control must say so. The sliders added for the folder tree and Properties were
       not asked for, and did nothing while they were moved.

     **Facts.** Measured on `rebuild` at `3712a60`, window 1900 by 900 px, scroll bars
     shown, a generated document of 60 pages in three sizes (A4, a long page, a wide page),
     and again with this change.

     | Case | App before | Lab before | App and lab now |
     |---|---|---|---|
     | Thumbnails left of the pages, in a row saved with the shares 1000 and 760 | Part 932 px of a row of 1648 px; the pages 43 % | Part 730 px of 1285 px | Part 127 px: one thumbnail (112) and the scroll bar (15) |
     | The same row, never resized | Part 110 px; thumbnails scroll sideways inside it | Part 110 px | The same 127 px; nothing scrolls sideways |
     | Thumbnail boxes | 96 × 135, 96 × 201 and 135 × 96 px | 8 thumbnails, all 92 × 131 px | 60 boxes of 92 × 130 px, each page inside its box |
     | Thumbnails under the pages | 10,848 px high, the pages 0 px | One row at 70 % | One row, 145 px high (130 and the scroll bar); the pages keep the rest |
     | Folder tree above Thumbnails in one column | One thumbnail per row | The same | As many per row as fit the column |

     Causes before this change, each with its place in the code at `3712a60`:
     1. A share. Once a resize line of a row was moved, every block of that row that can be
        resized was sized by its saved share, Thumbnails too (`cellOf`,
        `ui/src/layout/schema.js:368`; `resizes`, `:359`), in the lab as in the app.
     2. Page 1's zoom. The app drew every thumbnail at the zoom that makes page 1 96 px
        wide (`ui/src/pages/Documents/File.jsx:119`), so a page of another size got another
        box, and a wider page did not fit the column (#203).
     3. The lab's thumbnail size was not the app's: the app only made the part wider with
        it (`partWidth`, `schema.js:347`) and kept 96 px.
     4. The viewer's rotation was handed to the thumbnails (`File.jsx:118`, `:130`).
     5. The outline was on the button, as wide as the part, not on the page's box
        (`ui/src/pages/Documents/Viewer.module.scss:184`).
     6. Under or above the pages, the app sized Thumbnails by all they hold, with no limit;
        the lab drew one row at 70 % of the size (`ui/src/lab/lab.js:240`): a drawing rule
        that only the lab had.
     7. The widths were written five times: four in the stylesheet
        (`Viewer.module.scss:166`, `:462`, `:470`, `:490`) and 18 px in `partWidth`.
     8. The lab could show none of it: 8 thumbnails of one shape (`lab.js:240`).

     **What the user sees**, in the lab and in the app alike:
     1. **One box.** Every thumbnail is the same box, an A4 page. The layout's thumbnail
        size (60 to 180 px, 92 by default) is the box's side across the way the thumbnails
        run: its width when they run down a column (92 × 130 px), its height when they run
        along a row (65 × 92 px). The page is
        drawn as large as fits inside it, centred, as the document has it: Rotate does not
        turn it. The page number sits under the box. The current page's outline is drawn
        around the box.
     2. **The thumbnail size is set in the lab, with a slider,** and nowhere else. The
        slider is live: the mock follows while it moves. Its label says which side it sets
        where Thumbnails are now: "Thumbnails: width, px" beside the pages, as a card or as
        a cover; "Thumbnails: height, px" above or under the pages and floating. The folder
        tree's and Properties' widths stay typed, as before (the first build of this step
        made them sliders, unasked: removed). A typed width wins over a dragged size also
        when the part sits in a column of the resized row.
     3. **The part is as large as its thumbnails, on every side of the pages.** Left or
        right of the pages, thumbnails run down and the part is as wide as the thumbnails
        across: each one, 12 px of room around it, 8 px of edge, and the scroll bar's room
        where the system draws one. With the size 92: 112 px for one across, 216 for two,
        320 for three. Above or under the pages, thumbnails run along a row and the same
        rule gives the height: 130 px for one row (the size, 30 px for its room and its
        number, 8 px of edge), 252 for two. Thumbnails never take a
        share: a layout saved with a share for them is read without it, and the other
        blocks keep theirs. This holds where Thumbnails sit directly in the row or column
        of the pages; held in a row or a block of their own with other blocks, it does not
        ("Known limits").
     4. **The line beside Thumbnails adds or removes whole thumbnails.** Dragged away from
        Thumbnails (towards the pages) it shows one more across, then one more; the part
        jumps from one whole number to the next and follows while the line moves. Across
        means columns beside the pages and rows above or under them; with two rows, pages
        run down first, then sideways. The line never changes the thumbnail size. The
        arrow keys move it one thumbnail. The number is kept on the Thumbnails block, for
        each kind of screen. Never more across than half of the row or column, and never
        more than six.
     5. **The blocks around Thumbnails still resize.** A resize line next to Thumbnails
        changes the shares of the blocks on both sides of them (a column on their left and
        the pages on their right, for example); Thumbnails keep their size.
     6. **In a wider place.** Stacked with another part in a column without the pages (the
        folder tree above Thumbnails), the column is as wide as its widest part, as before,
        and the thumbnails fill it: as many per row as fit. The line between the two shares
        the column's height, as before. A number across kept from another place does not
        count there: no line could set it back, so it must not widen the column.
     7. **Over the pages** (floating, card, cover): the same box and the same room around
        the thumbnails in the lab and the app (the rule's edge); none has a width of its
        own. Floating is one row; a card is as wide as one thumbnail, its border included;
        a number across kept from another place does not count.
     8. **Phone:** unchanged. Thumbnails beside the pages are not drawn there (5e); in a
        column they are one row, whatever number across the layout keeps (a Phone view
        never edited shows the Desktop layout, 5e); no line.
     9. **With no design from the lab in use** (the default layout): the same box at 92 px
        and the same part width.
     10. **The lab's mock** holds 60 thumbnails in three page shapes.

     **Approach.** One rule, written once in `ui/src/layout/schema.js` and read by the lab
     and the app:
     - **The numbers:** `THUMB` (the room around a box, the page number's height, the
       part's edge, the most across); `thumbBox`, `thumbCell`, `hugSize` (the part's size
       across the way its thumbnails run); `thumbVars` hands them to both stylesheets, which
       write none.
     - **Which blocks:** the block list (`ui/src/layout/blocks.js`) marks Thumbnails `hug`:
       as large as the items it holds. The rule names no part: it reads that mark.
     - **Which way, and how many across:** `runsAlong` (along a row when stacked with the
       pages, or on a phone); `hugAt` gives both for the block where the layout puts it,
       over the pages too: the lab's and the app's drawing and the name of the size read
       that one answer. `acrossIn`: the number kept on the block counts only where a
       stepping line can change it (the part sets its own size, and the screen is not a
       phone's); everywhere else one.
     - **No share:** `hugs` and `resizes`; `cellOf` gives such a block a width, or a height
       when its items run along a row (a new mode, "height"), and says it may not pass half
       of its box.
     - **The lines:** `linesOf` says, for each gap between two drawn blocks, whether a
       share line, a stepping line or no line stands there, and which blocks a share line
       changes; `moveSteps` says how many across a stepping line gives. The lab and the app
       each draw the line and follow the pointer; neither decides anything.
     - **The scroll bar's room:** `ui/src/layout/scrollbar.js` measures its thickness once
       where the page is drawn; the rule adds it to the part, and the thumbnails' scroll bar
       is always there, so the thumbnails never lose room to it.
     - **The number across** is `across` on the Thumbnails block in the layout's tree (2 to
       6; one is not kept); `cleanTree` checks it.
     - **Lab:** the mock (point 10), its drawing by the rule, the stepping line, the
       sliders. **App:** `Thumbnails` (`File.jsx`) draws the boxes with the layout's size
       and without the viewer's rotation; `PdfPage` (`PageView.jsx`) fits a page inside a
       box; `LayoutTree.jsx` applies the rule's sizes and draws the lines.
     - **Kept from #244:** the page fitted inside a box, the box as its own element with
       the outline, and the test of three page sizes. Its review's findings: 1, 2 and 3
       (widths written several times) are answered by the one rule; 4 (names) and 5 (the
       current thumbnail stays in view) are done; 6 by the tests below; 7 by "Not in this
       change". Its open point (a visible scroll bar made the column scroll sideways by
       8 px) is the scroll bar's room above.

     **Files:** `ui/src/layout/blocks.js`, `schema.js`, `scrollbar.js` (new),
     `sizing.test.js`; `ui/src/lab/lab.js`, `ui/ui-lab.html`;
     `ui/src/pages/Documents/File.jsx`, `PageView.jsx`, `LayoutTree.jsx`,
     `Viewer.module.scss`; `test/e2e/tests/thumbs.spec.js` (new), `ui_lab.spec.js`,
     `app_layout.spec.js`, `playwright.config.js`, `serve.sh`; `docs/architecture.md`,
     `docs/START-HERE.md`.

     **Removed:** the page-1 zoom of the thumbnails; the rotation handed to them; the
     stylesheet's four widths and the 18 px of `partWidth`; the lab's 70 % row; Thumbnails'
     share of a row or column; the share line beside them (the stepping line stands there).

     **Tests** (the guards of
     [#259](https://github.com/jacques-devOPS/rmfakecloud/issues/259) applied by hand):
     - **Data:** the lab's 60 mock thumbnails; in the app a generated document of 60 pages
       in three sizes. Nothing personal.
     - **Unit** (`sizing.test.js`): the box, the cell and the part's size for the sizes 60,
       92 and 180; no share beside, above or under the pages, with saved shares; the fill
       in a column without the pages; where the stepping line stands; whole steps and the
       half-of-the-box limit; the share line that steps over Thumbnails; `across` checked.
     - **Browser** (`thumbs.spec.js`), the lab then the app, for Thumbnails left, right,
       above and under the pages: every box the same and every page inside its box; the
       part's size to the pixel; nothing scrolls across; the pages keep the rest; the line
       steps one whole thumbnail, is kept after a reload, moves with the arrow keys, and
       stops at half of the box; the app's part is the lab's for the same layout. Also: the
       outline on the box; Rotate turns no thumbnail; the current thumbnail in view; the
       slider on five placements (its label, the side it sets, the mock following while it
       moves, one Undo step); the typed widths of the folder tree and Properties; the folder tree's column; floating, card and
       cover; the default layout; the lab's Tablet and Phone views.
     - **Scroll bars shown:** Chromium runs that file twice, the second time with scroll
       bars that take room (project `chromium_bars`, `playwright.config.js`, a job of its
       own in the workflow): the tests' browser hides them by default, which had hidden the
       8 px fault. The first test checks that each run has the scroll bars it is meant to.
     - **Seen to fail:** every new browser test was run once on `3712a60` and failed there
       (the part 730 px where 127 is expected, and so on). Several of them look for
       elements only this change draws, so their failing there proves less than a size
       that differs; the sizes measured on `3712a60` are in the table above.
     - **Looked at:** the lab and the app, on each side of the pages, at 1900 by 900 px;
       the slider moved with the mouse to both ends, held, on seven placements.

     **After the independent review** (2026-12-23, on `0418b87`; its report and the answer
     to each finding are on this step's pull request). The maintainer, 2026-12-24: fix this
     step's own faults; the placements the rule does not reach wait for step 5l, with no
     patch inside the special case.
     - **A phone showed several rows** (a number across kept by the layout, 374 px where
       one row is 130). **A kept number across widened the folder tree's column** (320 px
       instead of 220) with nothing there to set it back. Both: `acrossIn`, points 6 to 8.
     - **The slider lost the keyboard after one arrow press**, and its end was caught with
       a timer. Now: the controls, drawn again, give the focus back to the control that had
       it (`controls`, `lab.js`); a slide ends in one function, on the pointer let go or
       taken away, a key, or the focus leaving (`slideEnd`), with no timer.
     - **The lab and the app differed over the pages** (10 and 12 px around the thumbnails
       in the lab, 4 in the app; a card wider in the app than in the lab; a height limit in
       the lab only). Now the rule's edge in both, the card's width on the card itself.
     - **Worked out twice:** which way the thumbnails run (the lab had its own test),
       where a block sits (`parentOf`, now the shared one), the card's width (`partWidth`
       in both).
     - **The stepping line** says its value (how many across, of how many).
     - **Tests:** the app at a phone's and a tablet's width; a kept number across in the
       folder tree's column, over the pages and on a phone; the slider with the keyboard;
       how a slide ends; the room around the thumbnails over the pages, lab and app; a drag
       test that could not fail now drags to two first. The scroll-bar run no longer holds
       back the `chromium` tests when it fails. Each of these tests was run on `0418b87`:
       ten failed there (95 expected and 93 read after three key presses; three rows on a
       phone; a column 75 px too wide; and so on); three of the six over-the-pages tests
       passed there, as they should (those already had the rule's room).
     - **Looked at, at three screen sizes:** the lab's Desktop, Tablet and Phone views and
       the app at 1900, 900 and 390 px wide, Thumbnails under the pages with three across
       kept: three rows, three rows, one row.

     **Not in this change:** the number across typed in the lab's controls (the line and
     the arrow keys set it; no line on a phone); floating Thumbnails at the lab's nine
     places in the app (#234 5, approved in 5f C); the Thumbnails button's icon and the
     doubled edge
     ([#230](https://github.com/jacques-devOPS/rmfakecloud/issues/230), Thumbnails button
     and column edge); the Pages part's lowest width against Properties and the folder tree
     ([#260](https://github.com/jacques-devOPS/rmfakecloud/issues/260), Pages keeps a useful
     width: smaller now, since Thumbnails take no share); the folder tree and Properties
     stacked with the pages (#266, with
     [#249](https://github.com/jacques-devOPS/rmfakecloud/pull/249), app draws what the lab
     shows); "This page could not be shown" in a thumbnail whose page the page area shows
     (#220: not seen with the 60-page document, cause not found); library thumbnails (T1).

     **Known limits:** the rule holds where Thumbnails sit directly in the row or column
     of the pages. It does not when they are held with other blocks in a row or a block of
     their own (found by the review, read at `0418b87`): in a row with Properties or a
     toolbar under the pages, the pages are pushed away (0 px, as before this change); in a
     block made in the lab, above or under the pages, Thumbnails are squeezed to a few px;
     a block made in the lab, or a column of a toolbar and Thumbnails, beside the pages can
     still take a share. The rule was written for one placement, not for every block:
     [#272 (design of step 5l: one size rule for every block)](https://github.com/jacques-devOPS/rmfakecloud/pull/272)
     replaces it, and no patch is added here (maintainer, 2026-12-24). Also: in the lab's Edit mode the handle's label ("Thumbnails ×") is cut
     when the part is narrower than the label (a thumbnail size under about 80 px); with a
     scroll bar that takes room, a folder tree column of 220 px holds one thumbnail of 92
     per row, not two; in a window too low for the rows kept, the rows past half of the
     column are cut until the line is moved.

     **Checked against the care list of**
     [#261 (strengthening first)](https://github.com/jacques-devOPS/rmfakecloud/issues/261):
     the thumbnail size and the number across are properties of the layout and of the
     block, per kind of screen; showing and hiding Thumbnails stays one function with its
     toggle button as the control; the lab part was built and looked at first; #244 is not
     merged; nothing is built on an unmerged pull request. Still twice in the code: the
     drawing itself, in the lab and in the app (the known gap of
     [#256](https://github.com/jacques-devOPS/rmfakecloud/issues/256), skeleton check);
     this change adds no number and no decision to either copy.
   - 5l (maintainer, 2026-12-23, in discussion after his test of `0418b87`, the build of 5k).
     **Design approved by the maintainer on 2026-12-23. Reviewed the same day: not good to
     build as written. Revised on 2026-12-24 after that review; point 4 changed the same
     day on his word, after a mockup (a stack that holds Thumbnails snaps to whole
     thumbnails), and on 2026-12-25 after a second one (at the stack's lower limit the
     thumbnails stretch to fill it). The revision was approved by him on
     2026-12-25, after each point the review changed was shown to him as a mockup and
     answered: Thumbnails in a stack; a block stops at half of its row or column; a block
     above or under the pages keeps its height; a theme changes no size; the control size
     and the text size per kind of screen ("Yes, if the revised design is what we were
     talking about now"). Nothing built.** One size rule for every block: what 5k settled for
     Thumbnails is the rule of every block ("the logic of block should apply to all
     elements"). It follows 5k
     ([#270 (thumbnails, one box, a part as large as its thumbnails)](https://github.com/jacques-devOPS/rmfakecloud/pull/270),
     merged on 2026-12-24) and settles
     [#266 (parts stacked with the pages grow)](https://github.com/jacques-devOPS/rmfakecloud/issues/266)
     for the folder tree and Properties.

     **What the maintainer said** (2026-12-23):
     - The sliders put on the folder tree and Properties in `b8150f6` should have been made
       to work; `0418b87` removed them instead.
     - Same rule as Thumbnails: a block's slider sets the side that decides the block's
       size where it sits, is named for that side, and says so when it has no effect.
     - It is not a rule of Thumbnails: it is the rule of every block.
     - Blocks stacked in one column, or in one row, have one slider: the same width, or
       the same height. The line between the stacked blocks is still dragged, and the
       ratio it sets is kept.
     - The line between such a stack and the pages is where the slider puts it.
     - Thumbnails that cover the pages: picking a thumbnail goes to its page and also
       closes Thumbnails, so the page is seen.
     - Three view modes, Desktop, Tablet and Mobile (these docs: the kinds of screen; the
       lab: its Desktop, Tablet and Phone views), each with its own layout, independent of
       the others. A screen has no layout of its own: it loads the layout of the mode
       closest to it. A mode never edited follows Desktop (5e): it "does make sense" and
       stays.
     - No dialog when saving. A function that copies a layout's block order to another mode
       is wanted; it is not designed here.
     - The control size leaves the theme and goes in each mode's layout.
     - Code that fixes the look (on a phone the folder tree is a drawer and Properties a
       cover; over the pages the folder tree can only be a drawer) was acceptable while
       scaffolding. The intent is that blocks and layouts replace fixed code step by step,
       towards a lean, modular, customisable app.
     - "Use in the app" and the Desktop, Tablet, Phone switcher were rushed, and the lab's
       left panel needs polishing and cleaning up
       ([#219 (order and grouping of the controls panel)](https://github.com/jacques-devOPS/rmfakecloud/issues/219)).
     - 2026-12-24, on the review of #270: 5k keeps the placements it reaches; the others
       wait for this step, with no patch inside 5k's special case.

     **Facts**, read in the code at `9e56fc2` (the head of #270 as merged):
     - A dragged line beats a block's number: in a row, a stored share is used before the
       block's own width (`cellOf`, `ui/src/layout/schema.js:440`). A layout of the
       maintainer kept the folder tree at 360 and Properties at 323, in one column drawn
       from the row's shares (233 to 1292): neither number showed.
     - Two blocks in one column: the column takes the widest number (`widest`,
       `ui/src/layout/schema.js:420`), so the other block's number does nothing.
     - Above or under the pages the folder tree and Properties have no number: the lab caps
       them at 200 and 240 px (`ui/ui-lab.html:237`, `:244`); the app draws the folder tree
       there with no limit (#266) and does not draw Properties at all yet
       ([#155 (properties panel in the viewer)](https://github.com/jacques-devOPS/rmfakecloud/issues/155);
       `ui/src/pages/Documents/index.jsx:214`).
     - Only Thumbnails set their own size (`hug`, `ui/src/layout/blocks.js:24`), and only
       where they are a direct child of the row or column of the pages (`hugs`,
       `ui/src/layout/schema.js:398`). Held with other blocks in a row or a block of their
       own, the rule does not reach them: the review of #270 measured the pages at 0 px,
       Thumbnails at 6 px, and a share taken (5k, "Known limits").
     - The numbers and their limits: folder tree 220 (160 to 360), Thumbnails 92 (60 to
       180), Properties 240 (180 to 400) (`ui/src/layout/blocks.js:21`, `:24`, `:25`). A
       number outside its block's limits is put back to the block's usual size when a
       layout is read (`cleanLayout`).
     - In the lab the Thumbnails size is a slider; the folder tree's and Properties' widths
       are typed numbers.
     - A pick in Thumbnails only goes to the page (`goto`,
       `ui/src/pages/Documents/File.jsx:250`). The folder-tree drawer of a phone already
       closes after a pick (`ui/src/pages/Documents/index.jsx:87`). The lab's mock
       thumbnails already take a click.
     - The control size (`h`) and the text size (`fs`) are kept in the theme, one for the
       three kinds of screen (5e); the app takes them from it (`ui/src/layout/theme.js:46`).
       Every ready-made theme carries its own (`PRESET`, `ui/src/layout/schema.js:26`: 32
       and 14, 34 and 14, 36 and 15), so picking a theme changes them. Two presets of the
       maintainer, the second with a phone layout, differ by the control size (35 and 24):
       the lower one holds on every kind of screen.
     - A kind of screen never edited shows the Desktop layout, and gets a layout of its own
       at its first edit (`layoutFor`, `ui/src/layout/schema.js:608`; 5e).

     **The rule, as the user sees it** (revised 2026-12-24):
     1. **Where a block stands.** Follow the layout from the whole window down to the
        pages. At each row or column on the way, the other blocks of that row or column
        stand beside the pages (in a row) or above or under them (in a column). Each of
        them is one of three things:
        - toolbars, the Path or the top menu: as high as their controls, as today;
        - a **block with a size**, alone: the folder tree, Properties or Thumbnails;
        - a **stack**: a row or column of its own that holds at least one block with a
          size, alone or with other blocks. A plain row or column, one inside another and
          a block made in the lab are all stacks.

        Every block with a size is one of these or inside one: there is no other place.
     2. **One size, never a share.** A block with a size standing alone, and a stack, have
        one number: the width beside the pages, the height above or under them. The pages
        take what is left. No resize line gives such a block or stack a share, beside the
        pages or above or under them.
     3. **A stack's number.** One number for the stack, kept in the folder tree and in
        Properties when it holds them (the same value in both), within the limits they all
        allow (both together: 180 to 360). Inside the stack, the lines between its blocks
        are resize lines, as today, and keep their ratio; a toolbar or the Path inside it
        keeps its own height.
     4. **Thumbnails.**
        - Alone beside, above or under the pages: 5k, unchanged. As large as their whole
          thumbnails; the line shows one more or fewer; the slider sets the size of one.
        - In a stack with the folder tree or Properties (decided by the maintainer on
          2026-12-24, on a mockup of three ways to fit them; this one is "stack snaps"):
          the stack is drawn as large as the whole thumbnails that fit in its number,
          beside, above and under the pages alike. The number is kept as set; the drawing
          gives up the room left over, so the stack's size moves in steps of one thumbnail,
          when its number moves and when the size of one thumbnail changes. The number
          across is not used there. The stack is never drawn under its lower limit (point
          3; 160 with the folder tree). Where the whole thumbnails that fit would make it
          smaller, the stack is drawn at that limit and the thumbnails stretch to fill it:
          as many across as fit at their size, each drawn larger than its slider says, so
          that no room is left over (decided by the maintainer on 2026-12-25, on a second
          mockup, of three options: the stack shrinks, the thumbnails stretch, room is
          left over. Number 180, thumbnails of 92 beside the pages: the stack 160 px wide,
          one thumbnail drawn at 140; from 216 on, two across at 92). The stack is never
          smaller than one thumbnail.
        - In a stack without the folder tree and Properties (with a toolbar, or alone in a
          block made in the lab): the stack is as large as its whole thumbnails, as if
          they stood alone, with the same line.
        - Which way they run: along a row when they, or their stack, are above or under
          the pages; down a column when beside them. Nothing else decides it.
     5. **Two handles, one number.** In the lab, one slider for each block with a size
        standing alone and one for each stack, named for what it sets ("Folder tree: width,
        px"; "Folder tree and Properties: width, px"; "Properties: height, px"), live while
        it moves, one Undo step, taking the keyboard. On the page, the line on the side of
        the block or stack that faces the pages. Both move the same number, so the line and
        the slider never disagree. Where the stack holds Thumbnails, the drawing follows
        that number in steps of one thumbnail (point 4).
     6. **Limits.** A number stays within its block's limits (a stack: the limits all its
        blocks allow). The drawing never gives a block or a stack more than half of its row
        or column (as Thumbnails in 5k), so on a small screen it can be drawn smaller than
        its number. The number is kept, and the lab's slider says so ("drawn at 195: half
        of the row"). The same where a stack snaps to whole thumbnails (point 4): the
        number is kept, and the slider says what is drawn ("drawn at 216: 2 thumbnails").
     7. **Over the pages.** As a drawer or a card, the slider sets the panel's width (on a
        phone the folder tree is a drawer: its slider sets the drawer's width). As a cover,
        the folder tree's and Properties' sliders are off and say why. Thumbnails over the
        pages: the slider sets the size of one thumbnail, its height when they float, its
        width as a card or a cover.
     8. **A cover closes on a pick.** A block that covers the pages closes when something
        is picked in it; its button opens it again.
     9. **Per kind of screen.** Every number and every ratio is kept in the layout of the
        kind of screen it was set in (5e; the maintainer's "view mode"). The control size
        and the text size join them.

     **Three parts, each its own pull request, the lab first in each:**
     - **A, the size rule** (1 to 7).
       - The shared rule (`ui/src/layout/schema.js`): one function says what each block
         of a row or column on the way to the pages is (toolbars, a block with a size, a
         stack) and gives its size. `cellOf` reads it, for a width in a row and a height
         in a column; `resizes` gives none of them a share; `linesOf` puts the line on the
         side that faces the pages; `runsAlong` reads the side of the pages. A stack that
         holds Thumbnails with the folder tree or Properties is drawn at the size of the
         whole thumbnails that fit in its number (`hugSize` for that count), or at its
         lower limit with the thumbnails stretched (point 4). Inside a stack nothing else
         changes.
       - What of 5k goes: the handling of Thumbnails as a direct child only (`hugs`, in
         `cellOf` and `resizes`), and the share line that steps over Thumbnails (5k, point
         5): no share line is left in a row or column on the way to the pages. What stays:
         the mark `hug` in the block list (a block counted in whole items), the stepping
         line, the number across and where it counts (`acrossIn`).
       - A layout saved before: when it is read (`cleanLayout`; the result is the same
         however often it is read), in a row or column on the way to the pages that keeps
         shares, a block with a size or a stack whose share is above 0 takes it as its
         number, rounded and brought within its limits (the lab stored the size it
         measured, in px); the shares of that row or column are then dropped. A share of 0
         or none leaves the number as it is. The layout is stored in the new form the next
         time it is saved. The maintainer's layout above becomes: folder tree and
         Properties, one stack, 233 px.
       - The lab (`ui/src/lab/lab.js`, `ui/ui-lab.html`): the sliders of point 5 in "Parts:
         shown or hidden, sizes", named by the rule that draws, off with their reason where
         they set nothing.
       - The app (`ui/src/pages/Documents/LayoutTree.jsx`, `Sidebar.jsx`, `File.jsx`, their
         stylesheets) draws the folder tree and Thumbnails from the same rule. Properties:
         in the lab only, until the app draws it (#155); the rule is the shared one, so
         nothing is left to decide then.
       - **Removed, not stacked on (rule 6):** the lab's caps of 200 and 240 px; the typed
         width boxes; shares in rows and columns on the way to the pages.
     - **B, a cover closes on a pick** (8). One rule in `ui/src/layout/schema.js`, read by
       the lab (its mock thumbnails take a click today) and by the app (`File.jsx`).
     - **C, the control size and the text size per kind of screen** (9). `h` and `fs` move
       from `theme` to each kind of screen's layout. The ready-made themes stop carrying
       them: picking one changes colours, font, corners and button style, no size. The
       preset format becomes `/5`; an older file or stored setting gives its theme's two
       sizes to every layout it holds. A page drawn with no design from the lab in use
       keeps the app's own sizes. Changing a size in a Tablet or Phone view never edited
       gives that view its own layout from then on (5e). In the lab the two controls move
       from Theme to the layout's controls; the app reads them from the layout
       (`ui/src/layout/theme.js`).

     **The four proposals approved with the design on 2026-12-23, after the review:**
     1. Card and floating Thumbnails stay open on a pick (the page stays visible beside
        them): unchanged.
     2. "The top of every slider is the room of the mode" is **restated as point 6**. The
        review showed that the room of a mode cannot be known: a kind of screen covers many
        widths, and the lab's mock is not the real screen. So the number keeps fixed
        limits, the drawing keeps the half, and the slider says when the drawing is the
        smaller of the two.
     3. Thumbnails in a stack: kept, and **made exact in point 4** (the number across is
        not used; the stack is never smaller than one thumbnail; a stack without the folder
        tree and Properties; which way they run). **Changed by the maintainer on
        2026-12-24:** the room left over beside whole thumbnails is given up, so the stack
        snaps to them (point 4); before, the stack kept its size and the room stayed empty.
        **And on 2026-12-25:** at the stack's lower limit the thumbnails stretch to fill
        it, so the folder tree and Properties are never drawn under their lower limit.
     4. The text size moves with the control size: unchanged (part C).

     **Tests.**
     - Unit: what each block of a row or column on the way to the pages is; a number is
       never beaten by a share, beside the pages and above or under them; a stack has one
       number, within the limits its blocks share, and keeps its ratio; a stack with a
       toolbar or the Path, one inside another, a block made in the lab; Thumbnails in each
       kind of stack; a stack with Thumbnails drawn at whole thumbnails for each number
       and each thumbnail size, never under its lower limit, the thumbnails stretched at
       that limit with no room left over; which way they run; an older layout's shares read as numbers (and
       read twice: the same); the control size and the text size per kind of screen and
       from an older file.
     - Browser, as a grid: each block with a size and each kind of stack, on each
       placement (left, right, above, under the pages; each form over the pages), in the
       lab's Desktop, Tablet and Phone views, and in the app at the three widths for the
       folder tree and Thumbnails. For each: the slider at both ends **and the block's
       drawn size read after each**; the line dragged, then the slider moved, and the
       block follows both; the same sizes in the lab and the app; with scroll bars that
       take room. A stack with Thumbnails: no room left over beside them, at both ends of
       both sliders, on each placement. Part B: a pick in a cover closes it, in a card or a floating panel does
       not. Part C: a size set in one view does not change another; a theme picked changes
       no size.
     - Two accounts with different layouts keep their own.
     - Each test of a fault is run once on the code before the change and seen to fail.
     - By hand before handing over: every slider taken with the mouse and with the
       keyboard, held at both ends, on every placement, in the three views (not done for
       `b8150f6`, which is how its faults got through).

     **Not in this change:** the copy of a layout's block order to another mode (wanted, to
     design); the lab's left panel, "Use in the app" and the switcher (#219, with
     [#217 (resize the controls panel)](https://github.com/jacques-devOPS/rmfakecloud/issues/217));
     the phone's fixed drawer and cover and the folder tree's forms over the pages (listed
     in START-HERE, "Not there yet"); Properties in the app (#155); which mode a screen gets
     ([#271 (research: which layout a screen gets; folding phones)](https://github.com/jacques-devOPS/rmfakecloud/issues/271)).

     **After the independent review** (2026-12-23, on `ec886ea`; the report and the answer
     to each finding are on this step's pull request). What it changed here: where a block
     stands is defined for every placement (point 1), so a stack with a toolbar, one inside
     another and a block made in the lab are covered; a stack's limits (point 3); shares
     are gone above and under the pages too (point 2); Thumbnails in a stack (point 4); the
     two limits no longer contradict each other (point 6); floating Thumbnails and a card
     of Thumbnails (point 7); how an older layout is read; what of 5k goes and stays;
     Properties in the app waits for #155; the ready-made themes in part C; the tests; the
     words "stack", "block with a size", "control size" and "kind of screen" in START-HERE.

     **Order, decided by the maintainer on 2026-12-24:** this step is built before the
     lab's left panel is reorganised (#219). Its new sliders go into the panel as it is
     today, and are moved once more when the panel is reorganised. #270, which this step
     builds on, is merged.
   - 5h (maintainer, 2026-12-21: "instead of UI to lab, it should have been lab to UI").
     **State on 2026-12-22 (maintainer): none of the five started; all wait for the guards
     and the skeleton** (START-HERE, order of work;
     [#261 (strengthening first)](https://github.com/jacques-devOPS/rmfakecloud/issues/261)
     has each point's state). Points 3 and 4 are then built on the skeleton
     ([#256](https://github.com/jacques-devOPS/rmfakecloud/issues/256), a function once,
     controls that call it), with
     [#255 (place, move or copy any entry from the controls)](https://github.com/jacques-devOPS/rmfakecloud/issues/255);
     points 1, 2 and 5 do not depend on it and come first within that step (step 4 of the order of work). Point 5 is now
     [#260 (Pages keeps a useful width)](https://github.com/jacques-devOPS/rmfakecloud/issues/260).
     The text below is unchanged. The
     lab first (rule 9 above, START-HERE rule 9). The lab's faults are fixed before more
     work on the app's look or layout, in this order, each with a short design approved
     before code:
     1. The Phone view: the top menu's items never overlap. This is what
        [#240 (5e)](https://github.com/jacques-devOPS/rmfakecloud/pull/240) left open of
        [#239 (lab on a phone)](https://github.com/jacques-devOPS/rmfakecloud/issues/239):
        the lab's Phone view draws every top-menu item in one line, written over each other,
        while the app folds its menu on a phone. Its other points (parts crushed, the
        toolbar wrapping) are checked again once this is done.
     2. A preset loads into the view shown. Proposed, not approved: it changes 5e, where a
        one-layout preset replaces all views and becomes the Desktop view. Wanted: a
        one-layout preset loaded while Phone is shown becomes the Phone view only, the
        others stay; a `/4` preset (all views) still replaces all. Reason: today a view
        cannot be given back its own layout from a file.
     3. One kind of menu, every menu renamable (Account too), any item in any menu or
        toolbar, items placed from the left panel:
        [#236 (one kind of menu)](https://github.com/jacques-devOPS/rmfakecloud/issues/236)
        and its comment of 2026-12-20.
     4. Dragging: an item lands where it is dropped, in a floating toolbar and in a menu:
        [#237 (dragging does not land)](https://github.com/jacques-devOPS/rmfakecloud/issues/237)
        and its comment (the flaky drag test). **Fixed on 2026-12-24** (maintainer: "fix 237
        first"; its pull request). The cause, shown without chance: the place was read from
        the preview, which draws the item at its new place and so moves the blocks under the
        pointer; an item held on a menu's name was drawn in the menu and, at the next move of
        the pointer by one px, beside it. Now the place is read from the layout as it was
        when the drag began (`mapPlaces`, `placeAt`, `ui/src/lab/lab.js`); the preview on
        screen is unchanged. Also: the pointer can go from a menu's name down into the list
        the preview opened (the 4 px between them used to close the list). Lab only; the app
        has no dragging of items. Tests: an item held on each kind of landing place (a menu's
        name, a place in its list, a floating toolbar, the hidden buttons, a block made in
        the lab) while the pointer moves one px to and fro; the first two fail on the code
        before. Known limit: the places are those of the layout before the drag, so where
        the preview has moved a block, the pointer aims at where the block was.
     5. Resize limits: the Pages part keeps a useful width. Found 2026-12-21 in the
        maintainer's settings: a row of Thumbnails, Pages and Properties with the shares
        110, 60, 181, so the pages had the least room. Today a resize line stops at 60 px
        for a block without a sized part (`minOf`, `schema.js`). The limit for Pages is to
        be designed; no issue yet.
     Waiting until then: the buttons (5f D, below), and the "Show hidden files" item of
     [#213 (templates)](https://github.com/jacques-devOPS/rmfakecloud/issues/213), whose
     lab part (a new item) comes first. No longer waiting (maintainer, 2026-12-23): the
     viewer's thumbnails, which come first; their design is 5k above.
   - 5f (approved 2026-12-20). Fixes of the review of 5b and 5c
     ([#234](https://github.com/jacques-devOPS/rmfakecloud/issues/234)) and of the
     maintainer's findings ([#233](https://github.com/jacques-devOPS/rmfakecloud/issues/233),
     [#220](https://github.com/jacques-devOPS/rmfakecloud/issues/220),
     [#221](https://github.com/jacques-devOPS/rmfakecloud/issues/221)). Facts, read in the
     code at `011034d`: the lab gives a column without the pages the width of its widest
     part (`widest`, `lab.js`); the app does not (`LayoutTree.jsx`), so the column of the
     folder tree and Thumbnails takes the width of what is in it and changes when Thumbnails
     open. The lab and the app each hold their own copy of the rule "which block grows,
     which keeps a width"; they already disagree. Four pull requests, in this order:
     - **A. One sizing rule** (built 2026-12-20, [#235 (one sizing rule)](https://github.com/jacques-devOPS/rmfakecloud/pull/235)). A pure function in `ui/src/layout/schema.js` says, for each
       block of a row or column: grows, keeps a width (the widest of its parts, as the
       lab), or keeps its share; and the weights of blocks not drawn now (the lab's
       `measure` fallback, never 0). The lab and `LayoutTree` both use it; their own copies
       go. Also: a box with nothing drawn inside takes no space; resize lines move with the
       arrow keys in the app as in the lab; a resize line never makes a block narrower than
       its parts' lowest width (the lab's limits: Thumbnails 60 px, folder tree 160 px,
       Properties 180 px; Thumbnails 78 px with their 18 px of padding; the Path 120 px in a
       row of strips; added 2026-12-20, maintainer: thumbnails got crushed), nor a narrow
       window a block a resize line sized. The lab and the app draw a block in the rule's
       one order: its share, else it grows (a part keeps its own width inside, as the lab
       draws it), else its width, else its content's size (`cellOf`'s `mode`). What the app
       draws is one pure rule too (`drawnIn`). Fixes #233 part 3, #234 1, 2, 11, 14. Unit
       tests for the rule and for `buttonShown`, `menuSections`, `barGroups`, `sizable`,
       `moveShare` (#234 15).
     - **B. One page, one tree** (built 2026-12-20, its pull request; the places are filled with
       React portals, `Fill` and `Slot` in `LayoutTree.jsx`). The documents page (`index.jsx`) draws the layout's tree
       once; the folder (`Folder.jsx`) and the viewer (`File.jsx`) only fill its parts. The
       tree is not rebuilt when a PDF finishes loading or when a folder or a document opens,
       so the folder tree, the Path, search and rename keep their state. The PDF's document
       (react-pdf) wraps only the parts that draw pages. Folding the folder tree hides its
       part (no empty column). Fixes #234 3, 4, and the remount of 5d.
     - **C. Thumbnails.** **Replaced by 5k above (2026-12-23)**, which keeps what was
       approved here and adds the part's size; the text below is the record of 5f C, built
       in [#244](https://github.com/jacques-devOPS/rmfakecloud/pull/244) (thumbnails, one
       A4 box each; not merged). Every thumbnail the same box; the page fitted inside it, centred;
       the current page's outline drawn on the box, never on the page. When the Thumbnails
       area is wide enough, the thumbnails sit side by side, as many per row as fit (a
       wrapping grid; added 2026-12-20, maintainer). Approved 2026-12-20 (maintainer):
       thumbnails not turned by the viewer's rotation (today `File.jsx` hands its rotation
       to `Thumbnails`); they show each page as the document has it. Floating Thumbnails
       in the lab's nine places, in the same stacks as floating toolbars (`placeOf`).
       Fixes #233 parts 1 and 2, #220, #221, #234 5.
     - **D. Buttons.** A button opens a group's menu whenever a group points at it, in the
       lab and the app (one rule in `schema.js`); View shown only with something in it;
       `ViewerToolbar` built from `ViewerButton` (one copy of each button); dead code of
       `File.jsx` removed; docs brought up to date. Fixes #234 6, 7, 10, 12, 13.
     Not here: the phone (#234 9) stays in 5e. Browser tests in each pull request for what
     it changes (#234 16), lab and app side by side for the maintainer's layout.
     Points discussed (maintainer, 2026-12-20): (1) the thumbnail box is an A4 page
     (210 wide by 297 tall), scaled to the thumbnails' width, for every document: decided;
     (2) viewer buttons put in the top menu strip in the lab (#234 8): drawn in the app's
     top menu: decided (freedom). How, in pull request D: the viewer (`File.jsx`) hands its
     buttons' state and handlers (`v`, today a local object) to one small shared context
     while a document is open and takes them back when it closes; the top menu
     (`Navigation.jsx`) draws a viewer button where the layout puts it with the same
     `ViewerButton` as the toolbars (no second copy), and hides it while no document is
     open, as the lab does in the library; (3) the Path hidden (#234 8): left as
     it is now (the back arrow and rename belong to the Path and go with it), no new code;
     to look at again later.
   For all: the default layout gives today's app (screenshots compared, wide and phone);
   "Use in the app" stays per browser (changed by 5g: per account); tests compare the lab and the app for the default
   layout and the maintainer's layouts (where each block is, side by side or stacked).

The resize report is settled in step 2 at the latest: once the maintainer's preset shows
which borders fail, the fix comes with a test for each pair of blocks that can share a
border.

Each step's pull request gives, as the rules ask: what the maintainer sees, the
approach, the files, what is removed, and the browser tests on desktop and phone sizes.
A drawing of a step is offered in the chat before it is built when the choice is
visual.

**Not changed:** the app looks as it does today until "Use in the app" is pressed in a
browser. Login stays fixed (it is shown before anyone is signed in).

**DC3b** (the setting to keep display copies, in Admin) waits for step 4, so that its
section is a block of the Admin page from the start.

### To approve or change

1. The order 1 to 5.
2. Items of the top menu may leave the top strip (for example, Admin at the bottom of
   the side).
3. Login stays fixed.

## Not rebuilt

- Changelog entries in the repository for every planning change (issues carry them).
- Sync test (#15) and page editing (#17, #18): unchanged plan, after the rebuild.
