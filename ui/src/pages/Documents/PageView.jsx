import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Document, Page } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";

import { fitScale, pageSize, shown, spreadSize, viewStart, UNIT } from "./zoom";
import viewer from "./Viewer.module.scss";
import turns from "./drawTurns";

// The pages of a document: one page, two side by side (spread), or all of them one below
// the other (continuous, only the pages near the window drawn). Sizes and fit come from
// zoom.js; `zoom` 1 is the page's real size.
//
// Where the pages come from is the `source` (File.jsx makes it), of one of two kinds:
// - the export: { pdf }, one PDF holding every page, inside react-pdf's <Document>. Used
//   for PDFs, EPUBs and every document the server does not give page by page.
// - page by page (design DC, step DC2): { list, url, options, changed, ahead }. `list` is
//   the notebook's page list (id, width, height, version per page); each page is asked for
//   on its own, as its own small PDF, only when it is shown.

const GAP = 8; // px between pages (also in Viewer.module.scss)

// A page's own box and rotation in the export (pdf.js), asked for once per document and
// page, and only when needed (a page near the window, the page shown, the pages next to it).
const infos = new WeakMap(); // pdf -> { asked: Map(n -> promise), known: Map(n -> info) }
function store(pdf) {
  let s = infos.get(pdf);
  if (!s) infos.set(pdf, (s = { asked: new Map(), known: new Map() }));
  return s;
}
function askInfo(pdf, n) {
  const s = store(pdf);
  if (!s.asked.has(n)) {
    s.asked.set(n, pdf.getPage(n).then((p) => {
      const info = { view: p.view, rotate: p.rotate || 0 };
      s.known.set(n, info);
      return info;
    }));
  }
  return s.asked.get(n);
}

// page by page: the page list already holds every page's size
const listed = new WeakMap(); // page list entry -> info
function listInfo(entry) {
  if (!entry) return null;
  let info = listed.get(entry);
  if (!info) listed.set(entry, (info = { view: [0, 0, entry.width, entry.height], rotate: 0 }));
  return info;
}

// the largest page box of the document, for both turns of the view (upright, and turned
// by 90°), each page with its own rotation. Continuous and two pages have one zoom for
// every page, so a fit must make the widest and the tallest page fit (#169). Returns null
// until known, { box: null } when no page could be read, else { box } for `rotation`.
// The export: read once per document by asking every page. Page by page: worked out from
// the page list at once, without asking for any page.
export function useLargestPage(source, pages, rotation, want) {
  const { pdf, list } = source;
  const [found, setFound] = useState(null); // { pdf, upright, turned }
  const max = (all, turn) => all.reduce((m, info) => {
    const s = pageSize(info.view, info.rotate + turn);
    return m ? { width: Math.max(m.width, s.width), height: Math.max(m.height, s.height) } : s;
  }, null);
  const fromList = useMemo(() => {
    if (!list) return null;
    const all = list.map(listInfo);
    return { upright: max(all, 0), turned: max(all, 90) };
  }, [list]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!pdf || !want || !pages || found?.pdf === pdf) return;
    let live = true;
    Promise.allSettled(Array.from({ length: pages }, (_, i) => askInfo(pdf, i + 1))).then((all) => {
      if (!live) return;
      const got = all.filter((r) => r.status === "fulfilled").map((r) => r.value);
      setFound({ pdf, upright: max(got, 0), turned: max(got, 90) });
    });
    return () => {
      live = false;
    };
  }, [pdf, pages, want, found]); // eslint-disable-line react-hooks/exhaustive-deps
  const sizes = list ? fromList : found && found.pdf === pdf ? found : null;
  if (!sizes) return null;
  return { box: (((rotation % 360) + 360) % 180 === 90 ? sizes.turned : sizes.upright) };
}

// the info of page n once known; `want` false only reads what is already known
export function usePageInfo(source, n, want = true) {
  const { pdf, list } = source;
  const known = list ? listInfo(list[n - 1]) : pdf && n ? store(pdf).known.get(n) : null;
  const [, setFound] = useState(0);
  useEffect(() => {
    if (!pdf || !n || !want || known) return;
    let live = true;
    askInfo(pdf, n).then(() => live && setFound((x) => x + 1));
    return () => {
      live = false;
    };
  }, [pdf, n, want, known]);
  return known || null;
}

