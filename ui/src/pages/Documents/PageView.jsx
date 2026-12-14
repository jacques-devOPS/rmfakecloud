import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Page } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";

import { fitScale, pageSize, shown, spreadSize, viewStart, UNIT } from "./zoom";
import viewer from "./Viewer.module.scss";

// The pages of a document, inside react-pdf's <Document>: one page, two side by side
// (spread), or all of them one below the other (continuous, only the pages near the
// window drawn). Sizes and fit come from zoom.js; `zoom` 1 is the page's real size.

const GAP = 8; // px between pages (also in Viewer.module.scss)

// A page's own box and rotation (pdf.js), asked for once per document and page, and only
// when needed (a page near the window, the page shown, the pages next to it).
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

// the largest page box of the document, for both turns of the view (upright, and turned
// by 90°), each page with its own rotation. Continuous and two pages have one zoom for
// every page, so a fit must make the widest and the tallest page fit (#169). Read once
// per document; a page whose box cannot be read is left out. Returns null until read,
// { box: null } when no page could be read, else { box } for `rotation`.
export function useLargestPage(pdf, pages, rotation, want) {
  const [found, setFound] = useState(null); // { pdf, upright, turned }
  useEffect(() => {
    if (!pdf || !want || !pages || found?.pdf === pdf) return;
    let live = true;
    Promise.allSettled(Array.from({ length: pages }, (_, i) => askInfo(pdf, i + 1))).then((all) => {
      if (!live) return;
      const infos = all.filter((r) => r.status === "fulfilled").map((r) => r.value);
      const max = (turn) => infos.reduce((m, info) => {
        const s = pageSize(info.view, info.rotate + turn);
        return m ? { width: Math.max(m.width, s.width), height: Math.max(m.height, s.height) } : s;
      }, null);
      setFound({ pdf, upright: max(0), turned: max(90) });
    });
    return () => {
      live = false;
    };
  }, [pdf, pages, want, found]);
  if (!found || found.pdf !== pdf) return null;
  return { box: (((rotation % 360) + 360) % 180 === 90 ? found.turned : found.upright) };
}

// the info of page n once known; `want` false only reads what is already known
export function usePageInfo(pdf, n, want = true) {
  const known = pdf && n ? store(pdf).known.get(n) : null;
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

// one page at a zoom and rotation; `near` false draws only its box (continuous,
// thumbnails: pages far from the window), sized from `estimate` until its own size is known;
// `text` false leaves out the selectable text layer (thumbnails)
export function PdfPage({ pdf, n, zoom, rotation = 0, near = true, estimate, text = true, className, ...props }) {
  const info = usePageInfo(pdf, n, near);
  const turn = info ? (info.rotate + rotation) % 360 : rotation;
  const size = info ? pageSize(info.view, turn) : estimate;
  const px = size && shown(size, zoom);
  const box = px && { width: Math.floor(px.width), height: Math.floor(px.height) };
  return (
    <div className={`${viewer.pageslot} ${className || ""}`} style={box} data-page={n} {...props}>
      {near && info && (
        <Page pageNumber={n} scale={zoom * UNIT} rotate={turn} renderAnnotationLayer={false} renderTextLayer={text} loading="" />
      )}
    </div>
  );
}

// pages near the window of `root`: drawn while within one window's height of it
export function useNear(root, deps = []) {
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
    }, { root: root.current, rootMargin: "100% 0px" });
    root.current.querySelectorAll("[data-page]").forEach((el) => watcher.observe(el));
    return () => watcher.disconnect();
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return near;
}

// The page area. `jump` ({ page, seq }) asks to show a page (continuous: scroll to it);
// in continuous, `onSeen` reports the page at the top of the window while scrolling.
export default function PageView({ pdf, pages, layout, page, fit, margin, manual, rotation, jump, onSeen, onZoom }) {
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
  const a = usePageInfo(pdf, layout === "single" ? first : 1);
  const largest = useLargestPage(pdf, pages, rotation, layout !== "single");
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

  // one page or two: the pages next to the view are asked for ahead, for a quick turn
  useEffect(() => {
    if (!pdf || layout === "continuous") return;
    const by = layout === "spread" ? 2 : 1;
    for (const n of [first - by, first + 1, first + by, first + by + 1]) {
      if (n >= 1 && n <= pages) askInfo(pdf, n);
    }
  }, [pdf, layout, first, pages]);

  const ready = !!(zoom && estimate);

  // continuous: pages near the window are drawn; the page at the top is reported. The
  // anchor (a page and how far into it, in units) keeps that place when the zoom changes.
  const near = useNear(box, [pdf, pages, layout, ready]);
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
            <PdfPage key={i + 1} pdf={pdf} n={i + 1} zoom={zoom} rotation={rotation} estimate={estimate} near={near.has(i + 1)} />
          ))}
        </div>
      );
    } else {
      body = (
        <div className={viewer.spread}>
          <PdfPage pdf={pdf} n={first} zoom={zoom} rotation={rotation} estimate={estimate} />
          {layout === "spread" && first + 1 <= pages && <PdfPage pdf={pdf} n={first + 1} zoom={zoom} rotation={rotation} estimate={estimate} />}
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
