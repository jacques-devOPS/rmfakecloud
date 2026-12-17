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
   it; findings are posted on the pull request before the maintainer reviews.
5. **Tests on GitHub.** Go tests and browser tests (Chrome, Firefox, WebKit) run on every
   pull request; nothing merges unless they pass.
6. **Stop rule.** If a fix needs a workaround (a special case, an `!important`, a
   timing delay, a "check if a dialog is open"), stop and revise the design instead.
7. **Replace, do not stack.** When an upstream rule or component is in the way, change or
   remove it; do not add an override on top.
8. **One change, one purpose.** No pull request mixes features. Commit messages state
   cause, fix and tests.

## Order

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
| 8 | DC1–DC4 Display copies, each page on its own | Design waiting for approval; found while measuring slow loading (#192) |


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

**A design waiting for the maintainer's approval. Nothing here is built.** The words are
defined in `docs/START-HERE.md`, "Words" (pull request #196, the project's words): sync,
hash, root update, handwriting data, page file, document file, notebook, display copy,
export, build, the build (a version), text layer, cache and kept, last page read, page
list, library thumbnail, page thumbnails, background pass, built on open, queue, worker.

### In plain words

- **Today.** Someone opens a notebook in the web viewer. The server makes one big PDF
  holding every page of the notebook, and sends all of it to the browser. Only when the
  whole PDF has arrived can the browser show a page. A notebook of 36 handwritten pages
  takes over two seconds and 8 MB, to show one page.
- **With this design.** The browser asks two kinds of questions instead:
  1. "Which pages does this notebook have?" The server answers with the **page list**.
  2. "Send me this page." The server answers with that page alone, as its own small PDF
     (a **display copy**). The browser asks this once for each page it is about to show:
     once in the One page view, twice in the Two pages view, a few times in Continuous.
- **The page list** is a short list with one line per page, in reading order. Each line
  holds the page's id and its width and height. It is **not a table of contents** (no
  titles, no chapters) and it is more than a page count: the number of lines is the
  number of pages, and the sizes let the browser lay the view out before any page has
  arrived. Example, a notebook of 3 pages:

  | Line | Page id | Width | Height |
  |---|---|---|---|
  | 1 | `fd4c…` | 447 pt | 648 pt |
  | 2 | `0b7e…` | 447 pt | 956 pt |
  | 3 | `c21a…` | 482 pt | 688 pt |

  The sizes differ because a notebook page grows when the writer goes past the edge of
  the screen.
- **Then two more things, so that even the first open is fast:** the server keeps each
  display copy once it is made, and it makes them by itself shortly after the tablet has
  synced, before anyone opens the notebook.

### Measurements, facts and decisions

- **Why.** To show one page, the server builds the export (the whole document as one
  PDF) and the browser downloads all of it, on every open. Measured on one real notebook
  (36 pages, 503,700 pen points; the build 5052987; server and viewer on one machine,
  Chrome without a window, 1911 × 900):

  | Opened | Server answers after | Sent | Page on screen after |
  |---|---|---|---|
  | Whole document (today) | 1.8 to 2.3 s over all runs | 8,045 kB | 2.3 to 2.6 s |
  | One page alone, built on open (typed text) | 0.04 s | 21 kB | 0.13 to 0.22 s |
  | One page alone, built on open (heavy handwriting) | 0.15 s | 508 kB | 0.39 to 0.42 s |
  | One page alone, built on open (the tallest page) | 0.23 s | 700 kB | 0.60 s |
  | One page alone, display copy kept | 0.003 s | same | 0.08 to 0.31 s |
  | Page list (36 sizes), read from the page files | 0.40 s | 3.6 kB | |
  | Page list, kept | 0.004 s | 3.6 kB | |

  The one-page rows come from a throwaway experiment (a route per page, results kept
  under the page file's hash), not from merged code, and show one page alone: no page
  turns, no Continuous, no page thumbnails. With 36 pages, once the file is in the
  browser, pages draw in 0.05 to 0.37 s, and the largest-page fit (#169) and the text
  layer (#159) cost nothing measurable.
- **Facts the design rests on** (checked on `rebuild`).
  - Each file of a document is stored under its hash (`internal/storage/fs/blobstore.go`,
    `StoreBlob`; pages are read by hash in `internal/storage/models/archive.go`). The
    hash is sent by the tablet; the server does not check it against the content. So "a
    changed page has another hash" rests on the tablet.
  - A firmware 3.x notebook page grows with what is written beside or below the screen
    (`internal/storage/exporter/pdf.go`, `Bounds` in `internal/rmformat/format.go`): in
    that notebook 31 different sizes in 36 pages, heights from 596 to 2,447 pt. Its size
    is known only after reading the page file, and also depends on the screen recorded in
    the document's `.content` file (`internal/rmformat/content.go`). A firmware 2.x page
    has one fixed size. A page with nothing written has no page file. A PDF's page sizes
    come from the document file.
  - A sync's root update and every change made from the web (`updateTree`) end in one
    place: `StoreBlob` with the name `root` (`blobstore.go`). How many root updates one
    sync makes is not known (`docs/protocol.md`, Gaps).
  - A PDF with nothing written on it is sent as the document file, untouched
    (`PdfGenerator.Generate`).
  - A page file that cannot be read is drawn as an empty page, with a line in the log
    (`archive.go`); reading has a time limit (`format.go`).
  - No code deletes a synced file that no document uses any more: permanent deletion and
    emptying the trash take the document out of the library list only
    (`internal/storage/fs/library.go`; `docs/protocol.md` section 4.3). The server's
    folder therefore already holds every earlier version of every page.
  - Settings are read from environment variables only (`internal/config`); the Admin
    page holds only the user list and is for admins only.
- **Decided by the maintainer (2026-12-17).**
  - The server is a sync tool first. It never changes a page file or a document file, and
    nothing is ever read back from a display copy into them.
  - Numbers in display copies are not shortened (pull request #194, numbers written
    short: closed).
  - Pages are built when they land on the server, not when someone opens them; the
    background pass must not overwhelm the server.
  - Keeping display copies is an option, and the option says that it takes space.

### What the user sees

- Expected, to be measured in DC2: a notebook opens at its page, also at its last page
  read (#162), in a fraction of a second where today it takes seconds; page turns
  likewise. Measured so far only on one machine with the server beside the browser.
- Admin (admins only) gains one setting and one status line:
  - **Keep display copies of pages** (on / off). Under it: "Pages open faster. The server
    then needs more space: for handwritten pages, roughly as much again as the pages
    themselves (measured on one notebook)."
  - Status: `Background pass: 212 / 480 notebooks (3,140 / 7,900 pages) · 1.2 GB`, then
    "up to date"; pages that could not be built are counted apart ("3 pages could not be
    built"), so the line still reaches "up to date".
- Download PDF and Download .rmdoc are unchanged. PDFs and EPUBs open as today.

### Steps (one pull request each)

**DC1 — The server can send a single page of a notebook, and the list of its pages.**
- Two new questions the browser can ask the server (see "In plain words"): the page list
  of a notebook, and one page of it without the others. Nothing changes on screen yet:
  the viewer starts using them in DC2.
- `GET /ui/api/documents/:docid/pages`: says whether the document is shown page by page
  (`byPage`: true for a sync 1.5 notebook, false for a PDF, an EPUB and every sync 1.0
  document), and if so the page list, each page with a version (see DC3).
  `GET /ui/api/documents/:docid/pages/:pageid`: the display copy of that page. The
  address carries the page's id, not its number, so a sync between the two requests
  cannot make it point at another page.
- Built on open, nothing kept yet. A page with nothing written: an empty page of the
  screen's size. A page whose file cannot be read: an error answer, never an empty page.
- The display copy is made by the code that makes the export (`exporter.RenderRmapi` on
  one page), so a page looks the same in both.
- Files: new files in `internal/storage/fs` and `internal/ui`; two lines in
  `internal/ui/routes.go`; `docs/web-api.md`, `docs/architecture.md`.
- Tests: Go: for each page of a notebook, the display copy has the size and the drawing
  (its content, compared as text) of that page of the export; the list's sizes equal the
  export's; an empty page; an unknown page id; a page that cannot be read; a PDF and a
  sync 1.0 document answer `byPage: false`.

**DC2 — The viewer asks only for the pages it shows, in every view.**
- What it asks for after the page list: One page, the page shown; Two pages, the two
  pages shown, both at the same time; Continuous, the pages in and near the window, more
  as the reader scrolls; page thumbnails, the pages whose small pictures are in view.
  The pages next to the ones shown are asked for ahead, so a page turn is ready. Two
  pages together are expected to take about as long as the slower of the two; not
  measured (the experiment showed one page alone).
- The viewer asks for the page list. `byPage: false`: today's flow. `byPage: true`: it
  asks for the pages it shows: One page, Two pages and Continuous (boxes sized from the
  list; the largest-page fit, #169, worked out from the list instead of asking every
  page), page thumbnails, the last page read (#162).
- Selecting and copying text (#159) and Select all (#184) must work as they do today,
  also across the pages on screen in Continuous: the existing `textselect.spec.js` tests
  pass unchanged. Believed to hold, because a selection is made on the page area and
  not inside one PDF; to be shown in this step, and the step is not merged otherwise.
- Removed: for notebooks, loading the whole export in the viewer.
- Files: `ui/src/pages/Documents/File.jsx`, `PageView.jsx`; `docs/architecture.md`.
- Tests: browser: a notebook of mixed page sizes in each layout and fit, a page typed in
  the page box, the last page read, page thumbnails, text selection, on desktop and
  phone sizes; only the pages shown are asked for; the time to the first page, recorded.

**DC3 — Display copies are kept.**
- A display copy, and a page's size, are stored in the user's folder under a name made
  of three parts: the page file's hash, the screen from the document's details, and a
  **drawing version**, a number in the code raised by any change to how pages are drawn.
  After an upgrade that draws differently, copies with the old number are not used; they
  are removed and built again by the pass. This name is also the page's version in the
  page list, so the browser can keep a page too: the address of a display copy never
  shows anything else.
- A page that could not be built is never kept. Its name is remembered in a small file
  with the reason, so it is not tried again at every start and every open; it is tried
  again after an upgrade (new drawing version).
- A page being built is built once: a second request for it, or the background pass,
  waits for the first and gets its result.
- Written through a temporary file, as the last page read is (`viewerpositions.go`).
- **The setting** "Keep display copies of pages". On: as above. Off: nothing is kept,
  pages are built on open, and the copies already kept are deleted (the space comes
  back).
- **Removal:** at the end of each background pass, display copies whose page file no
  document of that user uses are deleted. A document in the trash still uses its pages.
  This is the first code here that deletes because "no document uses it": it deletes
  display copies only, never a synced file.
- **Guard, no setting:** while less than 10 % of the disk that holds the data folder is
  free, no new copy is kept and the pass stops; copies already kept stay; pages are built
  on open. Where the free space cannot be read (some systems), the guard is off and the
  status line says so.
- Files: new files in `internal/storage/fs`; routes to read and save the setting in
  `internal/ui` and `docs/web-api.md`; the setting in `ui/src/pages/Admin`.
- Tests: Go: store and reuse; a changed page, another screen and a new drawing version
  each give a new copy and remove the old; a failed page is not kept and not retried; two
  requests at once count one build; removal keeps the trash's pages; the guard, with the
  free-space reading replaced in the test; the setting off deletes. Browser: the setting.

**DC4 — Background pass.**
- **Where it hooks in:** one call where the root is stored (`StoreBlob`, name `root`),
  which covers a tablet's sync by every route and every change from the web. The pass
  starts a few seconds after the last root update, so several updates in one sync start
  it once. Whether a tablet request is being served is known in one place
  (`internal/app/routes.go`). Both are small additions to upstream files.
- The page files of notebooks not yet built are put in the queue. One worker for the
  whole server, one page at a time, users in turn so that one large library does not
  hold up the others.
- Order of work: (1) a page someone is waiting for, at once, then the pages next to it
  and the rest of that notebook; (2) the page sizes of every notebook; (3) page 1 of
  every notebook; (4) the remaining pages, most recently changed notebooks first.
- The worker waits while a tablet's request is being served. A sync never fails or waits
  because of the pass.
- The queue is not saved: at start-up, and on any open, pages without a copy are found by
  comparing names. The library already stored is worked through the same way.
- The status line (a route in `internal/ui`, `docs/web-api.md`, `ui/src/pages/Admin`).
  The pass runs only while "Keep display copies of pages" is on.
- Tests: Go: the order; one start for several root updates; the wait during a tablet's
  request; a failing page; restart; two users in turn. Browser: the status line.

**Later, each needing its own design.**
- PDFs with handwriting: a handwriting layer per page over the page from the document
  file, so that the document file is not copied into the cache. Untested idea.
- Library thumbnails (T1): the approved design has the browser draw page 1; the page-1
  display copy could be what it draws from.
- More than one worker; a size ceiling.

### Estimated cost of the background pass

The pass has never run. From the time to build single pages of one notebook on the test
machine (10 ms for a light page, 55 ms for a median handwritten page, 205 ms for the
heaviest): about 1 minute per 1,000 pages on one core. Memory is expected to be that of
one page; not measured.

### To approve or change

1. The four steps and their order; notebooks first, PDFs with handwriting later.
2. **Where the setting is saved.** It would be the first setting not read from the
   environment. Proposed: a small file in the data folder, written from Admin, with an
   environment variable giving the value when the file does not exist.
3. The setting's wording, and that turning it off deletes the copies.
4. The 10 % guard in place of a size ceiling.
5. The order of work in the background pass, one worker for the whole server.

### Open points

- **Space.** "Roughly as much again as the pages themselves" comes from one notebook
  (about 8 MB of display copies for about 8 MB of page files). Other pens and typed text
  are not measured. Because earlier versions of pages stay on the server, the copies
  (current pages only) are a smaller share of what the server already uses.
- **The tablet may store a page's size itself** in a block the decoder skips (scene info,
  `docs/protocol.md` section 7.3): a guess, to check on real files.
- **Reading each user's library list in the pass:** `GetCachedTree` also writes a file,
  with no lock; the pass adds one more reader. To settle in DC4.
- **Sync 1.0** keeps its own flow (`fs/documents.go`: an annotated PDF kept in `.cache`).
- Pull request #195 (export pages finished in parallel): still useful for Download PDF;
  its workers are not the background pass's worker.
- Not measured: a phone, a slow link, page turns, a large library, PDFs with handwriting.

## Not rebuilt

- Changelog entries in the repository for every planning change (issues carry them).
- Sync test (#15) and page editing (#17, #18): unchanged plan, after the rebuild.
