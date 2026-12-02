# Web interface API (`/ui/api`)

This is the API the web page uses. It belongs to this server: the tablet never calls it, so a compatible server does not need it to pair or sync (`docs/protocol.md` section 12). It is written down so that the web page can be rebuilt in another framework, or another client written, without reading the server code. Documentation pass 3 of 5 (2026-12-02), read on `rebuild`. Closes #114.

Marks have the same meaning as in `docs/protocol.md`: **[code]** read from the source, **[open]** not known. Every statement here is **[code]** unless marked. Behaviour that is a weakness of this server, not a design to copy, is marked **(this server)**. Paths are relative to the repository root.

Rule: a pull request that adds, removes or changes a route in `internal/ui/routes.go` updates this file. The test `TestWebAPIDocumented` (`internal/ui/routes_doc_test.go`) fails when a route is missing here.

## 1. Conventions

- All routes are under `/ui/api`. Request and response bodies are JSON unless stated (`Content-Type: application/json`). Routes: `internal/ui/routes.go`; JSON types: `internal/ui/viewmodel/models.go`.
- **Error answers.** Most refusals carry `{"error": "<reason>"}`. Some carry no body, and a few carry a bare JSON string (noted per route). A client should rely on the status code. `badReq` is `400 {"error": ...}`.
- **Unknown paths.** An unknown path under `/ui/api` or `/api`, and any unknown non-GET request, gets `404` with no body. Any other unknown GET returns the page's `index.html`, so the page's own addresses work when opened directly. **[code]** `routes.go` (`NoRoute`)
- **Static files.** `/assets/...` serves the page's built files, embedded in the binary (`ui/assets.go`, `//go:embed dist/*`); also `/favicon.ico` and `/robots.txt`.
- **Sync version.** The signed-in user's sync version (section 2.3) decides which storage answers the library routes: sync 1.5 (blobs, `docs/protocol.md` section 4) or sync 1.0. Answers have the same shape for both, except where noted.

## 2. Sign-in

### 2.1 Signing in and out

| Route | Request | Answer |
|---|---|---|
| `POST /ui/api/login` | `{"email": "<user id>", "password": "..."}` | `200`, body: the web token as plain text, plus the cookie below. `400` (no body) when the JSON does not parse; `401` (no body) for an unknown user or a wrong password |
| `GET /ui/api/logout` | — | `200`; sets the cookie to the value `/` with `Max-Age` −1 (deleted) |
| `POST /ui/api/register` | `{"email", "password"}` | See 2.4 |

- The `email` field holds the **user id**. A user made through `register` or the first sign-in has an id equal to the email after removing every character other than letters, digits, `.` and the characters `@` to `_` (ASCII 0x40–0x5F); `-` is removed. Users made by an admin (`POST /ui/api/users`) can have any id. **[code]** `internal/model/user.go` (`NewUser`, `sanitizeEmail`)
- **First user.** When the server starts with no users, the first `login` creates that user, as admin, with the given id and password, then signs in. **(this server)** this lasts until a user signs in, and is not safe against two concurrent first sign-ins. **[code]** `internal/app/app.go` (`NewApp`), `handlers.go` (`login`)
- **Cookie.** Name `.Authrmfakecloud`, value the web token, `Path=/`, `Max-Age` 86400 (24 hours), `HttpOnly`, `SameSite=Strict`, `Secure` only when `RM_HTTPS_COOKIE` is true. **[code]** `handlers.go` (`login`)
- **Logout** only deletes the cookie. The token stays valid until it expires; the server keeps no list of signed-in sessions.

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
- Sync version: 1.5 when `scopes` contains `sync15`, else 1.0. It is fixed when the token is made, so a change to the user's setting takes effect at the next sign-in.
- **Admin routes** (section 9) also need `Roles` to contain `Admin`; otherwise `403`, no body. **[code]** `adminMiddleware`
- `HEAD /ui/api/` answers `200` with a valid token and `401` otherwise. The page can use it to check that the token still works.

### 2.4 Registration

`POST /ui/api/register` with `{"email", "password"}`. **[code]** `handlers.go` (`register`)

