# Start here

For anyone, person or AI agent, picking up work on this repository. Read this page first; it says what the project is, how work is done, and where everything else is written down. If something here is out of date, fixing it is part of your change.

## What this is

A copy of [ddvk/rmfakecloud](https://github.com/ddvk/rmfakecloud), the self-hosted replacement for the reMarkable cloud. It is being **rebuilt from upstream one reviewed change at a time**, then extended.

- **Now:** rebuild the earlier work (rendering, library, viewer, layout) cleanly on top of upstream. Order and designs: [`docs/rebuild-plan.md`](rebuild-plan.md).
- **Then:** add features from the backlog in [`ROADMAP.md`](../ROADMAP.md). Many are features found in tablet managers (reManager, RCU, and a separate desktop manager app): library management, previews, export, templates. **Only features that work through the cloud are in scope.** Anything that needs an SSH connection to the tablet is out of scope for now.
- **Shared findings:** the separate desktop manager app (rM Manager) talks to the tablet directly over SSH or USB and is separate code. Both work on the same tablets and files, so protocol and file-format findings are shared: they go in [`docs/protocol.md`](protocol.md) with their marks, whichever project found them.
- **Constraint:** everything upstream does keeps working (tablets, firmware 2.x and 3.x, sync 1.0 and 1.5, apps). Upstream changes are merged in regularly, so changes to upstream files are kept small and new code goes in new files.

## Branches

| Branch | Role |
|---|---|
| `rebuild` | The current line. Every pull request targets it |
| `main` | The earlier line, kept for reference only. Its features are being rebuilt; do not base work on it |
| one branch per step or issue | e.g. `l1/selection-actions`; deleted after merge (the agent cannot delete branches here: the maintainer does) |

## How work is done

The rules are in [`docs/rebuild-plan.md`](rebuild-plan.md#rules). In short:

1. **Design first.** A change starts as a design in the plan or an issue: what the user sees, the approach, files, what is removed, tests. The maintainer approves it.
2. **One change, one purpose**, one pull request. Commit messages state cause, fix and tests.
3. **Independent review.** An agent that did not write the change reviews it and posts findings on the pull request; each finding gets an answer.
4. **Tests on GitHub** (Go, and browser tests in Chrome, Firefox, WebKit) must pass.
5. **The maintainer tests** on the test server with a real tablet, then **merges**. The assistant never merges without being asked.
6. **No workarounds** (special cases, `!important`, timing delays): revise the design. **Replace, do not stack** on upstream code.
7. **Keep the docs true:** a change to a protocol, an endpoint or a file format updates [`docs/protocol.md`](protocol.md); a module read or changed updates [`docs/architecture.md`](architecture.md); a web route added or changed updates [`docs/web-api.md`](web-api.md). The issue and pull-request templates ask for it.
8. **No personal data** in the repository, issues or pull requests: no hostnames, IP addresses, domains, names, emails or document titles.
9. When mentioning an issue or pull request number to the maintainer, add a few words saying what it is.

New ideas go in as issues (feature, bug, research) and, once accepted, as a row in `ROADMAP.md`. Issues record the need and the facts found; the design is decided when the work is picked up.

## Working with the maintainer

Rules gathered while working; they apply to every agent.

- **Design before code.** Propose, wait for an explicit approval, then build. An answer to one question is not an approval of the whole design. Planning talk produces no code.
- **Plain words.** Explain a finding with what it is, where (file:line) and what it does; no jargon, no bare counts. Offer a drawing (mockup) when a choice is visual.
- **Short and in bullets.** Instructions and queries as bullet points; at most 3 queries at a time.
- **Numbers with words and links.** Every issue or pull request number gets a few words saying what it is, and a link.
- **Record every finding**, also those outside the current change: in the doc it belongs to, or as an issue with the need, the facts found (file:line) and "done when"; no design in issues. Say where it was recorded.
- **Deploy requests:** the command in a copyable `bash` block (see "Test server and deployment"), `pct enter` in its own block, and the expected version.
- **Order:** deploy the branch, the maintainer tests, then merges and deletes the branch, then `deploy.sh` with no branch to run `rebuild` (expected version: the merge commit).
- **Do not rush fixes found while testing:** if a fix belongs to a later step, record it there and leave it.

## Words

Not everyone understands a word the same way. These are the meanings used in this project: in the docs, the issues, the pull requests and when talking with the maintainer. Where two words mean the same thing, both are listed. **A new word gets a line here before it is used** in a design, an issue or a pull request.

| Word | Meaning |
|---|---|
| Handwriting data | What was written on the tablet: pen strokes, highlights and typed text. It lives in the page files. It is the original; the server never changes it |
| Page file | The tablet's own file for one page (`.rm`). Holds that page's handwriting data. Synced and stored as is (`docs/protocol.md` section 7.3) |
| Document file | The original PDF or EPUB of a document. Stored as is |
| `.rmdoc` | One document packed for download or upload: its page files, its document file if it has one, and its details. Exact copies (`docs/protocol.md` section 7.5) |
| Display copy | A PDF made by the server from a page file, only so that a browser can show the page. A copy for viewing: it can be deleted and made again at any time, and nothing is ever read back from it into a page file |
| Built page | Same as display copy |
| Handwriting layer | A display copy that holds only the handwriting of a PDF page, without the PDF page behind it; the viewer would draw it over the page taken from the document file. An idea, not built |
| Build, render | To make a display copy from a page file. Both words mean the same |
| Cache | Anything the server or the browser stores so that it need not be made again: display copies, page lists, thumbnails. "Kept" means "in the cache" |
| Page list | Each page's id and size, for one document |
| Thumbnail | A small picture of page 1, for the library |
| Background pass | The server making display copies after a sync, before anyone opens the document |
| Built on open | A display copy made at the moment someone asks for the page |
| Export | The whole document as one PDF, for Download PDF |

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
| UI lab step 1 (#165) | Merged (#166) |
| UI lab step 2: blocks, resize lines, over the pages, toolbar groups (#165) | Merged (#179), in test |
| UI lab: step and build shown (#186) | **Open**: branch `v3/lab-label` |
| CI: artifact retention | Merged (#176) |
| V2 Properties panel | **Open**: pull request #155 |
| V3–V4 Viewer, E1 Export pages, T1 Thumbnails | Later, in that order |

Known open points: viewer freeze on a large notebook (#171); typed text looks different at each zoom, notebooks only (#174); upload row sometimes missing in CI (#164); test pass checklist (#167); the tablet's merge behaviour (protocol Gaps, #105); fonts of rendered typed text (#107); keyboard shortcuts (#62); fresh uploads report their name as their file type (#140); Screen Share fit options (#126: the viewer half is in V1, Screen Share after it); styles findings for themes (`docs/ui-styles-findings.md`); for later research: unused single delete route (#122); library: list/grid choice reset (#117), sidebar dragging (#112), upload list lets `.zip` through (#120).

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
- Web unit tests: plain `node --test` on pure modules (`ui/src/pages/Documents/zoom.test.js`); no test framework is added. CI runs them after the web build.
- Phone projects (`phone_chromium` at the Fold's folded size, `phone_webkit` as an iPhone, both with touch) run `layout.spec.js`, `viewer.spec.js` and `position.spec.js` (`testMatch` in `playwright.config.js`); the desktop projects run it at every Fold size and at 1300 and 1900 px (`setViewportSize`). CI runs the five projects as separate jobs.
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
  - the command, in a `bash` block whose first line is a comment naming the host (`# <host>`); to run it inside a container, `pct enter <id>` in one block, then the command in a second block headed with the container;
  - the **expected version**, so the maintainer can check the navigation bar after the build: the short hash of the branch head (`git rev-parse --short origin/<branch>`). After a merge into `rebuild`, it is the merge commit.
