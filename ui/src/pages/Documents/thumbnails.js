// Page-1 thumbnails drawn in the browser (issue 23), shared through the server (issue 91).
// The tablet does not upload its own thumbnails, so: ask the server for page 1 only,
// draw it with pdf.js (already loaded for the viewer), keep a small JPEG in the
// browser's cache, keyed by document and modification time.
import { pdfjs } from "react-pdf";
import apiservice from "../../services/api.service";

export const THUMB_MAX_BYTES = 20 * 1024 * 1024; // larger documents keep their icon
const WIDTH = 240; // px, enough for the grid at 2x
const CACHE = "rmfc-thumbnails-v1";
const PARALLEL = 2; // documents fetched at the same time

const pending = [];
let running = 0;
const inflight = new Map(); // key -> Promise<string | null>

const keyOf = (id, modified) => `/thumbnails/${id}?m=${encodeURIComponent(modified || "")}`;

async function openCache() {
  try {
    return typeof caches !== "undefined" ? await caches.open(CACHE) : null;
  } catch {
    return null; // no Cache API (private mode, old browser): draw every time
  }
}

async function draw(id) {
  const blob = await apiservice.download(id, null, "1");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  try {
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: WIDTH / base.width });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
  } finally {
    doc.destroy();
  }
}

const thumbUrl = (id) => `/ui/api/documents/${encodeURIComponent(id)}/thumbnail`;

async function fetchShared(id) {
  try {
    const r = await fetch(thumbUrl(id));
    return r.ok ? await r.blob() : null;
  } catch {
    return null;
  }
}

// give the server a copy so other devices do not draw it again; failure is harmless
function share(id, jpeg) {
  fetch(thumbUrl(id), { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: jpeg }).catch(() => {});
}

async function load(id, modified) {
  const cache = await openCache();
  const key = keyOf(id, modified);
  const hit = cache && (await cache.match(key));
  if (hit) return URL.createObjectURL(await hit.blob());
  // made earlier by this or another device and kept by the server (#91)
  let jpeg = await fetchShared(id);
  if (!jpeg) {
    jpeg = await draw(id);
    if (!jpeg) return null;
    share(id, jpeg);
  }
  if (cache) {
    // drop thumbnails of older versions of this document
    for (const req of await cache.keys()) {
      if (new URL(req.url).pathname === `/thumbnails/${id}`) await cache.delete(req);
    }
    await cache.put(key, new Response(jpeg, { headers: { "Content-Type": "image/jpeg" } }));
  }
  return URL.createObjectURL(jpeg);
}

function next() {
  while (running < PARALLEL && pending.length) {
    const job = pending.shift();
    running++;
    load(job.id, job.modified)
      .then(job.resolve, () => job.resolve(null))
      .finally(() => {
        running--;
        next();
      });
  }
}

// object URL of the thumbnail, or null when it cannot be made
export function getThumbnail(id, modified) {
  const key = keyOf(id, modified);
  if (!inflight.has(key)) {
    inflight.set(
      key,
      new Promise((resolve) => {
        pending.push({ id, modified, resolve });
        next();
      })
    );
  }
  return inflight.get(key);
}
