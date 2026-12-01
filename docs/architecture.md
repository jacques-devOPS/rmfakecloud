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

What the web interface can do to the library, and the rules that keep the sync data safe.

- Routes (`internal/ui/routes.go`), handlers in `internal/ui/library_handlers.go`:

| Request | Body | Action |
|---|---|---|
| `PUT /ui/api/documents` | `{documentIds, name?, parentId?}` (older form: `documentId`) | Rename (one item) and/or move. Left-out field = unchanged. `parentId` `""` = My Files, `"trash"` = Trash |
| `POST /ui/api/documents/delete` | `{documentIds}` | Delete for good, with folder contents; only items in the trash |
| `DELETE /ui/api/documents/:id` | — | Same, one item |
| `DELETE /ui/api/trash` | — | Empty the trash |
| `POST /ui/api/folders` | `{name, parentId}` | Create a folder (upstream; parent normalised) |

- Answers: 200; 400 with the reason for a refused change; 404 when an item no longer exists (for example removed on the tablet); 500 otherwise. After every successful change the handler tells the tablets to sync (`libraryResponse` → `backend.Sync`).
- Rules shared by both sync versions, `internal/storage/library.go`: `NormalizeParent` (the page's id for My Files, `"root"`, is the empty parent in the sync data; #85), `CheckDestination` (destination exists, is a folder, is not the moved folder or inside it), `CheckInTrash`, `WithDescendants`, errors `ErrInvalidMove` and `ErrNotFound`.
- Sync 1.5, `internal/storage/fs/library.go`: each action is one `updateTree` call, so one root update however many items; every check runs inside it, so a retry after a tablet change checks again. `writeDocMetadata` writes the new metadata blob and keeps the index sizes exact.
- Sync 1.0, `backend10.go`: every item is checked before any is changed; items are then written one by one (sync 1.0 has no single library update).
- Folders stored before the fix with parent `"root"` are not rewritten; they are shown in My Files and accept moved items; moving one to My Files repairs it.
- Web page: `ui/src/pages/Documents/Folder.jsx` (selection, Create Folder, Empty Trash), `ActionBar.jsx` (select all, actions, rename dialog), `MoveDialog.jsx` (destinations: My Files and every folder except the moved ones and their contents), `FileList.jsx` (list and grid; the select column reads the selection from the table's `meta`, so its columns never change). API calls in `ui/src/services/api.service.js`.

## Web UI: modules and what goes where

Goal: one concern can be changed (a theme, the phone layout, the list, a behaviour) without touching the others. Five layers; each change belongs to exactly one.

### Today [code, measured on `rebuild` after L3]

- Styles: `ui/src/App.scss` (285 lines: theme mapping, Bootstrap overrides, page frame, tree, list, grid; the only `@media`, at 768 px; 14 `!important`), `ui/src/theme.scss` (12 SCSS variables, fixed at build time, so no switching while running), `ui/src/index.css` (14 lines), `Documents.module.scss` (89), `Login.module.scss` (29), plus `react-toastify` CSS.
- Inline `style={{…}}` in JSX: 40, mostly layout (most in `ScreenShare/index.jsx` 13, `Documents/index.jsx` 8, `FileList.jsx` 5, `File.jsx` 4).
- Literal colours outside `theme.scss`: 8.
- Button variants: `variant="outline"` is used 12 times but is not a Bootstrap variant, so those buttons have no style (#101 comments).
- Behaviour already sits in style-free modules: `sort.js`, `dnd.js`, `upload.js`, `Rename.jsx` (one rename box), `services/api.service.js`.

### Target (S1 builds layers 1–4; #101 adds theme sets on layer 1)

| Layer | Holds | Where | May use | Never |
|---|---|---|---|---|
| 1. Tokens | colours, fonts, sizes, spacing, radius, icon set name | one file of CSS custom properties (`--…`); a theme is another set of the same names | nothing | layout, selectors for components |
| 2. Base | Bootstrap import and mapping of its variables to tokens; element defaults (body, links, forms); the button variants the app uses, defined once | one global stylesheet | tokens | page layout, component rules, literal colours |
| 3. Layout | app frame, navigation bar, sidebar and drawer, content column, scrolling areas, the one breakpoint (800 px) | one layout stylesheet; the only place with `@media` | tokens | colours, component internals |
| 4. Components | list, grid, sidebar tree, breadcrumb, action bar, viewer toolbar, dialogs | a `*.module.scss` next to each component | tokens; size to their container | `@media`, page layout, literal colours, `!important` |
| 5. Behaviour | sorting, drag and drop, upload, rename, keyboard (#62), API calls | `.js` modules and hooks, no styles | the API | styling, layout |

Rules:
- A change stays in its layer: a new theme touches layer 1 only; the phone layout touches layer 3 only; a list change touches the list's module only.
- No literal colours outside layer 1, no `!important`, no inline `style` for layout (inline only for values computed while running, e.g. a page height).
- Global class names only where a third-party library or a test needs them (e.g. `drop-over`, `filelist-item`), listed in the component's module.
- Tests follow the layers: unit tests for behaviour modules (e.g. `sort.js`, zoom in V1); browser checks for layout at the sizes in the S1 plan; component behaviour in the existing browser tests.

Not fixed by the stylesheet work (behaviour, layer 5): the download menu keeping Esc while its button has focus (react-bootstrap Dropdown, see L4), the list/grid choice reset (#117), dragging sidebar folders (#112).

## Web library: selection by address, sidebar, drag and drop (L2)

- The address is the only record of the item on show: `/documents` is My Files, `/documents/<id>` any folder or document, `trash` included. `ui/src/pages/Documents/index.jsx` indexes the library once per load (`indexEntries`: id → entry and parent) and builds the item on show from it (`makeNode`: `{id, data, isLeaf, children, parent}`; `parent` is the chain for the breadcrumb). Every page selects by id (`onSelect(id)` pushes the address), so reload, Back and Forward need no extra code. An unknown id returns to My Files.
- Sidebar, `Tree.jsx`: folders only (documents are in the list), plain rows (`role="treeitem"`), no library. The folder on show and the folders above it are open; a click on the open folder on show closes it. Search keeps the folders whose name matches and the folders above them.
- Drag and drop is native HTML5, in `dnd.js`: `dragItems` (sources: list rows and grid items; a selected item takes the whole selection; ids travel under the type `application/x-rmfakecloud-items`), `dropTarget(folderId, onDrop)` (folder rows, grid folders, sidebar folders and the folder page; the innermost target takes the drop and alone is highlighted with `drop-over`), `dropped` (items or files).
- One handler, `onDrop` in `index.jsx`: items → `moveInto` (a drop on a dragged item itself or where the items already are does nothing; `updateDocuments` with the L1 server checks); files → `uploadInto` (refused in the Trash; types and size from `upload.js`), also used by the Upload button. Files, links and images dropped outside a target are ignored by the page (a window listener stops the browser opening them).
- Upload, `upload.js`: `acceptedFiles` (PDF, EPUB, `.rmdoc`, `.zip`, up to 1 GB), `uploadFiles` (100 files per request, each `.rmdoc` alone). An `.rmdoc` keeps its document id; uploading one already in the library answers 409, and Overwrite moves the existing copy to the trash and deletes it for good (the L1 calls) before sending that file again. The server stores a request's files one by one up to a refusal, so only a one-file request can be sent again without storing a file twice.
- react-arborist and react-dropzone were removed: arborist's drag-and-drop layer (react-dnd) listens on the whole window even with drag and drop turned off and cancels drags it did not start.

## Web library: order and names (L3)

- Order, `ui/src/pages/Documents/sort.js`: `sortItems(items, {id, desc})` for the list and the grid alike: folders first, then by name (`Intl.Collator`, numeric: "2" before "10", case and accents ignored), size (folders by item count) or last change. Equal sizes or dates: by name, A to Z, both directions. Default: name, A to Z. The last choice is kept in the browser (`localStorage` key `rmfakecloud.sort`; `loadSort`/`saveSort` fall back to the default when storage is refused; the choice then lasts until the list is opened again). `FileList.jsx` passes the sorted rows to TanStack Table with `manualSorting`; the table only keeps the header state.
- Names on one line with "…" and the full name on hover (`.filename` in `ui/src/App.scss`; the list cells have `min-width: 0` so the name column can shrink).
- Rename in place, one component, `Rename.jsx` (`RenameInput`): Enter, Tab or a click elsewhere on the page saves (a `pointerdown` listener while the box is open); Esc keeps the old name; leaving the window does not save, so a name can be pasted from another app. One `updateDocuments` call, then the library reloads; the old name shows meanwhile, and a refused name is reported in a toast. Opened by a right-click on a name (list and grid), by Rename in the action bar (it no longer has a dialog), or by a click on the item's own name in the breadcrumb (`NameTag.jsx`, viewer and folder). Never in the Trash, nor for My Files. The item stays selected. List rows are keyed by item id (`getRowId`), so a reload does not close an open box. Touch: iOS has no long-press right-click; Rename in the action bar works on every device.
- Breadcrumb names are one line with "…" too (`.crumb`), the full name on hover. Folders in the list are bold (the old check read a field nodes do not have).

## PDF export and rendering

- Web entry: `GET /ui/api/documents/:docid?type=pdf|rmdoc`, handler `getDocument` (`internal/ui/handlers.go`).
- Sync 1.5: `backend15.Export` → `FileSystemStorage.Export` (`blobstore.go`): `models.ArchiveFromHashDoc` builds the archive, then `exporter.RenderRmapi` writes the PDF through a pipe. A panic while drawing fails that export only (`recover`). `type=rmdoc` → `ExportRmDoc`.
- Sync 1.0: `backend10.Export` → `fs/documents.go` builds a `MyArchive` and calls `exporter.RenderRmapi`.
- `models.ArchiveFromHashDoc` (`archive.go`): the page list and device come from `rmformat.ParseContent` (old `pages` or firmware 3.x `cPages`, deleted pages skipped, PDF page per page); each `.rm` page is decoded with `rmformat.Decode` into the page model. Pages are read with a size limit (`rmformat.MaxPageSize`).
- `internal/rmformat`: `format.go` (page model, `Decode` picks the decoder from the file header; an unknown version is tried with the nearest decoder), `v3v5.go` (firmware 2.x, through rmapi's reader), `v6.go` (strokes, pens, colours, highlights), `v6text.go` (typed text layout: paragraph styles, headings, lists), `fonts.go` (Go fonts), `content.go`.
- Drawing: `exporter.RenderRmapi` → `PdfGenerator.Generate` (`pdf.go`): the original PDF pages as background (`initBackgroundPages`, `addBackgroundPage`), then each page model drawn by `pageDrawer` (`draw.go`); fonts embedded and subset (`exporter/fonts.go`). A PDF with nothing drawn is returned unchanged.
- In the browser, PDFs are drawn with react-pdf (`ui/src/pages/Documents/File.jsx`); worker `ui/public/pdf.worker.js`.

## Handwriting recognition (Convert to text)

- Tablet: `POST /convert/v1/handwriting` (and `/api/v1/page`) → `handleHwr` (`internal/app/handlers.go`) → `hwr.HWRClient.SendRequest` (`internal/hwr/client.go`). The body is forwarded unchanged; the reply is JIIX.
- Signed with HMAC-SHA512 (application key + HMAC key); sent to `<RMAPI_HWR_HOST or https://cloud.myscript.com>/api/v4.0/iink/batch`. `RMAPI_HWR_LANG_OVERRIDE` rewrites `configuration.lang`.
- The tablet is offered the feature only when both keys are set (scopes `hwcmail:-1 hwc`, `newUserToken`). No web route yet (#96).

## Email

- `RM_SMTP_*` variables in `internal/config/config.go`. Without a server: log `smtp not configured`, no `mail:-1` scope for the tablet.
- Tablet: `POST /api/v2/document`, `POST /share/v1/email` → `sendEmail` (`internal/app/handlers.go`), multipart form `to`, `from`, `subject`, `html`, `attachment`.
- `internal/email/smtp.go`: TLS from the start by default; with `RM_SMTP_FROM` set, that is `From:` and the account email goes into `Reply-To`.

## Screen share

- The firmware's own screen share. Rooms: `internal/screenshare/rooms.go` (`RoomManager`). Tablet signalling over REST (`/screenshare/v1/rooms/...`, `internal/app/handlers.go`) and MQTT (`internal/mqtt/broker.go`).
- Web: group `/ui/api/screenshare` (`internal/ui/routes.go`), handlers in `internal/ui/handlers.go`, relayed to the tablet through `hub.NotifyScreenshare`.
- Browser: `ui/src/pages/ScreenShare/index.jsx`; frames over a WebRTC data channel, reassembled (`FrameAssembler`) and inflated with `pako`. Wire format in `docs/protocol.md` section 10.

## Web interface: layout, theme, icons

- Navigation bar: `ui/src/components/Navigation.jsx`, react-bootstrap `Navbar`, `sticky-top`, build version next to the brand.
- Some layouts assume the bar's height: `ui/src/App.scss` (`canvas` `max-height: calc(100vh - 230px)`), Screen Share canvas (`topPad` in `index.jsx`). A taller bar breaks them (#101, #102, #104).
- Documents page: folder sidebar (`Tree.jsx`) and content side by side; below 768 px they stack and the tree is capped at 25 % height (`App.scss`, #79; replaced in S1).
- Colours: SCSS variables in `ui/src/theme.scss`, compiled in; one dark theme; accent `$action`. Font: system stack (`ui/src/index.css`). Icons: `react-icons`; file and folder icons in `ui/src/pages/Documents/FileIcon.jsx`.
- Pages: `ui/src/pages/` Documents, Integrations, Connect, ScreenShare, Admin, Profile, Login, Home.