- `400`, no body, unless `OPEN_REGISTRATION` is true.
- `403 {"error": "Registrations are closed"}` unless the request comes from the server's own machine (client address `127.0.0.1` or `::1`).
- `400 {"error": "already taken"}` if the id exists; `400` (no body) when the JSON does not parse.
- `200` with the full user record (see section 10, finding 1).
- **(this server)** with `RM_TRUST_PROXY` true, the client address is taken from `X-Forwarded-For` from any sender, so the local-only rule depends on the reverse proxy overwriting that header. **[code]** `internal/app/app.go` (`SetTrustedProxies`)

## 3. Library

| Route | Request | Answer |
|---|---|---|
| `GET /ui/api/documents` | — | `200` with the document tree (3.1); `500` |
| `GET /ui/api/documents/:docid` | query `type`: `pdf` (default) or `rmdoc` | `200`, the file as `application/octet-stream` (3.2); `500` |
| `GET /ui/api/documents/:docid/metadata` | — | `200` with the JSON string `"TODO"` (not implemented) |
| `POST /ui/api/documents/upload` | multipart form (3.3) | `200` with the created items |
| `POST /ui/api/folders` | `{"name", "parentId"}` | `200` with the created folder (3.4) |
| `PUT /ui/api/documents` | `{"documentIds": [...], "name"?, "parentId"?}` | rename and/or move (3.5) |
| `POST /ui/api/documents/delete` | `{"documentIds": [...]}` (required) | delete for good (3.5) |
| `DELETE /ui/api/documents/:docid` | — | delete one item for good (3.5) |
| `DELETE /ui/api/trash` | — | empty the trash (3.5) |
| `GET /ui/api/sync` | — | `200`, no body. Tells the user's tablets to sync (a `SyncComplete` notification whose source is this browser's `BrowserID`) |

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
- `lastModified`: RFC 3339 time, from `.metadata` `lastModified`.
- `type`: for sync 1.5, the `fileType` of `.content` when the server read it (`pdf`, `epub`, `notebook`). **(this server)** for a document uploaded from the web, it is the file name until the library is re-read from the blobs. Documents have no `isFolder` key.
- `size`: bytes, the document's size field (`docs/protocol.md` section 4.2).
- Order: folders first, then by name, byte order (`A` before `a`).
- An item whose parent folder does not exist is listed in My Files. Documents marked `deleted` are left out (sync 1.5).

### 3.2 Download

- `type=pdf`: sync 1.5 renders the document to PDF with its annotations (`docs/architecture.md`, "PDF export and rendering"). Sync 1.0 renders it to `<id>-annotated.pdf` in the user's `.cache` folder and serves that.
- `type=rmdoc` (sync 1.5): the document's files as a ZIP (`docs/protocol.md` section 7.5), with `Content-Disposition: attachment; filename="<docid>.rmdoc"`.
- Any other `type`: sync 1.5 treats it as `pdf`; sync 1.0 answers `500`.
- No `Content-Length` (streamed). Errors after the answer has started end the stream early.

### 3.3 Upload

`multipart/form-data` with one or more `file` parts and an optional `parent` field (folder id; `"root"` or absent = My Files). **[code]** `handlers.go` (`createDocument`)

- Sync 1.5 accepts `.pdf`, `.epub` and `.rmdoc` (by file name extension). A `.pdf` or `.epub` becomes a new document named after the file name without extension; for `.rmdoc` see `docs/protocol.md` section 7.5.
- Answer `200` with a list of `{"ID", "Type", "Parent", "Name", "Version"}` (Go field names, capitalised). **(this server)** under sync 1.5, `Parent` is `""` for PDF and EPUB uploads even when a folder was chosen.
- Files are processed in order. On the first failure the request stops: files before it are kept, and nothing is sent for them.
  - `409 {"error": "...", "docId": "<id>"}`: a document with that id already exists (an `.rmdoc` uploaded twice).
  - `500 {"error": "<reason>"}`: anything else, including an unsupported extension.
  - `400 {"error": "not multiform"}`: the body is not a multipart form.
- After a successful upload the tablets are told to sync (sync 1.5).

### 3.4 Folders

`POST /ui/api/folders` with `{"name", "parentId"}`. `200` with `{"ID", "Type": "CollectionType", "Parent", "Name", "Version"}`; `400 {"error": ...}` when the JSON does not parse; `500` otherwise. **(this server)** the name is not checked (an empty name is accepted). Under sync 1.5 the tablets are not told to sync; under sync 1.0 they get a `DocAdded` notification. **[code]** `handlers.go` (`createFolder`), `backend10.go` (`CreateFolder`)

### 3.5 Rename, move, delete

