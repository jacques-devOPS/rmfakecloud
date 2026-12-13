import { useState, useEffect, useRef, useMemo } from "react";
import { Button } from "react-bootstrap";
import { FaArrowLeft } from "react-icons/fa6";
import constants from "../../common/constants";

import apiservice from "../../services/api.service"
import NameTag from "./NameTag"
import ViewerToolbar from "./ViewerToolbar";
import PageView, { PdfPage, useNear, usePageInfo } from "./PageView";
import { FITS, LAYOUTS, MARGINS, MAX, MIN, hasNext, hasPrev, pageSize, shown, step, viewStart, zoomIn, zoomOut } from "./zoom";
import styles from "./Documents.module.scss"
import viewer from "./Viewer.module.scss"

import { saveBlob } from "../../common/download";
import { pdfjs, Document } from "react-pdf";

const KINDS = { notebook: "notebook", pdf: "PDF", epub: "EPUB" };

// fit, layout and the Width margin are kept in the browser; zoom, rotation and
// thumbnails are per document. The margin (#181) is kept only once chosen (null: not
// chosen); until then it is 7 % a side with a mouse, none on a touch screen, where the
// page needs every pixel.
const KEY = "rmfakecloud.viewer";
const defaultMargin = () => (window.matchMedia?.("(pointer: fine)").matches ? 7 : 0);
function loadView() {
  try {
    const { fit, layout, margin } = JSON.parse(localStorage.getItem(KEY)) || {};
    return {
      fit: FITS.includes(fit) ? fit : "page",
      layout: LAYOUTS.includes(layout) ? layout : "single",
      margin: MARGINS.includes(margin) ? margin : null,
    };
  } catch {
    return { fit: "page", layout: "single", margin: null };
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
function Thumbnails({ pdf, pages, shownPages, rotation, onPage }) {
  const column = useRef(null);
  const first = usePageInfo(pdf, 1);
  const size = first && pageSize(first.view, first.rotate + rotation);
  const zoom = size ? 96 / shown(size, 1).width : null; // 96 px wide
  const near = useNear(column, [pdf, pages, !!zoom]);
  const marked = shownPages[0];
  useEffect(() => {
    column.current?.querySelector(`[data-page="${marked}"]`)?.scrollIntoView({ block: "nearest" });
  }, [marked, !!zoom]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={column} className={viewer.thumbs} data-testid="viewer-thumbnails" aria-label="Thumbnails">
      {zoom && Array.from({ length: pages }, (_, i) => (
        <button key={i + 1} type="button" className={viewer.thumb} aria-label={`Page ${i + 1}`}
          aria-current={shownPages.includes(i + 1) ? "page" : undefined} onClick={() => onPage(i + 1)}>
          <PdfPage pdf={pdf} n={i + 1} zoom={zoom} rotation={rotation} estimate={size} near={near.has(i + 1)} text={false} />
          <span>{i + 1}</span>
        </button>
      ))}
    </div>
  );
}

export default function FileViewer({ file, lead, onSelect, onUpdate }) {
  const { data } = file;

  const downloadUrl = `${constants.ROOT_URL}/documents/${file.id}`;

  // what the file is, for the loading and error text (the server sends every kind as a PDF)
  const kind = KINDS[file.data.type] || "document";

  // the document, and where we are in it
  const [pdf, setPdf] = useState(null);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [jump, setJump] = useState(null); // { page, seq }: show this page (PageView)
  // where to start (#162): the page in the address (a reload, Back/Forward, a copied
  // link), else the page the server kept for this document, else 1. The kept page is
  // asked for while the PDF loads; the document is shown only once the start is known,
  // so page 1 is never drawn first and no page change can come before it.
  const started = useRef(false);
  const kept = useMemo(() => {
    const fromAddress = parseInt(new URLSearchParams(window.location.search).get("page"), 10);
    return fromAddress >= 1 ? Promise.resolve(fromAddress) : apiservice.getViewerPosition(file.id);
  }, [file.id]);
  const onLoadSuccess = async (doc) => {
    const start = Math.min(doc.numPages, Math.max(1, (await kept) || 1));
    saved.current.page = start; // already kept: not saved again until the page changes
    started.current = true;
    setPdf(doc);
    setPages(doc.numPages);
    setPage(start);
    if (start > 1) setJump((j) => ({ page: start, seq: (j?.seq || 0) + 1 }));
  };
  const goto = (n) => {
    const to = Math.min(pages, Math.max(1, n));
    setPage(to);
    setJump((j) => ({ page: to, seq: (j?.seq || 0) + 1 }));
  };

  // the page shown goes in the address at once, and to the server 2 s after the last
  // change (and when the viewer closes), so a flick through pages is one save
  const saved = useRef({ page: 0, timer: null, pending: 0 });
  useEffect(() => {
    if (!pdf || !started.current) return;
    const url = new URL(window.location.href);
    url.searchParams.set("page", String(page));
    window.history.replaceState(window.history.state, "", url);
    const s = saved.current;
    clearTimeout(s.timer);
    if (page === s.page) return;
    s.pending = page;
    s.timer = setTimeout(() => {
      s.page = s.pending;
      s.pending = 0;
      apiservice.setViewerPosition(file.id, s.page);
    }, 2000);
  }, [page, pdf, file.id]);
  // a page not yet saved is sent at once when the viewer closes, the tab is hidden or
  // closed, or the browser leaves the site (keepalive lets it finish)
  useEffect(() => {
    const flush = () => {
      const s = saved.current;
      clearTimeout(s.timer);
      if (s.pending && s.pending !== s.page) {
        s.page = s.pending;
        apiservice.setViewerPosition(file.id, s.page);
      }
      s.pending = 0;
    };
    const onHide = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
      flush();
    };
  }, [file.id]);

  // how it is shown
  const [view, setView] = useState(loadView);
  const changeView = (change) => {
    const next = { ...view, ...change };
    setView(next);
    saveView(next);
  };
  const [manual, setManual] = useState(null); // a zoom set with − or +; null: the fit
  const [zoom, setZoom] = useState(null); // the zoom in use, 1 = real size (PageView reports it)
  const [rotation, setRotation] = useState(0);
  const [thumbnails, setThumbnails] = useState(false);

  const prev = () => goto(step(view.layout, page, pages, -1));
  const next = () => goto(step(view.layout, page, pages, 1));
  const zoomTo = (to) => zoom && setManual(to(zoom));
  const refit = () => setManual(null);
  const actions = useRef({});
  // continuous: Page Up / Down scroll the page area the browser's way (a window at a time)
  actions.current = { prev, next, zoomIn: () => zoomTo(zoomIn), zoomOut: () => zoomTo(zoomOut), refit, continuous: view.layout === "continuous" };
  const first = viewStart(view.layout, page);
  const shownPages = view.layout === "spread" && first + 1 <= pages ? [first, first + 1] : [view.layout === "spread" ? first : page];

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
  // document is in (also the arrow). Arrows, Page Up / Down: pages (continuous: Page Up /
  // Down scroll a window). Ctrl/Cmd + − 0: zoom in, out, back to the fit (instead of the
  // browser's zoom). A key typed in a field belongs to the field and a key in an open menu
  // to the menu; plain keys in the folder sidebar belong to the sidebar. The viewer looks
  // first (capture), because a menu's button keeps Esc even once its menu is closed
  // (react-bootstrap).
  const back = () => onSelect(file.parent.id);
  const backRef = useRef(back);
  backRef.current = back;
  useEffect(() => {
    const onKey = (e) => {
      const t = e.target;
      if (t.closest?.("input, textarea, select, [contenteditable='true']")) return;
      if (t.closest?.(".dropdown-menu, .dropdown-toggle[aria-expanded='true']")) return;
      const a = actions.current;
      if (e.ctrlKey || e.metaKey) {
        const act = { "+": a.zoomIn, "=": a.zoomIn, "-": a.zoomOut, "0": a.refit }[e.key];
        if (!act) return;
        e.preventDefault();
        act();
        return;
      }
      if (e.altKey || e.shiftKey || t.closest?.("#folders")) return;
      const pageKeys = a.continuous ? {} : { PageUp: a.prev, PageDown: a.next };
      const act = { Escape: backRef.current, ArrowLeft: a.prev, ArrowRight: a.next, ...pageKeys }[e.key];
      if (!act) return;
      e.preventDefault();
      act();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  // one pdf.js worker per open document, ended when the viewer closes
  const options = useMemo(() => ({ worker: new pdfjs.PDFWorker() }), []);
  useEffect(() => () => options.worker.destroy(), [options]);

  // The viewer: the top line, the toolbar, then the thumbnails (when shown) and the pages.
  return (
    <div className={viewer.viewer}>
      <div className={styles.topline}>
        {lead}
        <div className={styles.backslot}>
          <Button variant="outline" aria-label="Back to the folder" title="Back to the folder (Esc)"
            onClick={back}><FaArrowLeft /></Button>
        </div>
        <NameTag node={file} onSelect={onSelect} onRenamed={onUpdate} />
      </div>

      <ViewerToolbar
        loaded={!!pdf} page={page} pages={pages} onPage={goto} onPrev={prev} onNext={next}
        canPrev={hasPrev(view.layout, page)} canNext={hasNext(view.layout, page, pages)}
        zoom={zoom} onZoomIn={actions.current.zoomIn} onZoomOut={actions.current.zoomOut} onRefit={refit}
        canZoomIn={!!zoom && zoom < MAX - 1e-6} canZoomOut={!!zoom && zoom > MIN + 1e-6}
        fit={view.fit} onFit={(fit) => { changeView({ fit }); setManual(null); }}
        margin={view.margin ?? defaultMargin()} onMargin={(margin) => { changeView({ margin }); if (view.fit === "width") setManual(null); }}
        layout={view.layout} onLayout={(layout) => { changeView({ layout }); setManual(null); goto(page); }}
        onRotate={() => setRotation((r) => (r + 90) % 360)}
        thumbnails={thumbnails} onThumbnails={() => setThumbnails((t) => !t)}
        onDownloadPdf={onDownloadPdf} onDownloadRmdoc={onDownloadRmdoc}
      />

      <Document file={downloadUrl} onLoadSuccess={onLoadSuccess} options={options} className={viewer.body}
        loading={<p className={viewer.status}>Loading {kind}…</p>}
        error={<p className={viewer.status}>The {kind} could not be loaded.</p>}>
        {pdf && thumbnails && <Thumbnails pdf={pdf} pages={pages} shownPages={shownPages} rotation={rotation} onPage={goto} />}
        {pdf && (
          <PageView pdf={pdf} pages={pages} layout={view.layout} page={page} fit={view.fit} margin={view.margin ?? defaultMargin()} manual={manual}
            rotation={rotation} jump={jump} onSeen={setPage} onZoom={setZoom} />
        )}
      </Document>
    </div>
  );
}
