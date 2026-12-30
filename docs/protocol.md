# Protocol and format reference

What crosses the wire between the reMarkable tablet (and other clients) and the cloud, and what the stored files look like. The aim is a reference complete enough to build a compatible server or client in any language.

`docs/architecture.md` says where things live in this codebase. This file says what the protocol is.

## How to read and maintain this file

Every statement carries its source:

| Mark | Meaning |
|---|---|
| **[code]** | Read from rmfakecloud source. Upstream `ddvk/rmfakecloud` at `962a73b` (2026-10-28); `internal/app` is identical on this repository's `rebuild` branch. Paths are relative to the repository root. Line numbers go stale; statements added from pass 1 on name the file and function instead, read on `rebuild` on 2026-12-02. |
| **[captured]** | Seen in real traffic from a tablet. Firmware and date given. For 2026-12-27 and 2026-12-28 the firmware was read from the tablet on 2026-12-30, not at the time of the capture. |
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
| 3 | The web interface API `/ui/api` and web sign-in: [`docs/web-api.md`](web-api.md) (#114) | Done (#134) |
| 4 | Side services. 4a: sync 1.0 (section 5), passcode reset, email, Read on reMarkable, integrations (section 9), data folder (section 13). 4b: handwriting (section 8), screen share and MQTT (section 10) | 4a this pass |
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
- **(this server)** appends `<UTC RFC3339 time> <root hash>\n` to `.root.history` on every root move. The generation is the file size divided by 86 (20 + 1 + 64 + 1 bytes per line), so it equals the number of root moves as long as every root hash is 64 characters. Root reads and moves hold a file lock on `.root.history`. Requests of this server wait for each other there; before #199 (sync reads failing when another read holds the lock), fixed by #202 (root reads and moves wait for each other), a second request at the same moment failed at once and the tablet got `500` on `GET /sync/v3/root` and `/sync/v4/root`. Another program using the same data folder still fails at once. **[code]** `blobstore.go` (`StoreBlob`, `generationFromFileSize`), `rootlock.go` (`lockRoot`)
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

Written in pass 4 (2026-12-02), read on `rebuild`. Every route needs the user token (section 3.4) except `/storage/<token>` and `/service/json/1/<service>`. Errors that this server calls internal are answered `400 {"error": ...}` (`internalError`, section 3.4.1). **[code]** `internal/app/routes.go`, `internal/app/handlers.go` (`listDocuments`, `uploadRequest`, `updateStatus`, `deleteDocument`), `internal/messages/messages.go`, `internal/storage/fs/app.go`, `documents.go`, `metadata.go`

**Model.** Each document is two things on the server: a metadata object (below) and one ZIP archive with all its files. The client lists metadata, asks for a signed URL per archive, uploads or downloads the archive at that URL, then writes the metadata. The server does not open the archive to sync it.

Metadata object (key spelling as on the wire, including `VissibleName`):

| Key | Type | Meaning |
|---|---|---|
| `ID` | string | document id (UUID) |
| `Version` | int | set by the client |
| `Message`, `Success` | string, bool | answer fields; `Success` is set to `true` in list answers; `Message` is stored and echoed as sent |
| `BlobURLGet`, `BlobURLGetExpires` | string | signed download URL and its expiry (RFC 3339, UTC) when asked for |
| `ModifiedClient` | string | time set by the client |
| `Type` | string | `DocumentType` or `CollectionType` |
| `VissibleName` | string | name |
| `CurrentPage` | int | |
| `Bookmarked` | bool | |
| `Parent` | string | folder id; `""` = My Files; `trash` = trash (a client convention; this server never reads it) **[docs]** |

| Request | Body | Answer |
|---|---|---|
| `GET /document-storage/json/2/docs` | query `doc=<id>` (one document) and/or `withBlob` (any true value: `true`, `1`, `t`, …) | `200` with an array of metadata objects. With `withBlob`, each has a new `BlobURLGet` and `BlobURLGetExpires`; without it, `BlobURLGetExpires` is `0001-01-01T00:00:00Z` and `BlobURLGet` is whatever was stored. Unknown `doc`, or no user folder yet: `400 {"error": "cant get metadata"}` |
| `PUT /document-storage/json/2/upload/request` | `[{"ID", "Parent", "Type", "Version"}]` | `200` with `[{"ID", "Mesasge", "Success": true, "BlobURLPut", "BlobURLPutExpires", "Version"}]` (`Mesasge` spelled so on the wire); `Version` echoes the request |
| `PUT /document-storage/json/2/upload/update-status` | array of metadata objects | stores the 12 keys above for each (other keys dropped, missing ones zero); `200` with `[{"ID", "Success", "Message", "Version"}]`; for each stored one, a `DocAdded` notification to the user's other devices; on a write failure `Success: false`, `Message: "Internal Error"`, no notification |
| `PUT /document-storage/json/2/delete` | `[{"ID"}]` | `200` with `[{"ID", "Success", "Message": "", "Version": 0}]`; for each removed one, a `DocDeleted` notification; an unknown id gives `Success: false` |
| `PUT /storage/<token>` | the archive | `200 {}` |
| `GET /storage/<token>` | — | `200`, the archive as `application/octet-stream`, no `Content-Length`; `500` (no body) when there is no archive. `PUT` answers `500` when it cannot write |

- **Signed URL.** `<storage URL>/storage/<token>`, the token URL-escaped. The token is a JWT (HS256, the server's secret) with claims `documentId`, `userId`, `aud: ["storage"]` and `exp` 5 minutes ahead. The same URL serves upload and download. A token that fails: `400`, no body. **[code]** `documents.go` (`GetStorageURL`), `app.go` (`parseToken`), `internal/config/config.go` (`ReadStorageExpirationInMinutes`)
- **No versions checked.** The server stores whatever `Version` it is sent and never refuses an older one; conflict handling is the client's.
- **Delete** moves the metadata and the archive into the user's `.trash/` folder; nothing is removed for good. **(this server)** when the metadata moves but the archive does not exist, the answer is `Success: false` with the metadata already in the trash (#136).
- **Archive layout.** The client's own format: the document's files (`<id>.content`, `<id>.pagedata`, `<id>/<page>.rm`, the PDF or EPUB, …) in one ZIP **[docs]** [juruen/rmapi `archive`](https://github.com/juruen/rmapi/tree/master/archive). This server opens an archive only to render a PDF. It writes archives for web and Read on reMarkable uploads: the file as `<id>.pdf` or `<id>.epub`, an empty `<id>.pagedata` and a `<id>.content`. **[code]** `documents.go` (`ExportDocument`), `documentcreator.go` (`CreateDocument`)
- **Errors (this server).** Bad JSON: `400` (`{"error": ...}` on update-status and delete, no body on upload/request). `upload/request` with an empty `ID` writes a `400` answer but goes on and appends the list to it (#136).
- **Service locator.** Old firmware asks `GET /service/json/1/<service>` (no token) for each service host. **(this server)** answers the fixed name `{"Host": "local.appspot.com", "Status": "OK"}` (`"https://local.appspot.com"` for `blob-storage`), which the tablet's host rewrite (section 1) sends back to this server. What reMarkable's cloud answers: **[open]**. **[code]** `handlers.go` (`locateService`), `internal/config/config.go` (`DefaultHost`)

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
- **Page order:** this server takes `pages` when it is non-empty, else `cPages.pages` in array order; it does not sort by `idx`. Whether the tablet writes the array already in `idx` order: **[open]**. Other readers sort `cPages.pages` by `idx.value` compared byte by byte and drop deleted pages **[docs]** [jswent/rmfakecloud #2](https://github.com/jswent/rmfakecloud/pull/2); a two-sided merge design states that the array order carries no meaning and `idx` alone orders the pages **[docs]** [remarkable-utils #26](https://github.com/CarlSchader/remarkable-utils/pull/26).
- **More page fields:** `scrollTime`, `template` (the page's template, an LWW value) and `verticalScroll` are also seen in `cPages.pages[]`. **[docs]** [go-remarkable-cloud #4](https://github.com/alexgorbatchev/go-remarkable-cloud/issues/4)
- **Writing `.content` back:** a program that kept only the keys it modelled and wrote the file again lost the others (`idx`, `template`, `cPages.lastOpened`, `cPages.uuids`). **[docs]** same issue
- **`cPages.uuids`:** the author UUIDs of the document. Programs that add `.rm` content reuse one of them as the author (section 7.3.7). **[docs]** [remarkable-mcp #2](https://github.com/wallforfry/remarkable-mcp/pull/2)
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
| `0x0E` | image info (images placed on the page; seen in a page from firmware 3.28) | skipped as an unknown type **[code]** `scene_stream.go` (`processBlock`) |
| `0x0F` | image placement | skipped as an unknown type **[code]** same |

Author ids (`0x09`): an author's UUID stands in the block in the same byte order as it is written in `cPages.uuids` (section 7.2). In a page written by another program with the first three parts of the UUID byte-swapped, the tablet did not recognise the author and added itself as author 2. **[captured]** 2026-12-27, Paper Pro, firmware 3.29.1.0 (#286)

Layout of the other skipped blocks, and the rest of this one: **[open]**; see [ricklupton/rmscene](https://github.com/ricklupton/rmscene) **[docs]**.

Image blocks, as described in an unmerged rmscene proposal with a sample page from firmware 3.28 **[docs]** [rmscene #54](https://github.com/ricklupton/rmscene/pull/54) (byte layout there: [rmscene #52](https://github.com/ricklupton/rmscene/pull/52)):
- `0x0E` image info: declares image assets by UUID; each has a file name (the PNG holding the image) and flags, both LWW values; the meaning of the flags is unknown.
- `0x0F` image item: a scene item (item type `0x07`) in the same envelope as a line item; places one asset, named by UUID, as a quad of four corners, each with page coordinates `x`, `y` and texture coordinates `u`, `v`. Trailing integers of unknown meaning follow; an optional id at index 5 is read as a move id, by analogy with lines (inferred from three samples).
- Where the PNG file is stored relative to the page: **[open]**.

**Scene model.** The page is a tree of groups (layers and groups). The root group is `(0, 1)`. Each group holds a CRDT sequence of items: child groups, lines, glyph ranges. Typed text is a separate CRDT sequence of characters (root text). **[code]** `scene_stream.go` (`NewSceneTree`)

**`0x01` scene tree** (declares a group and its parent). **(this server)** the group item (section 7.3.4) puts the group in its place among the others; a group without one is added to its parent with no left/right links. **[code]** `readSceneTreeBlock`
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
LWW 8  uint8   anchor type       1 = anchored to a character; 2 seen at the bottom of the text (7.3.6)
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

**Empty items and cut strokes** (a notebook drawn on the tablet, changed by another program, then edited on the tablet with known actions; strokes compared byte by byte). **[captured]** 2026-12-30, Paper Pro, firmware 3.29.1.0, unless marked otherwise.

- **An empty item:** the stroke's item stays with its id and its left and right ids, `deleted length` is set, and there is no subblock 6. The pen, the colour and the points are gone from the file.
- **Where empty items came from:** a stroke cut with the eraser left one (seen twice, a known action), and so did a stroke that was put into another group and written again there with a new id (section 7.3.6, "Strokes put into new groups"). One more stood in the file after a line had been drawn and taken back with the undo button; that it comes from the undo is concluded from the ids, not from a test of its own.
- **Whether an erase, an undo and other causes can be told apart: [open].** Not tested one by one.
- **One empty item can stand for several strokes in a row:** `deleted length` counts the ids, starting at the item's own id. When the tablet wrote the page again it joined neighbouring empty items: `(1, 19)` and `(1, 20)`, each with length 1, became `(1, 19)` with length 2. The next item can name the last id of the run as its left id, an id that no item in the file carries.
- **Cutting a piece out of a stroke** (seen twice: on a stroke of the tablet and on one written by another program):
  - The old stroke becomes an empty item, and each piece that is left becomes a new stroke with a new id, by the tablet's author.
  - The points that are left are copied unchanged. One point is added at each cut end; its speed, width, direction and pressure are those of a point beside it.
  - `starting length` (tag 4) of a piece is the distance along the old stroke from its start to the start of the piece: 0 for the first piece, 135.757 and 328.546 for the second pieces, equal to the lengths worked out from the points.
  - The pieces take the old stroke's place in the order: the first has the old stroke as its left id, the second has the first piece. Their right id is the item that came after the old stroke, `(0, 0)` when there was none.
- **Moving strokes** with the selection tool: **[open]**.

**Order of layers:** the group items of the root hold it. A second layer made on the tablet names the item of the first one as its left id, and lies on top of it. **[captured]** 2026-12-30, Paper Pro, firmware 3.29.1.0, one crossing of two strokes.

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
  **Move id:** when the tablet writes a stroke again in another group, the new stroke's move id is the id of the old one, whose item is left without a value. **[captured]** 2026-12-30, Paper Pro, firmware 3.29.1.0: 11 strokes. The page of 2026-12-28 in section 7.3.6 has it on all 646 strokes.
  **(this server)** reads the colour override as "if at least 6 bytes remain in the block, skip 2 bytes (assumed to be the tag, not checked) and read B, G, R, A". **[code]** `readLine`, `parseColorOverride`

  **Perfect shapes** (the pen held still at the end of a stroke) are ordinary line items: a circle of 65 points and a straight line of 443 points, one item each. Nothing in the item marks them as a shape. How a box is stored: **[open]**. **[captured]** 2026-12-30, Paper Pro, firmware 3.29.1.0.

  **Width and pressure,** ballpoint (pen id 15), the pressure at which each width was seen:

  | Thickness scale | Points | Narrowest | | | | | | Widest |
  |---|---|---|---|---|---|---|---|---|
  | 2 | 1984 | 12: 4–179 | 13: 179–194 | 14: 194–208 | 15: 208–222 | 16: 222–237 | 17: 237–250 | 18: 251–255 |
  | 1 | 148864 | 8: 2–181 | 9: 181–202 | 10: 202–223 | 11: 223–244 | | | 12: 244–255 |

  - Thickness 2: **[captured]** 2026-12-30, Paper Pro, firmware 3.29.1.0. Thickness 1: one notebook as stored on 2026-11-24, firmware of its strokes not known. Black strokes of the tablet only.
  - A pressure on the border between two widths occurs with both (181 with width 8 in 67 points and with width 9 in 419). Every other pressure has one width. Concluded: the tablet works out the width from a finer pressure value than the whole number it stores.
  - Other pens and thicknesses: **[open]**.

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
  The highlighted text is stored without the whitespace at line breaks ("yethistoriography" for "yet historiography"), so searching the PDF for the exact string can fail. **[docs]** [remarkable2zotero](https://github.com/jamessmithies/remarkable2zotero)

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
  subblock 2 { tag 1 (0x1) paragraph style; optional tag 2 (0x1); optional tag 3 (0x4) }
```
**[code]** `readRootTextBlock`, `readTextItem`, `readTextFormat`

- Subblock 2 of a paragraph format can be longer than tag 1 and the style (two bytes), so a reader must go by its length. Seen for style 5 (second-level bullet) on a page edited on a tablet: `11 05 21 03 34 01 00 00 00`, that is, after the style, tag 2 (0x1) with the value 3 and tag 3 (0x4) with the value 1. The other styles on that page had two bytes. **[captured]** 2026-12-27, Paper Pro, firmware 3.29.1.0 (#286; `internal/rmformat/testdata/bullet2_tablet_edit.rm`). Meaning of the two values: **[open]**. **(this server)** skips them. **[code]** `readTextFormat`

- A text item's string holds several characters; character *k* (counting Unicode code points from 0) has the id `(author, counter + k)`. Inside an item, character *k* is linked to *k − 1* and *k + 1*; the first keeps the item's left id, the last its right id. Left and right ids of other items may name any single character. A deleted item stands for `deleted length` deleted characters with consecutive ids. A format-code item takes one id and is not expanded. **[code]** `internal/rmformat/v6text.go` (`textParagraphs`)
- An empty string with a format code is an inline marker: `1` bold on, `2` bold off, `3` italic on, `4` italic off. **[code]** `readTextItem`, `textParagraphs`; codes beyond these: **[open]**. Four such items written by another program came back deleted after the page was edited on a tablet, and the tablet showed those words plain; their fields were laid out as in the sample page `Normal_A_stroke_2_layers_v3.3.2.rm`, but all four had right id `(0, 0)`, while in the sample most name the character that follows. **[captured]** 2026-12-27, Paper Pro, firmware 3.29.1.0 (#286). Why: **[open]**.
- Paragraphs are split at each `\n` that is not deleted. A paragraph's style is the format entry keyed by the id of the `\n` that starts it; the first paragraph has no `\n` and takes the entry keyed `(0, 0)`, if any. Without an entry a paragraph is plain. **[code]** `textParagraphs`
- Special anchor ids for groups placed relative to the text: `(0, 0xfffffffffffe)` top of the text, `(0, 0xffffffffffff)` bottom of the text. **[code]** `v6text.go`

#### 7.3.5 Version 6: sequence order

Items of a group, and characters of the text, are put in order from their left and right ids, not from their order in the file. **[code]** `internal/rmscene/crdt_order.go` (`Ordered`), a port of rmscene's `toposort_items` **[docs]**

1. Each item must come after its left item and before its right item. A left or right id that is `(0, 0)` or is not in the sequence means the start or the end.
2. Among items whose constraints are met, the next one is the item with the higher author, then the lower counter.
3. **(this server)** If the links are inconsistent (a cycle), the file order is used.

**How the tablet handles the pieces of typed text** (a piece is one text item of section 7.3.4). Found while text was changed by the Logseq plugin and by the tablet in turn, [logseq-remarkable #24, edits back into the notebook](https://github.com/jacques-devOPS/logseq-remarkable/issues/24). What was seen is **[captured]** 2026-12-28, Paper Pro, firmware 3.29.1.0; what is concluded from it says so.

- **Order in the file:** in all 9 different pages at hand that have more than one piece and show right, the pieces stand in the file in reading order. One page came back from the tablet with two pieces exchanged, in the order in which it showed them. Concluded: the tablet writes the pieces in the order it shows. A file whose order and links disagree is a sign that the tablet shows that text in another place than a reader that goes by the links, such as this server.
- **Splitting a piece:** the tablet keeps the right id of the whole piece in **both** parts. The second part's left id is the last character of the first part.
- **A right id that got lost:** two pieces, with the ids `(2, 7)` and `(2, 22)`, both had left id `(0, 0)`. Piece `(2, 22)` also had right id `(2, 7)`, which was lost when another program split it. The tablet then put `(2, 7)` first, though the line break after `(2, 22)` still named `(2, 7)` as its right. The result on the tablet: the last line glued in front of the first. This server showed the wanted order (rule 1 above, through that line break).
- **A corrected link did not help:** the right id was put back in the file (same id, right link corrected) and synced. The tablet went on showing the wrong order. A rule that fits this and every other order seen: the tablet merges by id, keeps the links of a piece it already has, and takes over only new pieces and deletions. **[open]**: not seen directly, only through a model that gives the same results.
- **For a program that writes text,** if that rule holds: do not change the links of a piece that a tablet may have. To put text in another place, delete the piece and write a new one with a new id; text moved that way was shown right by the tablet; seen only for pieces without a line break. Paragraph styles (section 7.3.4) and anchored handwriting (section 7.3.6) name the id of a line break: when a piece with a line break is written anew, both have to be written for the new id, or the line break is left where it is. Do not name a deleted piece that stands in the wrong place as left or right of new text.
- **For a test:** the fault only shows when the tablet gets the piece for the first time after its link was lost. Keep the tablet offline between two changes.

For text, deleted characters stay in the sequence (others may link to them) but are not drawn. A deleted text item keeps its ids, its links and its length; the characters themselves are gone. So the file does not tell whether it was words or line breaks, when it was deleted, or by which author. For scene items see the note on items without a value (section 7.3.4).

#### 7.3.6 Version 6: coordinates and values

- Screen units of the device (section 7.2): y grows downwards from the top of the page; x = 0 is the horizontal centre of the page. **[code]** `internal/rmformat/format.go` (`Page`)
- On a PDF page the units are not the screen units of the bullet above (226 or 229 DPI, section 7.2): the scale is fixed by the PDF page, 227 units per inch of the page, so one unit = 72/227 ≈ 0.3172 PDF points, the same for A4, Letter and EPUB pages; a page with `/Rotate` is turned first. **[docs]** [remarkling #23](https://github.com/derfred/remarkling/pull/23); the 0.3172 value fitted on more than 40 highlights against the text located in the PDFs: [ccpvault00/rmfakecloud #2](https://github.com/ccpvault00/rmfakecloud/pull/2). One other program uses 226 and lists rotated, landscape and other page sizes as untested **[docs]** [zotero-reMarkable-plugin](https://github.com/onirob/zotero-reMarkable-plugin). Check on a tablet: **[open]**.
  If that holds, and if the top centre of the PDF crop box is `.rm` (0, 0) (both **[open]**), a PDF point (origin bottom left; crop box origin `cx, cy`, width `W`, height `H`) maps to `x = (pdf_x − cx − W/2) × 227/72`, `y = (cy + H − pdf_y) × 227/72`.
- Anchored groups **[code]** `v6text.go` (`groupAnchor`), `internal/rmformat/v6.go` (`group`):
  - The anchor applies only when the anchor id and anchor origin x are both present.
  - x offset, anchor type 2: anchor origin x.
  - x offset, anchor type 1 (to a character): the x of that character in the laid-out text, not origin x. A line break counts as standing at the end of the line before it; the bottom of the text as the last character. Seen in two ways: a group anchored to the bottom moved sideways with every letter typed on the tablet (**[captured]** 2026-12-30, Paper Pro, firmware 3.29.1.0), and on a page with seven groups on single letters, corrections written by hand over them, the marks fall on their letters only this way (page stored 2026-11-24, firmware not known).
  - y offset = the y of the anchor id in the laid-out text (0 if unknown); the special ids give the top or bottom of the text.
  - Offsets add up through nested groups; groups without an anchor add nothing.
  - Handwriting written on the tablet below the typed text went into a group of its own, anchored to the bottom of the text (`(0, 0xffffffffffff)`) with anchor type 2. **[captured]** 2026-12-27, Paper Pro, firmware 3.29.1.0 (#286). Anchor types other than 1 and 2: **[open]**.
  - **Text under handwriting:** when text is typed under handwriting on the tablet, it puts empty lines beside the handwriting, and the groups of strokes are anchored to the line breaks of those empty lines, also with anchor type 2, with anchor origin x -464 (the text box began at -468) and threshold 35.748. The text under the handwriting comes after the empty lines. A group holds one stroke or many (1 to 210 seen on one page), and there are anchored groups without strokes; the anchor's timestamp can be much later than the group, so the tablet anchors groups anew. **[captured]** 2026-12-28, Paper Pro, firmware 3.29.1.0.
  - **Text inside a drawing:** a line can be typed on one of those empty lines; the drawing stays and the text stands in it. **[captured]** 2026-12-30, Paper Pro, firmware 3.29.1.0.
  - **Not anchored:** strokes in the layer itself, in no anchored group, stay where they are when text is typed above them. **[captured]** 2026-12-30, Paper Pro, firmware 3.29.1.0.
  - Concluded, not a rule of the tablet: which lines stand under the handwriting can be told from the order alone: those after the last character that a group with strokes is anchored to. A group anchored to the bottom of the text has no line under it. It holds for lines with text: empty lines after the last anchor can still stand beside strokes. This fails when that character is deleted (next point). Used by [logseq-remarkable #36, both sides of the handwriting](https://github.com/jacques-devOPS/logseq-remarkable/pull/36).
  - **An anchor can name a line break that is deleted.** Seen on one page: 30 line breaks of empty lines were deleted, a new text item with 30 line breaks stands in the same place, and the groups still name the deleted ones. The groups had been anchored to 17 different ones of the 30. Whether the tablet shows such a page as before: **[open]**, not looked at. **[captured]** 2026-12-28, Paper Pro, firmware 3.29.1.0.
  - **Strokes put into new groups:** on that page all 646 strokes stood in one group before. In the version saved after, they stand in 6 anchored groups, every one with a new id and with coordinates that count from the new anchor, and the old items are left without a value. So an item without a value does not mean that a stroke was erased. **[captured]** 2026-12-28, Paper Pro, firmware 3.29.1.0.
  - Concluded from that page: the place can still be read. The timestamp of the anchor (LWW 7) is in the same count as the ids of the text; the counters are compared, whatever the author. Taken with the text as it stood at that time, deleted line breaks included and later ones left out, all 646 strokes stand where they stood in the version of the page before that (written by the Logseq plugin; the strokes were the tablet's). On 7 other pages, what an anchor names is older than the anchor's timestamp in 17 of 17 groups. Limit: a line break that was already deleted when the group was anchored would be counted too. Used by [logseq-remarkable #63, the handwriting keeps its place](https://github.com/jacques-devOPS/logseq-remarkable/pull/63).
  - **Text on a page that had only handwriting:** when strokes are put into a group anchored to the bottom of the text, anchor type 2, origin x 0, the tablet shows them below the text and moves them with it. The strokes themselves stay the same; only their parent group is another one. Written by another program and shown so by the tablet. **[captured]** 2026-12-27, Paper Pro, firmware 3.29.1.0.
  - **Height of a line:** an empty plain line is 69.546875 units high, worked out from the strokes of one page that the tablet anchored to other lines without moving them. **[captured]** 2026-12-28, Paper Pro, firmware 3.29.1.0. This server's layout uses 69.5. Headings, lists and checkboxes: **[open]**.
  - Where a character sits depends on how the text is laid out (font, line breaks), so this is **(this server)**'s approximation of the tablet's layout; the tablet's exact layout rules: **[open]**.

Pen ids **[code]** `internal/rmscene/types.go`: 0 paintbrush, 1 pencil, 2 ballpoint, 3 marker, 4 fineliner, 5 highlighter, 6 eraser, 7 mechanical pencil, 8 area eraser, 12 paintbrush 2, 13 mechanical pencil 2, 14 pencil 2, 15 ballpoint 2, 16 marker 2, 17 fineliner 2, 18 highlighter 2, 21 calligraphy, 23 shader.

Colour ids **[code]** `types.go`: 0 black, 1 grey, 2 white, 3 yellow, 4 green, 5 pink, 6 blue, 7 red, 8 grey overlap, 9 highlight, 10 green 2, 11 cyan, 12 magenta, 13 yellow 2, 14–19 highlight yellow, blue, pink, orange, green, grey, 20–27 shader grey, orange, magenta, blue, red, green, yellow, cyan. When present, the override (lines and glyphs) is used instead of the colour id.

Conflict, to settle by a capture **[open]**: another reader finds that the Paper Pro's selection gesture writes highlighter palette ids 14, 15, 16 for blue, orange and grey (values (190, 234, 254), (255, 195, 140), (199, 199, 198)), next to an opaque black colour override that is only a placeholder, and that taking the placeholder as the colour draws black bars. **[docs]** [obsidian-remarkable-tagged-sync #268](https://github.com/thomas-hochbichler/obsidian-remarkable-tagged-sync/pull/268). The table above reads 14–16 as yellow, blue, pink.

Paragraph styles **[code]** `types.go`: 0 basic, 1 plain, 2 heading, 3 bold, 4 bullet, 5 bullet 2, 6 checkbox, 7 checkbox checked, 8 checkbox 2, 9 checkbox 2 checked, 10 numbered, 11 numbered 2. Ids 8–11 are named from observed files, not from published documentation **[open]**.

How this server draws strokes (widths per pen, opacity) is a rendering choice, not part of the format: `internal/rmformat/v6.go`.

#### 7.3.7 Pages written by other programs

What is known about `.rm` version 6 pages that the tablet did not write. This server writes none yet. **[docs]** unless marked otherwise.

| Case | Result | Source |
|---|---|---|
| A page of typed text made with rmc, put in place of a page in the tablet's storage, the tablet's interface then restarted (Paper Pro) | Shown and kept. It replaces the whole page; merging into a page that has strokes is untested. Restarting the interface while someone writes loses their unsaved strokes | [papier-abgleich #7](https://github.com/smlfg/papier-abgleich/issues/7) |
| Strokes added through the cloud: the page's existing bytes kept unchanged, new blocks appended after them, the author UUID taken from `cPages.uuids`; a page with no `.rm` yet gets a blank layer first (Paper Pro) | Accepted in one manual check on a Paper Pro, not covering a tablet with unsynced edits. The program matches a retry on item id and line so strokes are not added twice | [remarkable-mcp #2](https://github.com/wallforfry/remarkable-mcp/pull/2) |
| Strokes written with CRDT author `0` | When the tablet next edits the page it deletes them and draws them again under its own author | same |
| New pages written from scratch | Accepted by the tablet | [rmlines-swift](https://github.com/altessa-s/rmlines-swift) |
| Notebooks with real strokes, uploaded as `.rmdoc` | Strokes can be erased, moved and recoloured on the tablet | [rmink](https://pypi.org/project/rmink/), [drawj2d](https://sourceforge.net/p/drawj2d/wiki/reMarkable) |
| Four pages made outside the tablet: two copied unchanged under new page ids, two with typed text only; then opened, some edited, and synced | All accepted. The pages not edited stayed byte for byte the same. In the edited ones the tablet kept the existing strokes and text items as they were, apart from one word erased by hand as part of the test, and the inline bold and italic items (section 7.3.4) | #286 **[captured]** 2026-12-27, Paper Pro, firmware 3.29.1.0 |
| A page of the tablet changed by another program: three strokes replaced by empty items, five strokes added at the end by a second author with its own UUID in the author ids block and in `cPages.uuids`; uploaded as a new document, opened, edited and synced | Shown as meant. Opened on the tablet without an edit, then downloaded from the server, the page was the same byte for byte; whether the tablet had sent it again is not known. After an edit on the tablet the strokes it had not touched were unchanged, those of the second author included; it cut one of that author's strokes as it cuts its own (section 7.3.4) | **[captured]** 2026-12-30, Paper Pro, firmware 3.29.1.0 |

How the tablet merges such a page when it also changed it since the last sync: **[open]** (section 4.5).

### 7.4 Other files

- `.pagedata`: template name per page, one per line **[docs]**. Not read by this server. Firmware 3.x keeps the template of each page in `cPages.pages[].template` **[docs]** [go-remarkable-cloud #4](https://github.com/alexgorbatchev/go-remarkable-cloud/issues/4); whether `.pagedata` is still written: **[open]**.
- `.highlights/`, `.thumbnails/` and any other files the tablet writes: not read by this server. Layout: **[open]**.

#### 7.4.1 `toc.rm`: the table of contents of betterToC

Written by the XOVI extension [xovi-bettertoc](https://github.com/rmitchellscott/xovi-bettertoc), not by the tablet itself. It lies at `<docid>/toc.rm`, beside the pages, and syncs like one. It is not a page: `cPages` does not list it. **[captured]** 2026-12-27, Paper Pro, firmware 3.29.1.0; read and written by the Logseq plugin, and the changed table shown by the tablet.

```
43 bytes   the header of a page file, version 6 (section 7.3.1)
uint32 LE  length of the JSON
4 bytes    zero
JSON       an object: key -> entry
```

Keys and entries:

| Key | Entry | Leads to |
|---|---|---|
| `toc:<8 characters>` | `name`, `level`, `targetPageId`, `scroll` `{x, y}`, `afterEntry` | a page of the same document |
| `xref:<8 characters>` | `name`, `level`, `targetDocId`, `targetPageKey`, `targetDocName`, `afterEntry` | a page of another document |
| any other | not seen in the file at hand | **[open]** |

- Keys that begin with `_` are not entries. The Logseq plugin treats them as settings (example: `_numberStyle`) and keeps them as they are.
- **Order:** `afterEntry` holds the key of the entry before it, `null` for the first. The order of the keys in the JSON means nothing.
- `level` is the indent, 0 for the first level.
- `scroll` `{x: 0, y: 1080}` is written for a page shown from its top.
- Another program changed the name of an entry, and the tablet showed it. The plugin can also change the level and the target, and add and remove entries; whether the tablet shows those right: **[open]**. A program that writes the file has to keep every other key and set `afterEntry` anew.

### 7.5 `.rmdoc` archive

A ZIP holding one document's files under the same names as in its index (`<docid>.metadata`, `<docid>.content`, `<docid>/<pageid>.rm`, …). **[code]** `internal/storage/fs/blobstore.go` (`ExportRmDoc`, `createFromRmDoc`)

- **Export (this server):** every file of the document, as stored.
- **Import (this server):** the document id is the name of the first `*.metadata` entry without the extension; every other entry becomes a file of the document under its own name; the document keeps that id, so importing the same archive twice fails. The archive's `.metadata` is stored with `parent` set to the folder chosen on upload (`""` for My Files, whatever the archive named) and `synced`, `metadatamodified` set to `true`; every other key and value is kept as in the archive, rewritten as compact JSON with the keys in alphabetical order and `<`, `>`, `&` escaped as `\u003c`, `\u003e`, `\u0026` (#130). **[code]** `setMetadataKeys`. A `.metadata` that is not a JSON object is refused. Those other keys last until the first rename or move, which rewrites the file from the known keys only (section 7.1, Unknown keys). Before #130 only the server's cache got the chosen folder and the stored `.metadata` kept the archive's `parent`, so the tablet placed the document elsewhere.
- **No entries for folders.** Some ZIP programs write an entry `<docid>/` for the folder itself (`zip -r` does; `zip -rD` does not). Import stores it as an empty file of the document with that name. **[code]** `createFromRmDoc`. A document uploaded that way was shown by the web interface and by a client that reads the library, and did not appear on the tablet. The same page packed again without the entry, under a new id and name, did appear. **[captured]** 2026-12-28, Paper Pro, firmware 3.29.1.0. So the folder entry is probably the cause; the id and the name were other ones too, so it is not proven; what the tablet does with it was not seen: **[open]**.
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

Written in pass 4 (2026-12-02), read on `rebuild`. Every route here needs the user token (section 3.4) unless stated. **[code]** `internal/app/routes.go`, `internal/app/handlers.go`, `internal/app/passcode.go`

### 9.1 Passcode (PIN) reset

The tablet asks the account owner to approve a passcode reset; the owner approves it in the web interface (`docs/web-api.md` section 6).

| Request | Answer |
|---|---|
| `POST /passcode/v1/resets/<request id>` (no body read) | `201`. The server stores `{DeviceID, DeviceName, RequestID, Created, Expires, Approved: false}` for 24 hours; `DeviceName` is the token's `device-desc`, or `reMarkable` |
| `GET /passcode/v1/resets/<request id>` | `200` with `{"DeviceID", "DeviceName", "RequestID", "Created", "Expires", "Approved"}` (times RFC 3339); `404` if unknown, expired or another user's |

- On approval the server sends `PasscodeResetApproved` (section 6.1) to the user's devices.
- Whether the tablet polls `GET`, waits for the notification, or both: **[open]**. Requests are kept in memory only (lost on restart). **(this server)**
- **(this server)** a second `POST` with the same request id answers `201` and replaces the stored request (new times, `Approved: false`), and the poster becomes its owner even when the id belonged to another user (#136). An empty id cannot reach the handler. **[code]** `internal/app/passcodestore/store.go` (`Create`)

### 9.2 Email (Share by email)

`POST /share/v1/email` (and the older `POST /api/v2/document`): a multipart form with `to` (one or more addresses), `from`, `subject`, `html` (the body) and `attachment` (files). **[code]** `handlers.go` (`sendEmail`, `emailForm`)

- `200`, no body, once the mail is sent.
- `500`, no body, when no mail server is set up (`RM_SMTP_SERVER`).
- `400` when the form, the `to` list or the sender cannot be parsed.
- `400 {"error": "cant open attachment"}`; `400 {"error": "cant send email"}` when sending fails.

**(this server)** how the mail is built and sent:
- **Sender:** the user's email from their profile when it parses as an address, else the form's `from`.
- **From override:** with `RM_SMTP_FROM` set, that address is the sender and the user's address becomes `Reply-To`.
- **Body:** cut at the first `<br>--<br>`, which drops the tablet's signature.
- **Server:** `RM_SMTP_SERVER` = `host:port` (no default port). Boolean settings accept `true`, `1`, `t`, ….
- **Connection:** implicit TLS by default; `RM_SMTP_NOTLS=true` for plain SMTP; `RM_SMTP_NOTLS=true` plus `RM_SMTP_STARTTLS=true` for STARTTLS (STARTTLS alone tries it inside the TLS connection). `RM_SMTP_INSECURE_TLS` skips certificate checks.
- **Login:** AUTH PLAIN with `RM_SMTP_USERNAME`/`RM_SMTP_PASSWORD` when set; Go refuses it on an unencrypted connection unless the host is `localhost`. `RM_SMTP_HELO` sets the greeting name, but fails together with STARTTLS (the greeting was already sent). An `RM_SMTP_FROM` that does not parse is ignored with a warning.
- **Message format:** `multipart/mixed`. The HTML part is labelled `quoted-printable` but written as is. Each attachment is base64, with its type plus `; charset="utf-8"` (`application/octet-stream` when the type is empty) and an RFC 2231 file name.
- The body cut at `<br>--<br>` happens only when that marker is not at the very start.

**[code]** `internal/email/smtp.go`, `internal/config/config.go`

### 9.3 Read on reMarkable and Print to E-Paper

Upload a PDF or EPUB from a browser extension or print driver. The new document goes to My Files. **[code]** `handlers.go` (`uploadDoc`, `uploadDocV2`, `saveUpload`, `extFromContentType`)

| Request | Body | Answer |
|---|---|---|
| `POST /doc/v2/files` | the file. Header `rm-meta`: base64 (standard alphabet, `=` padding) of `{"file_name": "<name without extension>"}`. `Content-Type`: exactly `application/pdf` or `application/epub+zip`, no parameters | `200`, no body |
| `POST /doc/v1/files` | multipart form: `meta` = `{"file_name": ...}` as JSON text, `file` = the file with its own `Content-Type` | `200`, no body |
| `OPTIONS /doc/v2/files` | — | `200` (needs the user token, so it does not serve a browser's CORS preflight) **(this server)** |

- The document's visible name is `file_name`; the content type picks the file type (PDF or EPUB).
  - When the user token has sync 1.5 scopes (`sync:tortoise`), the server makes a new document in the blob store (section 7.1) and sends `SyncComplete` to the user's other devices.
  - Otherwise (sync 1.0) it makes a new archive and metadata and sends `DocAdded`.
- Refusals, v2: `400` (no body) when `rm-meta` is missing, empty, not base64 or not JSON, or `Content-Type` is missing; `400 {"error": "unsupported content type"}` for any other type.
- Refusals, v1: `400 {"error": "not multiform"}` when the body is not multipart; `400` (no body) when `meta` is empty or not JSON, or no `file` part; `400 {"error": "unsupported content type"}` when the file part's type is missing or other; `400 {"error": "cant open attachment"}`.
- Both: `400 {"error": "can't upload"}` when storing fails (this server's `internalError`).
- **(this server)** `v1` without a `meta` field panics (index out of range). The router recovers and answers `500` (#136).

### 9.4 Integrations (tablet side)

The storage, messaging and calendar services set up in the web interface (`docs/web-api.md` section 7) appear on the tablet through these routes. **[code]** `handlers.go` (`integrations*`), `internal/integrations`, `internal/messages/messages.go`, `calendar.go`

| Request | Answer |
|---|---|
| `GET /integrations/v1/`, `GET /integrations/v2/instances` | `{"integrations": [{"added", "id", "issues", "name", "provider", "providerType", "userID"}]}`. **(this server)** `added` is always `0001-01-01T00:00:00Z`, `issues` always `""`, `userID` the server's user id; with no entries the list is `null` |
| `GET /integrations/v1/<int>/folders/<folder>`, `GET /integrations/v2/storage/<int>/folders/<folder>` | a folder (below); query `folderDepth` (default 1) |
| `GET .../files/<file>/metadata` (v1 and v2 storage) | `{"id", "name", "thumbnail", "sourceFileType", "providedFileType", "fileType"}` |
| `GET .../files/<file>` (v1 and v2 storage) | the file, `application/octet-stream`, with `Content-Length` |
| `POST .../files/<folder>?name=<name>&fileType=<ext>` (v1 and v2 storage) | body: the file, stored as `<name>.<fileType>` in the folder (`.`, `/`, `\` removed from both values). `200 {"id": "<new file id>"}` |
| `POST /integrations/v2/messaging/<int>/message` | multipart: `attachment` (a PNG image; other formats are refused) and `data` (`{"destinations": [...]}`). `200 {"id": ...}`; `400 {"error": ...}` when the body is not multipart, the image is missing or does not decode, `data` is missing, or sending fails (`"unable to send the message"`) |
| `GET /integrations/v2/calendars/<int>/events` | `{"retrievedAtUtc", "events": [{"id", "seriesId"?, "title", "startTimeUtc", "endTimeUtc", "lastModifiedTimeUtc", "startTime", "endTime", "locations"?, "responseStatus", "organizer"?, "attendees"?}]}`, events from now to 72 hours ahead (`events` is `null` when none). `…Utc` times end in `Z`; `startTime`/`endTime` carry the event's offset. A repeated event has `id` = `<uid>_<start, UTC>` and `seriesId` = its uid |

- **Folder:** `{"folderID", "id", "name", "path", "files": [...], "subFolders": [...]}`; `folderID` = `id`. **File:** `{"dateChanged", "fileExtension", "fileID", "fileType", "id", "name", "providedFileType", "supportedFileTypes", "size", "sourceFileType"}`. The root folder id is `root`. A `folderDepth` that is not a number counts as 0 and gives an empty listing. **[code]** `internal/integrations/integrations.go` (`visitDir`)
- **(this server)** for WebDAV, FTP and local folder:
  - ids are base64url with `=` padding of the item's path from the service root, starting with `/`;
  - only `.pdf` and `.epub` files are listed (lower case);
  - a file's `name` has no extension; `fileType` = `fileExtension` = the extension without its dot; `sourceFileType` = `providedFileType` = the MIME type; `supportedFileTypes` = `[MIME type]`;
  - a folder's `path` is always `""`; root names are `WebDav root`, `FTP root`, `LocalFS root`;
  - metadata keeps the extension in `name` and has an empty `thumbnail`;
  - an uploaded file's new id is the base64url of its path.
- **Calendar (ICS, this server):** the feed is fetched with a 30-second timeout and kept 5 minutes per URL; a feed that does not answer `200` gives `500`. **[code]** `internal/integrations/ics.go`
- **Provider names.** The tablet knows only reMarkable's own providers, so this server reports its services under those names **(this server)**:

  | Configured | `provider` | `providerType` |
  |---|---|---|
  | `webhook`, `slack` | `Slack` | `Messaging` |
  | `ftp`, `dropbox` | `Dropbox` | `Storage` |
  | `webdav` | `GoogleDrive` | `Storage` |
  | `google` | `GoogleDrive` | `google` |
  | `ics` | `IcsCalendar` | `Calendar` |
  | any other (`localfs`, …) | unchanged | unchanged |

  `slack` and `google` have no implementation: they are listed, but their routes answer `500`. `dropbox` is a stub: its listing is an empty root, metadata answers `200 null`, download fails with `500`, upload stores nothing and answers `{"id": ""}`. When an FTP server cannot be reached, every FTP route answers `500` (the handler panics, #136). Whether the tablet shows a `localfs` entry: **[open]**. **[code]** `fixProviderName`, `ProviderType`
- **Calendar filter.** Calendar entries are left out of the list when the `User-Agent` names `xochitl/<major>.<minor>` older than 3.27. **[code]** `supportsCalendarIntegration`
- **Errors (this server).** An unknown integration id, or one of the wrong kind, answers `500` on every route except the list (which answers `401` when the user cannot be read). In the messaging route a `data` value that is not JSON is not refused: `destinations` is then empty (#136).
- **Webhook.** The messaging integration forwards a multipart `POST` to its `Endpoint`, with `data` (re-encoded with only `destinations`, `null` when absent) and `attachment` (`reMarkable.png`, the image re-encoded as PNG). The webhook's answer body, as text, becomes the `id`; its HTTP status is not checked. **(this server)** **[code]** `webhook.go`

### 9.5 Other routes

| Request | Answer | Mark |
|---|---|---|
| `POST /analytics/v2/events` | `201 {"message": "Success"}`; no token needed | **[code]** |
| `POST /v1/reports`, `/v2/reports`, `/report/v1`, `/v2/events` | `200`, no body; no token needed | **[code]** |
| `POST /sync/reports/v1` | `200`; needs the user token | **[code]** |
| `GET /settings/v1/beta` | `{"enrolled": false, "available": true}`; no token needed | **[code]** |
| `POST /settings/v1/beta` | `200`; the body is logged | **[code]** |
| `POST /token/json/2/device/delete`, `/token/json/3/device/delete` | `204` with a valid device token, `401` otherwise (section 3.5) | **[code]** |
| `GET /service/json/1/<service>` | section 5 | **[code]** |

Handwriting (section 8), screen share and MQTT (section 10) are covered in pass 4b.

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
| 3.28 | Capture tool: an area circled on a page becomes an image placed in a notebook. Image blocks `0x0E`/`0x0F` are seen in a page from 3.28; that the Capture tool writes them is likely, not shown | **[docs]** [release notes](https://support.remarkable.com/articles/Knowledge/Release-notes-overview), [rmscene #54](https://github.com/ricklupton/rmscene/pull/54) |
| 3.29 | Items in the trash are deleted automatically after 30 days; text can be copied from PDF and EPUB in the apps | **[docs]** release summary, October 2026 ([templacity](https://templacity.com/?p=14786)); how the deletion shows on the wire: **[open]** |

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

Not part of the protocol; listed so data can be carried between implementations. **[code]** `internal/storage/fs/documents.go`, `userstorage.go`, `blobstore.go`, `viewerpositions.go`

```
<DATADIR>/users/<user id>/
  .userprofile        the user profile (YAML, keys below)
  .tree               cache of the library tree (JSON); can be deleted, it is rebuilt from the blobs
  .viewer.json        the web viewer's last page per document (JSON, {"positions": {"<docid>": {"page", "at"}}}, at in Unix ms); never synced; can be deleted (#162)
  .ui-settings.json   the web app's look and layout (JSON as the web app sent it: {"use", "preset"}, one theme and a layout per kind of screen); never synced; can be deleted (LAB step 5g)
  .cache/             rendered PDFs of sync 1.0 documents (<id>-annotated.pdf)
  sync/               sync 1.5 blobs, one file per SHA-256 hex name
  sync/root           the current root hash (text)
  sync/.root.history  one line per root move (section 4.5)
  <docid>.metadata    sync 1.0: the metadata object of section 5 (its 12 keys, JSON)
  <docid>.zip         sync 1.0: the document archive, stored as sent
  .trash/             sync 1.0: deleted metadata and archives, moved here, never removed
```

`.userprofile` keys (YAML; Go field names in lower case) **[code]** `internal/model/user.go`:
- `id`, `email`, `emailverified`, `password` (`$argon2id$v=19$m=3072,t=5,p=4$<salt>$<hash>`), `name`, `nickname`, `givenname`, `familyname`, `createdat`, `updatedat`, `isadmin`, `sync15` (true: sync 1.5; false: sync 1.0), `additionalscopes` (list, added to the user token's scopes), `integrations`.
- Each integration: `id`, `provider` (`webdav`, `ftp`, `dropbox`, `localfs`, `webhook`, `ics`), `name`, and the settings the provider uses: `username`, `password`, `address`, `activetransfers`, `insecure`, `accesstoken`, `path`, `endpoint` (left out when empty).
- Passwords of integrations are stored as plain text.

## Gaps

Tracked in #105. To be filled as work touches each area. Each needs a capture from a real tablet unless stated.
- [ ] Passcode reset: whether the tablet polls `GET /passcode/v1/resets/<id>`, waits for the notification, or both (section 9.1).
- [ ] Integrations: whether the tablet shows a `localfs` entry; which `fileType` values it sends on upload (section 9.4).
- [ ] Sync 1.0: the order of requests in a sync, and whether any firmware still in use speaks it (section 5).
- [ ] Order of requests in a full sync (cold start, incremental, after `412`), and how xochitl merges.
- [ ] Which of `/sync/v3/*`, `/sync/v4/root`, signed URLs each firmware uses.
- [ ] What the tablet sends in `check-files` and what it does with a non-empty answer.
- [x] `.rm` v6 field layout of the blocks this server reads (section 7.3, pass 2).
- [ ] `.rm` v6 layout of the skipped blocks: migration info, text item, tombstone, author ids, page info, scene info; the glyph item type byte.
- [ ] Strokes: whether an empty item tells an erase from an undo, or who removed the stroke; what the tablet writes when a selection is moved, scaled or recoloured; width against pressure for the other pens and thicknesses (section 7.3.4).
- [ ] `.pagedata`, `.highlights`, `.thumbnails` layout, other files the tablet writes; the tablet's own `.rmdoc`.
- [ ] `.content`: order of `cPages.pages` relative to `idx`; keys of `.metadata` beyond those listed.
- [ ] Paragraph format: the meaning of tags 2 and 3 after the style; why the tablet deleted another program's inline bold and italic items; anchor types other than 1 and 2 (sections 7.3.4, 7.3.6).
- [ ] Text pieces: whether the tablet keeps the links of a piece it already has, seen in a page saved by the tablet after its links were corrected (section 7.3.5).
- [ ] `.rmdoc` import: whether an entry for a folder keeps a document off the tablet; if so, import should leave such entries out (section 7.5).
- [ ] What the tablet shows when groups are anchored to deleted line breaks (section 7.3.6).
- [ ] How the tablet lays out typed text (font metrics, line breaks), which anchored groups depend on.
- [ ] Deletion and the tablet's own restore as seen on the wire.
- [ ] Passcode reset, integrations and calendar request and response bodies.
- [ ] Screen share: full message sequence between tablet, server and viewer; pixel format.
- [ ] Notification socket: the server side is written down (section 6.1); the tablet's reconnect and polling behaviour is not.
- [ ] Which root index schema (3 or 4) each firmware accepts (section 4.2).
- [ ] What the tablet expects in a document entry's size field (section 4.2).
- [ ] Which token claims the tablet reads (section 3.3).
- [ ] Desktop and mobile apps: differences from the tablet.
- [ ] Colour ids 14–16 on the Paper Pro: highlight yellow/blue/pink or blue/orange/grey (section 7.3.6).
- [ ] Scale on PDF pages: 227 or 226 units per inch, and whether the crop box's top centre is (0, 0) (section 7.3.6).
- [ ] Image blocks `0x0E`/`0x0F`: byte layout, where the PNG is stored, whether the Capture tool writes them (section 7.3.4).
- [ ] How firmware 3.29's automatic trash deletion appears in the sync data.