Described with their rules in `docs/architecture.md`, "Web library actions (L1)". In short:

- `PUT /ui/api/documents`: `name` renames (one item; trimmed, must not be empty); `parentId` moves (`""` or `"root"` = My Files, `"trash"` = trash, else a folder id). A field left out is unchanged. The older form `"documentId": "<id>"` is still accepted alongside `documentIds`.
- Delete for good applies only to items in the trash, with the contents of trashed folders.
- Answers: `200`, no body, then the tablets are told to sync; `400 {"error": "<reason>"}` for a refused change (destination not a folder, a folder into itself, not in the trash, empty name, no item); `404 {"error": "an item no longer exists, it may have changed on the tablet"}`; `500 {"error": "<action> failed"}`. **[code]** `library_handlers.go` (`libraryResponse`)

## 4. Connecting a tablet

`GET /ui/api/newcode`: `200` with the one-time pairing code as a JSON string (e.g. `"abcdefgh"`), valid 5 minutes (`docs/protocol.md` section 3.1). `500 {"error": ...}` if the user cannot be read or no code can be made. **[code]** `handlers.go` (`newCode`)

## 5. Account

`POST /ui/api/profile` changes the signed-in user's password. **[code]** `handlers.go` (`changePassword`)

- Request: `{"userid": "<own user id>", "currentPassword", "newPassword"}`.
- `400 {"error": ...}` when the JSON does not parse, or when `userid` is another user (`"cant do that"`), or the current password is wrong (`"Invalid email or password"`); `400` with no body when `userid` does not exist.
- An empty `newPassword` changes nothing but still saves the user.
- `200` with the full user record (see section 10, finding 1); `500` if saving fails.

## 6. Passcode (PIN) reset

A tablet asks for a passcode reset (`docs/protocol.md` section 9); the user approves it here. Requests are kept in memory only, for 24 hours. **[code]** `internal/ui/passcode.go`, `internal/app/passcodestore/store.go`

| Route | Answer |
|---|---|
| `GET /ui/api/passcode/resets` | `200` with a list of `{"DeviceID", "DeviceName", "RequestID", "Created", "Expires", "Approved"}` (times RFC 3339); only open, unexpired requests of this user |
| `POST /ui/api/passcode/resets/:uuid/approve` | `200`, then a `PasscodeResetApproved` notification to the tablets (`docs/protocol.md` section 6); `404` if the request is unknown, expired, already approved or another user's |
| `DELETE /ui/api/passcode/resets/:uuid` | `200`; `404` if unknown or another user's |

## 7. Integrations

The storage and messaging services offered on the tablet (Dropbox, FTP, WebDAV, local folder, webhook), stored in the user profile. **[code]** `handlers.go`, `internal/model/user.go` (`IntegrationConfig`)

An integration object holds `ID`, `Provider`, `Name` and the provider's settings: `Username`, `Password`, `Address`, `ActiveTransfers`, `Insecure`, `Accesstoken`, `Path`, `Endpoint` (Go field names, capitalised). Which settings each provider uses is left to pass 4.

