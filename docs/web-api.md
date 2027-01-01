# Web interface API (`/ui/api`)

This is the API the web page uses. It belongs to this server: the tablet never calls it, so a compatible server does not need it to pair or sync (`docs/protocol.md` section 12). It is written down so that the web page can be rebuilt in another framework, or another client written, without reading the server code. Documentation pass 3 of 5 (2026-12-02), read on `rebuild`. Closes #114.

Marks have the same meaning as in `docs/protocol.md`: **[code]** read from the source, **[open]** not known. Every statement here is **[code]** unless marked. Behaviour that is a weakness of this server, not a design to copy, is marked **(this server)**. Paths are relative to the repository root.

Rule: a pull request that adds, removes or changes a route in `internal/ui/routes.go` updates this file. The test `TestWebAPIDocumented` (`internal/ui/routes_doc_test.go`) fails when a route is missing here.

## 1. Conventions

- All routes are under `/ui/api`. Request and response bodies are JSON unless stated (`Content-Type: application/json`). Routes: `internal/ui/routes.go`; JSON types: `internal/ui/viewmodel/models.go`.
- **Error answers.** Most refusals carry `{"error": "<reason>"}`; some carry no body. (`getUser` and `updateUser` also contain bare-string error answers, which cannot be reached.) A client should rely on the status code. `badReq` is `400 {"error": ...}`.
- **Unknown paths.** An unknown path under `/ui/api` or `/api`, and any unknown non-GET request, gets `404` with no body. Any other unknown GET returns the page's `index.html`, so the page's own addresses work when opened directly. **[code]** `routes.go` (`NoRoute`)
- **Static files.** `/assets/...` serves the page's built files, embedded in the binary (`ui/assets.go`, `//go:embed dist/*`); also `/favicon.ico`, `/robots.txt`, and `/ui-lab.html` (the UI lab, #165: a stand-alone layout and theme page, served without sign-in with a Content-Security-Policy that allows scripts from this server only and no requests; it reads no API; its "Use in the app" hands a layout to the app through this browser's storage, not the server).
- **Sync version.** The signed-in user's sync version (section 2.3) decides which storage answers the library routes: sync 1.5 (blobs, `docs/protocol.md` section 4) or sync 1.0. Answers have the same shape for both, except where noted.

## 2. Sign-in

### 2.1 Signing in and out

| Route | Request | Answer |
|---|---|---|
| `POST /ui/api/login` | `{"email": "<user id>", "password": "..."}` | `200`, body: the web token as plain text, plus the cookie below. `400` (no body) when the JSON does not parse; `401` (no body) for an unknown user or a wrong password |
| `GET /ui/api/logout` | — | `200` with `Set-Cookie: .Authrmfakecloud=%2F; Path=/; Max-Age=0; HttpOnly`, which deletes the sign-in cookie |
| `POST /ui/api/register` | `{"email", "password"}` | See 2.4 |

- The `email` field holds the **user id**. Every user (registration, first sign-in, admin, command line) is created with an id made from the given email by removing every character other than letters, digits, `.` and the characters `@` to `_` (ASCII 0x40–0x5F); `-` and `+` are removed. The stored email is set to the same string, and new users are on sync 1.5. **[code]** `internal/model/user.go` (`NewUser`, `sanitizeEmail`)
- **First user.** When the server starts with no users, the first `login` whose JSON parses creates that user, as admin, with the given id and password (`500` if that fails), then signs in. **(this server)** it signs in by looking up the email *as sent*, so when sanitising changed it the answer is `401` although the admin was created; signing in again with the sanitised id works. Not safe against two concurrent first sign-ins. **[code]** `internal/app/app.go` (`NewApp`), `handlers.go` (`login`)
- **Cookie.** Name `.Authrmfakecloud`, value the web token, `Path=/`, `Max-Age` 86400 (24 hours), `HttpOnly`, `SameSite=Strict`, `Secure` only when `RM_HTTPS_COOKIE` is true. **[code]** `handlers.go` (`login`)
- **Logout** only deletes the cookie. **(this server)** it is a GET, and the token stays valid until it expires; the server keeps no list of signed-in sessions.

### 2.2 Web token

