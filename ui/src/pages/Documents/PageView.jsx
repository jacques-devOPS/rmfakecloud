import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Page } from "react-pdf";

import { fitScale, pageSize, spreadSize, viewStart } from "./zoom";
import viewer from "./Viewer.module.scss";

// The pages of a document, inside react-pdf's <Document>: one page, two side by side
// (spread), or all of them one below the other (continuous, only the pages near the
// window drawn). Sizes and fit come from zoom.js.

const GAP = 8; // px between pages (also in Viewer.module.scss)

// a page's own box and rotation (pdf.js), fetched once per document and page
const infos = new WeakMap();
function pageInfo(pdf, n) {
  let pages = infos.get(pdf);
  if (!pages) infos.set(pdf, (pages = new Map()));
  if (!pages.has(n)) pages.set(n, pdf.getPage(n).then((p) => ({ view: p.view, rotate: p.rotate || 0 })));
  return pages.get(n);
}

export function usePageInfo(pdf, n) {
  const [found, setFound] = useState(null); // { n, info }
  useEffect(() => {
    if (!pdf || !n) return;
    let live = true;
    pageInfo(pdf, n).then((info) => live && setFound({ n, info }));
    return () => {
      live = false;
    };
  }, [pdf, n]);
  return found && found.n === n ? found.info : null;
}

// one page at a scale and rotation; `near` false draws only its empty box (continuous,
// thumbnails: pages far from the window)
export function PdfPage({ pdf, n, scale, rotation = 0, near = true, estimate, className, ...props }) {
  const info = usePageInfo(pdf, n);
  const turn = info ? (info.rotate + rotation) % 360 : rotation;
  const size = info ? pageSize(info.view, turn) : estimate;
  const box = size && { width: Math.floor(size.width * scale), height: Math.floor(size.height * scale) };
  return (
    <div className={`${viewer.pageslot} ${className || ""}`} style={box} data-page={n} {...props}>
      {near && info && (
        <Page pageNumber={n} scale={scale} rotate={turn} renderAnnotationLayer={false} renderTextLayer={false} loading="" />
      )}
    </div>
  );
}

// pages near the window of `root`: drawn while within one window's height of it
export function useNear(root, deps = []) {
  const [near, setNear] = useState(() => new Set());
  const watcher = useRef(null);
  useEffect(() => {
    if (!root.current) return;
    watcher.current = new IntersectionObserver((entries) => {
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
    root.current.querySelectorAll("[data-page]").forEach((el) => watcher.current.observe(el));
    return () => watcher.current.disconnect();
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return near;
}

// The page area. `jump` ({ page, seq }) asks to show a page (continuous: scroll to it);
// in continuous, `onSeen` reports the page at the top of the window while scrolling.
export default function PageView({ pdf, pages, layout, page, fit, manual, rotation, jump, onSeen, onScale }) {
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

  // what the fit is worked out from: the page shown (one page); the first page or the
  // first two (continuous, spread: once per document, so every page has the same scale)
  const first = viewStart(layout, page);
  const fitFrom = layout === "single" ? page : 1;
  const a = usePageInfo(pdf, fitFrom);
  const b = usePageInfo(pdf, layout === "spread" && pages > 1 ? 2 : null);
  const sizeA = a && pageSize(a.view, a.rotate + rotation);
  const sizeB = b && pageSize(b.view, b.rotate + rotation);
  const content = layout === "spread" ? sizeA && spreadSize(sizeA, sizeB, GAP) : sizeA;
  const scale = manual ?? (content && room ? fitScale(fit, content, room) : null);

  useEffect(() => {
    if (scale) onScale(scale);
  }, [scale]); // eslint-disable-line react-hooks/exhaustive-deps

  // continuous: pages near the window are drawn; the page at the top is reported
  const ready = !!(scale && sizeA);
  const near = useNear(box, [pdf, pages, layout, ready]);
  const seen = useRef(page);
  const onScroll = () => {
    if (layout !== "continuous") return;
    const top = box.current.scrollTop + box.current.clientHeight / 3;
    let at = 1;
    for (const el of box.current.querySelectorAll("[data-page]")) {
      if (el.offsetTop <= top) at = Number(el.dataset.page);
      else break;
    }
    if (at !== seen.current) {
      seen.current = at;
      onSeen(at);
    }
  };

  // a jump: continuous scrolls the page to the top; the others show it (re-render)
  useLayoutEffect(() => {
    if (!jump || layout !== "continuous") return;
    const el = box.current.querySelector(`[data-page="${jump.page}"]`);
    if (!el) return;
    seen.current = jump.page;
    box.current.scrollTop = el.offsetTop; // the box is the pages' offset parent
  }, [jump, layout, scale]);

  // one page or a spread starts at the top left when the page changes
  useLayoutEffect(() => {
    if (layout !== "continuous") box.current.scrollTo(0, 0);
  }, [first, layout]);

  let body = null;
  if (ready) {
    if (layout === "continuous") {
      body = (
        <div className={viewer.column}>
          {Array.from({ length: pages }, (_, i) => (
            <PdfPage key={i + 1} pdf={pdf} n={i + 1} scale={scale} rotation={rotation} estimate={sizeA} near={near.has(i + 1)} />
          ))}
        </div>
      );
    } else {
      body = (
        <div className={viewer.spread}>
          <PdfPage pdf={pdf} n={first} scale={scale} rotation={rotation} />
          {layout === "spread" && first + 1 <= pages && <PdfPage pdf={pdf} n={first + 1} scale={scale} rotation={rotation} />}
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
