# Roadmap

Work planned for this copy of rmfakecloud. Each item becomes a GitHub issue before work starts; one branch and one pull request per issue.

Status: **done** (merged), **in review** (pull request open), **ready** (code written, not yet in a pull request), **open** (not started).

## A. Repository and process

| # | Item | Status |
|---|---|---|
| 1 | Baseline: rendering of firmware 3.x documents, viewer loads the full file first, Node 24 build fix, README notice (PR #1) | in review |
| 2 | Issue template and labels | open |

## B. Library management

| # | Item | Status |
|---|---|---|
| 3 | Select all selects every item of the folder | ready |
| 4 | Checkbox click area fills its cell (list) or corner (grid) | ready |
| 5 | Rename files and folders | open |
| 6 | Drag and drop to move, in the list and in the folder tree | open |
| 7 | Trash with restore, instead of permanent delete | open |
| 8 | Actions on several items: move, trash, download | open |
| 9 | Library health check: orphaned items and stub files, fixes confirmed before they run | open |

## C. Viewer

| # | Item | Status |
|---|---|---|
| 10 | Zoom, fit to width, fit to page | open |
| 11 | Continuous scroll and page by page | open |
| 12 | Page thumbnail strip, go to page | open |
| 13 | E-ink preview filter | open |
| 14 | EPUB viewing | open |

## D. Page operations

| # | Item | Status |
|---|---|---|
| 15 | Prerequisite: test how the tablet handles a notebook edited on both sides between syncs | open |
| 16 | Export one page or a selection of pages, as PDF or PNG | open |
| 17 | Cut, copy and paste pages, within a document and between documents | open |
| 18 | Delete, reorder, duplicate pages; insert a blank page | open |

Items 17 and 18 change a document's page list, which the tablet also writes. They wait for item 15.

## E. Export and backup

| # | Item | Status |
|---|---|---|
| 19 | Download several documents as one zip | open |
| 20 | Export typed text as Markdown | open |
| 21 | Backup and restore of a user's whole library | open |

## F. Interface redesign

| # | Item | Status |
|---|---|---|
| 22 | Approve the mockup; add fit to page and continuous scroll to it | open |
| 23 | File list and grid with page thumbnails | open |
| 24 | Sidebar tree shows folders only | open |
| 25 | Long names truncated, full name on hover | open |
| 26 | Upload as a button plus drop anywhere, instead of the permanent drop zone | open |
| 27 | Integrations and Admin pages restyled to match | open |

## G. Cloud features

| # | Item | Status |
|---|---|---|
| 28 | Send by email (needs a mail relay; not available today) | open |
| 29 | Convert to text: works through a local handwriting-recognition service; tune and stop keeping captures | open |

## H. Clients

| # | Item | Status |
|---|---|---|
| 30 | Keep the Print to E-Paper browser extension working: pairing and upload stay compatible | open |
| 31 | Folder list endpoint, so the extension can pick a destination folder | open |
| 32 | Pairing for rM Manager's planned cloud backend | open |

Out of scope here: server operations (firewall, storage, secrets) and the rM Manager desktop app, which are tracked elsewhere.