A JWT signed with HS256 using the server's JWT secret (the same secret as the device tokens). **[code]** `internal/ui/claims.go`, `handlers.go` (`login`)

| Claim | Value |
|---|---|
| `UserID` | user id |
| `BrowserID` | a new random UUID per sign-in. Used as the device id of this browser for notifications and screen share |
| `Email` | the user's email |
| `scopes` | `"sync15"` for a sync 1.5 user, else left out |
| `Roles` | `["Admin"]` or `["User"]` |
| `exp` | sign-in time + 24 hours |
| `iss` | `rmFake WEB` |
| `aud` | `["web"]` |

### 2.3 Signed-in routes

Every route below except `login`, `logout` and `register` needs the web token. **[code]** `internal/ui/middleware.go` (`authMiddleware`)

- The server takes the token from the cookie. Without the cookie it takes it from `Authorization: Bearer <token>` (the second word of the header).
- It checks the signature (HS256 only), `exp`/`nbf`/`iat` when present, and that `aud` contains `web`. Device tokens are refused because their audience differs.
- Failure: `401 {"error": "missing or incorrect token"}`.
- Sync version: 1.5 when `scopes` contains `sync15`, else 1.0. **(this server)** it is fixed when the token is made, so a change to the user's setting takes effect at the next sign-in.
- **Admin routes** (section 9) also need `Roles` to contain `Admin`; otherwise `403`, no body. **[code]** `adminMiddleware`
- `HEAD /ui/api/` answers `200` with a valid token and `401` otherwise. The page can use it to check that the token still works.

### 2.4 Registration

`POST /ui/api/register` with `{"email", "password"}`. **[code]** `handlers.go` (`register`)

- `400`, no body, unless `OPEN_REGISTRATION` is true.
- `403 {"error": "Registrations are closed"}` unless the request comes from the server's own machine (client address `127.0.0.1` or `::1`).
- `400 {"error": "already taken"}` if the email *as sent* is an existing id; `400` (no body) when the JSON does not parse. **(this server)** an email that matches an existing id only after sanitising, or sanitises to nothing, gets `500`.
- `200` with the full user record (see section 10, finding 1).
- **(this server)** the local-only rule makes "open" registration usable only from the server's own machine. With `RM_TRUST_PROXY` true every proxy is trusted, and the client address comes from `X-Forwarded-For` or `X-Real-IP` (leftmost address), so a proxy that appends to that header rather than overwriting it lets a client claim `127.0.0.1`. With it false, the TCP peer address is used. **[code]** `internal/app/app.go` (`SetTrustedProxies` called only when `RM_TRUST_PROXY` is false)

## 3. Library

| Route | Request | Answer |
|---|---|---|
| `GET /ui/api/documents` | — | `200` with the document tree (3.1); `500` |
| `GET /ui/api/documents/:docid` | query `type`: `pdf` (default) or `rmdoc` | `200`, the file as `application/octet-stream` (3.2); `500` |
| `GET /ui/api/documents/:docid/metadata` | — | `200` with the document's properties (3.8); `404` unknown document; `500` |
| `GET /ui/api/documents/:docid/position` | — | `200 {"page": n}`: the web viewer's last page in the document, `0` when none is kept (3.6); `500` |
| `GET /ui/api/documents/:docid/pages` | — | `200 {"byPage", "pages"?}`: whether the viewer may ask for the document's pages one at a time, and if so its page list (3.7); `404 {"error"}` unknown document (sync 1.5 only: a sync 1.0 user always gets `200` with `byPage` false); `500 {"error"}` |
| `GET /ui/api/documents/:docid/pages/:pageid` | query `v`: the page's version, required | `200`, the display copy of that page as `application/pdf` (3.7); `400` no `v`; `404` unknown document or page, or a document not shown page by page; `409` the page has changed; `422` the page file cannot be read; `500` the page could not be loaded; each of these with `{"error"}` |
| `PUT /ui/api/documents/:docid/position` | `{"page": n}`, n ≥ 1 | `200`, no body; `400 {"error"}` for a page under 1 or a body that does not parse; `500` (3.6) |
| `POST /ui/api/documents/upload` | multipart form (3.3) | `200` with the created items |
| `POST /ui/api/folders` | `{"name", "parentId"}` | `200` with the created folder (3.4) |
| `PUT /ui/api/documents` | `{"documentIds": [...], "name"?, "parentId"?}` | rename and/or move (3.5) |
| `POST /ui/api/documents/delete` | `{"documentIds": [...]}` (required) | delete for good (3.5) |
| `DELETE /ui/api/documents/:docid` | — | delete one item for good (3.5) |
| `DELETE /ui/api/trash` | — | empty the trash (3.5) |
| `GET /ui/api/sync` | — | `200`, no body. Tells the user's tablets to sync (a `SyncComplete` notification whose source is this browser's `BrowserID`), whatever the sync version |

