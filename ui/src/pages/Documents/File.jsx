import { useState, useEffect, useRef, useMemo } from "react";
import { Button } from "react-bootstrap";
import { FaArrowLeft } from "react-icons/fa6";
import constants from "../../common/constants";

import apiservice from "../../services/api.service"
import NameTag from "./NameTag"
import ViewerToolbar from "./ViewerToolbar";
import PageView, { PdfPage, useNear, usePageInfo } from "./PageView";
import { FITS, LAYOUTS, pageSize, step, zoomIn, zoomOut } from "./zoom";
import styles from "./Documents.module.scss"
import viewer from "./Viewer.module.scss"

import { saveBlob } from "../../common/download";
import { pdfjs, Document } from "react-pdf";

// fit and layout are kept in the browser; zoom, rotation and thumbnails are per document
const KEY = "rmfakecloud.viewer";
function loadView() {
  try {
    const { fit, layout } = JSON.parse(localStorage.getItem(KEY)) || {};
    return { fit: FITS.includes(fit) ? fit : "page", layout: LAYOUTS.includes(layout) ? layout : "single" };
  } catch {
    return { fit: "page", layout: "single" };
  }
}
function saveView(view) {
  try {
    localStorage.setItem(KEY, JSON.stringify(view));
  } catch {
    // storage refused: the choice lasts until the page is reloaded
  }
}

// the thumbnails column: every page small, drawn when near; a click shows that page
function Thumbnails({ pdf, pages, page, rotation, onPage }) {
  const column = useRef(null);
  const first = usePageInfo(pdf, 1);
  const size = first && pageSize(first.view, first.rotate + rotation);
  const scale = size ? 96 / size.width : null;
  const near = useNear(column, [pdf, pages, !!scale]);
  useEffect(() => {
    column.current?.querySelector(`[data-page="${page}"]`)?.scrollIntoView({ block: "nearest" });
  }, [page]);
  return (
    <div ref={column} className={viewer.thumbs} data-testid="viewer-thumbnails" aria-label="Thumbnails">
      {scale && Array.from({ length: pages }, (_, i) => (
        <button key={i + 1} type="button" className={viewer.thumb} aria-label={`Page ${i + 1}`}
          aria-current={i + 1 === page ? "page" : undefined} onClick={() => onPage(i + 1)}>
          <PdfPage pdf={pdf} n={i + 1} scale={scale} rotation={rotation} estimate={size} near={near.has(i + 1)} />
          <span>{i + 1}</span>
        </button>
      ))}
    </div>
  );
}

