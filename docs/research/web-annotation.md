# Research: edit documents from the web viewer

Issue: #148. Written 2026-12-04. Status: research, nothing approved for building.

Question: can the web viewer edit a document as the tablet does (strokes, PDF text highlights, typed text), with the result visible on the tablet after sync?

Marks follow `docs/protocol.md`: **[code]** read from this repository, **[docs]** from a linked source, **[captured]** seen on the tablet, **[open]** not known. **[inferred]** is reasoning with no source.

---

## 1. Answer

| Question | Answer |
|---|---|
| Edit from the browser "as on the tablet" | Partly. Adding strokes, adding text highlights, page and tag edits: feasible. Editing existing typed text and live co-editing: not realistic |
| Does xochitl load `.rm` v6 pages written elsewhere | Yes **[docs]**: fresh pages, typed-text pages written over SSH, strokes appended after the existing page bytes (§4) |
| Can this server write `.rm` v6 today | No. `internal/rmscene` only reads **[code]** |
| How a web edit reaches the tablet | New blobs, root update and sync notification, as other web changes do (`docs/protocol.md` 4.6) **[code]**. How xochitl merges a page that changed on both sides: **[open]**, same gate as #15 |
| Handwriting conversion without MyScript | No. xochitl needs Wi-Fi and an account; this server relays to MyScript (`docs/protocol.md` 8) |

## 2. What xochitl does (Paper Pro)

