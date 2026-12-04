# How it works: module notes

What each part of the stack does, who calls it, and where it lives. The wire protocol and file formats themselves are in `docs/protocol.md`. These notes are facts read from the code; they are not designs. Each section records the commit it was read at. When you read a module to work on it, add or correct its section here in the same pull request.

Repository layout (Go server, React web interface):

| Path | Role |
|---|---|
| `cmd/rmfakecloud` | Entry point. Log level from `LOGLEVEL` (`main.go:24`) |
| `internal/app` | Device-facing API (tablet, desktop client, browser extension). Routes in `routes.go` |
| `internal/ui` | Web-interface API (`/ui/api/...`), routes in `routes.go`; sync 1.0 and sync 1.5 backends |
| `internal/storage` | File storage (`fs`), document models (`models`), PDF export (`exporter`) |
| `internal/rmscene` | Parser for the firmware 3.x `.rm` scene format |
| `internal/hwr` | Client for the handwriting-recognition service |
| `internal/screenshare` | Rooms for the firmware's screen share |
| `internal/email` | SMTP sender |
| `internal/config` | All environment variables; help text at `config.go:396` onwards |
| `ui/src` | React 18, react-bootstrap, react-router 5, react-pdf |

## Sync backends (read at 9597f83)

- Two backends implement the same web-interface operations: `internal/ui/backend10.go` (sync 1.0) and `internal/ui/backend15.go` (sync 1.5).
- What decides the version: a per-user boolean `Sync15` (`internal/model/user.go:53`). New users get `true` (`user.go:143`). Only the CLI changes it: `-s=false` switches a user to sync 1.0 (`internal/cli/managerusers.go:36,64-65`). The web interface does not change it; the Profile page only shows "Using sync 15" (`ui/src/pages/Profile/index.jsx:13`).
- How the flag reaches each request: when the tablet gets its user token, the server adds the scope `sync:tortoise` if `Sync15` is true, otherwise `sync:default` (`internal/app/handlers.go:160-165`; constants `internal/app/middleware.go:18-20`). On every device request the middleware reads the token's scopes: `sync:tortoise` or `sync:fox` means sync 1.5, anything else sync 1.0 (`internal/app/middleware.go:36-46`). Changing the flag therefore takes effect when the tablet next renews its token. The web interface does the same with its own token: scope `sync15` (`internal/ui/handlers.go:138-139`) is read by `internal/ui/middleware.go:62-63`, which picks the backend from the map at `internal/ui/ui.go:127`.
- Sync 1.5 data lives in a per-user blob store (`internal/storage/fs/blobstore.go`). Each sync generation appends one line to `.root.history` in the user's blob folder (`blobstore.go:30`, written around lines 736-809): timestamp and root hash. Reader: `internal/storage/models/history.go` (`ReadRootHistory`). The file does not say which device synced. The web interface does not read it.

## Document info and tags (read at 9597f83)

- `internal/storage/models/docinfo.go` builds the `DocInfo` shown in the viewer's Properties panel: orientation, format version, device (from page size), title/authors/publisher, tags, page count, pages with ink, templates, last opened page.
- `.content` is parsed into a struct at `docinfo.go:85-100`. Document tags: `tags`, each `{name, timestamp}`; only names are kept (`tagNames`, `docinfo.go:274`). Page tags (`pageTags`) are not parsed.
- Called through `DocumentInfo` on each backend (`backend10.go:25`, `backend15.go:50`, `fs/blobstore.go:121`). Shown in `ui/src/pages/Documents/Properties.jsx` (tags at line 126).

## PDF export and rendering (read at 9597f83)

- Web-interface entry: `GET /ui/api/documents/:docid?type=pdf|rmdoc[&pages=...]`, handler `getDocument` in `internal/ui/handlers.go` (from line 273). `type` defaults to `pdf`.
  - `type=rmdoc&pages=...`: new editable notebook from selected pages, `backend.ExportRmDocPages`.
  - `pages=...` with PDF: pages cut out of the rendered PDF with `exporter.ExtractPages` (`handlers.go:313`).
  - Otherwise `backend.Export`.
- Sync 1.5: `backend15.Export` → `rmdoc` goes to `blobHandler.ExportRmDoc`; anything else to `FileSystemStorage.Export` (`fs/blobstore.go:150`), which builds an archive from the document's hash tree (`models.ArchiveFromHashDoc`) and streams `exporter.RenderRmapi` through a pipe.
- Sync 1.0: `backend10.Export` → `documentHandler.ExportDocument` → `fs/documents.go` builds a `MyArchive` and calls `exporter.RenderRmapi` (`documents.go`, around line 101).
- Renderer: `exporter.RenderRmapi` (`internal/storage/exporter/render.go:42`). It recovers from panics so a malformed page fails the export, not the server. Drawing is done by `PdfGenerator.Generate` (`exporter/pdf.go:43`): background pages from the original PDF if there is one (`initBackgroundPages`, `addBackgroundPage`), strokes from the `.rm` pages, typed text laid out by `exporter/text.go` with fonts from `exporter/fonts.go`. Firmware 3.x pages are read with `internal/rmscene`.
- `exporter.RenderPoundifdef` (`render.go:14`, using `go-remarkable2pdf`) has no caller.
- Page utilities: `exporter/pages.go` (`ParsePageSpec`, `ExtractPages`, `PageCount`), used by `internal/storage/models/extract.go`.
- In the browser, PDFs are drawn with `react-pdf` (`ui/src/pages/Documents/File.jsx`, thumbnails in `Thumbnails.jsx` and `thumbnails.js`). The worker is `ui/public/pdf.worker.js`.