// shown in place of a page that could not be shown. Not a live region: in continuous or
// the thumbnails several pages can fail at once, and each would be announced.
export const failed = <p className={viewer.pagefail}>This page could not be shown</p>;

// where the last finished drawing sits while the page is drawn again (plan step PP1): in
// the middle of the page's new box, over the new drawing, turned by what the rotation
// changed and stretched to fill it. `old` and `now`: { turn (degrees), box (px) }.
function stretched(old, now) {
  const by = (((now.turn - old.turn) % 360) + 360) % 360;
  const k = by % 180 === 0 ? now.box.width / old.box.width : now.box.width / old.box.height;
  return { width: old.box.width, height: old.box.height, transform: `translate(-50%, -50%) rotate(${by}deg) scale(${k})` };
}

// One page of the page area at a zoom and rotation; `near` false draws only its box
// (continuous: pages far from the window), sized from `estimate` until its own size is
// known. The same for the export and page by page (there the page is its own small PDF,
// asked for when it is drawn: page 1 of a <Document> of its own).
//
// Drawing (plan step PP1, #283):
// - A drawing is one zoom and rotation of one page: react-pdf makes a new canvas for each
//   and hides it until it is drawn, inside a box it paints white. The page's last finished
//   drawing stays on top of that box until the new one is drawn (`stretched`;
//   Viewer.module.scss, .oldpic over .newpic), so the page is never empty while it is
//   drawn again. The old canvas itself stays: nothing is copied. Another page is another
//   drawing: the page left is not shown over the page turned to.
// - From the moment a drawing is wanted until it is drawn, has failed or is taken away,
//   the page holds a turn (drawTurns.js): no thumbnail's picture starts meanwhile.
//
// Page by page: a page the server marks as unreadable is not asked for; a page that fails
// shows a line in its place and the other pages are not affected. "Changed" (409: the
// tablet wrote on the page since the list was sent) asks File.jsx for the page list again
// (once per page). `onSettled` tells the page area that this page has arrived or failed
// (it then asks for the next pages ahead, so that they never compete with the page shown).
export function PdfPage({ source, n, zoom, rotation = 0, near = true, estimate, className, onSettled, ...props }) {
  const info = usePageInfo(source, n, near);
  const turn = info ? (info.rotate + rotation) % 360 : rotation;
  const size = info ? pageSize(info.view, turn) : estimate;
  const px = size && shown(size, zoom);
  const box = px && { width: Math.floor(px.width), height: Math.floor(px.height) };

  const entry = source.list ? source.list[n - 1] : null;
  const unreadable = !!source.list && (!entry || entry.unreadable);
  const id = source.list ? (entry ? source.url(entry) : "") : n; // which page
  // the screen's density is part of a drawing: react-pdf draws again by itself when it
  // changes, so each drawing is given its own
  const dpr = window.devicePixelRatio || 1;
  const now = near && info && !unreadable ? { key: `${id}@${zoom}/${turn}@${dpr}`, id, scale: zoom * UNIT, turn, box, dpr } : null;

  // What the box holds of the page it shows: `done`, the drawing last finished, whose
  // canvas is still in the box; `lost`, what failed: a drawing (its key; another zoom
  // tries again) or the page's own PDF (page by page: "pdf"; nothing is drawn until the
  // page's address changes). Another page, or nothing drawn (far from the window): the
  // canvas is gone, so nothing is held. A page turned back to is drawn again, as any other.
  const [kept, setKept] = useState({ id, done: null, lost: null });
  const held = now && kept.id === id ? kept : { id, done: null, lost: null };
  if (held !== kept && (kept.done || kept.lost || kept.id !== id)) setKept(held);
  const old = held.done && held.done.key !== now.key ? held.done : null;
  const busy = !!now && held.done?.key !== now.key && held.lost !== now.key && held.lost !== "pdf";
  const wanted = busy ? now.key : null;
  useEffect(() => (wanted ? turns.page() : undefined), [wanted]);
  // of the page this box shows now: a drawing that ends after its page has left changes nothing
  const drawn = (l) => setKept((k) => (k.id === l.id ? { ...k, done: l } : k));
  const failedAt = (l, what) => setKept((k) => (k.id === l.id ? { ...k, lost: what } : k));

  useEffect(() => {
    if (unreadable) onSettled?.(entry);
  }, [entry, unreadable]); // eslint-disable-line react-hooks/exhaustive-deps

  const layers = now && [old, now].filter(Boolean).map((l) => (
    <div key={l.key} className={l === old ? viewer.oldpic : viewer.newpic} style={l === old ? stretched(old, now) : undefined} aria-hidden={l === old || undefined}>
      <Page pageNumber={source.list ? 1 : n} scale={l.scale} rotate={l.turn} devicePixelRatio={l.dpr} renderAnnotationLayer={false} renderTextLayer={l !== old} loading=""
        onRenderSuccess={() => drawn(l)} onRenderError={() => failedAt(l, l.key)} onLoadError={() => failedAt(l, l.key)} />
    </div>
  ));
  return (
    <div className={`${viewer.pageslot} ${className || ""}`} style={box} data-page={n} data-drawing={busy ? "" : undefined} {...props}>
      {unreadable && near && info && failed}
      {layers && (source.list
        // `key`: another page is another PDF, so it gets a <Document> of its own. Without
        // it, react-pdf would swap the file under a <Page> that still holds the previous
        // PDF, and drawing would reach into a PDF that has just been closed (a crash on a
        // quick page turn).
        ? (
          <Document key={id} file={id} options={source.options} className={viewer.pagedoc} loading="" error={failed}
            onLoadSuccess={() => {
              source.arrived(entry);
              onSettled?.(entry);
            }}
            onLoadError={(e) => {
              if (e?.status === 409) source.changed(entry);
              failedAt(now, "pdf");
              onSettled?.(entry);
            }}>
            {layers}
          </Document>
        )
        : layers
      )}
    </div>
  );
}

