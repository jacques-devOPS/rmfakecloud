# Roadmap

Work planned for this copy of rmfakecloud. Every item is a GitHub issue; the issue is where details and decisions live. One branch and one pull request per issue; the pull request says `Closes #n`, so merging it closes the issue.

> **Rebuild line.** "done" below refers to the earlier line (`main`). On `rebuild`, earlier work is rebuilt in the order of [`docs/rebuild-plan.md`](docs/rebuild-plan.md), which holds its status. New features start after that. Features that need an SSH connection to the tablet are out of scope for now. Start with [`docs/START-HERE.md`](docs/START-HERE.md).

## Goal

Better than upstream rmfakecloud, not just different:

1. **Parity.** Everything upstream does keeps working here, with tests (#55). Upstream changes are merged regularly (#58).
2. **Better.** The web interface and viewer go well beyond upstream (sections B–F below).
3. **Compatible.** Every tablet and firmware upstream supports keeps working: reMarkable 1 and 2, Paper Pro, Paper Pro Move; firmware 2.x and 3.x; sync 1.0 and 1.5; desktop and mobile apps (#60).
4. **No bloat.** Budgets for build memory, browser download and image size, checked on every change; a new dependency needs a reason (#50).
5. **Easy switch.** Someone running upstream moves to this copy, or back, without losing anything and without knowing Docker (#56). Someone new gets from nothing to a paired tablet with one guide (#57).

Workflow: idea → issue (labelled by area and type) → board column Backlog → Next → In progress → Done.

## 0. Parity and migration

| Item | Status |
|---|---|
| Feature parity with upstream: checklist and tests | #55 |
| Migration from upstream rmfakecloud, for beginners | #56 |
| Beginner setup guide, including documents from the reMarkable cloud | #57 |
| Keep up with upstream | #58 |
| Compatibility with every tablet and firmware: matrix and test files | #60 |
| Size budgets and lighter build (no bloat) | #50 |

## A. Repository and process

| Item | Status |
|---|---|
| Baseline: rendering of firmware 3.x documents, viewer loads the full file first, Node 24 build fix, README notice | done (PR #1) |
| Roadmap | done (PR #2) |
| Issue templates and labels | done (PR #32) |
| Version in the web interface; working checks; changelog | #34, #35 |
| Build overhaul: build on GitHub, lighter web build | #50 |
| Protocol and format reference (`docs/protocol.md`), filled as work touches each area | #105 |

## B. Library

| Item | Status |
|---|---|
| Select all, larger checkbox area | done (PR #3) |
| Rename, move by drag and drop, trash with restore, actions on several items | done (PR #4) |
| One drop gesture for upload and move; sidebar shows folders only; upload button | done (PR #5) |
| Folders above documents whatever the sort | done (#7) |
| Quick rename: from the viewer, right-click in the list | done (#39) |
| Health check: orphaned items and stub files | #8 |
| Restore from trash to the original folder | #33 |
| Bug: folders made in My Files had a missing parent; moves into them failed | done (#85) |
| Bug: error messages hid the server's reason | done (#86) |
| Bug: hidden tree node in the address bar | done (#90) |
| Move dialog: create a new folder from it | #67 |
| Tags: show, filter, edit (document and page tags) | #97 |

## C. Viewer

| Item | Status |
|---|---|
| More room for the pages: sidebar resizes and collapses (done); panels and one-line toolbar (open) | #52 |
| Back to the folder: button, Esc, browser Back; list returns to the closed document | done (#69) |
| Export menu grouped by purpose | done (#73) |
| Toolbar modelled on Chrome's PDF viewer, holding the controls below | done (#46) |
| Bug: image-based PDF drawn small in a corner | #47 |
| Bug: zoom changes in continuous scroll | done (#64) |
| Zoom and fit: width, page, actual size, presets, typed %, Ctrl+scroll, rotate | done (#9) |
| Page layouts: single, continuous, two pages | done (#10) |
| Page thumbnail strip, go to page | done (#11) |
| Properties panel: type, pages, author, notebook data | done (#12) |
| E-ink preview filter | #13 |
| EPUB | #14 |
| Notebooks: the viewer asks only for the pages it shows; display copies kept and made after a sync (design: `docs/rebuild-plan.md`, DC) | #192 |
| Touch gestures: swipe and tap zones turn pages (step 1); pinch to zoom the page | #153 |
| Tap zones chosen by the reader in the lab: number of zones, a function for each, per kind of screen | #278 |

## D. Page operations

| Item | Status |
|---|---|
| Sync test: notebook changed on the tablet and on the web between syncs | #15 |
| Export pages: one page or a selection as its own PDF, or as a new document in the library; PDF and notebooks | done (#16); PNG later |
| Cut, copy and paste pages | #17 |
| Delete, reorder, duplicate pages; insert a blank page | #18 |

#17 and #18 change a page list the tablet also writes. They wait for #15.

## E. Export and backup

| Item | Status |
|---|---|
| Several documents as one zip | #19 |
| Typed text as Markdown | #20 |
| Backup and restore a library | #21 |

## F. Interface

| Item | Status |
|---|---|
| Approve the mockup | #22 |
| Thumbnails in list and grid | done (#23) |
| Thumbnails shared between devices | done (#91) |
| Long names truncated | done (#24) |
| Integrations and Admin restyled | #25 |
| Research: slow on an older Galaxy Tab | #87 |
| Keyboard and game controller navigation | #62 |
| Themes: colours, icon set (folders, files, navigation) and font | #101 |
| Navigation bar: icons per entry, themed, fits all widths | #102 |
| Login screen redesign | #103 |
| Last sync time visible in the web interface | #104 |
| Bug: narrow window hides the file list | done (#41) |
| Phones and foldables (Fold 8) | done (#76, #78) |
| Bug: drawer tree capped at 25 % height | done (#79) |
| Bug: action bar scrolls away; space unused | done (#65) |
| Bug: grid checkboxes float, no select all | done (#83) |
| Bug: navigation bar overflows | done (#42) |
| Bug: double scrollbars | done (#43) |

## G. Cloud features

| Item | Status |
|---|---|
| Send by email | #26 |
| Convert to text: tune, stop keeping captures | #27 |
| Research: Connect features (Convert and Share) | #28 |
| Transcribe handwriting from the web viewer | #96 |

## H. Clients

| Item | Status |
|---|---|
| Print to E-Paper stays compatible; offered from Integrations (download, pairing code) | #29 |
| Folder list for clients | #30 |
| Bug: documents named with a full Windows path | #53 |
| Pairing for rM Manager's cloud backend | #31 |
| Research: tablet SSH features from the web interface | #37 |

## I. Screen casting and screen control

| Item | Status |
|---|---|
| Screen casting: view the tablet from the web through a tablet mod; screenshots | #99 |
| Research: screen control from the browser (pen, touch, page turn) | #100 |

Out of scope here: server operations (firewall, storage, secrets) and the rM Manager desktop app.