| Area | Feature | Firmware | Stored in | Reach from the web |
|---|---|---|---|---|
| Ink | Writing tools, colours, shader blending | 3.x | `.rm` line items | Writer needed |
| Ink | Shapes (hold at the end of a stroke) | 3.x (Jan 2025) | Line items **[inferred]** | Reader already |
| Ink | Green, yellow, cyan, magenta; new greys | 3.28 | Colour ids | Unknown ids must not break the reader |
| Selection | Lasso, strike-through select, move, resize, copy, paste | 3.x | Result in the scene; undo history not stored **[inferred]** | Moving existing items = tombstones + new items |
| Layers | Several per page | 3.x | Tree nodes, group items | Reader (see #131) |
| Typed text | Keyboard and Type Folio text, styles | 3.3+ | Root text, CRDT sequence | Read: yes. Write: a new page only |
| PDF/EPUB | Text highlight with colour | 3.x | Glyph items (block `0x03`) | Phase D |
| PDF | Contrast filter | 3.16+ | Display only | #13 |
| PDF/EPUB | Copy text from PDF/EPUB in apps; trash emptied after 30 days | 3.29 | — | — |
| Capture | Circle an area, it becomes an image to paste | 3.28 | Image blocks `0x0E`, `0x0F` | Reader must skip them |
| Organisation | Document and page tags | 3.x | `.content` `tags`, `pageTags` | #97 |
| Organisation | Template per page | 3.x | `cPages.pages[].template` | JSON edit |
| Pages | Insert, delete, reorder | 3.x | `cPages.pages[]` | #18 |
| Conversion | Handwriting to text | 3.10+ | MyScript via the cloud | #27, #96 |

Sources: [product page](https://remarkable.com/en-US/products/remarkable-paper/pro/details/features), [release notes](https://support.remarkable.com/articles/Knowledge/Release-notes-overview), [3.28](https://www.notebookcheck.net/Latest-reMarkable-update-introduces-new-tools-reading-enhancements-and-more.1389613.0.html), [3.29](https://templacity.com/?p=14786), [handwriting conversion](https://support.remarkable.com/articles/Knowledge/Using-reMarkable-without-a-subscription).

## 3. Formats: what is new beyond `docs/protocol.md` 7

### 3.1 `.content`

- Page order is `idx` (byte-wise string sort), not the position in the array. Deleted pages stay as entries. `pageTags` can be objects. **[docs]** [jswent/rmfakecloud #2](https://github.com/jswent/rmfakecloud/pull/2), [remarkable-utils #26](https://github.com/CarlSchader/remarkable-utils/pull/26)
- Page fields seen: `id`, `idx`, `modifed`, `redir`, `scrollTime`, `template`, `verticalScroll`. A typed model that drops unknown fields loses data when it writes the file back. **[docs]** [go-remarkable-cloud #4](https://github.com/alexgorbatchev/go-remarkable-cloud/issues/4). `internal/rmscene/content.go` models `id`, `idx`, `modifed` only **[code]**: fine for reading, not for writing.
- `cPages.uuids` holds the author UUIDs that writers reuse for new `.rm` content. **[docs]** [remarkable-mcp (wallforfry) #2](https://github.com/wallforfry/remarkable-mcp/pull/2)

### 3.2 `.rm` v6

- Block types beyond `0x00`–`0x09`: `0x0D` scene info (read and skipped today **[code]** `scene_stream.go:99-100`), `0x0E`/`0x0F` image info and placement (3.28). **[docs]** [rmscene](https://github.com/ricklupton/rmscene), [rmscene #54](https://github.com/ricklupton/rmscene/pull/54)
- Glyph range (highlight): `start` (optional), `length`, `color`, `text`, `rects[]`, optional `color_rgba`. **[docs]** [remarkable-cli rm](https://pkg.go.dev/github.com/itsfabioroma/remarkable-cli/pkg/encoding/rm). The stored text has no whitespace at line breaks. **[docs]** [remarkable2zotero](https://github.com/jamessmithies/remarkable2zotero)
- Paper Pro colour: highlighter and shader colour as little-endian BGRA after tag `0x84 0x01`. **[docs]** [go-rmscene](https://pkg.go.dev/github.com/alexgorbatchev/go-rmscene). Selection highlights use palette ids 14, 15, 16 (blue, orange, grey) with a black `color_rgba` placeholder. **[docs]** [tagged-sync #268](https://github.com/thomas-hochbichler/obsidian-remarkable-tagged-sync/pull/268)
- Language-neutral spec: Kaitai `rmv6.ksy`. **[docs]** [remarkable_file_format](https://github.aipraa306.workers.dev/YakBarber/remarkable_file_format)

### 3.3 Coordinates on PDF pages

- 227 `.rm` units per inch of the page; x = 0 at the page centre, y = 0 at the top; apply `/Rotate` first. **[docs]** [remarkling #23](https://github.com/derfred/remarkling/pull/23)
- Fitted on 40+ highlights: 0.3172 pt per unit (= 72/227), x from the page centre, same on A4, Letter and EPUB. **[docs]** [ccpvault00/rmfakecloud #2](https://github.com/ccpvault00/rmfakecloud/pull/2)
- One project uses 226 and lists rotated, landscape and non-A4/Letter pages as untested. **[docs]** [zotero-reMarkable-plugin](https://github.com/onirob/zotero-reMarkable-plugin)
- PDF point (origin bottom left, crop box `cx, cy, W, H`) to `.rm`:
  - `rm_x = (pdf_x - cx - W/2) * 227/72`
  - `rm_y = (cy + H - pdf_y) * 227/72`
- Notebook pages on the Paper Pro: unit-to-pixel scale **[open]** (V6).

## 4. Pages written outside the tablet

| Case | Result | Source |
|---|---|---|
| Typed-text page made with rmc, written over SSH on a Paper Pro, xochitl restarted | Loads in about 10 s and stays. Replaces the whole page | [papier-abgleich #7](https://github.com/smlfg/papier-abgleich/issues/7) |
| Strokes appended: existing page bytes kept as a prefix, new blocks after; author UUID from `cPages.uuids`; blank layer added when the page has no `.rm` | Works on a Paper Pro, through the cloud | [remarkable-mcp (wallforfry) #2](https://github.com/wallforfry/remarkable-mcp/pull/2) |
| Strokes with CRDT author 0 | The tablet deletes them and redraws them under its own author when the page is next edited | same |
| Fresh pages from a Swift writer | Accepted | [rmlines-swift](https://github.com/altessa-s/rmlines-swift) |
| Notebooks with real strokes (rmink, drawj2d) | Uploaded as `.rmdoc`; strokes editable on the tablet | [rmink](https://pypi.org/project/rmink/), [drawj2d](https://sourceforge.net/p/drawj2d/wiki/reMarkable) |
| Zotero plugin | Does not write `.rm`; draws annotations into the PDF | [zotero-reMarkable-plugin](https://github.com/onirob/zotero-reMarkable-plugin) |

Rules that follow:

1. Append only. Keep the page bytes and add blocks after them; never re-encode a parsed page. **[inferred]**
2. Use the document's author UUID from `cPages.uuids`, never author 0.
3. New item ids above the highest existing id for that author. **[inferred]**
4. A web edit and a tablet edit to the same page between two syncs is the #15 case. No page write ships before #15 has an answer.

## 5. Related projects

| Project | Language | What it gives this work |
|---|---|---|
| [rmscene](https://github.com/ricklupton/rmscene) | Python | Reference reader and writer; test files (MIT). Source of `internal/rmscene` via rmc-go |
| [rmc](https://github.com/ricklupton/rmc) | Python | Rendering; Markdown to a typed-text page |
| [go-rmscene](https://pkg.go.dev/github.com/alexgorbatchev/go-rmscene) | Go | Paper Pro colour decoding |
| [rmlines-swift](https://github.com/altessa-s/rmlines-swift) | Swift | Writer layout; counts unread blocks instead of failing |
| [remarkable-mcp (wallforfry)](https://github.com/wallforfry/remarkable-mcp/pull/2) | Python | Append algorithm, author handling, duplicate guard on retry |
| [rm-mcp](https://pypi.org/project/rm-mcp/) | Python | One commit per batch, based on the version read |
| [ccpvault00/rmfakecloud](https://github.com/ccpvault00/rmfakecloud/pull/2) | Go | v6 strokes and highlights drawn as SVG in the web viewer; coordinate fit |
| [jswent/rmfakecloud](https://github.com/jswent/rmfakecloud/pull/2) | Go | `.content` v1/v2, `idx` order, deleted pages |
| [zotero-reMarkable-plugin](https://github.com/onirob/zotero-reMarkable-plugin) | TypeScript | Tablet-to-PDF annotation mapping; conflict review; recovery copies |
| [remarkable-bridge](https://community.obsidian.md/plugins/remarkable-bridge) | TypeScript | rmscene port checked on hundreds of pages |
| [RCU](https://www.davisr.me/projects/rcu) | Python | Real PDF highlight annotations; Markdown to native text |
| [drawj2d](https://sourceforge.net/p/drawj2d/wiki/reMarkable), [rmink](https://pypi.org/project/rmink/) | Java, Python | Make test pages with known strokes |

## 6. Shape of the work (for approval, not approved)

Server (`internal/`):

| Piece | Where | Note |
|---|---|---|
| Scene as JSON for one page | `GET /ui/api/documents/:docid/pages/:pageid/scene` | Lines, glyph ranges, text, layers; built on `internal/rmscene` |
| Fix reader gaps | `internal/rmscene` | #131; keep unknown blocks as bytes; colour ids 14–16 |
| Append writer | `internal/rmscene/writer.go` | New blocks after the original bytes; author from `cPages.uuids` |
| Page write | `POST /ui/api/documents/:docid/pages/:pageid/strokes`, `.../highlights` | Version check on the page blob hash; one `updateTree`; sync notification |
| `.content` passthrough | `internal/storage/models` | Write back every field read |

Web interface (`ui/src/pages/Documents/File.jsx`):

| Piece | Note |
|---|---|
| Overlay | SVG layer over each `react-pdf` page, drawn from the scene JSON |
| Pen tool | Pointer events to points in `.rm` units (§3.3), sent on Save, not live |
| Highlight tool | Needs the text layer: `renderTextLayer` is `false` today **[code]** `File.jsx:394`. pdf.js text items give positions per run, not per character **[inferred]**; character boxes need measuring |

Order:

| Step | Content | Done when |
|---|---|---|
| 0 | Tablet probe (§7), #15 answered | V1–V8 recorded in `docs/protocol.md` |
| 1 | Scene JSON + overlay (read only) | Overlay matches the tablet on 3 pages, A4 and Letter |
| 2 | Append writer + stroke tool | Web strokes show on the tablet after sync; can be erased and moved there; not redrawn |
| 3 | Highlight tool | Highlight covers the right words on the tablet, A4 and Letter |
| Parked | Typed-text editing, moving tablet strokes from the web, image blocks | — |

## 7. Tablet probe

Throwaway PDF named `rmm-probe`: two highlights (one yellow, one by selection gesture), two pen strokes, one page tag, one inserted blank page. Then read the files from the server's storage or over SSH (`ssh root@10.11.99.1`):

```sh
cd /home/root/.local/share/remarkable/xochitl
grep -l '"visibleName": "rmm-probe"' *.metadata
cat <doc-uuid>.content
ls -la <doc-uuid>/
head -c 43 <doc-uuid>/<page-uuid>.rm; echo
```

| # | Question | Record |
|---|---|---|
| V1 | `formatVersion` on 3.27.1 | value |
| V2 | `cPages.uuids` present | author UUIDs |
| V3 | `pageTags` shape | exact JSON |
| V4 | Highlight colour on the Paper Pro | palette id or BGRA extra data |
| V5 | Coordinate scale | highlight rectangles against the PDF text: 227 or 226 |
| V6 | Notebook page scale on the Paper Pro | x/y range of a stroke drawn edge to edge |
| V7 | A page changed on the server and on the tablet between syncs | result (#15) |
| V8 | Firmware support | asivery/rmfakecloud states sync tested up to 3.20 ([readme](https://github.com/asivery/rmfakecloud)); this tablet syncs on 3.27.1 (`docs/protocol.md` 11) |

## 8. Risks

| Risk | Answer |
|---|---|
| New firmware adds blocks or colours (3.28 did both) | Keep unknown blocks as bytes; refuse to write to a page with a newer block version than known |
| Item id clash with the tablet | Ids above the highest per author; document author UUID |
| Data lost by re-encoding | Append only |
| Same page changed on web and tablet | Version check; wait for #15 |
| One person knows the parser | Tests on real files; this document and `docs/protocol.md` as the spec |
