import { useEffect, useRef, useState } from "react";
import { Page } from "react-pdf";

const THUMB_WIDTH = 100;

// Page thumbnails beside the viewer. Each thumbnail is drawn only once it scrolls
// near the visible part of the strip, so long documents stay light.
// Must be rendered inside react-pdf's <Document>.
export default function Thumbnails({ pages, sizeOf, rotation, current, onPick }) {
  const strip = useRef(null);
  const [shown, setShown] = useState(() => new Set());

  useEffect(() => {
    const root = strip.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => {
        const add = entries.filter((e) => e.isIntersecting).map((e) => Number(e.target.dataset.thumb));
        if (add.length) setShown((s) => new Set([...s, ...add]));
      },
      { root, rootMargin: "300px 0px" }
    );
    root.querySelectorAll("[data-thumb]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [pages]);

  // keep the current page's thumbnail in view
  useEffect(() => {
    const el = strip.current?.querySelector(`[data-thumb="${current}"]`);
    if (el) el.scrollIntoView({ block: "nearest" });
  }, [current]);

  return (
    <nav className="viewer-thumbs" ref={strip} aria-label="Pages">
      {Array.from({ length: pages }, (_, i) => i + 1).map((n) => {
        const s = sizeOf(n);
        const h = Math.round((s.h / s.w) * THUMB_WIDTH);
        return (
          <button
            type="button"
            key={n}
            data-thumb={n}
            className={"viewer-thumb" + (n === current ? " current" : "")}
            onClick={() => onPick(n)}
            aria-label={`Page ${n}`}
            aria-current={n === current ? "page" : undefined}
          >
            <span className="thumb-box" style={{ width: THUMB_WIDTH, height: h }}>
              {shown.has(n) && (
                <Page
                  pageNumber={n}
                  width={THUMB_WIDTH}
                  rotate={rotation}
                  renderAnnotationLayer={false}
                  renderTextLayer={false}
                  loading=""
                />
              )}
            </span>
            <span className="thumb-num">{n}</span>
          </button>
        );
      })}
    </nav>
  );
}
