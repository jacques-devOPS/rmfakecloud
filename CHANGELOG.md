# Changelog

Changes to this copy of rmfakecloud, newest first. The version shown in the web interface (commit · date) matches the merge commit of each entry.

## Planning

New or changed issues, not yet built.

- 2026-11-29 — #90 hidden tree node in the address, #91 thumbnails drawn again on every device (both fixed in PR #92).
- 2026-11-29 — #85 folders made in My Files had a missing parent, #86 error messages hid the reason, #88 phone export menu (all fixed in PR #89). #87 slow on an older Galaxy Tab (data needed). #8 health check extended. #15 renamed "Sync test".
- 2026-11-28 — #83 grid checkboxes float, no select all (fixed in PR #84).
- 2026-11-28 — From the Fold 8 test of a654827: #78 phone follow-ups (fixed in PR #80), #79 drawer cuts the top row. #23 thumbnails scheduled after the phone fixes.
- 2026-11-28 — #69 back to the folder (built in PR #71). #70 left edge cut: closed, probably screenshot cropping. #53 traced to the Print to E-Paper extension (print-to-remarkable#2). #17 includes inserting pages from a PDF or .rmdoc. #15: test steps written in the issue.
- 2026-11-28 — #67 Move dialog: create a new folder from it.
- 2026-11-28 — Bugs from testing 8fbf417: #64 zoom changes in continuous scroll, #65 action bar scrolls away and space unused (both fixed in PR #66). #52 extended to the whole Documents page.
- 2026-11-28 — #62 keyboard and game controller navigation. #29: Print to E-Paper stays a separate repository; rmfakecloud offers download and pairing from Integrations (proposal).
- 2026-11-28 — Goal extended: compatible with every tablet and firmware (#60), no bloat (size budgets added to #50).
- 2026-11-28 — Goal written in README and ROADMAP: parity with upstream, better interface, easy switch. New: #55 parity checklist, #56 migration from upstream, #57 beginner setup guide, #58 keep up with upstream.
- 2026-11-28 — #52 viewer: more room for the pages (sidebar collapses, panels, one-line toolbar). Bug #53: documents named with a full Windows path.
- 2026-11-28 — #50 build overhaul: build images on GitHub instead of CT 100, lighter web build (icons, type check, dates).
- 2026-11-28 — #46 viewer toolbar modelled on Chrome's PDF viewer (holds #9, #10, #11, #12, #16); #16 gains "save pages as a new document". Bug #47: image-based PDF drawn small in a corner.
- 2026-11-28 — display bugs from testing build 0ab4a83: #41 narrow window hides the list, #42 navigation bar overflows, #43 double scrollbars; notes added to #9 (default fit to page) and #24 (dates and breadcrumb on one line).
- 2026-11-28 — #39 quick rename from the viewer and by right-click in the list.
- 2026-11-28 — #16 widened: save a single page as its own PDF, for PDFs and notebooks.
- 2026-11-28 — #37 research: tablet SSH features from the web interface.
- 2026-11-28 — #33 restore from trash to the original folder.

## 2026-11-29

### PR #92 — Thumbnails shared between devices; hidden tree node fixed
- A thumbnail drawn by one browser is kept on the server (~10 KB JPEG next to the document) and reused by every other device and browser; the browser's own cache stays the first level (#91).
- Kept while the pages are unchanged (renaming or moving does not redraw); removed when the document is deleted for good, kept while it is in the trash.
- The folder tree's hidden top node no longer reaches the address bar or the breadcrumb; `/documents/__REACT_ARBORIST_INTERNAL_ROOT__` opens My Files (#90).

### PR #89 — Folders made in My Files; error reasons; phone export menu
- Folders created with Create Folder in My Files were stored with a parent that does not exist ("root"); moving items into them failed. New folders are stored correctly, and folders made before the fix work as destinations (#85).
- A refused move now shows the server's reason next to each name; refused moves are logged on the server (#86).
- Phone: the export menu is never wider than the screen and stays inside it (#88).

## 2026-11-28

### PR #84 — Grid view: checkboxes and select all
- Checkboxes stay in their item's top-left corner; they floated between rows and over the action bar when scrolling (#83).
- Select all in grid view: a bar pinned under the action bar (#83).
- Browser tests now cover the grid view.

### PR #82 — Page-1 thumbnails
- Grid shows page 1 in place of the icon; list shows a small one (#23).
- The tablet does not upload its own thumbnails (checked on CT 100: none in the data folder), so the browser asks for page 1 only, draws it with pdf.js and keeps a 240 px JPEG in its cache until the document changes.
- Only for items near the view, two at a time, documents up to 20 MB; folders, larger documents and failures keep their icon. No server change, no new library.

### PR #81 — Folder drawer uses the full height
- Removed an upstream rule that capped the folder tree at 25 % of the screen height below 769 px; the tree scrolled in a small box and cut its top row (#79).

### PR #80 — Phone follow-ups
- Pages taller than the window scroll (home page could not be scrolled) (#78).
- Below 800 px: viewer toolbar on one row that scrolls sideways, export menu kept on screen; document name on one line in the breadcrumb; narrower sidebar button column (#78).

### PR #77 — Phones and foldables
- Below 800 px: navigation collapses into a menu button; the folder list is a drawer over the documents (closed by default, closes after picking a folder or tapping beside it); page margins 8 px instead of 50 px (#76, #42, #41).
- File list: one line per item, long names end with … (full name on hover); the date column hides below 800 px, the size column below 480 px (#24).
- No sideways scrolling; the folder tree has a single scrollbar (#43); code on the home page wraps.
- Done with CSS and the Bootstrap menu already in place: about 75 lines of styles, 15 lines of code, no new library.

### PR #74 — Clearer export menu
- Grouped by purpose: Whole document (Download for reading anywhere (PDF) / for a reMarkable, editable (.rmdoc)) and Pages (Copy pages to a new document… / Download pages…) (#73).
- Copy pages: one action, Create; always an editable notebook that appears on the tablet. Download pages: PDF or .rmdoc buttons, explained in the dialog.
- Fixed: Esc in a dialog of the viewer also closed the document.

### PR #72 — Export pages as an editable notebook
- Export menu: Save this page (.rmdoc, editable). Save pages… now offers Notebook (.rmdoc, default) or PDF, to download or to save as a new document.
- The new notebook keeps the pages' strokes, typed text and templates, so it stays editable on the tablet. For an annotated PDF it carries only the PDF pages used, re-numbered; for a PDF never opened on the tablet, the page list is created (#16).
- Not for EPUB (the tablet lays out EPUB pages itself): PDF only, with a clear message.
- Server: `?type=rmdoc&pages=…&name=…` on the document export.

### PR #71 — Export pages; back to the folder
- Viewer export menu: Save this page as PDF; Save pages… (e.g. 3, 1-3, 5 or 7-) to download, or save as a new document in the same folder (appears on the tablet at the next sync). Works for PDFs and notebooks (#16).
- Server: `?pages=` on the document export returns only those pages; a wrong selection gets a clear message.
- Back to the folder: arrow left of the breadcrumb, Esc or Backspace, and the browser's Back / Forward; the list returns scrolled to the closed document, highlighted for a moment (#69).

### PR #66 — Layout: resizable sidebar, pinned actions, stable zoom
- Folder list on the left: drag its edge to resize (default 280 px), button to hide it; both remembered (#52).
- Breadcrumb, action bar and column headers stay at the top while the list scrolls; names take the free width, size and date are compact (#65).
- Continuous and two-page layouts: the fit zoom is computed once per document, so it no longer changes while scrolling through pages of different sizes (#64).

### PR #54 — Rename in place
- Viewer: click the document name in the breadcrumb (or press F2) to rename it; Enter saves, Esc cancels (#39).
- List and grid: right-click a name to rename it in place; no menu (#39).

### PR #49 — Viewer toolbar, zoom, layouts, thumbnails; name order by default
- One toolbar above the pages: thumbnails, page box (type a number), zoom − / % / +, fit to page ↔ fit to width, rotate, layout, properties, export (#46).
- Zoom: 25–500 %; 100 % is the printed size; typed percentage; Ctrl/Cmd + wheel or pinch; Ctrl/Cmd + / − / 0 (#9).
- Layouts: one page, continuous scroll (only pages near the view are drawn), two pages side by side (#10).
- Thumbnail strip: drawn as it scrolls, click to go, current page highlighted (#11).
- Pages are drawn at their real size: no more white area around them, which also explains the image drawn in a corner (#47, to confirm on the real file).
- Settings remembered per browser: layout, zoom mode, thumbnails, properties.
- File list: sorted by name by default, natural order (2 before 10), last choice remembered.
- Uses pdf.js inside the page, not the browser's own PDF viewer: same in Chrome, Firefox, Safari and Ladybird.

### PR #45 — Properties panel in the viewer
- Info button beside Download opens a panel next to the pages; drag its left edge to resize; open/closed and width are remembered (#12).
- Document: type, folder, size, pages, created, modified, last opened (and page), favourite, tags.
- Book (EPUB): title, authors, publisher, date, language.
- PDF file: title, author, subject, keywords, creating app, producer, dates, page size, PDF version, password protection.
- reMarkable: tablet model (from page size), orientation, pages written on, typed text, templates, lines format, content format.
- Server: `GET /ui/api/documents/:id/metadata` returns these (was a stub).

### Verified on the tablet
- 2026-11-28 — moves, deletes, restores and empty trash made on the web reach the Paper Pro, and the reverse (builds 0ab4a83 and earlier).

### PR #40 — Folders above documents
- List and grid show folders first whatever the sort; the sort applies inside each group (#7).
- Grid view follows the list's sort instead of the server's order.

### PR #36 — Version in the web interface, working checks, changelog
- Navigation bar shows the build's commit and date (#34).
- Removed the upstream workflows that failed here and emailed on every merge: mkdocs, CodeQL, Docker Hub, Release. The build-and-test check now runs on `main` and on pull requests (#35).
- This changelog.

### PR #32 — Issue templates; roadmap points to issues
- Feature, bug and research templates.
- Every roadmap item is an issue (#6–#31); ROADMAP.md links them.

### PR #5 — One drop gesture; folders-only sidebar
- Dropping files uploads them, dropping items moves them, on the list, the folder page and the sidebar.
- Sidebar shows folders only. Upload is a button; the permanent drop zone is gone.

### PR #4 — Library management
- Rename, move by drag and drop, Move to… dialog, trash with restore, empty trash.
- Actions on several selected items: move, trash, download.
- Server refuses moving a folder into itself or into a document; changes notify the tablet to sync.

### PR #3 — Selection
- Select all selects every item of the folder.
- Checkbox click area fills its cell (list) or corner (grid), so selecting no longer opens the file.

### PR #2 — Roadmap

### PR #1 — Baseline
- Notebooks from firmware 3.x render in the viewer and in PDF export: pen strokes, highlights, typed text, Paper Pro page sizes.
- Viewer downloads the whole PDF before rendering instead of requesting it in pieces.
- Docker build pinned to Node 24 (Node 26 has no corepack).
- README section on this copy and AI-assisted development.

## Deployment changes (outside the repository)
- 2026-11-28 — CT 100 memory raised: the web interface build (~585 MB peak) was killed at deploy of 8cf5bab. See #50.
- 2026-11-28 — Cloudflare tunnel on CT 100 uses `protocol: http2` instead of QUIC (`/etc/cloudflared/config.yml` line 3).
- 2026-11-28 — CT 100 builds the image from this repository (`/opt/rmfakecloud/deploy.sh`), image `rmfakecloud:local`.