**Ids.** Documents and folders are named by their document id (a UUID). My Files is `""` in stored data; the page also sends `"root"` for it, and `parentId` is converted (`"root"` → `""`) on upload, folder creation and move. The trash is `"trash"`. **[code]** `internal/storage/library.go` (`NormalizeParent`, `WebRootID`, `TrashID`)

### 3.1 Document tree

```json
{
  "Entries": [ <folder or document>, ... ],
  "Trash":   [ <folder or document>, ... ]
}
folder:   {"id", "name", "children": [ ... ], "lastModified", "isFolder": true}
document: {"id", "name", "type", "lastModified", "size"}
```

**[code]** `viewmodel` (`DocumentTree`, `Directory`, `Document`, `DocTreeFromRawMetadata`)

- `Entries` holds the items in My Files, `Trash` the items whose parent is `trash`; folders nest their contents in `children`. The two top-level keys start with a capital letter.
- `lastModified`: RFC 3339 time, from `.metadata` `lastModified`; `0001-01-01T00:00:00Z` when that does not parse.
- `type`: for sync 1.5, the `fileType` of `.content` when the server read it (`pdf`, `epub`, `notebook`). **(this server)** for a PDF or EPUB uploaded from the web, it is the file name without extension until that document's index changes (for example when it is edited on the tablet); for an `.rmdoc`, the `.content` `fileType` or else the document name. Sync 1.0: always `"TODO"`. Documents have no `isFolder` key.
- `size`: bytes, the document's size field (`docs/protocol.md` section 4.2); sync 1.0: always `0`.
- Order: folders first, then by name, byte order (`A` before `a`); items with equal names come in no fixed order.
- An item whose parent folder does not exist is listed in My Files. **(this server)** folders whose parents form a loop (A in B, B in A, or A in A) appear nowhere. Documents marked `deleted` are left out (sync 1.5).

### 3.2 Download

- `type=pdf`: sync 1.5 renders the document to PDF with its annotations (`docs/architecture.md`, "PDF export and rendering"). Sync 1.0 renders it to `<id>-annotated.pdf` in the user's `.cache` folder and serves that.
- `type=rmdoc` (sync 1.5): the document's files as a ZIP (`docs/protocol.md` section 7.5), with `Content-Disposition: attachment; filename="<docid>.rmdoc"`.
- Any other `type`: sync 1.5 treats it as `pdf`; sync 1.0 answers `500`.
- No `Content-Length` (streamed). Errors after the answer has started end the stream early.

### 3.3 Upload

`multipart/form-data` with one or more `file` parts and an optional `parent` field (folder id; `"root"` or absent = My Files). **[code]** `handlers.go` (`createDocument`)

- Accepted by file name extension, lower case only: sync 1.5 `.pdf`, `.epub`, `.rmdoc`; sync 1.0 `.pdf`, `.epub`. A `.pdf` or `.epub` becomes a new document named after the file name without extension; for `.rmdoc` see `docs/protocol.md` section 7.5. The `parent` value is not checked (it may name a document, `trash`, or nothing that exists).
- Answer `200` with a list of `{"ID", "Type", "Parent", "Name", "Version"}` (Go field names, capitalised); `[]` when no `file` part was sent. **(this server)** the values do not reflect the stored document: sync 1.5 PDF/EPUB gives `Parent: ""` and `Version: 0` even when a folder was chosen; sync 1.5 `.rmdoc` gives `Version: 0` and the archive's own parent when uploaded to My Files; sync 1.0 gives `Parent: ""` and `Version: 1`.
- Files are processed in order. On the first failure the request stops: files before it are kept and are not listed in the answer. Under sync 1.0 each stored file has already sent a `DocAdded` notification.
  - `409 {"error": "...", "docId": "<id>"}`: a document with that id already exists (an `.rmdoc` uploaded twice).
  - `500 {"error": "<reason>"}`: anything else, including (**this server**) an unsupported extension.
  - `400 {"error": "cant open attachment"}`: a file part cannot be read.
  - `400 {"error": "not multiform"}`: the body is not a multipart form.