## Handwriting recognition, Convert to text (read at 9597f83)

- Tablet requests: `POST /api/v1/page` and `POST /convert/v1/handwriting` (`internal/app/routes.go:121-122`) → `handleHwr` (`internal/app/handlers.go:1181`) → `hwr.HWRClient.SendRequest` (`internal/hwr/client.go`). The body is passed through as-is unless `RMAPI_HWR_LANG_OVERRIDE` is set (then re-encoded, `client.go:51-58`); a 200 reply is returned as JIIX (`application/vnd.myscript.jiix`), any failure as 400 `cannot send` (`internalError`, `internal/app/app.go:196-197`).
- The client signs the body with HMAC-SHA512 (application key + HMAC key) and posts to `<host>/api/v4.0/iink/batch`. Host defaults to `https://cloud.myscript.com`; `RMAPI_HWR_HOST` points it elsewhere (the local hwr-shim, see #27). `RMAPI_HWR_LANG_OVERRIDE` rewrites `configuration.lang` in the request.
- The tablet is offered the feature only when both keys are set: the token scopes get `hwcmail:-1` and `hwc` (`internal/app/handlers.go:152`).
- There is no web-interface route to it.

## Email (read at 57fa947)

- `RM_SMTP_*` variables in `internal/config/config.go:52-67`. With no server set the log says `smtp not configured, no emails will be sent`, and the `mail:-1` scope is not given to the tablet (`internal/app/handlers.go:156`).
- Tablet requests: `POST /api/v2/document`, `POST /share/v1/email` (`internal/app/routes.go:117-118`) → `sendEmail` (`internal/app/handlers.go`, around 448-476).
- `internal/email/smtp.go` opens TLS straight away by default. With `RM_SMTP_FROM` set, that becomes `From:` and the account email goes into `Reply-To`.

## Screen share (read at 9597f83)

- The firmware's own screen share. The tablet creates a room; the browser joins it and they exchange WebRTC offer and answer.
- Rooms: `internal/screenshare/rooms.go` (`RoomManager`: create, keepalive, expiry loop, broadcast and direct messages, long-poll `WaitForMessages`).
- Web-interface routes, group `/ui/api/screenshare` (`internal/ui/routes.go:91-96`): `GET room` (join active), `GET room/:roomId`, `GET offer`, `POST room/:roomId/answer`, `DELETE room/:roomId`. Handlers `internal/ui/handlers.go:859-973`, which forward to the tablet through `hub.NotifyScreenshare` (`internal/app/hub/hub.go:121`).
- Browser: `ui/src/pages/ScreenShare/index.jsx`. Frames arrive over a WebRTC data channel, split across messages and reassembled (`FrameAssembler`); header `[type, rectCount, deflatedSize]`, zlib-deflated rectangles, inflated with `pako`.

## Web interface: layout, theme, icons (read at 9597f83)

- Navigation bar: `ui/src/components/Navigation.jsx`, react-bootstrap `Navbar`, `sticky-top`, collapses below `md`. Entries: Documents, Integrations, Connect, Screen Share, Admin (admin role only), user menu (Profile, Log out). Build version shown next to the brand.
- The bar's height is assumed by other layouts, which subtract a fixed height from the viewport: `ui/src/App.scss:106` (non-PDF canvases, `calc(100vh - 230px)`), `ui/src/App.scss:347` (`.viewer-row`, `calc(100vh - 200px)`), Screen Share canvas `topPad` (`ui/src/pages/ScreenShare/index.jsx:569-573`). A taller bar breaks these.
- Colours are SCSS variables in `ui/src/theme.scss`, compiled into the build; accent `$action` is orange `#EE7B30`. One theme (dark). Imported by `App.scss` and page modules.
- Font: system font stack only, `ui/src/index.css:3`.
- Icons: `react-icons`. File and folder icons chosen in `ui/src/pages/Documents/FileIcon.jsx`.
- `ui/public` holds `favicon.ico`, `robots.txt`, `pdf.worker.js`; no web app manifest.
- Pages: `ui/src/pages/` Documents, Integrations, Connect, ScreenShare, Admin, Profile, Login, Home (landing page).
