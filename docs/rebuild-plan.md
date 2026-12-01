# Rebuild plan

Everything added to this copy since upstream `962a73b` is treated as **not implemented**.
Each item below is a design to approve before any code is written. Approved designs are
rebuilt on a new branch, `rebuild`, started from upstream, one pull request at a time.

Current state, for reference: 30 merged changes, +9,391 / −613 lines; `ui/src/App.scss`
grew from 276 to 724 lines; the browser tests (`scripts/e2e`) never run on GitHub.

## Rules

1. **Design first.** Every change starts as a design in this file or its issue: what the
   user sees, the approach, files touched, what is removed, line budget, tests. The
   maintainer approves it before code is written.
2. **The maintainer merges.** Pull requests are opened, never merged, by the assistant.
3. **Line budget.** Each design states a budget for added lines (excluding tests and
   copied third-party code). A pull request over budget is stopped and the design revised.
   Consolidation work must remove more lines than it adds.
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

Budgets exclude tests and the copied parser (`internal/rmscene`, MIT, ~2,100 lines).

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
- **Budget:** 120 lines (workflow and version), docs not counted.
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
- **Budget:** 1,200 lines (current: ~1,550).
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
- **Budget:** 350 lines.
- **Tests:** browser: select, select all (list and grid), each action; Go: move validation.

## L2 — Drag and drop

- **User sees:** dropping files from the computer uploads them; dropping items moves them;
  same gesture on the list, the folder page and the sidebar. Upload button.
- **Approach:** one drop handler; native drag-and-drop on rows and tree folders.
- **Removes:** the permanent drop zone; documents in the sidebar (folders only).
- **Budget:** 150 lines.
- **Tests:** browser: upload by drop, move by drop on list and tree.

## L3 — Order and names

- **User sees:** folders first whatever the sort; name order by default, natural (2 before
  10), last choice remembered; long names on one line with "…"; rename in place
  (right-click a name, or click the name in the viewer).
- **Budget:** 80 lines.
- **Tests:** browser: sort cases; rename in place in list, grid, viewer.

## L4 — Back to the folder

- **User sees:** from a document: back arrow, Esc, browser Back; the list returns to the
  document, highlighted.
- **Approach:** the address is the only source of the current item (no separate
  selection state), so Back/Forward work without special handling.
- **Removes:** the history listener and the "same address" guard.
- **Budget:** 60 lines.
- **Tests:** browser: arrow, Esc, Back, Forward.

## S1 — Layout and stylesheet

- **User sees:** sidebar resizable and collapsible; action bar and headers stay on top
  while scrolling; on phones (below 800 px): menu button, folder list as a drawer, one line
  per item, no sideways scrolling; pages taller than the window scroll.
- **Approach:** rewrite the stylesheet per area (layout, list, viewer), mobile-first, one
  breakpoint. Remove upstream rules that fight the layout instead of overriding them:
  50 px page margins, global canvas sizing, the 25 vh tree cap (#79), fixed column widths.
- **Removes:** every `!important` added here; target `App.scss` ≤ 400 lines (now 724).
- **Budget:** net negative.
- **Tests:** browser at 380, 620, 1300, 1900 px: no sideways scroll, ≥ 8 items on a phone,
  drawer, pinned bars.

## V1 — Viewer toolbar

- **User sees:** one toolbar: thumbnails, page box, zoom − % +, fit page / width, rotate,
  layout (one page, continuous, two pages), properties, export. Ctrl/Cmd + − 0, arrows.
- **Approach:** split into `ViewerToolbar`, `PageView` (single, spread, continuous with
  only nearby pages drawn), `zoom.js` (pure functions, unit-tested). Fit computed once per
  document in continuous and two-page layouts. Keyboard handled in one place that knows
  which element has focus (no "dialog open" checks).
- **Budget:** 500 lines (current viewer: 642 in one file).
- **Tests:** unit: zoom; browser: each control, layouts, keyboard.

## V2 — Properties panel

- **User sees:** type, size, pages, dates, folder, tags; book and PDF metadata; tablet
  model, templates, typed text, formats.
- **Approach:** server fills the existing metadata endpoint; panel shows rows that have a
  value.
- **Budget:** 350 lines (server 250, page 100).
- **Tests:** Go on a notebook, PDF, EPUB; browser: panel rows.

## V3 — Thumbnail strip — included in V1.

## V4 — Phone viewer — included in S1 and V1 (toolbar on one row, menu within the screen).

## E1 — Export pages

- **User sees:** menu grouped as Whole document (PDF for reading anywhere, .rmdoc editable)
  and Pages (Copy pages to a new document…, Download pages…). Copy creates an editable
  notebook in the same folder that reaches the tablet.
- **Approach:** server: page selection parser; PDF extraction; `.rmdoc` extraction that
  keeps strokes, typed text and templates, cuts the PDF to the pages used.
- **Budget:** 450 lines (server 350, page 100).
- **Tests:** Go: selections, notebook page, annotated PDF re-ordered, PDF without page list;
  browser: each menu entry.
- **Not verified yet:** an extracted notebook opened and edited on the tablet.

## T1 — Thumbnails

- **User sees:** page 1 in the grid and, small, in the list.
- **Approach:** the tablet does not upload its thumbnails. The browser draws page 1 from a
  page-1 export and sends the JPEG to the server, which keeps one per document (keyed on
  its pages) for every device; removed on permanent deletion.
- **Budget:** 200 lines (server 100, page 100).
- **Tests:** Go: store, key, delete; browser: second device draws nothing.

## Not rebuilt

- Changelog entries in the repository for every planning change (issues carry them).
- Sync test (#15) and page editing (#17, #18): unchanged plan, after the rebuild.
