# Protocol and format reference

What crosses the wire between the reMarkable tablet (and other clients) and the cloud, and what the stored files look like. The aim is a reference complete enough to build a compatible server or client in any language.

`docs/architecture.md` says where things live in this codebase. This file says what the protocol is.

## How to read and maintain this file

Every statement carries its source:

| Mark | Meaning |
|---|---|
| **[code]** | Read from rmfakecloud source. Upstream `ddvk/rmfakecloud` at `962a73b` (2026-10-28); `internal/app` is identical in this fork at `9597f83`. Paths are relative to the repository root. |
| **[captured]** | Seen in real traffic from a tablet. Firmware and date given. |
| **[docs]** | From published documentation or upstream issues. Link given. |
| **[open]** | Not known yet. Listed under "Gaps" at the end. |

Reading the server only shows what this server accepts. It does not prove what the tablet needs. A **[code]** statement becomes **[captured]** once checked against a tablet.

**Rule:** any pull request that touches a protocol, an endpoint or a file format updates the matching section here, with its mark. The issue and pull request templates ask for it.

---

## 1. Network path

- The tablet talks to reMarkable's hostnames. To reach a self-hosted server they are redirected on the tablet: `/etc/hosts` entries pointing at a local reverse proxy (`rmfakecloud-proxy`), a CA trusted by the tablet (`/usr/local/share/ca-certificates`), and the proxy forwarding to the server's `STORAGE_URL`. **[docs]** [device setup](https://ddvk.github.io/rmfakecloud/remarkable/setup/)
- An alternative is the XOVI extension `xovi-rmfakecloud`, which overrides xochitl's Qt network calls instead of `/etc/hosts`. **[docs]** [asivery/xovi-rmfakecloud](https://github.com/asivery/xovi-rmfakecloud)
- Hostnames named in the upstream setup docs: `internal.cloud.remarkable.com`, `eu.tectonic.remarkable.com`, `eu.internal.tctn.cloud.remarkable.com`, `my.remarkable.com`, `ping.remarkable.com`, `hwr-production-dot-remarkable-production.appspot.com`, `service-manager-production-dot-remarkable-production.appspot.com`, `backtrace-proxy.cloud.remarkable.engineering`, plus `dev.` variants. **[docs]** `docs/remarkable/setup.md`
- Firmware 3.24 needs `eu.tectonic.remarkable.com` covered by the proxy certificate; older installers left it out and sync stopped. **[docs]** [ddvk/rmfakecloud#408](https://github.com/ddvk/rmfakecloud/issues/408)
- From firmware 3.15 the tablet only uses `https` URLs without a port. The server warns at start when `STORAGE_URL` is `http` or has a port. **[code]** `internal/config/config.go:192-205`
- An official update removes the hosts entries and the proxy; the tablet then sends its token to the official cloud, gets 403 and disconnects. The proxy has to be reinstalled and the tablet re-paired. **[docs]** upstream README
- Working path on a Paper Pro: tablet → `rmfakecloud-proxy` → public `https` hostname → reverse proxy → rmfakecloud. **[captured]** firmware 3.27.1, 2026-11-18

## 2. Discovery

| Request | Response | Mark |
|---|---|---|
| `GET /discovery/v1/endpoints` | `{"notifications": host, "webapp": host, "mqttbroker": host}`; `mqttbroker` only when the MQTT broker runs | **[code]** `internal/app/routes.go:24-36`, `internal/messages/messages.go:124-128` |
| `GET /discovery/v1/webapp` | `{"Host": host, "Status": "OK"}` | **[code]** `routes.go:38-43` |
| `GET /service/json/1/:service` | `{"Host": "local.appspot.com", "Status": "OK"}`; for `blob-storage` the host is `https://local.appspot.com`. Older firmware only | **[code]** `internal/app/handlers.go:638-647`, `internal/config/config.go:32` |
| `GET /health` | Plain text: client count, goroutines, memory | **[code]** `routes.go:45-53` |

`host` is the server's configured cloud host (`cfg.CloudHost`).

## 3. Pairing and tokens

### 3.1 One-time code

- Shown in the web interface (Connect page, `GET /ui/api/newcode`). 8 lowercase letters `a-z`, cryptographic random, valid 5 minutes, single use, kept in memory only (lost on restart). **[code]** `internal/app/codeconnector.go:17-75`, `internal/ui/routes.go:57`

### 3.2 Device token

`POST /token/json/2/device/new`

```json
{"code": "abcdefgh", "deviceDesc": "remarkable", "deviceID": "<uuid>"}
```

- The code is lower-cased and consumed. Unknown or expired code: `400`. **[code]** `handlers.go:80-97`
- Response body: the token as plain text (not JSON). **[code]** `handlers.go:115`
- Token: JWT, HS256, header `kid: "1"`, signed with the server's JWT secret. Claims: `auth0-userid` (user id), `device-desc`, `device-id`, `aud: "api"`. No expiry. **[code]** `handlers.go:99-107`, `internal/app/claims.go`, `internal/common/common.go:18,47-51`
- Changing the server's JWT secret invalidates every device token; every tablet must pair again.

### 3.3 User token

`POST /token/json/2/user/new`, header `Authorization: Bearer <device token>`, no body.

- Response body: the user token as plain text. **[code]** `handlers.go:129-224`
- Claims: `auth0-profile` (`UserID`, `Name`, `NickName`, `Email` as `"<email> (via <STORAGE_URL>)"`, …), `device-desc`, `device-id`, `scopes` (space-separated), `version: 10`, `level: "connect"`, `tectonic: "eu"`, `exp` = now + 3 h, `nbf`, `iat`, `sub` = user id, `iss: "rM WebApp"`, `jti` = base64 of `rM-` + 3 random bytes + `/E`. **[code]** `handlers.go:182-210`
- A user token whose `version` is not 10 is rejected. **[code]** `handlers.go:74-76`

Scopes the server grants:

| Scope | When | Effect on the tablet |
|---|---|---|
| `intgr screenshare docedit` | always | integrations, screen share, document editing **[code]** |
| `hwcmail:-1 hwc` | `RMAPI_HWR_APPLICATIONKEY` and `RMAPI_HWR_HMAC` both set | Convert to text offered **[code]**, **[captured]** 3.27.1 |
| `mail:-1` | SMTP configured | Send by email offered **[code]** |
| `sync:tortoise` | user flag `Sync15` true (default for new users) | sync 1.5 **[code]** |
| `sync:default` | `Sync15` false | sync 1.0 **[code]** |
| user's `AdditionalScopes` | set per user | **[code]** |

`sync:fox` is also read as sync 1.5 ("display cloud limit messages"); the server never grants it. **[code]** `internal/app/middleware.go:18-20,36-46`

### 3.4 Authenticated requests

- Every device endpoint below expects `Authorization: Bearer <user token>`. The server takes the second space-separated word of the header. Missing or invalid token: `401 Unauthorized`. **[code]** `internal/common/common.go:21-33`, `middleware.go`
- The sync version of each request comes from the token's scopes, not from a server lookup, so a change to the user's `Sync15` flag applies at the next user-token renewal. **[code]** `middleware.go:36-46`

### 3.5 Unpairing

`POST /token/json/2/device/delete` and `/token/json/3/device/delete`, Bearer device token: `204`. The server only logs it; nothing is revoked. **[code]** `handlers.go:118-127`

## 4. Sync 1.5 (firmware 2.10 and later)

### 4.1 Model

- Every file of every document is a **blob** named by the hex SHA-256 of its content. **[code]** `internal/storage/models/hashtree.go:40-48`
- Each document has an **index blob** listing its files. The account has a **root index blob** listing its documents. The **root** is a single pointer to the current root index, with a **generation** number. **[code]** `hashtree.go`, `hashdoc.go`
- A client changes the library by uploading new blobs, then a new root index, then moving the root from the generation it read to the new hash. The server refuses a root move from a stale generation. **[code]** `internal/storage/fs/blobstore.go:688-722`
- Upstream description of the method: "collects only differences instead of uploading the whole document". **[docs]** `docs/usage/diff-sync.md`

### 4.2 Index files

Text, one entry per line, `:`-separated. **[code]** `hashtree.go:17-22,94-131,165-251`, `hashentry.go`, `hashdoc.go:121-231`

```
3
<hash>:<type>:<name>:<subfiles>:<size>
...
```

- Line 1: schema version, `3` or `4`.
- Schema `4` adds a summary line after the version: `0:.:<entry count>:<total size>`. The parser checks the entry count. The root index is written in schema 4; document indexes in schema 3. **[code]** `hashtree.go:133-210,212-251`, `hashdoc.go:121-139`
- Entry fields: hash (hex SHA-256), type (`80000000` = document, `0` = file), name (document id, or file name such as `<docid>.metadata`, `<docid>/<pageid>.rm`), subfile count (number of files for a document, `0` for a file), size in bytes. **[code]** `hashtree.go:20-22`, `hashentry.go`, `hashdoc.go:212-231`
- Document hash: entries sorted by name, then SHA-256 over the concatenated **binary** hashes of its files. Root hash: same rule over the documents. **[code]** `hashtree.go:24-38,290-303`, `hashdoc.go:53-61`

### 4.3 Endpoints

All need the user token (section 3.4). **[code]** `internal/app/routes.go:149-168`, `internal/app/handlers.go:649-926`

| Request | Body | Response |
|---|---|---|
| `GET /sync/v3/root` | — | `{"generation": n, "hash": "<root index hash>"}`; `404 {"message":"root not found"}` for a new account |
| `PUT /sync/v3/root` | `{"generation": <generation read>, "hash": "<new>", "broadcast": true}` | `{"generation": <new>, "hash": "<new>"}`; `412` if the generation is stale; with `broadcast`, other devices are notified (section 6) |
| `GET /sync/v4/root` | — | `{"generation": n, "hash": "...", "schemaVersion": 3}`; a new account gets `200` with only `schemaVersion`. Header `x-goog-hash: crc32c=<base64>` over the JSON body |
| `GET /sync/v3/files/:hash` | — | the blob, `application/octet-stream`, header `x-goog-hash: crc32c=<base64>`; `404` if missing |
| `PUT /sync/v3/files/:hash` | the blob | `200`. Headers `rm-filename` and `x-goog-hash` are read but not checked |
| `POST /sync/v3/check-files` | `{"filename": "...", "files": ["<hash>", ...], "reason": "..."}` | `{"missingFiles": [...]}` |
| `GET /sync/v3/missing` | — | `{"hashes": []}`, always empty (not implemented) |
| `POST /sync/v2/signed-urls/downloads`, `/api/v1/signed-urls/downloads` | `{"http_method": "GET", "relative_path": "<hash or root>"}` | `{"expires", "method": "GET", "relative_path", "url"}` |
| `POST /sync/v2/signed-urls/uploads`, `/api/v1/signed-urls/uploads` | `{"http_method": "PUT", "relative_path": "...", "initial_sync": bool}` | same, `method: "PUT"`, plus `maxuploadsize_bytes: 7000000000` |
| `POST /sync/v2/sync-complete` | `{"generation": n}` | `{"id": "<notification id>", "generation": 0}`; notifies other devices |
| `POST /api/v1/sync-complete` | — | same, older form |
| `POST /sync/reports/v1` | anything | accepted and logged |

Notes **[code]**:
- `x-goog-hash` CRC32C: Castagnoli checksum, 4 bytes big-endian, base64. `common.go:85-112`
- `PUT /sync/v3/root` answered `500` instead of `412` on a stale generation before upstream issue [#503](https://github.com/ddvk/rmfakecloud/issues/503) (closed 2026-10-19). At `962a73b` the handler returns `412` (`handlers.go:751-755`).
- `check-files` reports a hash as missing only if a signed URL cannot be made, which never depends on the blob existing (`handlers.go:859-878`, `blobstore.go:614-640`). In practice it always answers "nothing missing".

### 4.4 Signed URLs (older sync 1.5 path)

- URL: `<STORAGE_URL>/blobstorage?uid=..&blobid=..&exp=<unix seconds>&signature=..&scope=read|write`. Signature: hex HMAC-SHA256 with the JWT secret over `uid`, `blobid`, `exp`, `scope` concatenated. Valid 5 minutes. **[code]** `blobstore.go:614-640`, `internal/storage/fs/app.go:20-33,237-260`, `config.go:27`
- `GET /blobstorage`: the blob; header `x-goog-hash`; for `blobid=root` also `x-goog-generation: <n>`. `PUT /blobstorage`: optional `x-goog-if-generation-match: <n>`; `412` on mismatch; answers `x-goog-generation: <new>`. Wrong signature or scope: `403`. **[code]** `app.go:128-235`

### 4.5 Generation

- The server appends `<UTC RFC3339 time> <root hash>\n` to `.root.history` on every root move. The generation is the file size divided by 86 (20 + 1 + 64 + 1 bytes per line), so it equals the number of root moves. **[code]** `blobstore.go:688-780`
- A root move is accepted when the client's generation equals the current one, or when no root exists yet. **[code]** `blobstore.go:710-713`
- The server never merges. It stores the root the client sends. How the tablet merges after a `412`, or when its last known root is not an ancestor of the server's, happens inside xochitl. **[open]**

### 4.6 Changes made by the server (web interface, uploads)

- The server applies the change to its cached tree, writes the new root index blob, then moves the root from its cached generation. On `412` it re-reads the storage and retries, at most 3 times. **[code]** `internal/storage/fs/blobstore.go` `updateTree` (fork line 374)
- Afterwards it sends the sync notification with a random source device id, so every tablet syncs. **[code]** `internal/ui/backend15.go:66-67`

## 5. Sync 1.0 (firmware before 2.10)

**[code]** `internal/app/handlers.go:515-637,1145-1180`, `internal/messages/messages.go:84-123`, `internal/storage/fs/app.go:60-127`

| Request | Body | Response |
|---|---|---|
| `GET /document-storage/json/2/docs?withBlob=true&doc=<id>` | — | array of metadata objects (below); with `withBlob`, `BlobURLGet` and `BlobURLGetExpires` |
| `PUT /document-storage/json/2/upload/request` | `[{"ID", "Parent", "Type", "Version"}]` | `[{"ID", "Mesasge", "Success", "BlobURLPut", "BlobURLPutExpires", "Version"}]` (the `Mesasge` spelling is in the wire format) |
| `PUT /document-storage/json/2/upload/update-status` | array of metadata objects | `[{"ID", "Success", "Message", "Version"}]`; notifies `DocAdded` |
| `PUT /document-storage/json/2/delete` | `[{"ID"}]` | `[{"ID", "Success"}]`; notifies `DocDeleted` |
| `GET/PUT /storage/:token` | the document as one zip | `200` |

Metadata object: `ID`, `Version`, `Message`, `Success`, `BlobURLGet`, `BlobURLGetExpires`, `ModifiedClient`, `Type` (`DocumentType` or `CollectionType`), `VissibleName` (spelling as on the wire), `CurrentPage`, `Bookmarked`, `Parent`.

The `/storage/:token` token is a JWT with audience `storage` naming the user and the document. **[code]** `app.go:68-78`

## 6. Notifications

### 6.1 WebSocket

`GET /notifications/ws/json/1` with the user token, upgraded to a WebSocket; any origin accepted. **[code]** `handlers.go:1196-1216`

Server-to-client message **[code]** `internal/messages/messages.go:52-82`, `internal/app/hub/hub.go`:

```json
{"message": {
   "attributes": {"auth0UserID": "...", "event": "SyncComplete",
                  "sourceDeviceID": "...", "sourceDeviceDesc": ""},
   "messageid": "<nanosecond timestamp>"},
 "subscription": ""}
```

- Events: `SyncComplete` (sync 1.5), `DocAdded`, `DocDeleted` (sync 1.0, with `id`, `type`, `version`, `vissibleName`, `parent`), `PasscodeResetApproved`, `ScreenshareMessage`.
- Sent to every connected device of the user except the source device; a direct message goes to one device only. **[code]** `hub.go:155-176`

### 6.2 MQTT

- Broker on `MQTT_PORT` (default 8883), TLS 1.2 or later when a certificate is configured; also reachable as MQTT over WebSocket at `GET /mqtt`. Announced as `mqttbroker` in discovery. **[code]** `internal/mqtt/broker.go`, `internal/config/config.go:81,240-243`, `routes.go:86`
- Login: the user token as password (or as username when the password is empty). **[code]** `broker.go:316-347`
- Used for screen share signaling (section 10). A PINGREQ from the user's client keeps the active room alive. **[code]** `broker.go:87-113`
- The official broker host is `vernemq-prod.cloud.remarkable.engineering`. **[docs]** `docs/install/configuration.md`

## 7. Document files

### 7.1 `.metadata` (JSON)

`visibleName`, `type` (`DocumentType` | `CollectionType`), `parent` (folder id; empty for My Files; `trash` for the trash), `createdTime`, `lastModified`, `lastOpened` (Unix milliseconds as strings), `lastOpenedPage`, `version`, `pinned`, `synced`, `modified`, `deleted`, `metadatamodified`. **[code]** `internal/storage/models/metadatafile.go`. `trash` as parent: **[open]**, to confirm from code or capture.

### 7.2 `.content` (JSON)

Keys in a firmware 3.x notebook: `cPages`, `coverPageNumber`, `customZoomCenterX`, `customZoomCenterY`, `customZoomOrientation`, `customZoomPageHeight`, `customZoomPageWidth`, `customZoomScale`, `documentMetadata`, `extraMetadata`, `fileType`, `fontName`, `formatVersion`, `lineHeight`, `orientation`, `pageCount`, `pageTags`, `sizeInBytes`, `tags`, `textAlignment`, `textScale`, `zoomMode`. **[code]** sample `internal/storage/models/testdata/v6/notebook.content` (a public sample file, not from this tablet)

- **Page list, old format:** `pages` (page ids in order) and `redirectionPageMap` (for each page, the 0-based page of the PDF/EPUB behind it; `-1` = page added on the tablet).
- **Page list, firmware 3.x:** `cPages.pages[]`, each `{"id", "idx", "redir", "deleted", "modifed", ...}`. Values are last-writer-wins registers `{"timestamp": "<a>:<b>", "value": ...}`. `idx.value` is a string sort key (e.g. `"ba"`); `redir.value` is the 0-based PDF page; a non-zero `deleted.value` means the page is deleted. `cPages` also has `lastOpened`, `original`, `uuids`. The `modifed` spelling is in the format. **[code]** fork `internal/storage/models/docinfo.go`, `archive.go`; sample above
- **Tags:** `tags` (document) and `pageTags` (pages), each tag with `name` and `timestamp`. **[code]** `docinfo.go`; **[docs]** [rmapi-js DocumentContent](https://erikbrinkman.github.io/rmapi-js/interfaces/DocumentContent.html)
- **Device:** `customZoomPageWidth`/`Height`. reMarkable 1/2 pages are 1404 × 1872 at 226 DPI; Paper Pro 1620 × 2160 at 229 DPI. **[code]** fork branch `r1/v6-rendering`, `internal/rmformat/content.go`

### 7.3 `.rm` pages, version 6 (firmware 3.x)

- Header: `reMarkable .lines file, version=6` padded with spaces to 43 bytes. **[code]** fork `internal/rmscene/datastream.go:10`
- Then blocks. Block header: length (uint32), one unknown byte, min version (uint8), current version (uint8), type (uint8). **[code]** `internal/rmscene/block_reader.go:42-80`
- Block types: `0x00` migration info, `0x01` scene tree, `0x02` tree node, `0x03` glyph item (highlight on PDF/EPUB text), `0x04` group item, `0x05` line item (stroke), `0x06` text item, `0x07` root text (typed text), `0x08` tombstone, `0x09` author ids. **[code]** `internal/rmscene/scene_stream.go:12-21`
- Further block types: `0x0D` scene info (read and skipped **[code]** `internal/rmscene/scene_stream.go:99-100`); `0x0E` image info and `0x0F` image placement, written since firmware 3.28 by the Capture tool. **[docs]** [rmscene](https://github.com/ricklupton/rmscene), [rmscene #54](https://github.com/ricklupton/rmscene/pull/54)
- Glyph item (`0x03`, highlight on PDF/EPUB text): `start` (optional), `length`, `color`, `text`, `rects[]`, optional `color_rgba`. The stored text has no whitespace at line breaks. **[docs]** [remarkable-cli rm](https://pkg.go.dev/github.com/itsfabioroma/remarkable-cli/pkg/encoding/rm), [remarkable2zotero](https://github.com/jamessmithies/remarkable2zotero)
- Paper Pro colours: highlighter and shader colour as little-endian BGRA after tag `0x84 0x01` **[docs]** [go-rmscene](https://pkg.go.dev/github.com/alexgorbatchev/go-rmscene); selection highlights use palette ids 14, 15, 16 (blue, orange, grey) with a black `color_rgba` placeholder **[docs]** [tagged-sync #268](https://github.com/thomas-hochbichler/obsidian-remarkable-tagged-sync/pull/268)
- Coordinates on PDF pages: 227 units per inch of the page, x = 0 at the page centre, y = 0 at the top. **[docs]** [remarkling #23](https://github.com/derfred/remarkling/pull/23), [ccpvault00/rmfakecloud #2](https://github.com/ccpvault00/rmfakecloud/pull/2) (fit 0.3172 pt per unit). One project uses 226. Check on this tablet: **[open]** (#148)
- Writing: strokes appended after the existing page bytes, with the author UUID from `cPages.uuids`, are accepted; strokes with author 0 are deleted and redrawn by the tablet. **[docs]** [remarkable-mcp (wallforfry) #2](https://github.com/wallforfry/remarkable-mcp/pull/2). Details in `docs/research/web-annotation.md`
- Inside blocks, values are tagged (tag types `0x1`, `0x4`, `0x8`, `0xC` length-prefixed, `0xF` id). **[code]** `internal/rmscene/types.go:9-13`
- Parser source: rmc-go (MIT), itself a port of rmscene (MIT). Full field layout: **[docs]** [ricklupton/rmscene](https://github.com/ricklupton/rmscene). To be written out here. **[open]**
- Versions 3 and 5 (firmware 2.x) are read by `github.com/juruen/rmapi` `encoding/rm`, which rejects version 6. **[code]** from the 2026-11 rendering work

### 7.4 Other files

`.pagedata` (template name per page, one per line), `.thumbnails/`, `.highlights/`, original `.pdf` / `.epub`, `.rmdoc` archive used for export and import. **[open]**

## 8. Handwriting recognition (Convert to text)

- Tablet request: `POST /convert/v1/handwriting` (also `POST /api/v1/page`). The server forwards the body unchanged to `<RMAPI_HWR_HOST or https://cloud.myscript.com>/api/v4.0/iink/batch` with `Accept: application/vnd.myscript.jiix`, the application key and an HMAC-SHA512 signature (key = application key + HMAC key, over the body). `RMAPI_HWR_LANG_OVERRIDE` replaces `configuration.lang`. The reply goes back unchanged with type `application/vnd.myscript.jiix`. **[code]** `internal/hwr/client.go`, `handlers.go:1181-1194`
- Request body **[captured]** firmware 3.27.1, 2026-11-18:

```json
{"configuration": {"export": {"jiix": {"strokes": false, "text": {"chars": false, "words": true}}},
                   "lang": "en_GB",
                   "raw-content": {"recognition": {"shape": false, "text": true}}},
 "contentType": "Raw Content",
 "width": 14040, "height": 18720, "xDPI": 2280, "yDPI": 2280,
 "strokeGroups": [{"strokes": [{"x": [-6334, ...], "y": [6043, ...]}]}]}
```

  Canvas is 10 × the 1404 × 1872 screen; x can be negative. `lang` is the tablet's interface language, not the language written.
- Reply the tablet accepts **[captured]** (served by the local hwr-shim, 2026-11-18):

```json
{"type": "Raw Content", "id": "MainBlock", "version": "3",
 "elements": [{"type": "Text", "id": "raw-content/1", "label": "the text",
               "words": [{"label": "the", "candidates": ["the"]}, {"label": " "}]}]}
```

## 9. Other device services

| Request | Format | Mark |
|---|---|---|
| `POST /share/v1/email`, `POST /api/v2/document` | multipart form: `to`, `from`, `subject`, `html`, `attachment` (files) | **[code]** `handlers.go:410-513` |
| `POST /doc/v1/files`, `POST /doc/v2/files` | header `rm-meta`: base64 of `{"file_name": "..."}`; `Content-Type` `application/pdf` or `application/epub+zip`; body = the file. Used by Read on reMarkable and by Print to E-Paper | **[code]** `handlers.go:232-382` |
| `POST/GET /passcode/v1/resets/:uuid` | passcode reset requests | **[code]** `routes.go:106-107`; body **[open]** |
| `GET /integrations/v1/...`, `/integrations/v2/...` | storage, messaging, calendar integrations | **[code]** `routes.go:134-146`; bodies **[open]** |
| `POST /analytics/v2/events`, `/v1/reports`, `/v2/reports`, `/report/v1`, `/v2/events` | accepted and discarded | **[code]** `routes.go:78-83` |
| `GET/POST /settings/v1/beta` | stub | **[code]** `routes.go:68-76` |

## 10. Screen share

- Device REST, user token required **[code]** `routes.go:94-100`, `handlers.go:1218-1339`:

| Request | Body | Response |
|---|---|---|
| `POST /screenshare/v1/rooms` | — | `201 {"roomId", "createdAt", "iceServers"}` |
| `POST /screenshare/v1/rooms/join-active` | — | `{"roomId", "clients", "iceServers"}` or `404` |
| `GET /screenshare/v1/rooms/:roomId` | — | `{"roomId", "createdAt", "clients"}` or `404` |
| `DELETE /screenshare/v1/rooms/:roomId` | — | `204` |
| `POST /screenshare/v1/rooms/:roomId/keepalive` | — | `200` |
| `POST /screenshare/v1/rooms/:roomId/messages/broadcast` | `{"payload": {...}}` or the payload itself | `200`; relayed to the user's other devices as a `ScreenshareMessage` notification with `sourceDeviceID` added |
| `POST /screenshare/v1/rooms/:roomId/messages/direct` | `{"payload": {...}, "targetClientId": "..."}` | `200`; relayed to that device only |

- MQTT signaling: clients publish to `remarkable/screenshare/signaling/user/<userId>/...`; message `{"type", "room", "roomId", "userdata", "accessCodes", "clientId", "payload", "iceServers"}`; types `create-room`, `join-auth-room`, `join-active-room`, `broadcast`, `direct`. The server answers `room-created` on `user/<userId>/signaling` and `room-not-found` on `user/<userId>/client/<clientId>/signaling/<roomId>`, and publishes to `user/<userId>/client/<clientId>/signaling/screenshare`. **[code]** `internal/mqtt/broker.go:57-66,221-226,380-460,576-603`
- ICE servers come from `ICE_SERVERS`. **[code]** `config.go:82,107,140`
- Video: WebRTC data channel. Frame wire format seen by the web viewer: `[type (1), rectCount (2, big-endian), deflatedSize (4, big-endian), zlib data]`; after inflating, each rectangle is `[x (2), y (2), w (2), h (2), pixel data length (4), pixels]`. Message types: framebuffer 0, cursor 100, shutdown 101, rotation 102, ping 103, handshake 104. **[code]** fork `ui/src/pages/ScreenShare/index.jsx:8-21`. Pixel format **[open]**.
- Web interface routes (`/ui/api/screenshare/...`) are this server's own API, listed in `docs/architecture.md`.

## 11. Firmware notes

| Firmware | Change | Mark |
|---|---|---|
| 2.10 | sync 1.5 introduced | **[docs]** `docs/usage/diff-sync.md` |
| 3.x | `.rm` version 6; page list moves to `cPages` | **[code]** |
| 3.15 | `https` only, no port | **[code]** `config.go:202-205` |
| 3.24 | `eu.tectonic.remarkable.com` must be covered by the proxy certificate | **[docs]** #408 |
| 3.27.1 | sync tested by upstream; this tablet syncs, converts handwriting | **[docs]** [pkg.go.dev](https://pkg.go.dev/github.com/ddvk/rmfakecloud); **[captured]** |
| 3.27.3 | upstream report: "Unable to sync" on a Paper Pro Move, proxy logged unknown-CA handshakes; recovered with no known cause | **[docs]** [#482](https://github.com/ddvk/rmfakecloud/issues/482) |
| 3.28 | Capture tool writes image blocks `0x0E`/`0x0F`; new pen colours | **[docs]** [rmscene #54](https://github.com/ricklupton/rmscene/pull/54), [release notes](https://support.remarkable.com/articles/Knowledge/Release-notes-overview) |

## Gaps

Tracked in #105. To be filled as work touches each area. Each needs a capture from a real tablet unless stated.

- [ ] Order of requests in a full sync (cold start, incremental, after `412`), and how xochitl merges.
- [ ] Which of `/sync/v3/*`, `/sync/v4/root`, signed URLs each firmware uses.
- [ ] What the tablet sends in `check-files` and what it does with a non-empty answer.
- [ ] `.rm` v6 field layout per block, written out here.
- [ ] `.pagedata`, `.highlights`, `.thumbnails`, `.rmdoc` layout.
- [ ] Coordinate scale on PDF pages (227 or 226) and notebook page scale on the Paper Pro (#148).
- [ ] What xochitl does with a page written by the server that it also changed since the last sync (#15, #148).
- [ ] `parent: "trash"` and deletion as seen on the wire.
- [ ] Passcode reset, integrations and calendar request and response bodies.
- [ ] Screen share: full message sequence between tablet, server and viewer; pixel format.
- [ ] Notification socket: keepalive and reconnect behaviour.
- [ ] Desktop and mobile apps: differences from the tablet.