- After the request, also when no file was sent, sync 1.5 sends a `SyncComplete` notification from a new random source id.

### 3.4 Folders

`POST /ui/api/folders` with `{"name", "parentId"}`. `200` with `{"ID", "Type": "CollectionType", "Parent", "Name", "Version"}` (sync 1.5: the normalised parent and `Version: 0`; sync 1.0: `Parent: ""` and `Version: 1`); `400 {"error": ...}` when the JSON does not parse; `500` otherwise. **(this server)** neither the name nor `parentId` is checked (an empty name or a missing parent is accepted). Under sync 1.5 the tablets are not told to sync; under sync 1.0 they get a `DocAdded` notification. **[code]** `handlers.go` (`createFolder`), `backend10.go` (`CreateFolder`)

### 3.5 Rename, move, delete

Described with their rules in `docs/architecture.md`, "Web library actions (L1)". In short:

- `PUT /ui/api/documents`: `name` renames (one item; trimmed, must not be empty); `parentId` moves (`""` or `"root"` = My Files, `"trash"` = trash, else a folder id). A field left out is unchanged. The older form `"documentId": "<id>"` is still accepted alongside `documentIds`.
- Delete for good applies only to items in the trash, with the contents of trashed folders.
- Answers: `200`, no body. Sync 1.5 then sends one `SyncComplete` from a random source id; sync 1.0 sends `DocAdded` (updates) or `DocDeleted` (deletes) per item while the change is made. `400 {"error": "<reason>"}` for a refused change: destination not found, destination not a folder, a folder into itself, folder loop, not in the trash, a name given for more than one item, empty name, no item, or `documentIds` missing/null on delete (an empty list answers `200`); `404 {"error": "an item no longer exists, it may have changed on the tablet"}`; `500 {"error": "<action> failed"}`. **[code]** `library_handlers.go` (`libraryResponse`)

### 3.6 Viewer position

**(this server)** The web viewer's last page per document and per user (#162), kept in `.viewer.json` in the user's data folder (`docs/protocol.md` section 13), outside the library: reading or saving a position changes no document, makes no new root and does not tell the tablet to sync. The document id is not checked against the library. At most 500 documents are kept; past that, the ones changed longest ago are dropped. After a delete for good or an empty trash from the web (3.5), positions of documents no longer in the library or its trash are dropped. The tablet's own position (`lastOpenedPage`, `cPages.lastOpened`) is separate and not read. **[code]** `position_handlers.go`, `internal/storage/fs/viewerpositions.go`

### 3.7 Page list and display copies

**(this server)** Design DC, step DC1 (`docs/rebuild-plan.md`); the words are in `docs/START-HERE.md`, "Words". Two routes that let the viewer ask for a notebook's pages one at a time, in place of the export (3.2). Since DC2 the viewer uses them for notebooks; nothing is kept yet: each request reads the page files and builds its answer. **[code]** `page_handlers.go`, `backend_pages.go`, `internal/display/pages.go`; the stored document is read through `doorway.PageSource` (`docs/START-HERE.md`, "Storing and display")

**Page list**, `GET /ui/api/documents/:docid/pages`:

```json
{ "byPage": true,
  "pages": [
    { "id": "<page id>", "width": 447.29, "height": 648.38, "version": "9a41c0de52b7f310" },
    { "id": "<page id>", "width": 447.29, "height": 596.39, "version": "e07c11a2948d6b05", "unreadable": true }
  ] }
```