// pages near the window of `root`: drawn while within one window's height of it (`margin`:
// that room, as an IntersectionObserver margin; a row of thumbnails gives it sideways)
export function useNear(root, deps = [], margin = "100% 0px") {
  const [near, setNear] = useState(() => new Set());
  useEffect(() => {
    if (!root.current) return;
    const watcher = new IntersectionObserver((entries) => {
      setNear((prev) => {
        const next = new Set(prev);
        for (const e of entries) {
          const n = Number(e.target.dataset.page);
          if (e.isIntersecting) next.add(n);
          else next.delete(n);
        }
        return next;
      });
    }, { root: root.current, rootMargin: margin });
    root.current.querySelectorAll("[data-page]").forEach((el) => watcher.observe(el));
    return () => watcher.disconnect();
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return near;
}

// The page area. `jump` ({ page, seq }) asks to show a page (continuous: scroll to it);
// in continuous, `onSeen` reports the page at the top of the window while scrolling.
export default function PageView({ source, pages, layout, page, fit, margin, manual, rotation, jump, onSeen, onZoom }) {
  const { pdf, list } = source;
  const box = useRef(null);
  const [room, setRoom] = useState(null);
  useEffect(() => {
    const watcher = new ResizeObserver(([entry]) => {
      const { inlineSize: width, blockSize: height } = entry.contentBoxSize[0];
      setRoom({ width, height });
    });
    watcher.observe(box.current);
    return () => watcher.disconnect();
  }, []);

  // what the fit is worked out from: the page shown (one page); the largest page of the
  // document (continuous, and two pages side by side: one zoom for every page, so the
  // widest and the tallest must fit, #169; page 1 if no page box could be read)
  const first = viewStart(layout, page);
  const a = usePageInfo(source, layout === "single" ? first : 1);
  const largest = useLargestPage(source, pages, rotation, layout !== "single");
  const sizeA = a && pageSize(a.view, a.rotate + rotation);
  const big = largest && (largest.box || sizeA);
  const content = layout === "single" ? sizeA : layout === "spread" && pages > 1 ? big && spreadSize(big, big, GAP / UNIT) : big;
  const worked = manual ?? (content && room ? fitScale(fit, content, room, margin) : null);

  // until the next page's size is known, the page shown keeps its zoom and size, so the
  // area never empties on a page turn
  const last = useRef({ zoom: null, size: null });
  if (worked) last.current = { zoom: worked, size: sizeA || last.current.size };
  const zoom = worked ?? last.current.zoom;
  const estimate = sizeA || last.current.size;

  useEffect(() => {
    if (zoom) onZoom(zoom);
  }, [zoom]); // eslint-disable-line react-hooks/exhaustive-deps

  // one page or two: the pages a page turn would show are asked for ahead, for a quick
  // turn: the page before and after (one page), the pair before and after (two pages).
  // The export: their sizes. Page by page: the pages themselves (the browser keeps them),
  // and only once the pages on screen have arrived, so that they never wait behind them.
  const by = layout === "spread" ? 2 : 1;
  const onScreen = layout === "continuous" ? [] : [first, by === 2 ? first + 1 : 0].filter((n) => n >= 1 && n <= pages);
  // by address: after the page list is asked for again, a page whose address did not
  // change has still arrived
  const [settled, setSettled] = useState(() => new Set()); // addresses of pages that arrived or failed
  const onSettled = (entry) => {
    const at = source.url(entry);
    setSettled((prev) => (prev.has(at) ? prev : new Set(prev).add(at)));
  };
  const arrived = !!list && onScreen.length > 0 && onScreen.every((n) => settled.has(source.url(list[n - 1])));
  useEffect(() => {
    if (layout === "continuous") return;
    const inRange = (n) => n >= 1 && n <= pages;
    if (pdf) [first - by, first + 1, first + by, first + by + 1].filter(inRange).forEach((n) => askInfo(pdf, n));
    if (list && arrived) (by === 2 ? [first + 2, first + 3, first - 2, first - 1] : [first + 1, first - 1]).filter(inRange).forEach((n) => source.ahead(list[n - 1]));
  }, [pdf, list, layout, first, pages, arrived]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = !!(zoom && estimate);

  // continuous: pages near the window are drawn; the page at the top is reported. The
  // anchor (a page and how far into it, in units) keeps that place when the zoom changes.
  const near = useNear(box, [pdf, list, pages, layout, ready]);
  const anchor = useRef({ page, within: 0 });
  const onScroll = () => {
    if (layout !== "continuous" || !zoom) return;
    const area = box.current;
    const top = area.scrollTop + area.clientHeight / 3;
    let at = 1;
    let el = null;
    for (const p of area.querySelectorAll("[data-page]")) {
      if (p.offsetTop > top) break;
      at = Number(p.dataset.page);
      el = p;
    }
    anchor.current = { page: at, within: el ? (area.scrollTop - el.offsetTop) / (zoom * UNIT) : 0 };
    if (at !== page) onSeen(at);
  };
  // the box is the pages' offset parent (Viewer.module.scss)
  const scrollToAnchor = () => {
    const el = box.current.querySelector(`[data-page="${anchor.current.page}"]`);
    if (el) box.current.scrollTop = el.offsetTop + anchor.current.within * zoom * UNIT;
  };

  // a jump: continuous scrolls to the top of that page
  useLayoutEffect(() => {
    if (!jump || layout !== "continuous" || !ready) return;
    anchor.current = { page: jump.page, within: 0 };
    scrollToAnchor();
  }, [jump, layout, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // a new zoom or rotation: continuous keeps the same place in the same page
  useLayoutEffect(() => {
    if (layout === "continuous" && ready) scrollToAnchor();
  }, [zoom, rotation]); // eslint-disable-line react-hooks/exhaustive-deps

  // one page or two: a new view starts at the top left
  useLayoutEffect(() => {
    if (layout !== "continuous") box.current.scrollTo(0, 0);
  }, [first, layout]);

  let body = null;
  if (ready) {
    if (layout === "continuous") {
      body = (
        <div className={viewer.column}>
          {Array.from({ length: pages }, (_, i) => (
            <PdfPage key={i + 1} source={source} n={i + 1} zoom={zoom} rotation={rotation} estimate={estimate} near={near.has(i + 1)} />
          ))}
        </div>
      );
    } else {
      body = (
        <div className={viewer.spread}>
          <PdfPage source={source} n={first} zoom={zoom} rotation={rotation} estimate={estimate} onSettled={onSettled} />
          {layout === "spread" && first + 1 <= pages && <PdfPage source={source} n={first + 1} zoom={zoom} rotation={rotation} estimate={estimate} onSettled={onSettled} />}
        </div>
      );
    }
  }

  return (
    <div ref={box} className={viewer.pagebox} data-testid="viewer-page" data-layout={layout} onScroll={onScroll} tabIndex={-1}>
      {body}
    </div>
  );
}