export default function FileViewer({ file, lead, onSelect, onUpdate }) {
  const { data } = file;

  const downloadUrl = `${constants.ROOT_URL}/documents/${file.id}`;

  // the document, and where we are in it
  const [pdf, setPdf] = useState(null);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [jump, setJump] = useState(null); // { page, seq }: show this page (PageView)
  const onLoadSuccess = (doc) => {
    setPdf(doc);
    setPages(doc.numPages);
    setPage(1);
  };
  const goto = (n) => {
    const to = Math.min(pages, Math.max(1, n));
    setPage(to);
    setJump((j) => ({ page: to, seq: (j?.seq || 0) + 1 }));
  };

  // how it is shown
  const [view, setView] = useState(loadView);
  const changeView = (change) => setView((prev) => {
    const next = { ...prev, ...change };
    saveView(next);
    return next;
  });
  const [manual, setManual] = useState(null); // a zoom set with − or +; null: the fit
  const [scale, setScale] = useState(null); // the scale in use (PageView reports it)
  const [rotation, setRotation] = useState(0);
  const [thumbnails, setThumbnails] = useState(false);

  const prev = () => goto(step(view.layout, page, pages, -1));
  const next = () => goto(step(view.layout, page, pages, 1));
  const zoom = (to) => scale && setManual(to(scale));
  const refit = () => setManual(null);
  const actions = useRef({});
  actions.current = { prev, next, zoomIn: () => zoom(zoomIn), zoomOut: () => zoom(zoomOut), refit };

  const onDownloadPdf = () => {
    apiservice.download(data.id)
      .then(blob => saveBlob(blob, data.name + '.pdf'))
      .catch(() => {})
  }

  const onDownloadRmdoc = () => {
    apiservice.download(data.id, 'rmdoc')
      .then(blob => saveBlob(blob, data.name + '.rmdoc'))
      .catch(() => {})
  }

  // The keys, in one place, decided by where the focus is. Esc: back to the folder the
  // document is in (also the arrow). Arrows, Page Up / Down: pages. Ctrl/Cmd + − 0: zoom
  // in, out, back to the fit (instead of the browser's zoom). A key typed in a field
  // belongs to the field, a key in an open menu to the menu, a key in the folder sidebar
  // (the phone's drawer) to the sidebar. The viewer looks first (capture), because a
  // menu's button keeps Esc even once its menu is closed (react-bootstrap).
  const back = () => onSelect(file.parent.id);
  const backRef = useRef(back);
  backRef.current = back;
  useEffect(() => {
    const onKey = (e) => {
      const t = e.target;
      if (t.closest?.("input, textarea, select, [contenteditable='true']")) return;
      if (t.closest?.(".dropdown-menu, .dropdown-toggle[aria-expanded='true']")) return;
      if (t.closest?.("#folders")) return;
      const a = actions.current;
      if (e.ctrlKey || e.metaKey) {
        const act = { "+": a.zoomIn, "=": a.zoomIn, "-": a.zoomOut, "0": a.refit }[e.key];
        if (!act) return;
        e.preventDefault();
        act();
        return;
      }
      if (e.altKey || e.shiftKey) return;
      const act = { Escape: backRef.current, ArrowLeft: a.prev, PageUp: a.prev, ArrowRight: a.next, PageDown: a.next }[e.key];
      if (!act) return;
      e.preventDefault();
      act();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  let options = useMemo(()=> {
    return {
      worker: new pdfjs.PDFWorker()
    }
  },[pdfjs])

  // The viewer: the top line, the toolbar, then the thumbnails (when shown) and the pages.
  return (
    <div className={viewer.viewer}>
      <div className={styles.topline}>
        {lead}
        <div className={styles.backslot}>
          <Button variant="outline" aria-label="Back to the folder" title="Back to the folder (Esc)"
            onClick={back}><FaArrowLeft /></Button>
        </div>
        <NameTag key={file.id} node={file} onSelect={onSelect} onRenamed={onUpdate} />
      </div>

      <ViewerToolbar
        page={page} pages={pages} onPage={goto} onPrev={prev} onNext={next}
        scale={scale} onZoomIn={actions.current.zoomIn} onZoomOut={actions.current.zoomOut} onRefit={refit}
        fit={view.fit} onFit={(fit) => { changeView({ fit }); setManual(null); }}
        layout={view.layout} onLayout={(layout) => { changeView({ layout }); setManual(null); goto(page); }}
        onRotate={() => setRotation((r) => (r + 90) % 360)}
        thumbnails={thumbnails} onThumbnails={() => setThumbnails((t) => !t)}
        onDownloadPdf={onDownloadPdf} onDownloadRmdoc={onDownloadRmdoc}
      />

      <Document file={downloadUrl} onLoadSuccess={onLoadSuccess} options={options} className={viewer.body}>
        {pdf && thumbnails && <Thumbnails pdf={pdf} pages={pages} page={page} rotation={rotation} onPage={goto} />}
        {pdf && (
          <PageView pdf={pdf} pages={pages} layout={view.layout} page={page} fit={view.fit} manual={manual}
            rotation={rotation} jump={jump} onSeen={setPage} onScale={setScale} />
        )}
      </Document>
    </div>
  );
}