- `byPage` is `true` for a notebook (a document with no document file) of a sync 1.5 user, and `pages` is then always there (`[]` for a notebook without a page). It is `false`, with no `pages`, for a PDF, an EPUB, a folder, and every document of a sync 1.0 user: for those the viewer keeps loading the export.
- `pages`: one line per page, in reading order (the order of the document's `.content`, `docs/protocol.md` section 7.2). The number of lines is the page count.
- `id`: the page's id, given by the tablet.
- `width`, `height`: the page's size in points (1/72 inch), the same as that page of the export (`exporter.NotebookPageSize`). A firmware 3.x page grows with what is written beside or below the screen, so sizes differ from page to page; a page with nothing written, and a page that cannot be read, have the screen's size; a firmware 2.x page has one fixed size, 445 × 594 pt.
- `version`: 16 hexadecimal characters, worked out from three things: the page file's fingerprint as the storing code gives it (for sync 1.5 its hash; none for a page with nothing written), the screen recorded in `.content`, and the drawing version (`display.DrawingVersion`, raised by hand in any change that makes pages look different). Two pages with the same version look the same. It is worked out at each request, not stored.
- `unreadable` (only when `true`): the page cannot be shown: its file cannot be read (asking for the page answers `422`), or the storage could not give it (`500`). The other pages are not affected.
- Cost: every page file is read at each request, one after the other, to learn its size (0.26 s for a 36-page notebook of handwriting). A page file that runs into the 10 s limit adds 10 s to the list. There is no limit on the number of pages. This holds until the sizes are kept (DC3).
- `Cache-Control: no-store`.

**Display copy**, `GET /ui/api/documents/:docid/pages/:pageid` with the query `v=<version>`: a PDF of that page alone, made by the code that makes the export; for a readable page it has the size and the drawing of that page of the export.

- `200`, `application/pdf`, `Cache-Control: private, max-age=31536000, immutable`: a successful answer at one address is always the same picture, so a browser may keep it.
- `400`: `v` is missing. `404`: unknown document, unknown page id, or a document with `byPage` false. `409`: `v` is not the page's version now (the tablet wrote on the page since the list was sent): ask for the page list again.
- `422`: the page file itself cannot be read: damaged, in an unknown format, larger than 50 MB, or reading took longer than 10 s. The reason is in `error`. Never answered with an empty page, unlike the export, which draws such a page empty.
- `500`: the server could not load the page: the storage could not give the page file or the document's `.content` file, or making the PDF failed or crashed. `error` is "the page could not be loaded"; the cause is in the server's log only.
- Each of these error answers is `{"error": "<reason>"}` with `Cache-Control: no-store`. (`401`, not signed in, comes from the sign-in check before the route, section 2.)
- In the code the two kinds of failure are apart: `display.PageUnreadableError` (the page's fault; its `Retry` is true when reading only ran out of time) and `display.ErrPageNotLoaded` (the server's fault). DC3 needs that difference.
- A browser keeps a successful answer for up to a year, also after signing out; reading one from the browser's cache needs the document id, the page id and the version. If a tablet ever stored other content under a hash it used before (`docs/protocol.md` section 4.3: the server does not check), that browser would keep showing the old page; the design accepts this (`docs/rebuild-plan.md`, DC, fact 1).

### 3.8 Document properties

`GET /ui/api/documents/:docid/metadata`, for the viewer's properties panel (V2). `200` with one JSON object; a field with no value is left out. Read only; nothing is written. **[code]** `handlers.go` (`getDocumentMetadata`), `internal/storage/models/docinfo.go` (`DocInfo`, `DocumentInfo`)

- Document: `fileType` (`pdf`, `epub`, `notebook`), `size` (all files, bytes), `payloadSize` (the PDF or EPUB alone), `pages`, `pagesWithInk` (live pages with their own `.rm` file; strokes are not read, so an erased page still counts; with no page list, every `.rm` file), `created`, `modified`, `lastOpened` (RFC 3339, from `.metadata`), `lastOpenedPage` (1-based), `pinned`, `tags`, `pageTags` (names).
- Content: `orientation` (as written in `.content`; this server writes `portrait` on upload), `templates` (used by the live pages, `Blank` left out), `typedText` (on a live page), `linesFormat` (the `.rm` versions found, from the header of each file, e.g. `6` or `5, 6`); typed text is looked for in at most 300 version 6+ files.
- Book: `title`, `authors`, `publisher`, `published`, `language`: from `.content` `documentMetadata`, else from the EPUB's package file.
- `pdf`: read from the PDF itself: `title`, `author`, `subject`, `keywords`, `creator`, `producer`, `created`, `modified`, `version`, `pages`, `pageSize` (first page's media box, in mm), `encrypted`.
- Only what the files say: nothing is guessed or named from another value (no tablet model from a page size, no paper name, no type when `.content` has none and there is no PDF or EPUB). A part that is missing or does not parse leaves its fields out; a damaged PDF still answers `200` with the rest.
- Sync 1.0: `modified`, `lastOpenedPage` and `pinned` only, from the document's metadata. **[code]** `backend10.go` (`DocumentInfo`)

## 4. Connecting a tablet

`GET /ui/api/newcode`: `200` with the one-time pairing code as a JSON string (e.g. `"abcdefgh"`), valid 5 minutes (`docs/protocol.md` section 3.1). `500 {"error": ...}` if the user cannot be read or no code can be made. **[code]** `handlers.go` (`newCode`)

## 5. Account

`POST /ui/api/profile` changes the signed-in user's password. **[code]** `handlers.go` (`changePassword`)

- Request: `{"userid": "<own user id>", "currentPassword", "newPassword"}`.
- `400 {"error": ...}` when the JSON does not parse, or when `userid` is another user (`"cant do that"`), or the current password is wrong (`"Invalid email or password"`); `400` with no body when `userid` does not exist.
- An empty `newPassword` changes nothing but still saves the user.
- `200` with the full user record (see section 10, finding 1); `500` if saving fails.

The web app's look and layout (LAB step 5g), per user, so every browser and device shows the same: one theme and a layout per kind of screen, as the UI lab saves them ("Use in the app"). **[code]** `uisettings_handlers.go`, kept in `<data>/users/<user id>/.ui-settings.json` (`internal/storage/fs/uisettings.go`), outside the library: never synced, the tablet never sees it.

- `GET /ui/api/ui-settings`: `200` with the settings as kept (`{"use": "lab" | "default", "preset": {"format": "rmfakecloud-ui-lab/4", "theme", "views": {"desktop", "tablet", "phone"}}}`), `204` when none are kept; `500`.
- `PUT /ui/api/ui-settings`: a JSON object of at most 256 KiB, kept as given; `200`, no body; `400 {"error"}` when the body is not a JSON object; `413 {"error"}` when larger; `500`.
- The server does not check the values: the web app checks every value when it reads them (`cleanSettings`, `ui/src/layout/schema.js`), as for a preset file, because they reach HTML and CSS.
- Both need a signed-in user (`401` without). The last `PUT` wins: the web app sends the whole settings at each change, so a device that has not taken newer settings (it takes them at the start, when it comes back to the front or online) can replace them. The Layout choice (lab or default) is one setting for all devices.
- The web app ties the copy it keeps in a browser to the signed-in user: another user's is never shown nor sent, and signing out removes it.

## 6. Passcode (PIN) reset

A tablet asks for a passcode reset (`docs/protocol.md` section 9); the user approves it here. Requests are kept in memory only, for 24 hours. **[code]** `internal/ui/passcode.go`, `internal/app/passcodestore/store.go`

| Route | Answer |
|---|---|
| `GET /ui/api/passcode/resets` | `200` with a list of `{"DeviceID", "DeviceName", "RequestID", "Created", "Expires", "Approved"}` (times RFC 3339; `Approved` always `false`): only unapproved, unexpired requests of this user |
| `POST /ui/api/passcode/resets/:uuid/approve` | `200`, then a `PasscodeResetApproved` notification to the tablets (`docs/protocol.md` section 6); `404` if the request is unknown, expired or another user's. **(this server)** approving twice answers `200` and notifies again |
| `DELETE /ui/api/passcode/resets/:uuid` | `200` (also for an approved or expired request not yet purged); `404` if unknown or another user's |

## 7. Integrations

The storage, messaging and calendar services offered on the tablet (WebDAV, FTP, Dropbox, local folder, webhook, ICS calendar), stored in the user profile. **[code]** `handlers.go`, `internal/model/user.go` (`IntegrationConfig`)

An integration object holds `ID`, `Provider`, `Name` and the provider's settings: `Username`, `Password`, `Address`, `ActiveTransfers`, `Insecure`, `Accesstoken`, `Path`, `Endpoint` (Go field names, capitalised). Settings used per provider **[code]** `internal/integrations`:

| `Provider` | Settings |
|---|---|
| `webdav` | `Address` (URL), `Username`, `Password`, `Insecure` (skip certificate checks) |
| `ftp` | `Address` (`host:port`; prefix `ftps://` for TLS, `ftpes://` for explicit TLS, `ftp://` or none for plain), `Username`, `Password`, `ActiveTransfers` |
| `dropbox` | `Accesstoken`. **(this server)** not working: listing empty, download fails, upload discarded |
| `localfs` | `Path` (a folder on the server; only by editing `.userprofile`) |
| `webhook` | `Endpoint` (URL) |
| `ics` | `Address` (URL of the `.ics` feed), `Insecure` |

| Route | Answer |
|---|---|
| `GET /ui/api/integrations` | `200` with the user's integrations, settings included (section 10, finding 2) |
| `POST /ui/api/integrations` | body: an integration without `ID`. `200` with it and a new `ID` |
| `GET /ui/api/integrations/:intid` | `200` with the integration; `404` |
| `PUT /ui/api/integrations/:intid` | body: the full integration, which replaces the stored one (`ID` kept). `200` with it; `404` |
| `DELETE /ui/api/integrations/:intid` | `202`; `404` |
| `GET /ui/api/integrations/:intid/explore/*path` | `200` with the folder listing from the service (`path` empty = the service's root); `500` |
| `GET /ui/api/integrations/:intid/metadata/*path` | `200` with one file's details; `500` |
| `GET /ui/api/integrations/:intid/download/*path` | `200`, the file, with `Content-Length` and an empty `Content-Type`; `500` |

- Creating or updating a local-folder integration (`Provider` `localfs`) is refused with `403 {"error": "<explanation and the YAML to add to .userprofile by hand>"}`.
- `400 {"error": ...}` when the JSON does not parse; **(this server)** `401` (no body) when the user cannot be read, and `500` (not `404`) for an unknown `:intid` on explore, metadata and download.
- Listing and file details have the same shapes as on the tablet side, `docs/protocol.md` section 9.4. `*path` is an item id taken from a listing (for WebDAV, FTP and local folder: base64url of the service path), or empty, which means the service's root (`"root"`). `.`, `/` and `\` are removed from it (`common.ParamS`); they never occur in a valid id. **[code]** `internal/integrations/webdav.go` (`encodeName`), `handlers.go` (`exploreIntegration`)

## 8. Screen share (viewer side)

The browser watches the tablet's screen over WebRTC. These routes carry the signalling; the tablet side is in `docs/protocol.md` section 10. **[code]** `handlers.go` (`screenshare*`), `internal/screenshare/rooms.go`

| Route | Answer |
|---|---|
| `GET /ui/api/screenshare/room` | `200 {"roomId", "clients": [...], "iceServers": [...]}` for the user's active room; `404 {"error": "no active room"}` |
| `GET /ui/api/screenshare/room/:roomId` | `200 {"roomId", "createdAt", "clients": [...]}`; `404 {"error": "room not found"}` |
| `GET /ui/api/screenshare/offer` | asks the tablet for an offer, then waits up to 30 s: `200 {"roomId", "messages": [...], "iceServers": [...]}`; `404 {"error": "no active room"}`; `504 {"error": "timeout waiting for offer"}` |
| `POST /ui/api/screenshare/room/:roomId/answer` | body `{"payload": <JSON object>, "targetClientId"}`; `202`; `404 {"error": "room not found"}`; `400 {"error": "invalid body"}` |
| `DELETE /ui/api/screenshare/room/:roomId` | `204`. **(this server)** removes all of the user's rooms; `:roomId` is ignored |

- `clients[]`: `{"clientId", "userId", "isOwner"}`; the tablet is the owner. `messages[]`: `{"type", "clientId"?, "targetClientId"?, "payload"}`. `iceServers`: from `ICE_SERVERS` (JSON), normalised to one entry per URL, each with a single `url` key (an entry's `urls` array is split); `[]` when unset or unparseable. **[code]** `internal/config/config.go` (`normalizeICEServers`)
- `offer` empties the room's messages and stores `{"type": "request-offer", "clientId": "<BrowserID>"}` as its first message. It also sends that request as a notification (with `sourceDeviceID`) and, when the user has an MQTT client, as `{"type": "broadcast", "clientId", "payload"}` to the room's owner only. It then waits for the next direct message, waits 200 ms more to collect ICE candidates, and answers with every message stored since the request, whatever its target (other viewers' messages included). **[code]** `internal/screenshare/rooms.go` (`AddBroadcast`, `WaitForMessages`)
- `answer` checks the room exists (before reading the body), stores the payload in the room as a direct message to `targetClientId`, then sends a copy, with `sourceDeviceID` added, as a notification to the caller's own other devices. When the user has an MQTT client it also publishes `{"type": "direct", "clientId": "<BrowserID>", "payload"}` to `targetClientId`.

## 9. Users (admin)

All need the `Admin` role (section 2.3). **[code]** `handlers.go`

| Route | Request | Answer |
|---|---|---|
| `GET /ui/api/users` | — | `200` with `[{"userid", "email", "name", "isAdmin", "CreatedAt"}]` (`CreatedAt` RFC 3339); `500 {"error": "Unable to get users."}` |
| `GET /ui/api/users/:userid` | — | `200` with `{"userid", "email", "name", "isAdmin": false, "CreatedAt", "integrations"?: [names]}`; **(this server)** `400 {"error": ...}` if unknown |
| `POST /ui/api/users` | `{"userid", "email", "newpassword"}`; all three required, `email` must be a valid email address | `201`, no body; `400 {"error": ...}`; `500` when the sanitised id is empty or saving fails |
| `PUT /ui/api/users` | `{"userid", "email"?, "newpassword"?}` | `202`, no body; an empty field is left unchanged; `400` (no body) when the JSON does not parse; **(this server)** `500` if the user is unknown |
| `DELETE /ui/api/users/:userid` | — | `202`, also for an unknown id; **(this server)** `500` when deleting oneself or on error |

- `GET /ui/api/users/:userid` always reports `isAdmin: false` **(this server)**; the list reports it correctly.
- **(this server)** `POST /ui/api/users` with an existing `userid` replaces that user's profile instead of refusing: new password, admin role and integrations dropped, `Sync15` set to true, `CreatedAt` and `Name` reset; the stored documents stay. An admin can demote themselves this way. The `userid` is sanitised as in section 2.1.
- `PUT /ui/api/users` cannot change the admin role or the sync version; those are set with the command line (`rmfakecloud setuser`, `internal/cli`).

## 10. Findings (this server)

Weaknesses found while writing this reference. Tracked in #133.

1. `register` and `POST /ui/api/profile` answer with the full user record: the Argon2 password hash and every integration's settings (passwords, access tokens). **[code]** `handlers.go` (`register`, `changePassword`: `c.JSON(http.StatusOK, user)`)
2. `GET /ui/api/integrations` and `GET /ui/api/integrations/:intid` send the stored passwords and access tokens to the browser.
3. Screen share rooms are not checked against the signed-in user. Any signed-in user who knows a room id (a random UUID) can read its clients (`GET .../room/:roomId`, which shows the owner's `userId` and `clientId`s) and inject messages (`POST .../answer`) that the owner's viewer then receives from `offer`.
4. `POST .../answer` with a `payload` that is missing or not a JSON object (`null`, a string, an array, a number) makes the handler panic after the message is stored in the room. The router's recovery answers `500`.
5. `POST /ui/api/users` overwrites an existing user (section 9).
6. The first sign-in and registration look the user up by the email as sent, but create it under the sanitised id (sections 2.1, 2.4).
7. Approving a passcode reset twice sends the approval to the tablets twice (section 6).

## 11. Not covered yet

- How the web page uses these routes (screens, refresh): `docs/architecture.md`.