| Route | Answer |
|---|---|
| `GET /ui/api/integrations` | `200` with the user's integrations, settings included (section 10, finding 2) |
| `POST /ui/api/integrations` | body: an integration without `ID`. `200` with it and a new `ID` |
| `GET /ui/api/integrations/:intid` | `200` with the integration; `404` |
| `PUT /ui/api/integrations/:intid` | body: the full integration, which replaces the stored one (`ID` kept). `200` with it; `404` |
| `DELETE /ui/api/integrations/:intid` | `202`; `404` |
| `GET /ui/api/integrations/:intid/explore/*path` | `200` with the folder listing from the service (`path` empty = the service's root); `500` |
| `GET /ui/api/integrations/:intid/metadata/*path` | `200` with one file's details; `500` |
| `GET /ui/api/integrations/:intid/download/*path` | `200`, the file; `500` |

- Creating or updating a local-folder integration (`Provider` `localfs`) is refused with `403 {"error": "<explanation and the YAML to add to .userprofile by hand>"}`.
- `400 {"error": ...}` when the JSON does not parse; `401` (no body) when the user cannot be read.
- The shapes of the listing and file details are left to pass 4 (`internal/integrations`). **(this server)** `.`, `/` and `\` are removed from `*path` (which starts with `/`), so a nested path reaches the service as one name with its separators removed. **[code]** `common.ParamS`

## 8. Screen share (viewer side)

The browser watches the tablet's screen over WebRTC. These routes carry the signalling; the tablet side is in `docs/protocol.md` section 10. **[code]** `handlers.go` (`screenshare*`), `internal/screenshare/rooms.go`

| Route | Answer |
|---|---|
| `GET /ui/api/screenshare/room` | `200 {"roomId", "clients": [...], "iceServers": [...]}` for the user's active room; `404 {"error": "no active room"}` |
| `GET /ui/api/screenshare/room/:roomId` | `200 {"roomId", "createdAt", "clients": [...]}`; `404 {"error": "room not found"}` |
| `GET /ui/api/screenshare/offer` | asks the tablet for an offer, then waits up to 30 s: `200 {"roomId", "messages": [...], "iceServers": [...]}`; `404 {"error": "no active room"}`; `504 {"error": "timeout waiting for offer"}` |
| `POST /ui/api/screenshare/room/:roomId/answer` | body `{"payload": <JSON object>, "targetClientId"}`; `202`; `404 {"error": "room not found"}`; `400 {"error": "invalid body"}` |
| `DELETE /ui/api/screenshare/room/:roomId` | `204`. **(this server)** removes all of the user's rooms; `:roomId` is ignored |

- `clients[]`: `{"clientId", "userId", "isOwner"}`; the tablet is the owner. `messages[]`: `{"type", "clientId"?, "targetClientId"?, "payload"}`. `iceServers`: from `ICE_SERVERS` (JSON), passed through.
- `offer` sends `{"type": "request-offer", "clientId": "<BrowserID>"}` to the room, as a notification and over MQTT when the tablet is connected there. As soon as the room holds more than one message it waits 200 ms more to collect ICE candidates, then answers with every message of the room from the second one on (not only new ones).
- `answer` posts the payload to `targetClientId` in the room and forwards it the same two ways, with `sourceDeviceID` set to the browser's id.

## 9. Users (admin)

All need the `Admin` role (section 2.3). **[code]** `handlers.go`

| Route | Request | Answer |
|---|---|---|
| `GET /ui/api/users` | — | `200` with `[{"userid", "email", "name", "isAdmin", "CreatedAt"}]` (`CreatedAt` RFC 3339); `500 {"error": "Unable to get users."}` |
| `GET /ui/api/users/:userid` | — | `200` with `{"userid", "email", "name", "isAdmin": false, "CreatedAt", "integrations"?: [names]}`; `400 {"error": ...}` if unknown |
| `POST /ui/api/users` | `{"userid", "email", "newpassword"}`; all three required, `email` must be a valid email address | `201`, no body; `400 {"error": ...}` |
| `PUT /ui/api/users` | `{"userid", "email"?, "newpassword"?}` | `202`, no body; an empty field is left unchanged; `500` if the user is unknown |
| `DELETE /ui/api/users/:userid` | — | `202`; `500` when deleting oneself or on error |

- `GET /ui/api/users/:userid` always reports `isAdmin: false` **(this server)**; the list reports it correctly.
- **(this server)** `POST /ui/api/users` with an existing `userid` replaces that user (new password, admin role and integrations dropped) instead of refusing. The `userid` is sanitised as in section 2.1.
- `PUT /ui/api/users` cannot change the admin role or the sync version; those are set with the command line (`rmfakecloud setuser`, `internal/cli`).

## 10. Findings (this server)

Weaknesses found while writing this reference. Tracked in #133.

1. `register` and `POST /ui/api/profile` answer with the full user record: the Argon2 password hash and every integration's settings (passwords, access tokens). **[code]** `handlers.go` (`register`, `changePassword`: `c.JSON(http.StatusOK, user)`)
2. `GET /ui/api/integrations` and `GET /ui/api/integrations/:intid` send the stored passwords and access tokens to the browser.
3. Screen share rooms are not checked against the signed-in user: any signed-in user who knows a room id can read it (`GET .../room/:roomId`) and post into it (`POST .../answer`).
4. `POST .../answer` with a `payload` that is not a JSON object (for example `null` or a string) makes the handler panic. The router recovers and answers `500`.
5. `POST /ui/api/users` overwrites an existing user (section 9).

## 11. Not covered yet

- Shapes of the integration listings and file details, and each provider's settings: pass 4.
- How the web page uses these routes (screens, refresh): `docs/architecture.md`.
