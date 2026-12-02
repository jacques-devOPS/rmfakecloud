# Protocol and format reference

What crosses the wire between the reMarkable tablet (and other clients) and the cloud, and what the stored files look like. The aim is a reference complete enough to build a compatible server or client in any language.

`docs/architecture.md` says where things live in this codebase. This file says what the protocol is.

## How to read and maintain this file

Every statement carries its source:

| Mark | Meaning |
|---|---|
| **[code]** | Read from rmfakecloud source. Upstream `ddvk/rmfakecloud` at `962a73b` (2026-10-28); `internal/app` is identical on this repository's `rebuild` branch. Paths are relative to the repository root. Line numbers go stale; statements added from pass 1 on name the file and function instead, read on `rebuild` on 2026-12-02. |
| **[captured]** | Seen in real traffic from a tablet. Firmware and date given. |
| **[docs]** | From published documentation or upstream issues. Link given. |
| **[open]** | Not known yet. Listed under "Gaps" at the end. |

Reading the server only shows what this server accepts. It does not prove what the tablet needs. A **[code]** statement becomes **[captured]** once checked against a tablet.

**Rule:** any pull request that touches a protocol, an endpoint or a file format updates the matching section here, with its mark. The issue and pull request templates ask for it.

### Clean-room use and documentation passes

The goal is a reference precise enough to write a compatible server or client **without reading this code** (a clean-room implementation): the people who read the code write this file, and the implementers read only this file. So every statement describes behaviour on the wire or in the stored files, never "do what function X does". Behaviour of this server that a compatible server does not have to copy is labelled **(this server)**.

The reference is built in five passes:

| Pass | Scope | State |
|---|---|---|
| 1 | Sync server core: pairing and tokens, sync 1.5, notifications, error answers, a checklist for a minimal compatible server (section 12). Module map in `docs/architecture.md` | Done (#129) |
| 2 | Document files: `.rm` version 6 block and field layout, `.content`, `.metadata`, `.pagedata`, `.highlights`, thumbnails, `.rmdoc` (section 7) | Done (#132) |
| 3 | The web interface API `/ui/api` and web sign-in: [`docs/web-api.md`](web-api.md) (#114) | This pass |
| 4 | Side services: sync 1.0, email, handwriting, Read on reMarkable, integrations, passcode reset, screen share and MQTT | Next |
| 5 | Clean-room audit: someone who has not read the code checks each section can be implemented from the text alone; remaining **[open]** items listed for capture; a conformance test list | |

**[code]** statements still need a capture from a tablet to become **[captured]**; the passes do not replace that.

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
- When the device token is used, the server checks only the signature (HS256) and that `auth0-userid` is not empty. It does not check `aud` or a version; `exp`, `nbf` and `iat` are checked only if present, and this server never puts them in a device token. **[code]** `internal/app/handlers.go` (`getDeviceClaims`)
- The user id in the token may carry the prefix `auth0|`; the server removes it before looking the user up. **[code]** `handlers.go` (`newUserToken`), `internal/app/middleware.go` (`authMiddleware`)

### 3.3 User token

`POST /token/json/2/user/new`, header `Authorization: Bearer <device token>`, no body.

- Response body: the user token as plain text. **[code]** `handlers.go:129-224`
- Claims: `auth0-profile` (`UserID`, `Name`, `NickName`, `Email` as `"<email> (via <STORAGE_URL>)"`, …), `device-desc`, `device-id`, `scopes` (space-separated), `version: 10`, `level: "connect"`, `tectonic: "eu"`, `exp` = now + 3 h, `nbf`, `iat`, `sub` = user id, `iss: "rM WebApp"`, `jti` = base64 of `rM-` + 3 random bytes + `/E`. **[code]** `handlers.go:182-210`
- A user token whose `version` is not 10 is rejected. **[code]** `handlers.go:74-76`
- The server checks the signature (HS256 only), `exp`, `nbf` and `iat` (each only if present, no clock leeway), a non-empty `auth0-profile.UserID`, and `version == 10`. A device token sent where a user token is expected fails because it has no `auth0-profile`. **[code]** `handlers.go` (`getUserClaims`), `internal/common/common.go` (`ClaimsFromToken`)
- The device token is refused with `401` (no body) when it is invalid or when its user no longer exists. **[code]** `handlers.go` (`newUserToken`)
- Claim names exactly as sent: `auth0-profile` holds `UserID`, `IsSocial` (false), `Connection` (`Username-Password-Authentication`), `Name` (the user's email), `NickName`, `GivenName`, `FamilyName`, `Email`, `EmailVerified` (true), `CreatedAt`, `UpdatedAt` (RFC 3339 times). **[code]** `internal/app/claims.go`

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

- Every device endpoint below expects `Authorization: Bearer <user token>`. The server takes the second space-separated word of the header; the first word is not checked. Missing or invalid token: `401` with the plain-text body `Unauthorized`. **[code]** `internal/common/common.go` (`GetToken`), `middleware.go` (`authMiddleware`)
- The sync version of each request comes from the token's scopes, not from a server lookup, so a change to the user's `Sync15` flag applies at the next user-token renewal. **[code]** `middleware.go:36-46`

### 3.4.1 Error answers

What this server sends when a request fails. A client should rely on the status code only. **[code]** `internal/app/app.go` (`badReq`, `internalError`), `handlers.go`

| Status | Body | When |
|---|---|---|
| `400` | `{"error": "<reason>"}` | request body is not the expected JSON; `relative_path` missing. **(this server)** also answers `400` with the same body for some internal errors |
| `400` | none | unknown or expired pairing code; `PUT /sync/v3/root` body not JSON |
| `401` | `Unauthorized` (text) or none | missing, invalid or expired token |
| `403` | none | signed URL with a wrong signature, expired, or the wrong scope |
| `404` | none, or `{"message": "root not found"}` | blob not found; no root yet (`GET /sync/v3/root` only) |
| `412` | none | root move from a stale generation |
| `500` | none | storage error |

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
- Schema `4` adds a summary line after the version: `0:.:<entry count>:<total size>`, where total size is the sum of the size fields of the entries. The parser checks the entry count, not the total. **[code]** `hashtree.go` (`parseIndex`, `RootIndex`)
- Which schema the server writes: document indexes always `3`; the root index in the schema set by `HASH_SCHEMA_VERSION` (`3` or `4`, default `3`). The server reads both for either. **(this server)** the recovery tool `cmd/relinkfile15` writes schema 4 whatever the setting. **[code]** `hashdoc.go` (`IndexReader`), `hashtree.go` (`RootIndex`), `internal/config/config.go`. (Corrected in pass 1: an earlier version of this file said the root was always written in schema 4.)
- Which schema the tablet requires for the root: **[open]**. `GET /sync/v4/root` always announces `schemaVersion: 3` (section 4.3).
- Empty lines are skipped. Fields are split on `:` and empty fields are dropped, so a line has to have exactly 5 non-empty fields; names cannot contain `:`. **[code]** `fieldreader.go` (`NewFieldReader`), `hashtree.go` (`parseEntry`)
- Entry fields: hash (hex SHA-256), type (`80000000` = document, `0` = file), name (document id, or file name such as `<docid>.metadata`, `<docid>/<pageid>.rm`), subfile count (number of files for a document, `0` for a file), size in bytes. **[code]** `hashtree.go:20-22`, `hashentry.go`, `hashdoc.go:212-231`
- Document hash: entries sorted by name, then SHA-256 over the concatenated **binary** hashes of its files. Root hash: same rule over the documents. **[code]** `hashtree.go:24-38,290-303`, `hashdoc.go:53-61`
- The order of lines in an index file does not change the hash (the entries are sorted before hashing). **(this server)** writes root entries in no particular order. **[code]** `hashtree.go` (`HashEntries`, `Remove`)
- A document's size field: when the server builds a document it writes the sum of its files' sizes; when it reads one from the tablet it keeps the size from the tablet's root index line, replaced by `sizeInBytes` from the `.content` file when that file is new or changed and has the field. What the tablet expects there: **[open]**. **[code]** `hashdoc.go` (`AddFile`, `readContent`)
- A document index also lists the blob of every file by name: `<docid>.metadata`, `<docid>.content`, `<docid>.pagedata`, `<docid>.pdf` / `.epub`, `<docid>/<pageid>.rm`, and others (section 7). The `.metadata` and `.content` files are how a server learns a document's name, folder, type and trash state without opening its pages.

Example **(illustrative)**: a root index in schema 3 with one notebook, and that notebook's index.

```
3
<H_doc>:80000000:<docid>:3:<S1+S2+S3>

3
<H1>:0:<docid>.content:0:<S1>
<H2>:0:<docid>.metadata:0:<S2>
<H3>:0:<docid>/<pageid>.rm:0:<S3>
```

`H_doc` = SHA-256(bytes(H1) ‖ bytes(H2) ‖ bytes(H3)), names sorted; root hash = SHA-256(bytes(H_doc)).

### 4.3 Endpoints

All need the user token (section 3.4). **[code]** `internal/app/routes.go:149-168`, `internal/app/handlers.go:649-926`

| Request | Body | Response |
|---|---|---|
| `GET /sync/v3/root` | — | `{"generation": n, "hash": "<root index hash>"}`; `404 {"message":"root not found"}` for a new account |
| `PUT /sync/v3/root` | `{"generation": <generation read>, "hash": "<new>", "broadcast": true}` | `{"generation": <new>, "hash": "<new>"}`; `412` if the generation is stale; with `broadcast`, other devices are notified (section 6) |
| `GET /sync/v4/root` | — | `{"generation": n, "hash": "...", "schemaVersion": 3}`; a new account gets `200` with only `schemaVersion`. Header `x-goog-hash: crc32c=<base64>` over the JSON body |
| `GET /sync/v3/files/:hash` | — | the blob, `application/octet-stream`, header `x-goog-hash: crc32c=<base64>`; `404` if missing |
| `PUT /sync/v3/files/:hash` | the blob | `200`, no body. Headers `rm-filename` and `x-goog-hash` are read but not checked; the content is not checked against the hash in the address |
| `POST /sync/v3/check-files` | `{"filename": "...", "files": ["<hash>", ...], "reason": "..."}` | `{"missingFiles": [...]}` |
| `GET /sync/v3/missing` | — | `{"hashes": null}`, always (not implemented) |
| `POST /sync/v2/signed-urls/downloads`, `/api/v1/signed-urls/downloads` | `{"http_method": "GET", "relative_path": "<hash or root>"}` | `{"expires", "method": "GET", "relative_path", "url"}` |
| `POST /sync/v2/signed-urls/uploads`, `/api/v1/signed-urls/uploads` | `{"http_method": "PUT", "relative_path": "...", "initial_sync": bool}` | same, `method: "PUT"`, plus `maxuploadsize_bytes: 7000000000` |
| `POST /sync/v2/sync-complete` | `{"generation": n}` | `{"id": "<notification id>", "generation": 0}`; notifies other devices |
| `POST /api/v1/sync-complete` | — | same, older form |
| `POST /sync/reports/v1` | anything | accepted and logged |

Notes **[code]**:
- `x-goog-hash` CRC32C: Castagnoli checksum, 4 bytes big-endian, base64. `common.go:85-112`
- `PUT /sync/v3/root` answered `500` instead of `412` on a stale generation before upstream issue [#503](https://github.com/ddvk/rmfakecloud/issues/503) (closed 2026-10-19). At `962a73b` the handler returns `412` (`handlers.go:751-755`).
- `check-files` reports a hash as missing only if a signed URL cannot be made, which never depends on the blob existing (`handlers.go:859-878`, `blobstore.go:614-640`). In practice it always answers "nothing missing", as `{"missingFiles": null}`.
- Blob names: `.`, `/` and `\` are removed from the name in the address before use, so a blob can only be a flat name in the user's store. **[code]** `internal/common/common.go` (`ParamS`, `Sanitize`)
- The name `root` is special in every blob path: reading it gives the current root hash as text, exactly as the client sent it; writing it is a root move (section 4.5). Through `PUT /sync/v3/files/root` the move is attempted from generation `0`, so it succeeds only when there is no root file or no root history yet and otherwise fails with `500` **(this server)**. **[code]** `internal/storage/fs/blobstore.go` (`LoadBlob`, `StoreBlob`)
- `PUT /sync/v3/root` with `broadcast: true` notifies the user's other devices (section 6) after the move; `generation` in the answer is the new generation. **[code]** `handlers.go` (`syncUpdateRootV3`)
- `sync-complete` (both forms) only notifies the other devices; the generation in the request is logged and ignored. **[code]** `handlers.go` (`syncComplete`, `syncCompleteV2`)
- No endpoint lists the blobs or deletes one. Blobs no longer referenced stay on disk. **[code]** `internal/app/routes.go`

### 4.4 Signed URLs (older sync 1.5 path)

- URL: `<STORAGE_URL>/blobstorage?uid=..&blobid=..&exp=<unix seconds>&signature=..&scope=read|write`. Signature: hex HMAC-SHA256 with the JWT secret over `uid`, `blobid`, `exp`, `scope` concatenated. Valid 5 minutes. **[code]** `blobstore.go:614-640`, `internal/storage/fs/app.go:20-33,237-260`, `config.go:27`
- `GET /blobstorage`: the blob; header `x-goog-hash`; for `blobid=root` also `x-goog-generation: <n>`. `PUT /blobstorage`: optional `x-goog-if-generation-match: <n>`; `412` on mismatch; answers `x-goog-generation: <new>`. Wrong signature or scope: `403`. **[code]** `app.go:128-235`

### 4.5 Generation

- The server only compares generations for equality. **[code]** Whether the tablet needs the generation to grow by exactly one per root move: **[open]**.
- **(this server)** appends `<UTC RFC3339 time> <root hash>\n` to `.root.history` on every root move. The generation is the file size divided by 86 (20 + 1 + 64 + 1 bytes per line), so it equals the number of root moves as long as every root hash is 64 characters. Root reads and moves hold a file lock on `.root.history`. **[code]** `blobstore.go` (`StoreBlob`, `generationFromFileSize`)
- A root move is accepted when the client's generation equals the current one, or when there is no root file or no root history yet (any generation is then accepted). **[code]** `blobstore.go` (`StoreBlob`)
- The server never merges. It stores the root the client sends. How the tablet merges after a `412` happens inside xochitl. **[open]**
- When the server's root is not one the tablet last synced (e.g. the same tablet switched between two servers holding different copies of the library), the tablet adopts the server's library and drops its own changes since. Seen twice. **[captured]** firmware 3.27.1, 2026-12-01

### 4.6 Changes made by the server (web interface, uploads)

- The server applies the change to its cached tree, writes the new root index blob, then moves the root from its cached generation. On `412` it re-reads the storage and retries, at most 3 times. **[code]** `internal/storage/fs/blobstore.go` `updateTree`
- When the server re-reads the library from the blobs, it leaves out every document whose `.metadata` has `"deleted": true`. The next root the server writes therefore drops those documents from the account. **(this server)** **[code]** `internal/storage/models/hashtree.go` (`Mirror`)
- Web library actions (rename, move, trash, restore, delete, empty trash) run every check inside that update, so a retry checks again against the tablet's latest library. **[code]** `internal/storage/fs/library.go`
- After a successful web change the server sends the sync notification with a random source device id, so every tablet syncs. **[code]** `internal/ui/library_handlers.go` (`libraryResponse`), `internal/ui/backend15.go` (`Sync`). Upstream sent it only after uploads.
- Seen on the tablet: an item moved, trashed or deleted on the web changes on the tablet after the notification; an item trashed on the tablet appears in the web Trash. **[captured]** firmware 3.27.1, 2026-12-01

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
- `sourceDeviceID` is the device id of whoever caused the event, and the server leaves that device out:
  - tablet requests: the `device-id` claim of the user token;
  - sync 1.5 changes made on the web: a new random UUID each time, so every device gets them;
  - sync 1.0 changes made on the web: the fixed id `web`;
  - `GET /ui/api/sync` and web screen share: the browser's own id;
  - `PasscodeResetApproved`: empty, sent to every device.
  **[code]** `internal/ui/backend15.go` (`Sync`), `internal/ui/backend10.go` (`webDevice`), `internal/ui/routes.go`, `hub.go` (`NotifyPasscodeReset`) **[code]** `hub.go` (`send`), `internal/ui/backend15.go` (`Sync`)
- Message id fields: `SyncComplete` and `PasscodeResetApproved` carry only `messageid` (Unix nanoseconds as a decimal string), no publish time. `DocAdded`, `DocDeleted` and `ScreenshareMessage` carry `messageId`, `message_id` and `messageid` with the same UUID, and `publishTime` and `publish_time` (RFC 3339, nanoseconds); `subscription` is `"dummy-subscription"` for `DocAdded`/`DocDeleted`. `ScreenshareMessage` and `PasscodeResetApproved` carry `data`: base64 of the JSON payload, or of the event name for a passcode reset. `auth0UserID`, `event`, `sourceDeviceID` and `sourceDeviceDesc` are always present (`sourceDeviceDesc` is `"some-client"` for `DocAdded`/`DocDeleted`, `""` otherwise). **[code]** `hub.go` (`NotifySync`, `Notify`, `NotifyScreenshareTo`, `NotifyPasscodeReset`), `internal/messages/messages.go`
- `POST /sync/v2/sync-complete` and `POST /api/v1/sync-complete` answer `{"id": "<messageid of the SyncComplete sent>", "generation": 0}`; `generation` is always `0`. A v2 body that is not JSON gets `400 {"error": ...}`. **[code]** `handlers.go` (`syncComplete`, `syncCompleteV2`)

Connection behaviour **[code]** `hub.go` (`ConnectWs`, `readMessages`, `writeMessages`):
- The server sends no pings of its own and sets no read timeout; it answers WebSocket pings with pongs (library default). Messages from the client are read and ignored.
- Each message is written with a 10-second write timeout; a failed write closes the connection.
- Up to 64 messages wait per connection; beyond that, new ones are dropped for that connection.
- Notifications are not stored. A device that is not connected when a change happens misses the message and has to ask for the root (`GET /sync/v3/root`) when it reconnects. How often the tablet reconnects or polls: **[open]**.

### 6.2 MQTT

- Broker on `MQTT_PORT` (default 8883), TLS 1.2 or later when a certificate is configured; also reachable as MQTT over WebSocket at `GET /mqtt`. Announced as `mqttbroker` in discovery. **[code]** `internal/mqtt/broker.go`, `internal/config/config.go:81,240-243`, `routes.go:86`
- Login: the user token as password (or as username when the password is empty). **[code]** `broker.go:316-347`
- Used for screen share signaling (section 10). A PINGREQ from the user's client keeps the active room alive. **[code]** `broker.go:87-113`
- The official broker host is `vernemq-prod.cloud.remarkable.engineering`. **[docs]** `docs/install/configuration.md`

## 7. Document files

Written in pass 2 (2026-12-02), read on `rebuild`. Paths below are relative to the repository root. A document is the set of files its index lists (section 4.2), named after the document id (`<docid>`, a UUID).

| File | Present in | Section |
|---|---|---|
| `<docid>.metadata` | every document and folder | 7.1 |
| `<docid>.content` | every document. Folders made by this server: none under sync 1.5; `{"tags": []}` under sync 1.0 | 7.2 |
| `<docid>.pdf` / `<docid>.epub` | documents made from a PDF or EPUB | the original file, unchanged |
| `<docid>/<pageid>.rm` | each page with something written on it | 7.3 |
| `<docid>.pagedata`, `<docid>.highlights/`, `<docid>.thumbnails/`, others | written by the tablet | 7.4 |

### 7.1 `.metadata` (JSON)

`visibleName`, `type` (`DocumentType` | `CollectionType`), `parent` (folder id; empty for My Files; `trash` for the trash), `createdTime`, `lastModified`, `lastOpened` (Unix milliseconds as strings), `lastOpenedPage`, `version`, `pinned`, `synced`, `modified`, `deleted`, `metadatamodified`. **[code]** `internal/storage/models/metadatafile.go`. An item in the trash has `parent: "trash"`; a trashed folder keeps its contents inside it. **[captured]** firmware 3.27.1, 2026-12-01. Restoring on the web moves the item to My Files; what the tablet's own restore does: **[open]**.

- Times after year 9999 are written as `"0"` by this server. **[code]** `FromTime`
- `"deleted": true` marks a document removed for good; a server that re-reads the library drops it (section 4.6).
- Unknown keys: this server reads only the keys above and writes only those keys, so a `.metadata` it rewrites (rename, move) loses any other key the tablet wrote. Whether the tablet writes other keys: **[open]**. **[code]** `MetadataFile`
- What this server writes for a new item **[code]** `internal/storage/fs/blobstore.go` (`CreateBlobFolder`, `CreateBlobDocument`): `visibleName` (the file name without extension), `type`, `parent`, `version: 1`, `createdTime` and `lastModified` (now), `synced: true`, `metadatamodified: true`; the other keys at their zero values (`lastOpened: ""`). Folders made this way appear on the tablet and take moves. **[captured]** firmware 3.27.1, 2026-12-01 (L1, #85)

### 7.2 `.content` (JSON)

Keys in a firmware 3.x notebook: `cPages`, `coverPageNumber`, `customZoomCenterX`, `customZoomCenterY`, `customZoomOrientation`, `customZoomPageHeight`, `customZoomPageWidth`, `customZoomScale`, `documentMetadata`, `extraMetadata`, `fileType`, `fontName`, `formatVersion`, `lineHeight`, `orientation`, `pageCount`, `pageTags`, `sizeInBytes`, `tags`, `textAlignment`, `textScale`, `zoomMode`. **[code]** sample `internal/rmformat/testdata/multi2.content` (a public sample file, not from this tablet)

- **`fileType`:** `notebook` (sample above), `pdf`, `epub` (written by this server for uploads). **[code]** `internal/storage/fs/documentcreator.go` (`createContent`)
- **Page list, old format:** `pages` (page ids in order) and `redirectionPageMap` (for each page, the 0-based page of the PDF/EPUB behind it; `-1` = page added on the tablet). The map is used only when it has as many entries as `pages`; otherwise page *i* is PDF page *i*.
- **Page list, firmware 3.x:** `cPages.pages[]`, each `{"id", "idx", "redir", "deleted", "modifed", ...}`. Values are last-writer-wins registers `{"timestamp": "<a>:<b>", "value": ...}`. `idx.value` is a string sort key (e.g. `"ba"`); `redir.value` is the 0-based PDF page (absent: a page with no PDF behind it); a non-zero `deleted.value` means the page is deleted. `cPages` also has `lastOpened`, `original`, `uuids`. The `modifed` spelling is in the format. **[code]** `internal/rmformat/content.go` (`ParseContent`); sample above
- **Page order:** this server takes `pages` when it is non-empty, else `cPages.pages` in array order; it does not sort by `idx`. Whether the tablet writes the array already in `idx` order: **[open]**.
- **Tags:** `tags` (document) and `pageTags` (pages), each tag with `name` and `timestamp`. Not read by this server yet (#97). **[docs]** [rmapi-js DocumentContent](https://erikbrinkman.github.io/rmapi-js/interfaces/DocumentContent.html)
- **Device:** `customZoomPageWidth`/`Height`. reMarkable 1/2 pages are 1404 × 1872 at 226 DPI; Paper Pro 1620 × 2160 at 229 DPI. A width of 1620 is read as a Paper Pro whatever the height; any other positive width and height are taken as given (at 226 DPI); missing: reMarkable 1/2. **[code]** `internal/rmformat/content.go`
- **What this server writes for an upload** (the tablet fills in the rest when it opens the document) **[code]** `createContent`. This template is written as text; the Go type `models.ContentFile` (which has `sizeInBytes`) is used only for reading:

```json
{"dummyDocument": false,
 "extraMetadata": {"LastPen": "Finelinerv2", "LastTool": "Finelinerv2", "ThicknessScale": "", "LastFinelinerv2Size": "1"},
 "fileType": "pdf", "fontName": "", "lastOpenedPage": 0, "lineHeight": -1, "margins": 180,
 "orientation": "portrait", "pageCount": 0, "pages": [], "textScale": 1,
 "transform": {"m11": 1, "m12": 0, "m13": 0, "m21": 0, "m22": 1, "m23": 0, "m31": 0, "m32": 0, "m33": 1}}
```

### 7.3 `.rm` pages

#### 7.3.1 Header and versions

- The first 43 bytes: `reMarkable .lines file, version=<n>` padded with spaces to 43 bytes. `n` is `3`, `5` (firmware 1.x and 2.x) or `6` (firmware 3.x). **[code]** `internal/rmformat/format.go` (`Detect`), `internal/rmscene/datastream.go` (`HeaderV6`)
- All numbers are little-endian. **[code]** `datastream.go`

#### 7.3.2 Versions 3 and 5

**[code]** `internal/rmformat/v3v5.go` (`checkCounts`); field meanings **[docs]** [juruen/rmapi `encoding/rm`](https://github.com/juruen/rmapi/tree/master/encoding/rm)

```
header (43 bytes)
uint32 layer count
per layer:  uint32 line count
  per line: uint32 brush, uint32 colour, uint32 padding, float32 brush size,
            (version 5 only: float32 unknown), uint32 point count
    per point (24 bytes): float32 x, y, speed, direction, width, pressure
```

Coordinates: screen units of a 1404 × 1872 screen, origin top-left. **[code]** `v3v5.go`

#### 7.3.3 Version 6: primitives

**[code]** `internal/rmscene/datastream.go`, `block_reader.go`

| Primitive | Encoding |
|---|---|
| varuint | 7 bits per byte, least significant group first, high bit set on every byte but the last (LEB128) |
| CRDT id | `uint8` author, then varuint counter. Written `(author, counter)` below |
| tag | varuint: `index << 4 | type`. Types: `0x1` 1 byte, `0x4` 4 bytes, `0x8` 8 bytes, `0xC` subblock, `0xF` CRDT id |
| tagged value | the tag, then the value: `0x1` uint8 or bool; `0x4` uint32 or float32; `0x8` float64; `0xF` CRDT id |
| subblock | tag of type `0xC`, then uint32 length in bytes, then that many bytes |
| string | inside a subblock: varuint byte length, uint8 "is ASCII" flag, then UTF-8 bytes |
| LWW value | a subblock holding tag 1 (`0xF`, timestamp) and tag 2 (the value; a string value is itself a subblock: tag 2 `0xC` { string }). Last writer wins: the later timestamp **[docs]**. **(this server)** compares no timestamps: the last block or entry in the file wins |

Fields inside a block come in a fixed order; an optional field is recognised by its tag. **(this server)** reads fields in that order and ignores subblock lengths, except for the points subblock; a robust reader can use the lengths to skip unknown trailing fields. **[code]**

#### 7.3.4 Version 6: blocks

After the header, the file is a list of blocks until the end of the file. Block header (8 bytes): uint32 length of the block body (not counting the header), uint8 unknown (`0` in known files), uint8 minimum version, uint8 current version, uint8 block type. A reader skips any body bytes it did not use, and skips unknown block types whole. **[code]** `block_reader.go` (`ReadBlock`, `EndBlock`), `scene_stream.go` (`processBlock`)

| Type | Block | Read by this server |
|---|---|---|
| `0x00` | migration info | skipped |
| `0x01` | scene tree | yes |
| `0x02` | tree node | yes |
| `0x03` | glyph item (highlight on PDF/EPUB text) | yes |
| `0x04` | group item | parsed, but dropped in practice (below) |
| `0x05` | line item (stroke) | yes |
| `0x06` | text item | skipped |
| `0x07` | root text (typed text) | yes |
| `0x08` | tombstone | skipped |
| `0x09` | author ids | skipped |
| `0x0A` | page info | skipped |
| `0x0D` | scene info | skipped |

Layout of the skipped blocks: **[open]**; see [ricklupton/rmscene](https://github.com/ricklupton/rmscene) **[docs]**.

**Scene model.** The page is a tree of groups (layers and groups). The root group is `(0, 1)`. Each group holds a CRDT sequence of items: child groups, lines, glyph ranges. Typed text is a separate CRDT sequence of characters (root text). **[code]** `scene_stream.go` (`NewSceneTree`)

**`0x01` scene tree** (declares a group and its parent). **(this server)** also adds the group to its parent's sequence with no left/right links, so sibling layers are ordered by the tie-break rule of section 7.3.5 only. This is the only way groups reach their parent in this server (see the group item note). **[code]** `readSceneTreeBlock`
```
tag 1 (0xF) tree id          the group being declared
tag 2 (0xF) node id
tag 3 (0x1) is-update flag
subblock 4 { tag 1 (0xF) parent id }
```

**`0x02` tree node** (a group's properties):
```
tag 1 (0xF) node id
LWW 2  string  label
LWW 3  bool    visible           invisible groups and their contents are not drawn
optional, all four together, when subblock 7 follows:
LWW 7  CRDT id anchor id         a character of the root text, or a special id (below)
LWW 8  uint8   anchor type       1 = anchored to a character
LWW 9  float32 anchor threshold
LWW 10 float32 anchor origin x
```
**(this server)** applies a tree node's anchor only when an earlier block has already referenced the group id (any block naming it, or the root `(0, 1)`); otherwise it records label and visibility and drops the anchor. The anchor threshold (tag 9) is never used. **[code]** `readTreeNodeBlock`

**Items in a group** (`0x03`, `0x04`, `0x05`) share a header:
```
tag 1 (0xF) parent group id
tag 2 (0xF) item id
tag 3 (0xF) left id              item to the left in the sequence; (0, 0) = start
tag 4 (0xF) right id             item to the right; (0, 0) = end
tag 5 (0x4) deleted length       non-zero: the item is deleted
optional subblock 6 { uint8 item type; value fields }
```
An item without subblock 6 carries no value (usually a deleted item). **(this server)** drops such items, so links to them are treated as start or end. Item type byte: `0x02` group, `0x03` line per rmscene **[docs]**; for glyphs **[open]**; this server reads and ignores it for all three. **[code]** `readSceneGroupItemBlock`, `readSceneLineItemBlock`, `readSceneGlyphItemBlock`

**(this server)** never attaches a group item: it looks for subblock 6 by peeking 10 bytes, and a group item's subblock 6 is 9 bytes at the end of the block, so the peek fails. Seen in every group item of the 24 version 6 test files. Groups still appear through the scene tree block (#131). **[code]** `block_reader.go` (`HasSubblock`)

- **Group item** value: `tag 2 (0xF)` the child group's id.
- **Line item** value:
```
tag 1 (0x4) tool (pen id, table below)
tag 2 (0x4) colour (colour id, table below)
tag 3 (0x8) thickness scale (float64)
tag 4 (0x4) starting length (float32)
subblock 5  points: (subblock length / point size) points; leftover bytes ignored
tag 6 (0xF) timestamp
optional tag 7 (0xF) move id
optional colour override: tag 8 (0x4) per rmscene **[docs]**, value 4 bytes B, G, R, A (uint32 little-endian A<<24 | R<<16 | G<<8 | B)
```
  Point, block current version other than `1` (14 bytes): float32 x, float32 y, uint16 speed, uint16 width, uint8 direction, uint8 pressure. Block current version `1` (24 bytes): float32 x, y, speed, direction, width, pressure; this server converts them to the version 2 scale as speed × 4, direction × 255 / 2π, width × 4, pressure × 255, truncated to integers. **[code]** `readPoint`
  **(this server)** never reads the move id: it checks for tag 7 as a subblock (`0xC`) rather than a CRDT id (`0xF`). It reads the colour override as "if at least 6 bytes remain in the block, skip 2 bytes (assumed to be the tag, not checked) and read B, G, R, A", so when a move id is present the colour is read from the move id's bytes. **[code]** `readLine`, `parseColorOverride`
- **Glyph item** value (highlight of PDF/EPUB text):
```
optional tag 2 (0x4) start (character offset)     optional since firmware 3.6
optional tag 3 (0x4) length                       absent: the number of characters of the text
tag 4 (0x4) colour id
subblock 5  string: the highlighted text
subblock 6  varuint count, then count × (float64 x, y, w, h) rectangles
optional tag 10 (0x4) colour override, packed A<<24 | R<<16 | G<<8 | B
```
  **[code]** `readSceneGlyphItemBlock`

**`0x07` root text** (typed text; **(this server)** keeps the last such block):
```
tag 1 (0xF) block id
subblock 2 {
  subblock 1 { subblock 1 { varuint n; n × text item } }
  subblock 2 { subblock 1 { varuint n; n × paragraph format } }
  subblock 3 { float64 x; float64 y }             position of the text box
  tag 4 (0x4) float32 width                         width of the text box
}
text item:
  subblock 0 {
    tag 2 (0xF) item id; tag 3 (0xF) left id; tag 4 (0xF) right id; tag 5 (0x4) deleted length
    optional subblock 6 { string; optional tag 2 (0x4) format code }
  }
paragraph format:
  CRDT id (no tag) of the character the style applies to
  tag 1 (0xF) timestamp
  subblock 2 { uint8 (17 in known files); uint8 paragraph style }
```
**[code]** `readRootTextBlock`, `readTextItem`, `readTextFormat`

- A text item's string holds several characters; character *k* (counting Unicode code points from 0) has the id `(author, counter + k)`. Inside an item, character *k* is linked to *k − 1* and *k + 1*; the first keeps the item's left id, the last its right id. Left and right ids of other items may name any single character. A deleted item stands for `deleted length` deleted characters with consecutive ids. A format-code item takes one id and is not expanded. **[code]** `internal/rmformat/v6text.go` (`textParagraphs`)
- An empty string with a format code is an inline marker: `1` bold on, `2` bold off, `3` italic on, `4` italic off. **[code]** `readTextItem`, `textParagraphs`; codes beyond these: **[open]**.
- Paragraphs are split at each `\n` that is not deleted. A paragraph's style is the format entry keyed by the id of the `\n` that starts it; the first paragraph has no `\n` and takes the entry keyed `(0, 0)`, if any. Without an entry a paragraph is plain. **[code]** `textParagraphs`
- Special anchor ids for groups placed relative to the text: `(0, 0xfffffffffffe)` top of the text, `(0, 0xffffffffffff)` bottom of the text. **[code]** `v6text.go`

#### 7.3.5 Version 6: sequence order

Items of a group, and characters of the text, are put in order from their left and right ids, not from their order in the file. **[code]** `internal/rmscene/crdt_order.go` (`Ordered`), a port of rmscene's `toposort_items` **[docs]**

1. Each item must come after its left item and before its right item. A left or right id that is `(0, 0)` or is not in the sequence means the start or the end.
2. Among items whose constraints are met, the next one is the item with the higher author, then the lower counter.
3. **(this server)** If the links are inconsistent (a cycle), the file order is used.

For text, deleted characters stay in the sequence (others may link to them) but are not drawn. For scene items see the note on items without a value (section 7.3.4).

#### 7.3.6 Version 6: coordinates and values

- Screen units of the device (section 7.2): y grows downwards from the top of the page; x = 0 is the horizontal centre of the page. **[code]** `internal/rmformat/format.go` (`Page`)
- Anchored groups **[code]** `v6text.go` (`groupAnchor`), `internal/rmformat/v6.go` (`group`):
  - The anchor applies only when the anchor id and anchor origin x are both present.
  - x offset = anchor origin x; when the anchor type is 1 and origin x is 0, the x of the anchor character in the laid-out text (or the text box x).
  - y offset = the y of the anchor id in the laid-out text (0 if unknown); the special ids give the top or bottom of the text.
  - Offsets add up through nested groups; groups without an anchor add nothing.
  - Where a character sits depends on how the text is laid out (font, line breaks), so this is **(this server)**'s approximation of the tablet's layout; the tablet's exact layout rules: **[open]**.

Pen ids **[code]** `internal/rmscene/types.go`: 0 paintbrush, 1 pencil, 2 ballpoint, 3 marker, 4 fineliner, 5 highlighter, 6 eraser, 7 mechanical pencil, 8 area eraser, 12 paintbrush 2, 13 mechanical pencil 2, 14 pencil 2, 15 ballpoint 2, 16 marker 2, 17 fineliner 2, 18 highlighter 2, 21 calligraphy, 23 shader.

Colour ids **[code]** `types.go`: 0 black, 1 grey, 2 white, 3 yellow, 4 green, 5 pink, 6 blue, 7 red, 8 grey overlap, 9 highlight, 10 green 2, 11 cyan, 12 magenta, 13 yellow 2, 14–19 highlight yellow, blue, pink, orange, green, grey, 20–27 shader grey, orange, magenta, blue, red, green, yellow, cyan. When present, the override (lines and glyphs) is used instead of the colour id.

Paragraph styles **[code]** `types.go`: 0 basic, 1 plain, 2 heading, 3 bold, 4 bullet, 5 bullet 2, 6 checkbox, 7 checkbox checked, 8 checkbox 2, 9 checkbox 2 checked, 10 numbered, 11 numbered 2. Ids 8–11 are named from observed files, not from published documentation **[open]**.

How this server draws strokes (widths per pen, opacity) is a rendering choice, not part of the format: `internal/rmformat/v6.go`.

### 7.4 Other files

- `.pagedata`: template name per page, one per line **[docs]**. Not read by this server. Firmware 3.x keeps templates in `cPages`: **[open]**.
- `.highlights/`, `.thumbnails/` and any other files the tablet writes: not read by this server. Layout: **[open]**.

### 7.5 `.rmdoc` archive

A ZIP holding one document's files under the same names as in its index (`<docid>.metadata`, `<docid>.content`, `<docid>/<pageid>.rm`, …). **[code]** `internal/storage/fs/blobstore.go` (`ExportRmDoc`, `createFromRmDoc`)

- **Export (this server):** every file of the document, as stored.
- **Import (this server):** the document id is the name of the first `*.metadata` entry without the extension; every other entry becomes a file of the document under its own name; the document keeps that id, so importing the same archive twice fails. The parent chosen on upload is applied to the server's cache but not to the stored `.metadata`, so the tablet places the document where the archive says (#130).
- Whether the tablet's own `.rmdoc` export (desktop app) holds more than these files: **[open]**.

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
- Video: WebRTC data channel. Frame wire format seen by the web viewer: `[type (1), rectCount (2, big-endian), deflatedSize (4, big-endian), zlib data]`; after inflating, each rectangle is `[x (2), y (2), w (2), h (2), pixel data length (4), pixels]`. Message types: framebuffer 0, cursor 100, shutdown 101, rotation 102, ping 103, handshake 104. **[code]** `ui/src/pages/ScreenShare/index.jsx` (`MSG`, `HEADER_SIZE`, `RECT_HEADER_SIZE`). Pixel format **[open]**.
- Web interface routes (`/ui/api/screenshare/...`) are this server's own API: [`docs/web-api.md`](web-api.md) section 8.

## 11. Firmware notes

| Firmware | Change | Mark |
|---|---|---|
| 2.10 | sync 1.5 introduced | **[docs]** `docs/usage/diff-sync.md` |
| 3.x | `.rm` version 6; page list moves to `cPages` | **[code]** |
| 3.15 | `https` only, no port | **[code]** `config.go:202-205` |
| 3.24 | `eu.tectonic.remarkable.com` must be covered by the proxy certificate | **[docs]** #408 |
| 3.27.1 | sync tested by upstream; this tablet syncs, converts handwriting | **[docs]** [pkg.go.dev](https://pkg.go.dev/github.com/ddvk/rmfakecloud); **[captured]** |
| 3.27.3 | upstream report: "Unable to sync" on a Paper Pro Move, proxy logged unknown-CA handshakes; recovered with no known cause | **[docs]** [#482](https://github.com/ddvk/rmfakecloud/issues/482) |

## 12. Minimal compatible server (checklist)

What a server needs for a firmware 3.x tablet to pair and sync, collected from the sections above. Everything is **[code]** unless marked; items the tablet is not proven to need are marked **[open]**.

1. Serve `https` on port 443 under the hostnames the tablet uses (section 1); a port or `http` is refused by firmware 3.15 and later.
2. Discovery: `GET /discovery/v1/endpoints` and `GET /discovery/v1/webapp` (section 2), naming this server's host.
3. Pairing: a way for the user to get a one-time code; `POST /token/json/2/device/new` returning a long-lived device token; `POST /token/json/2/user/new` returning a short-lived user token with the scopes in section 3.3, including `sync:tortoise`. The token formats are this server's choice except where the tablet reads them: which claims the tablet reads is **[open]**; copying section 3.3 is the safe choice.
4. Blob store per account: `GET`/`PUT /sync/v3/files/<hash>` (section 4.3).
5. Root: `GET /sync/v4/root` and `GET`/`PUT /sync/v3/root` with the generation rule (sections 4.3, 4.5): accept a move only from the current generation, answer `412` otherwise.
6. `POST /sync/v3/check-files` answering `{"missingFiles": []}` or the hashes really missing.
7. Notifications: the WebSocket at `/notifications/ws/json/1` and a `SyncComplete` message to the user's other devices after each root move with `broadcast` and after `sync-complete` (section 6).
8. Accept and ignore the reporting endpoints: `/sync/reports/v1` (user token required), `/v1/reports`, `/v2/reports`, `/report/v1`, `/v2/events` (no token) with `200` and no body; `/analytics/v2/events` (no token) with `201 {"message": "Success"}`. Whether the tablet stops syncing without them: **[open]**.

Not needed for sync: the signed-URL endpoints (section 4.4; which firmware still uses them is **[open]**), sync 1.0 (section 5), MQTT, screen share, handwriting, email, integrations.

## 13. Server data folder (this server)

Not part of the protocol; listed so data can be carried between implementations. **[code]** `internal/storage/fs/documents.go`, `userstorage.go`, `blobstore.go`

```
<DATADIR>/users/<user id>/
  .userprofile        the user profile (YAML), password stored as an Argon2 hash; keys written out in pass 4
  .tree               cache of the library tree (JSON); can be deleted, it is rebuilt from the blobs
  .cache/             rendered PDFs of sync 1.0 documents (<id>-annotated.pdf)
  sync/               sync 1.5 blobs, one file per SHA-256 hex name
  sync/root           the current root hash (text)
  sync/.root.history  one line per root move (section 4.5)
```

Sync 1.0 documents are kept as files in the user folder (`<docid>.zip`, `.metadata`, …); trash in `.trash/`. Details in pass 4.

## Gaps

Tracked in #105. To be filled as work touches each area. Each needs a capture from a real tablet unless stated.

- [ ] Order of requests in a full sync (cold start, incremental, after `412`), and how xochitl merges.
- [ ] Which of `/sync/v3/*`, `/sync/v4/root`, signed URLs each firmware uses.
- [ ] What the tablet sends in `check-files` and what it does with a non-empty answer.
- [x] `.rm` v6 field layout of the blocks this server reads (section 7.3, pass 2).
- [ ] `.rm` v6 layout of the skipped blocks: migration info, text item, tombstone, author ids, page info, scene info; the glyph item type byte.
- [ ] `.pagedata`, `.highlights`, `.thumbnails` layout, other files the tablet writes; the tablet's own `.rmdoc`.
- [ ] `.content`: order of `cPages.pages` relative to `idx`; keys of `.metadata` beyond those listed.
- [ ] How the tablet lays out typed text (font metrics, line breaks), which anchored groups depend on.
- [ ] Deletion and the tablet's own restore as seen on the wire.
- [ ] Passcode reset, integrations and calendar request and response bodies.
- [ ] Screen share: full message sequence between tablet, server and viewer; pixel format.
- [ ] Notification socket: the server side is written down (section 6.1); the tablet's reconnect and polling behaviour is not.
- [ ] Which root index schema (3 or 4) each firmware accepts (section 4.2).
- [ ] What the tablet expects in a document entry's size field (section 4.2).
- [ ] Which token claims the tablet reads (section 3.3).
- [ ] Desktop and mobile apps: differences from the tablet.
