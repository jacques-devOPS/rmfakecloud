# Start here

For anyone, person or AI agent, picking up work on this repository. Read this page first; it says what the project is, how work is done, and where everything else is written down. If something here is out of date, fixing it is part of your change.

## What this is

A copy of [ddvk/rmfakecloud](https://github.com/ddvk/rmfakecloud), the self-hosted replacement for the reMarkable cloud. It is being **rebuilt from upstream one reviewed change at a time**, then extended.

- **Now:** rebuild the earlier work (rendering, library, viewer, layout) cleanly on top of upstream. Order and designs: [`docs/rebuild-plan.md`](rebuild-plan.md).
- **Then:** add features from the backlog in [`ROADMAP.md`](../ROADMAP.md). Many are features found in tablet managers (reManager, RCU, and a separate desktop manager app): library management, previews, export, templates. **Only features that work through the cloud are in scope.** Anything that needs an SSH connection to the tablet is out of scope for now.
- **Shared findings:** the separate desktop manager app (rM Manager) talks to the tablet directly over SSH or USB and is separate code. Both work on the same tablets and files, so protocol and file-format findings are shared: they go in [`docs/protocol.md`](protocol.md) with their marks, whichever project found them.
- **Why the lab exists:** rmfakecloud does not impose one interface. The aim is a modular interface: every piece (menus, boxes, toolbars, buttons) can be moved, removed or swapped, and every function keeps working. Not there yet: the pages and the top menu cannot be removed, the library action bar's buttons are fixed, the folder tree can go over the pages only as a drawer, and on a phone the shared rule makes the folder tree a drawer and Properties a cover, whatever the layout says (the app does not draw Properties yet). Everything in this list is fixed in the code, from the time the app's frame was first put up; the intent is that blocks and layouts replace such fixed code step by step (maintainer, 2026-12-23). The lab is the open workbench where any user builds the way they want to use the app: a theme, and a layout for each kind of screen. A design is applied to the user's own account (the lab page sends nothing itself: the app in that browser sends it, and other devices take it at start, when the app comes back to the front, or back online), and can be exported, imported and shared with other users as a preset file. So the app must draw any design from the lab as the lab shows it, on every kind of screen. "Copy settings" is a debugging aid, not the way a design reaches the app. The lab is an editor: it does not read the account's settings back (maintainer's direction since #101 and #165; restated 2026-12-21).
- **How it is to be built (the skeleton; an aim, the code is not there yet):** the code keeps a function of the interface once (rotate, next page, open Admin). A control (a button, a menu item) calls a function; several controls may call the same one, in different places. Properties (the place, choices such as "hide while reading") belong to the control or to the part or toolbar that holds it, not to the function. The lab is the user's interface to build the server's interface; the app draws the lab's design by the same rules, from the same code. Today: the rules are shared (`ui/src/layout/`), the drawing is still written twice (lab and app), an original button and what it does are one thing, placed once (the items a user makes in the lab call functions from one list). The gaps and the check of the code: [#256 (skeleton: check the code and optimise)](https://github.com/jacques-devOPS/rmfakecloud/issues/256) (maintainer, 2026-12-22).
- **Constraint:** everything upstream does keeps working (tablets, firmware 2.x and 3.x, sync 1.0 and 1.5, apps). Upstream changes are merged in regularly, so changes to upstream files are kept small and new code goes in new files.

## Branches

| Branch | Role |
|---|---|
| `rebuild` | The current line. Every pull request targets it |
| `main` | The earlier line, kept for reference only. Its features are being rebuilt; do not base work on it |
| one branch per step or issue | e.g. `l1/selection-actions`; deleted after merge (an AI agent cannot delete branches here: the maintainer does) |

## How work is done

The rules are in [`docs/rebuild-plan.md`](rebuild-plan.md#rules). In short (when two documents disagree, this file wins; fix the other in the same change):

1. **Design first.** A change starts as a design in the plan or an issue: what the user sees, the approach, files, what is removed, tests. The maintainer approves it.
2. **One change, one purpose**, one pull request. Commit messages state cause, fix and tests.
3. **Independent review.** An agent that did not write the change reviews it and posts findings on the pull request; each finding gets an answer. Batches (maintainer, 2026-12-21): pull requests that follow one another are reviewed together in one run. "Follow one another" means one is built on the other, or they are open and waiting for review at the same moment; unrelated pull requests may share a run too. The brief is full: the goal, the rules, and for each pull request its design (the plan's part) and its diff. The findings are posted on each pull request, only that pull request's own; the clarity review of a pull request that changes words or rules is done in the same run. No pull request skips the review, docs-only included. A change that adds or changes words or rules also gets a clarity review: an agent given only this file and the pull request's text explains back what changes and what each word means; anything it gets wrong is a finding.
4. **Tests on GitHub** (Go, and browser tests in Chrome, Firefox, WebKit) must pass.
5. **The maintainer tests** on the test server with a real tablet, then **merges**. An AI agent never merges without being asked.
6. **No workarounds** (special cases, `!important`, timing delays): revise the design. **Replace, do not stack** on upstream code.
7. **Keep the docs true:** a change to a protocol, an endpoint or a file format updates [`docs/protocol.md`](protocol.md); a module read or changed updates [`docs/architecture.md`](architecture.md); a web route added or changed updates [`docs/web-api.md`](web-api.md). The issue and pull-request templates ask for it.
8. **No personal data** in the repository, issues or pull requests: no hostnames, IP addresses, domains, names, emails or document titles.
9. **The lab first** (maintainer, 2026-12-21). The UI lab is where the web app's look and layout are designed. What it covers: where a part, a toolbar, a menu or an item sits, its size, whether it is shown, and the theme. For these, the change is made in the lab first: the lab gets the block or item, its place and its options (a mock of its content is enough), and the app then draws it from the shared code (`ui/src/layout/`), supplying the real content. Never the other way round: no change to the app's look or layout that the lab then has to catch up with. The lab part comes first in the same pull request, or in an earlier one; an app part never merges before its lab part. A fault in the lab is fixed before app work that depends on it. What it does not cover: server code, the content of a part (what a page or a list shows), and behaviour with no place or size (sorting, uploads, sync). Example: a new "Show hidden files" switch is an item, so it starts in the lab; marking templates in the server's listing does not. The order of work: the Status section, "Order of work"; the lab's own faults are [`rebuild-plan.md`](rebuild-plan.md), step 5h, which comes in its step 4.
10. When mentioning an issue or pull request number to the maintainer, add a few words saying what it is.

New ideas go in as issues (feature, bug, research) and, once accepted, as a row in `ROADMAP.md`. Issues record the need and the facts found; the design is decided when the work is picked up.

## Working with the maintainer

Rules gathered while working; they apply to every agent.

- **The lab first.** For look and layout, propose the lab's design first (rule 9); the app follows the lab.
- **Design before code.** Propose, wait for an explicit approval, then build. An answer to one question is not an approval of the whole design. Planning talk produces no code.
- **Plain words.** Explain a finding with what it is, where (file:line) and what it does; no jargon, no bare counts. Offer a drawing (mockup) when a choice is visual.
- **Short and in bullets.** Instructions and queries as bullet points; at most 3 queries at a time.
- **Numbers with words and links.** Every issue or pull request number gets a few words saying what it is, and a link.
- **Record every finding**, also those outside the current change: in the doc it belongs to, or as an issue with the need, the facts found (file:line) and "done when"; no design in issues. Say where it was recorded.
- **Deploy requests:** the command in a copyable `bash` block (see "Test server and deployment"), `pct enter` in its own block, and the expected version.
- **Order:** deploy the branch, the maintainer tests, then merges and deletes the branch, then `deploy.sh` with no branch to run `rebuild` (expected version: the merge commit).
- **Do not rush fixes found while testing:** if a fix belongs to a later step, record it there and leave it.

## Storing and display

Decided by the maintainer (2026-12-17). It holds for every change.

- **Storing is the core.** The server is a sync tool first: it receives the tablet's files and keeps them exactly. The rule: storing code knows nothing about showing documents.
- **Display is built on top.** The web viewer, display copies, page lists, thumbnails and everything else this project adds for looking at documents read what was stored. They never write to it, and nothing made for display is ever read back into a stored file.
- **One way only.** Display depends on storing; storing never depends on display. If the way tablets sync changes, the storing code changes, and the viewer and the web interface must not need to.

How the code keeps it:

- **The doorway.** `internal/doorway` holds one interface, `PageSource`: is the document a notebook, its `.content` file, a page file by page id, a fingerprint of a page file. It is all that display code may ask about a stored document. The package imports nothing.
- **Display code** is `internal/display`. Of this repository it may depend, directly or through other packages, only on the doorway, the page file formats (`internal/rmformat`, `internal/rmscene`) and the drawing code (`internal/storage/exporter`).
- **Each way of syncing answers the doorway in its own way.** Sync 1.5: `internal/storage/models/pagesource.go`, `internal/storage/fs/pages.go`. Sync 1.0 has none yet.
- **On the web side, which way of syncing a user is on is known in one place:** the per-sync backends of `internal/ui` (`backend15`, `backend10`). A backend that can open documents for display has a `PageSource` method (`internal/ui/backend_pages.go`). The page routes ask the user's backend for it and know nothing else.
- **Tests that fail when the rule is broken** (`internal/display/imports_test.go`; they ask Go for every dependency, direct or not): display depends on a package not on its list; a storing package, or the doorway, depends on display or on the web interface; the doorway imports anything; a file with the tablet's routes imports display. **A new package that knows how documents are synced must not be added to display's list.**
- **Tests that need both sides** live in `internal/pagetests`, so that no storing package needs display code even to build its tests.

For a new feature, ask: does it only read what was stored? Does it reach the stored files through the doorway? Would it still work if tablets synced differently? If one answer is no, the design is not ready.

Not yet in line (older code, each a known breach of the rule, to be brought in line in its own change):

- **The export** (Download PDF, and what the viewer loads for PDFs and EPUBs). Storing packages call the drawing code directly, in three places, one path per way of syncing: `internal/storage/fs/blobstore.go` and `internal/storage/models/archive.go` (sync 1.5; the latter also reads the page files itself), `internal/storage/fs/documents.go` (sync 1.0). That is storing code depending on display code.
- **Where the drawing code lives.** `internal/storage/exporter` is display code in a folder named for storing (upstream's place for it). Whether code is storing or display cannot be read from its folder.
- **`internal/app`** is upstream's package for two things: the tablet's sync routes, and putting the server together (`app.go`), where the web interface is wired in. So the package as a whole depends on the web interface; its files with the tablet's routes do not.

## Words

Not everyone understands a word the same way. These are the meanings used in this project: in the docs, the issues, the pull requests and when talking with the maintainer. Where two words mean the same thing, both are listed. **A new word gets a line here before it is used** in a design, an issue or a pull request.

| Word | Meaning |
|---|---|
| **People, devices, places** | |
| Tablet | A reMarkable e-ink tablet. It holds the user's library and syncs it with this server |
| Maintainer | The person who owns this repository, approves designs and merges pull requests |
| Upstream | The project this one is a copy of, ddvk/rmfakecloud. An "upstream file" is a file that also exists there; changes to such files are kept small |
| `rebuild` | The branch that holds the current code. "Checked on `rebuild`" means checked against that code |
| The build (a version) | The version of the server that is running, shown in the navigation bar, as in "the build 5052987". Not the same as "to build", below |
| Web viewer, viewer | The part of the web page that shows a document's pages in the browser |
| Admin | The web page for administrators (today: the list of users). Only users marked as administrators can open it |
| Data folder | The folder on the server's disk where the server stores everything. It holds one folder per user (the "user's folder") |
| **Storing and display** | |
| Storing | The core of the server: receiving the tablet's files in a sync and keeping them exactly. See "Storing and display" above |
| Display | Everything built on top to look at documents in a browser: the web viewer, display copies, page lists, thumbnails. It only reads what was stored |
| Doorway (page source) | The one small set of questions display code may ask the storing code about a document (`doorway.PageSource`): is it a notebook, its `.content` file, a page file, a fingerprint of a page file |
| Fingerprint (of a page file) | A short text the storing code gives for a page file: different whenever the file is different. For sync 1.5 it is the file's hash. The word is kept for this one thing |
| **Sync** | |
| Sync | The tablet and the server exchanging files so both hold the same library. The server's first job |
| Sync 1.5, sync 1.0 | Two ways tablets sync. Sync 1.5 is used by tablets with firmware 2.10 and later: every file is stored on its own, under its hash. Sync 1.0 is the older way: one packed file per document. A user is on one or the other (`docs/protocol.md` sections 4 and 5) |
| Firmware 2.x, firmware 3.x | Versions of the tablet's software. They write page files differently: a page written by firmware 3.x can be larger than the screen, a page written by firmware 2.x has one fixed size (445 × 594 pt; near the reMarkable 1 and 2 screen at 72 points an inch, but not that number) |
| Hash | The name the server stores a synced file under, worked out from its content. The tablet works it out and sends it; for a file uploaded from the web, the server works it out. A changed file has another hash, an unchanged file keeps its hash (`docs/protocol.md` section 4) |
| Root update | The last step of a sync, and of any change made from the web (upload, rename, move, delete): the list of everything in the library is replaced by a new one. By comparing the new list with the old, the server knows which files are new |
| **Documents and pages** | |
| Library | Everything a user has on the tablet: documents and folders |
| Library list | The list of every document and folder in a user's library, as the server reads it from the stored files. The server keeps a copy of it in the file `.tree`, so it need not read every stored file on each request |
| Document | One item of the library that has pages: a notebook, a PDF or an EPUB |
| Notebook | A document with no document file: every page is the tablet's own page |
| Document file | The original PDF or EPUB of a document. Stored as is |
| Page id | The name the tablet gives a page when it is created. It stays the same when the page is written on again, and when pages are reordered |
| Page file | The tablet's own file for one page (`.rm`). Holds that page's handwriting data. Synced and stored as is (`docs/protocol.md` section 7.3). A page with nothing written on it has no page file |
| Handwriting data | What was written on the tablet: pen strokes, highlights and typed text. It lives in the page files. It is the original. Rule: the server never changes it |
| Document's details | Two small files the tablet keeps with each document: `.metadata` (name, folder, dates) and `.content` (the order of the pages, and the screen) |
| Screen | The size and sharpness of the tablet's screen that a notebook was written on, recorded in the document's details. It differs between tablet models, and it sets how large a page is drawn |
| `.rmdoc` | One document packed for download or upload: its page files, its document file if it has one, and its details. A download holds exact copies; on upload the server sets three keys of `.metadata` (`docs/protocol.md` section 7.5) |
| **Showing pages** | |
| Point (pt) | The unit page sizes are given in: 1/72 of an inch |
| View | How the viewer lays pages out: **One page**, **Two pages** (two pages side by side), or **Continuous** (all pages one under the other, scrolled) |
| Fit | How the viewer picks the zoom: so that the whole page, its width or its height fills the page area, or so that the page shows as large as on the tablet |
| Text layer | The invisible text the viewer puts over a page so that typed text can be selected and copied |
| Export | The whole document as one PDF. It is what Download PDF gives, and what the viewer loads to show a document (for notebooks of sync 1.5 users, design DC step DC2 replaces that: the viewer asks for the pages one at a time). For a PDF with nothing written on it, the export is the document file itself, unchanged |
| Display copy | A PDF of one single page, made by the server only so that a browser can show that page. Made from the page file and the screen; for a page with nothing written, from the screen alone. A copy for viewing: it can be deleted and made again at any time. Rule: nothing is ever read back from it into a page file |
| Built page | Same as display copy |
| Build, render | To make a display copy, or the export, from the page files. Both words mean the same |
| Compile | To put all the pages of a document together into one PDF: how the export is made. "The server compiles the export" |
| Built on open | A display copy made at the moment someone asks for the page |
| Handwriting layer | A display copy that holds only the handwriting of a PDF page, without the PDF page behind it; the viewer would draw it over the page taken from the document file. An idea only; no code exists for it |
| Page list | For one document: a short list with one line per page, in reading order. Each line holds the page's id, its size (width and height in points) and its version. It is not a table of contents (no titles, no chapters). It also gives the page count: the number of lines |
| Version (of a page) | A short name that changes whenever the page would look different: when its page file changes, when the screen recorded for the notebook changes, or when the server's way of drawing changes. Same version, same picture |
| Drawing version | A number in the server's code, raised by hand whenever a change makes pages look different. It is one part of a page's version |
| Last page read | The page the viewer remembers for each document and opens it at (#162, keep the page after a reload). Stored by the server; not a cache, it cannot be made again |
| Library thumbnail | A small picture of page 1, shown in the library |
| Page thumbnails | The viewer's side column of small pages, one per page. (The tablet's own `.thumbnails/` files are something else: `docs/protocol.md` section 7.4) |
| Thumbnail box | The frame every page thumbnail is drawn in: the shape of an A4 page (210 wide by 297 tall), the same size for every page of every document. The page is drawn as large as fits inside it (plan step 5k) |
| Thumbnail size | The side of the thumbnail box across the way the thumbnails run, in px: its width when they run down a column (beside the pages, and over them as a card or a cover), its height when they run along a row (above or under the pages, and floating over them). From 60 to 180, 92 by default; each kind of screen's layout keeps its own. Set in the lab only, with a slider named for that side ("Thumbnails: width, px" or "Thumbnails: height, px") |
| Across (thumbnails across) | How many thumbnails the Thumbnails part holds across the way they run: columns when they run down beside the pages, rows when they run along a row above or under the pages. One by default; kept on the Thumbnails block. The kept number counts only where a stepping line stands. Everywhere else Thumbnails are one across: on a phone, and over the pages. In a column they share with another part (the folder tree's), the column keeps its width and holds as many thumbnails per row as fit (plan step 5k) |
| Stepping line | The line beside Thumbnails, where they sit directly beside, above or under the pages (none on a phone). Dragged, or moved with the arrow keys, it shows one whole thumbnail more or fewer across; it never changes the thumbnail size. A resize line changes shares; this one does not (plan step 5k) |
| Resize line | The line between two blocks of a row or column. Dragged, or moved with the arrow keys, it gives more room to the block on one of its sides and less to the block on the other; the layout keeps the result as the two blocks' shares |
| Over the pages | A block drawn on top of the pages instead of in a row or column, chosen for the block in the lab: floating (a small panel), a card (a panel at one side), a cover (over all the pages) or a drawer (slides in from the left). Which of these a block can be is in the block list (`ui/src/layout/blocks.js`) |
| **Keeping and making ahead** | |
| Cache | Anything stored so that it need not be made again: display copies, page lists, thumbnails. Either on the server (for every device) or in one browser (for that browser only); say which |
| Kept | In a cache. Said without more, it means on the server ("a kept display copy"); for a browser, say "kept by the browser" |
| Background pass | The server making display copies ahead, without a reader waiting for them. It starts a few seconds after a root update, at start-up, and when the feature is turned on; the last two are how the library already stored is covered |
| Queue | The pages waiting to be built by the background pass |
| Worker | The part of the server that takes pages from the queue and builds them, one at a time |
| Guards | The checks a change must pass so that a fault does not reach the maintainer's tests: tests that can fail, on real-size data; proof that the result was looked at; what was built set against what was approved ([#259](https://github.com/jacques-devOPS/rmfakecloud/issues/259), guards). Not the disk guard |
| Gate | A check that must pass before a merge. "The gate" for the interface: the test that compares the app with the lab ([#249](https://github.com/jacques-devOPS/rmfakecloud/pull/249), app draws what the lab shows) |
| Disk guard | A safety rule: when the disk is nearly full, the server stops keeping new display copies, so that display copies are never what fills the disk |
| **The lab and the layout** | |
| Lab (UI lab) | A page of the server where any user arranges the interface and its look on a mock, then hands the result to the real app. It changes nothing in the app by itself (#165). Why it exists: "What this is" |
| Mock | The working copy of the app inside the lab: the same parts, with sample documents, so that layouts can be tried without touching the real library |
| Block | A place of the interface that the lab can dock beside another, float over the pages, resize, or remove. One kind, with properties: what it shows (one thing: the Page viewer, another page, buttons, the folder tree, the path, Thumbnails, Properties, or nothing yet), its name, its place, and Anchor. Blocks may show the same thing ([#328](https://github.com/jacques-devOPS/rmfakecloud/issues/328), blocks and anchor). In the code each button and menu item is a block too |
| Anchor | A property of a block, on for exactly one: it stays when another page opens, as the top menu does (its theme colour too). Built in the lab; the app still draws the top menu at the top, as the toolbar holding the name and version ([#328](https://github.com/jacques-devOPS/rmfakecloud/issues/328), blocks and anchor) |
| Page viewer | What a block shows where the menu opens a page: the file browser, a document, Admin, … A layout may have several (they show the same page) or none (the lab warns) ([#328](https://github.com/jacques-devOPS/rmfakecloud/issues/328), blocks and anchor) |
| Layout | Where every block is and how large, for every page of the app; a tree of rows and columns |
| Kind of screen | Desktop, Tablet or Phone: the three screens a layout is made for. Each has its own layout, made in the lab's Desktop, Tablet and Phone views; the app picks one by the window's width (plan step 5e). The maintainer also says "view mode", and "Mobile" for Phone. Not the same as "View" above (One page, Two pages, Continuous) |
| Block with a size | A block whose size is a number kept in the layout: the folder tree, Properties and Thumbnails (plan step 5l) |
| Stack | A row or column of its own, beside, above or under the pages, that holds at least one block with a size, alone or with other blocks. It has one size: its width beside the pages, its height above or under them. A stack that holds Thumbnails with the folder tree or Properties is drawn as large as the whole thumbnails that fit in that size ("stack snaps"); at its lower limit the thumbnails stretch to fill it. Designed in plan step 5l, not built yet |
| Control size | How high a button or a field is, in px. With the text size it is kept in the theme today; plan step 5l (part C, not built yet) moves both into each kind of screen's layout |
| Default layout | The layout the app has when nothing else is chosen: the screens as they are built today |
| Menu item | A block of the menus: name and version, Documents, Integrations, Connect, Screen Share, Admin, account menu, and the account menu's own entries (Profile, Appearance lab, Layout, Log out). It goes in any toolbar or dropdown, like a button. Its name is fixed. The default layout has them all; in the lab the user can hide any but the name and version, and the lab says when no button is left for Log out, Appearance lab or Layout. |
| Made item | A menu or a button made in the lab with "+ New menu" or "+ New button": the same thing, with a name, a look (text, icon, icon and text, value), an icon, and the functions it calls. One function runs when it is pressed; several open as a list. Some functions show a value (page number, page count, zoom, name and version): with the look "value" it is on the item's face (Zoom with "Fit: all choices" is `78 % ▾`), else it is a line of its list. Menu items can be dragged into it too, and it can be dragged into a menu, the account menu or a block: in a menu it is a line that runs its one function, or its name with its functions below. Dropped on the middle of a menu's name it goes into the menu, on the edges beside it (a menu that is itself in a list takes functions from its settings, not by a drop). Without a function or an entry the app leaves it out. In a menu it is edited as in a toolbar: a click opens its settings, ✎ renames, × removes. A function that cannot work now is grey |
| Floating | A toolbar or Thumbnails drawn over the pages instead of beside them, at one of nine places (top, middle, bottom × left, centre, right), as wide as what it holds |
| Hidden buttons | The lab's tray, in its controls panel, for toolbar buttons, menu items and made items taken out of the preview: they wait there and are dragged back into any toolbar or block later. Not the name and version |
| Dropdown | A menu that opens a list: the account menu, or a made item that does more than run one function (several, a set of choices such as Fit, or a menu item dragged into it). Menu items, buttons and other made items are dragged into it (never into itself); a menu item in a dropdown still counts as shown |
| Block list | The one list, in the code, of every block the interface has: its name, its page, what it may do, its place in the default layout. The lab and the app both read it |
| Use in the app | The lab's button that hands its layout and theme to the app, for the user's account: the app in that browser sends it, and every browser and device signed in to the account follows at start, on coming back to the front, or back online (#242). Other users keep their own; the account menu switches back to the default at any time (#189) |
| Theme preset | A named theme built into the lab (not a file): every theme value (colours, rounding, font, button style), picked from the lab's cards. The lab's first four (Current app, Light, E-ink, Paper) and 30 more; a unit test checks that each keeps text and accent readable on its background, panels and top menu. Not to be confused with a Preset, the file of a whole layout |
| Hide while reading | A choice of a block in the lab: the block folds away while the reader scrolls the pages down and comes back on scrolling up, at the top, or on a tap on the pages. Any part but the pages, any toolbar; per kind of screen (#251) |
| Skeleton | The way the interface's code is to be built: a function kept once, controls that call it, properties on the control ("What this is"; [#256](https://github.com/jacques-devOPS/rmfakecloud/issues/256), skeleton check) |
| Function (of the interface) | One thing the interface can do for the user, kept once in the code: rotate, next page, open Admin. Not a function in the code sense used below ([#256](https://github.com/jacques-devOPS/rmfakecloud/issues/256), skeleton check) |
| Control | A button or a menu item (menu entry): what the user presses to call a function. The aim: each control has its own place and choices, and several may call one function. A made item is one; the original buttons and menu items are still one block with their function, placed once ([#256](https://github.com/jacques-devOPS/rmfakecloud/issues/256), skeleton check). Not the lab's controls panel, which is the lab's own settings column |
| Preset | A layout and theme saved by the lab as a `.json` file, to keep, share or load again. It holds no document and nothing personal |
| Path | The line above a folder or document showing where it is: My Files › folder › document (breadcrumb) |
| **In the code** | |
| Package | One folder of Go code under `internal/`, with one job, named by its folder: `internal/storage/models` is the package `models` |
| `models` | The package that describes the stored library in memory: the list of documents, each document's list of files, and how to read those files from storage. It belongs to storing |
| Stored file (blob) | One file of the library, kept by the server under its hash, exactly as the tablet synced it (or as it was uploaded from the web) |
| `readBlob` | The function in `models` that reads one stored file of a document (a page file or the `.content` file) by its hash, cut one byte past the largest page file allowed, so a file too large is reported as such. The `.content` file had no limit before #205 (#201, part 1); it is a few kilobytes in practice |
| `rmformat` | The package that reads the page file (`.rm`, versions 3, 5 and 6; `docs/protocol.md` section 7.3) and the `.content` file: `rmformat.Decode` reads a page file, `rmformat.ParseContent` the `.content` file. It does not handle `.rmdoc` (`internal/storage/fs`) |
| `DeviceRM2` | In `rmformat`: the screen of the reMarkable 1 and the reMarkable 2 (both have the same one), 1404 × 1872 at 226 dpi. A notebook whose `.content` file names no screen is taken to be from it |
| Crash (panic) | In Go, a panic: the code stops in the middle of a request. A crash "caught" with `recover` is turned into an error for that request, so the server keeps running |
| Helper | A small function that does one job for several callers, so that the job is written once. Each one is named for its job (for example `crash.Error`: a crash turned into an error) |
| Handler | The function that answers one web route (`internal/ui`). Each route has its own handler; handlers that do the same work share one function for it |

## Where things are written down

| Question | Look in |
|---|---|
| What a word means here | "Words", above |
| What is next, and the design of each step | [`docs/rebuild-plan.md`](rebuild-plan.md) |
| The whole backlog | [`ROADMAP.md`](../ROADMAP.md) and the issues |
| What crosses the wire, what the stored files look like | [`docs/protocol.md`](protocol.md) — each statement marked `[code]`, `[captured]` or `[docs]` |
| Where things live in the code, who calls what | [`docs/architecture.md`](architecture.md) |
| The web page's API (`/ui/api`): routes, sign-in, answers | [`docs/web-api.md`](web-api.md); a test fails when a route is missing from it |
| What changed, by date | [`CHANGELOG.md`](../CHANGELOG.md) |
| Installing and configuring the server | [`docs/install`](install), upstream's documentation |

## Status (update with every merged step)

**Order of work (maintainer, 2026-12-22; changed 2026-12-23).** The project's own code is strengthened before more features. Nothing planned is dropped: the table below and the plan stay as written, and [#261 (strengthening first)](https://github.com/jacques-devOPS/rmfakecloud/issues/261) holds the state of each planned item and the care it needs when it is resumed. Changed on 2026-12-23 (maintainer): the viewer's thumbnails come before the guards and the skeleton, because daily use meets them first; until the guards are built, they are applied to that change by hand.

1. Clear the pull requests already written (their state: [#261](https://github.com/jacques-devOPS/rmfakecloud/issues/261), strengthening first).
2. Viewer thumbnails: every thumbnail in one box, a Thumbnails part as large as its thumbnails where they sit directly beside, above or under the pages (plan step 5k; [#233](https://github.com/jacques-devOPS/rmfakecloud/issues/233), thumbnails, outline, parts moving). **Done:** merged 2026-12-24 ([#270](https://github.com/jacques-devOPS/rmfakecloud/pull/270), thumbnails, step 5k); the placements its rule does not reach are plan step 5l.
3. Guards: [#259 (tests that can fail, looked-at proof, built against approved)](https://github.com/jacques-devOPS/rmfakecloud/issues/259); then the lab-against-app comparison ([#249](https://github.com/jacques-devOPS/rmfakecloud/pull/249), app draws what the lab shows) as the gate.
4. Skeleton: [#258 (audit of the whole project)](https://github.com/jacques-devOPS/rmfakecloud/issues/258), then [#256 (a function once, controls that call it)](https://github.com/jacques-devOPS/rmfakecloud/issues/256).
5. Lab features, on the skeleton (plan step 5h and what came after it).
6. Shelved until then: security and storing faults ([#133](https://github.com/jacques-devOPS/rmfakecloud/issues/133), secrets sent to the browser; [#222](https://github.com/jacques-devOPS/rmfakecloud/issues/222), synced file not checked).

| Step | State |
|---|---|
| P1 Process and CI | Merged |
| R1 Firmware 3.x rendering | Merged |
| B1 Upstream bugs | Closed: items moved to L1 and S1, or settled |
| L1 Selection and actions (+ #85) | Merged (#109), tested on a tablet |
| L2 Drag and drop | Merged (#111), tested on a tablet |
| L3 Order and names | Merged (#115), tested |
| L4 Back to the folder | Merged (#116), tested |
| S1 Layout and stylesheet | Merged (#125), tested on a phone |
| S1 follow-up: sidebar fits the folder names | Merged (#127), tested |
| V1 Viewer toolbar | Merged (#135), tested |
| Hover and focus, one look (#141) | Merged (#142) |
| Protocol: other programs' pages, PDF scale, firmware 3.28/3.29 | Merged (#152) |
| Upload `.rmdoc` into the chosen folder (#130) | Merged (#157); short look, in-depth test pending (#167) |
| Viewer: select and copy text (#159); selection colour only (#168) | Merged (#161, #175); short look, in-depth test pending (#167) |
| Viewer: page kept after a reload (#162) | Merged (#163); short look, in-depth test pending (#167) |
| Viewer, continuous: the fit fits the largest page (#169) | Merged (#170); short look, in-depth test pending (#167) |
| Viewer: page box text size (#177) | Merged (#178) |
| Viewer: Width margin, a share of the area (#181) | Merged (#182), tested on desktop and a phone |
| Viewer, phone sizes: bars hide while reading, fold over 200 ms (#180) | Merged (#183), tested on a phone |
| Viewer: Select all takes only the document's text (#184) | Merged (#185) |
| Skeleton (#256), step 1: buttons made in the lab with functions chosen for them; any menu item can be hidden | Merged (#297) |
| Blocks and anchor ([#328](https://github.com/jacques-devOPS/rmfakecloud/issues/328)), step 1: the lab | Built, to be tried by the maintainer. Then the app: step 2, the Anchor and the Page viewer on every page; step 3, each page in any block, the same thing in several |
| Skeleton (#256), step 2, first part: the app draws the items made in the lab, wherever they are placed, and leaves out hidden entries | Merged (#300) |
| Skeleton (#256), step 2, second part, lab: the library's row (Upload, New folder, the selection's actions, list and grid) is a toolbar like the others, each button placed, hidden or put in a menu | Merged (#303) |
| Skeleton (#256), step 2, second part, app: draws the library's toolbar from the lab; made buttons call the library's functions, also with a document open | Merged (#306) |
| Made buttons that show a value (#305): page number, page count, zoom, name and version, on the button's face or as a line of its list; the lab. Next: the app, then the join option | Built, in review |
| The lab's list works as the app's (#316): checkboxes, a click opens, sorting; My Files, Trash, Search folders and Sort for made buttons; 18 more icons, one set for the lab and the app (#305). The lab (#323, merged) and the app | Built, in review |
| DC Display copies, page by page (#192): design | Merged (#197); words in "Words" (#196) |
| DC1 The server can send the page list of a notebook, and any single page of it; the rule "Storing and display" and its doorway | Merged (#198), tested on a phone by the maintainer; no change on screen |
| DC2 For notebooks, the viewer asks only for the pages it shows | Merged (#200) |
| DC3a The server keeps display copies, page sizes and the list of failed pages; unused ones removed daily | Merged (#211) |
| UI lab step 1 (#165) | Merged (#166) |
| UI lab step 2: blocks, resize lines, over the pages, toolbar groups (#165) | Merged (#179), in test |
| UI lab: step and build shown (#186); real build in the mock, over-the-pages choices findable | Merged (#187, #188) |
| Use in the app, stage 1: the lab hands its layout to the app (#165 step 3) | Merged (#189) |
| Use in the app, stage 2: the lab's theme in the app | Merged (#190) |
| LAB design: every part of the interface is a block (#165) | Approved 2026-12-19 (#212); step 1 done (#189, #190); step 2, the block list, done (#214); step 3, the top menu splits, done ([#216, top menu items](https://github.com/jacques-devOPS/rmfakecloud/pull/216)); 30 theme presets done ([#218](https://github.com/jacques-devOPS/rmfakecloud/pull/218)); step 5 (moved before step 4): 5a Properties brought up to date, review pending ([#155](https://github.com/jacques-devOPS/rmfakecloud/pull/155)); 5b the viewer's toolbars follow the layout, done ([#228](https://github.com/jacques-devOPS/rmfakecloud/pull/228)); 5c the viewer's parts follow the layout, done ([#229](https://github.com/jacques-devOPS/rmfakecloud/pull/229)); 5d the library follows the layout, done ([#232](https://github.com/jacques-devOPS/rmfakecloud/pull/232)); 5f, fixes of the review ([#234](https://github.com/jacques-devOPS/rmfakecloud/issues/234)) and of [#233](https://github.com/jacques-devOPS/rmfakecloud/issues/233), approved: A one sizing rule, done ([#235](https://github.com/jacques-devOPS/rmfakecloud/pull/235)); B one page, one tree, done ([#238](https://github.com/jacques-devOPS/rmfakecloud/pull/238)); 5e one layout per kind of screen, one theme ([#227](https://github.com/jacques-devOPS/rmfakecloud/issues/227), [#239](https://github.com/jacques-devOPS/rmfakecloud/issues/239)), done ([#240](https://github.com/jacques-devOPS/rmfakecloud/pull/240)); 5g the settings follow the account: merged ([#242](https://github.com/jacques-devOPS/rmfakecloud/pull/242)); 5h, the lab first: the lab's faults in order (plan step 5h): not started, **waits for the guards and the skeleton** (order of work above; [#261](https://github.com/jacques-devOPS/rmfakecloud/issues/261), strengthening first); app look and layout work waits behind it, except the viewer's thumbnails (step 5k, below) |
| LAB step 5j: hide while reading, a block's choice in the lab (#251) | Merged (#253) |
| LAB step 5k: viewer thumbnails, one box, a Thumbnails part as large as its thumbnails where they sit directly beside, above or under the pages ([#233](https://github.com/jacques-devOPS/rmfakecloud/issues/233), thumbnails, outline, parts moving) | Moved to the front by the maintainer (2026-12-23). Design settled with him the same day, "for now"; built, lab and app; reviewed 2026-12-23, its own faults fixed 2026-12-24; **merged 2026-12-24**: [#270](https://github.com/jacques-devOPS/rmfakecloud/pull/270) (thumbnails, step 5k), after the maintainer's first tests of `9e56fc2`. Not covered: Thumbnails held with other blocks in a row or a block of their own (the plan's "Known limits"); the design that replaces the rule is [#272](https://github.com/jacques-devOPS/rmfakecloud/pull/272) (step 5l, one size rule for every block). It replaces 5f C ([#244](https://github.com/jacques-devOPS/rmfakecloud/pull/244), thumbnails, one A4 box each: not merged) |
| LAB step 5l: one size rule for every block, a cover closes on a pick, the control size and the text size per kind of screen (plan step 5l) | Design written 2026-12-23 after a discussion with the maintainer and approved by him the same day. Reviewed the same day: not good to build as written. **Revised 2026-12-24 after that review; point 4 changed the same day on his word, after a mockup (a stack that holds Thumbnails snaps to whole thumbnails), and on 2026-12-25 (at the stack's lower limit the thumbnails stretch to fill it); the revision approved by him on 2026-12-25, each point the review changed shown to him as a mockup first; nothing built**: [#272 (design of step 5l)](https://github.com/jacques-devOPS/rmfakecloud/pull/272). [#270 (thumbnails, step 5k)](https://github.com/jacques-devOPS/rmfakecloud/pull/270), which it builds on, is merged. Its place in the order of work (maintainer, 2026-12-24): built before the lab's left panel is reorganised ([#219](https://github.com/jacques-devOPS/rmfakecloud/issues/219), order and grouping of the controls panel) Part B (a cover closes on a pick): in the lab, built with [#333](https://github.com/jacques-devOPS/rmfakecloud/pull/333) (blocks and anchor); the app comes after. |
| CI: artifact retention | Merged (#176) |
| Screen Share: the tablet's screen fits the window, no scroll bar | **Open**: pull request #146 |
| V2 Properties: the open document's details, a block of the lab's layout | Built, in review (the server part is that of #155) |
| V3–V4 Viewer, E1 Export pages, T1 Thumbnails | Later, in that order |

Known open points: viewer freeze on a large notebook (#171); typed text looks different at each zoom, notebooks only (#174); upload row sometimes missing in CI (#164); test pass checklist (#167); the tablet's merge behaviour (protocol Gaps, #105); fonts of rendered typed text (#107); keyboard shortcuts (#62); fresh uploads report their name as their file type (#140); Screen Share layout and toolbar like the rest (#145); Screen Share fit options (#126: the viewer half is in V1, Screen Share after it); styles findings for themes (`docs/ui-styles-findings.md`); for later research: unused single delete route (#122); library: list/grid choice reset (#117), sidebar dragging (#112), upload list lets `.zip` through (#120).

## Building and testing

```bash
cd ui && pnpm install --frozen-lockfile && pnpm build && cd ..   # web interface into ui/dist
go test ./...                                                     # Go tests
go build -o rmfakecloud ./cmd/rmfakecloud
cd test/e2e && npm ci && npx playwright install chromium
RMFAKECLOUD_BIN=$PWD/../../rmfakecloud npx playwright test --project=chromium
```

- The browser tests start their own server with an empty data folder and one user per browser and spec file (`test/e2e/serve.sh`, `e2e_<browser>_<file>`), so files running at the same time never share a library. A new spec file needs its name added to the list in `serve.sh`. Test names are unique per run, so tests can repeat.
- User names: the server strips hyphens (and other characters) from new user names, so test users use `_` (`e2e_chromium`, not `e2e-chromium`). A spec file name with a hyphen gives a user that does not exist, and login fails.
- Scroll bars: the tests' Chromium hides them. The Thumbnails tests (`thumbs.spec.js`) also run in a Chromium that shows them: project `chromium_bars`, a job of its own in the workflow (`--project=chromium_bars`), so a failure there does not keep the `chromium` tests from running.
- Web unit tests: plain `node --test` on pure modules (`ui/src/pages/Documents/zoom.test.js`, `ui/src/layout/schema.test.js`, `ui/src/layout/theme.test.js`, `ui/src/layout/reading.test.js`, `ui/src/layout/blocks.test.js`, `ui/src/layout/sizing.test.js`, `ui/src/layout/store.test.js`); no test framework is added. CI runs them after the web build.
- Phone projects (`phone_chromium` at the Fold's folded size, `phone_webkit` as an iPhone, both with touch) run `layout.spec.js`, `viewer.spec.js`, `position.spec.js`, `pages.spec.js` and `screenshare.spec.js` (`testMatch` in `playwright.config.js`); the desktop projects run it at every Fold size and at 1300 and 1900 px (`setViewportSize`). CI runs the five projects as separate jobs.
- Each move or drag test works in a fresh folder (`inFolder` in `tests/helpers.js`), so its rows stay on screen whatever the sort order and however many items earlier runs left.
- CI: the built server is passed to the browser jobs as an artifact kept 1 day, failure reports 7 days; the account's artifact storage is limited, and when it is full the build job fails at the upload with `Artifact storage quota has been hit` (seen 2026-12-13): delete old artifacts on GitHub (Actions → the run → Artifacts), then wait: the freed space counts only after GitHub's recount, every 6–12 h. Because the binary is kept 1 day, rerunning only the failed jobs of a run older than a day fails at the download; use "Re-run all jobs" then.
- CI: a browser job can fail before any test runs, while installing the browser (seen once on WebKit: `Installation process exited with code: 100`). Read the job log: if the failure is in the install step, rerun the job; it is not a test failure.
- The smoke test expects a build version: build the web interface with `VITE_APP_VERSION` set, as CI does.
- **Restricted environments**, browsers: when Playwright cannot download its browser, a preinstalled Chromium can be used from a local config that is not committed (it spreads `playwright.config.js` and sets `use.launchOptions.executablePath`).
- **Restricted environments** (no access to `proxy.golang.org`): Go can still build if modules are fetched straight from GitHub (`GOPROXY=direct`, `GOSUMDB=off`). The few modules hosted elsewhere (`golang.org/x/*`, `google.golang.org/*`, `gopkg.in/*`) can be cloned from their GitHub mirrors and pointed to with `replace` lines in a separate go.mod passed as `-modfile`, so the repository's `go.mod` is not touched.

## Test server and deployment

- The maintainer runs two containers: the **live server** (earlier line) and a **test server** (this line). They share one address and one tunnel, so **only one runs at a time**.
- The tablet syncs with whichever is running. If the two hold different libraries, the tablet adopts the server's library and drops its own recent changes (seen twice). Snapshot before switching; test with throwaway items.
- On the test server, `deploy.sh [branch]` fetches the branch, builds the image with the version passed in (`--build-arg VERSION=$(git describe --tags --always)`) and restarts the container. Default branch: `rebuild`. To test a pull request: `deploy.sh <its branch>`.
- The version in the navigation bar is the commit that is running.
- When asking the maintainer to deploy, always give:
  - the command, in a `bash` block; to run it inside a container, `pct enter <id>` alone in a first block, then the command in a second block (no hostname: rule 8);
  - the **expected version**, so the maintainer can check the navigation bar after the build: the short hash of the branch head (`git rev-parse --short origin/<branch>`). After a merge into `rebuild`, it is the merge commit.
