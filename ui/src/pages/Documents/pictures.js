import { useEffect, useRef, useState } from "react";
import { pdfjs } from "react-pdf";

import turns from "./drawTurns";

// Page pictures (plan step PP2, #283): a small picture of one page, drawn once by the PDF
// engine off screen and held, compressed, for as long as the document is open. What the
// page thumbnails are shown from: a thumbnail is an image, not a page of the page area.
// Nothing is kept after the document is closed and nothing goes to the server (#285).

// The picture's longer side in CSS px: the largest thumbnail the layout allows (180 px
// across an A4 box, schema.js SIZES and thumbBox), so a picture is never stretched up. In
// the screen's own dots up to a density of 2.
export const PICTURE = 256;
const QUALITY = 0.8;

// draws page `n` of an open PDF: { promise: the picture, a JPEG as a data address; stop() }
function drawPage(pdf, n) {
  let task = null;
  let stopped = false;
  const promise = (async () => {
    const page = await pdf.getPage(n);
    if (stopped) throw new Error("stopped");
    const own = page.getViewport({ scale: 1 });
    const dots = PICTURE * Math.min(window.devicePixelRatio || 1, 2);
    const viewport = page.getViewport({ scale: dots / Math.max(own.width, own.height) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    try {
      task = page.render({ canvasContext: canvas.getContext("2d", { alpha: false }), viewport });
      await task.promise;
      // the engine keeps a heavy page's unpacked images for 5 s after drawing it; 44 scans
      // drawn together were all held together (3.4 GB). Told to, it lets go at once; it
      // does nothing while the same page is being drawn elsewhere.
      page.cleanup();
      // at once, not `toBlob`: its answer waits behind the next drawing's work, and the
      // turn with it
      return canvas.toDataURL("image/jpeg", QUALITY);
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  })();
  return {
    promise,
    stop() {
      stopped = true;
      task?.cancel();
    },
  };
}

// page by page (design DC): the page is its own small PDF, loaded for its picture and
// closed after; the browser keeps the answer, so the page area does not ask again
function drawOwnPage(source, entry) {
  const loading = pdfjs.getDocument({ url: source.url(entry), ...source.options });
  let inner = null;
  let stopped = false;
  const promise = (async () => {
    try {
      const pdf = await loading.promise;
      if (stopped) throw new Error("stopped");
      source.arrived(entry);
      inner = drawPage(pdf, 1);
      return await inner.promise;
    } finally {
      loading.destroy();
    }
  })();
  return {
    promise,
    // also ends a load still under way
    stop() {
      stopped = true;
      inner?.stop();
      loading.destroy();
    },
  };
}

// The pictures held for one open document: page key -> the picture (a data address). Held
// from `open()` to `drop()`, which lets go of all of them; a picture that arrives after
// the document was left is not kept. A drawing that failed is not held: it is tried again
// (usePicture).
export function makePictures() {
  const held = new Map();
  let holding = false;
  return {
    get: (key) => held.get(key),
    keep(key, picture) {
      if (holding) held.set(key, picture);
    },
    open() {
      holding = true;
    },
    drop() {
      holding = false;
      held.clear();
    },
  };
}

// which picture: the export, the page's number in that PDF; page by page, the page's
// address (it changes when the tablet writes on the page, so the picture does too)
function keyOf(source, n) {
  if (!source.list) return `${source.pdf.fingerprints[0]}/${n}`;
  const entry = source.list[n - 1];
  return entry && !entry.unreadable ? source.url(entry) : null;
}

// The picture of page `n` (`url`: what an image shows) once drawn, false when the page
// cannot be drawn, null before. It is drawn only while `want` (the thumbnail is near the
// window), when its turn comes (drawTurns.js): after the pages, two at a time, those `seen`
// (on screen) first. A drawing that failed is tried again when the thumbnail is wanted
// again (scrolled back to, Thumbnails opened again): a failed request can pass the next
// time. `state` is what the thumbnail is doing, for the tests: "waiting", "drawing",
// "drawn", "failed", or "" when not wanted yet.
export function usePicture(pictures, source, n, want, seen) {
  const key = keyOf(source, n);
  const have = key === null ? undefined : pictures.get(key);
  const [drawing, setDrawing] = useState(null); // the key being drawn
  const [failed, setFailed] = useState(null); // the key whose drawing failed, while wanted
  if (!want && failed) setFailed(null);
  const [, again] = useState(0);
  const job = useRef(null);
  const cannot = key === null || failed === key;
  const asked = want && !cannot && have === undefined;
  useEffect(() => {
    if (!asked) return undefined;
    let live = true;
    let run = null;
    const mine = turns.small(() => {
      if (live) setDrawing(key);
      run = source.list ? drawOwnPage(source, source.list[n - 1]) : drawPage(source.pdf, n);
      run.promise
        .then(
          (picture) => pictures.keep(key, picture),
          (error) => {
            if (!live) return; // stopped: no longer wanted, drawn when asked for again
            // the tablet wrote on the page since the list was sent: the list is asked for
            // again (File.jsx), and the page's new address gets its own picture
            if (error?.status === 409) source.changed(source.list[n - 1]);
            setFailed(key);
          },
        )
        .finally(() => {
          mine.done();
          if (live) {
            setDrawing(null);
            again((x) => x + 1);
          }
        });
    }, seen ? 0 : 1);
    job.current = mine;
    return () => {
      live = false;
      job.current = null;
      run?.stop();
      mine.done();
    };
  }, [asked, key]);
  useEffect(() => {
    job.current?.rank(seen ? 0 : 1);
  }, [seen]);
  const state = have ? "drawn" : cannot ? "failed" : !asked ? "" : drawing === key ? "drawing" : "waiting";
  return { url: have || (cannot ? false : null), state };
}
