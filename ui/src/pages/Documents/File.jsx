import { useState, useEffect, useRef, useMemo } from "react";
import { Button } from "react-bootstrap";
import { FaArrowLeft } from "react-icons/fa6";
import constants from "../../common/constants";

import apiservice from "../../services/api.service"
import NameTag from "./NameTag"
import useItemActions from "./useItemActions";
import ViewerToolbar from "./ViewerToolbar";
import { Bar, FloatingBars } from "./LayoutBars";
import useAppLayout from "../../layout/useAppLayout";
import { useProvide } from "../../layout/actions";
import { FIT_NAMES, LAYOUT_NAMES } from "../../layout/functions";
import { allOf, dockedBars, findPart, hasPart, hidesOn, overOn, hugAt, partWidth, thumbBox, thumbVars, DEF_LAYOUT } from "../../layout/schema";
import { barWidth } from "../../layout/scrollbar";
import { makeReader } from "../../layout/reading";
import { Fill, useLayoutHost } from "./LayoutTree";
import { usePanel } from "../../hooks/usePanel";
import Properties from "./Properties";
import PageView, { PdfPage, useNear, usePageInfo } from "./PageView";
import { FITS, LAYOUTS, MARGINS, MAX, MIN, hasNext, hasPrev, pageSize, step, viewStart, zoomIn, zoomOut } from "./zoom";
import styles from "./Documents.module.scss"
import viewer from "./Viewer.module.scss"

import { saveBlob } from "../../common/download";
import { pdfjs, Document } from "react-pdf";

const KINDS = { notebook: "notebook", pdf: "PDF", epub: "EPUB" };

// Hide while reading (#180, #251): the blocks of the layout that carry the choice (hidesOn,
// schema.js; their elements carry data-hide, reading.js) fold away when the reader scrolls
// the pages down, and come back when they scroll up, reach the top, tap the pages or press
// Tab. Which blocks, on which kind of screen, is the layout's say (the lab); this hook only
// tells when. Only the reader's own scrolling counts (wheel, touch, keys in the page area,
// the scroll bar): a scroll the viewer makes itself (next page, zoom, a page typed in, a
// thumbnail) moves no block. The scroll rule and its quiet time: makeReader, reading.js.
const HANDS = 1500; // ms a gesture's scrolling may go on after it (a fling)
function useHidingBars(viewerEl) { // the viewer's element, once drawn (a portal draws it a render later: LAB step 5f B)
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    el.dataset.viewerBars = hidden ? "hidden" : "shown";
    return () => { delete el.dataset.viewerBars; };
  }, [hidden]);
  useEffect(() => {
    if (!viewerEl) return;
    let handsUntil = 0;
    const reader = makeReader(setHidden); // the rule shared with the lab (reading.js)
    const inArea = (t) => !!t?.closest?.('[data-testid="viewer-page"]');
    const hands = (e) => { if (inArea(e.target)) handsUntil = performance.now() + HANDS; };
    const onScroll = (e) => {
      const area = e.target;
      if (!(area instanceof Element) || area.dataset.testid !== "viewer-page") return;
      reader.scroll(area.scrollTop, performance.now() <= handsUntil);
    };
    // a tap on the pages (not a drag, no text selected) brings them back
    let down = null;
    const onDown = (e) => {
      // a press on the page area's own scroll bar (beside its content) is the reader's
      const t = e.target;
      if (t?.dataset?.testid === "viewer-page" && e.offsetX >= t.clientWidth) hands(e);
      // a press anywhere else (a toolbar button, a thumbnail) ends the reader's scrolling:
      // what scrolls next is the viewer's doing
      else if (!inArea(t)) handsUntil = 0;
      down = inArea(e.target) ? { x: e.clientX, y: e.clientY } : null;
    };
    const onUp = (e) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10 && !String(window.getSelection?.() || "")) reader.show();
      down = null;
    };
    const SCROLL_KEYS = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", " ", "Home", "End"];
    const onKey = (e) => {
      if (e.key === "Tab") reader.show();
      if (SCROLL_KEYS.includes(e.key)) hands(e);
      else handsUntil = 0; // another key (next page, zoom) scrolls on the viewer's behalf
    };
    const opts = { passive: true, capture: true };
    viewerEl.addEventListener("scroll", onScroll, true);
    for (const t of ["wheel", "touchstart", "touchmove", "touchend"]) viewerEl.addEventListener(t, hands, opts);
    viewerEl.addEventListener("pointerdown", onDown);
    viewerEl.addEventListener("pointerup", onUp);
    window.addEventListener("keydown", onKey, true);
    return () => {
      viewerEl.removeEventListener("scroll", onScroll, true);
      for (const t of ["wheel", "touchstart", "touchmove", "touchend"]) viewerEl.removeEventListener(t, hands, opts);
      viewerEl.removeEventListener("pointerdown", onDown);
      viewerEl.removeEventListener("pointerup", onUp);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [viewerEl]);
  return hidden;
}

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

// Thumbnails (LAB step 5k): every page in the same box, an A4 page whose side across the way
// they run is `size` px (its width down a column, its height along a row), the page
// fitted and centred inside it, as the document has it (the viewer's rotation does not turn
// it); the current page's outline on the box; a page is drawn when near; a click shows it.
// They run down a column or along a row (`run`). Every size comes from the rule shared with
// the lab (`thumbBox`, `thumbVars`, schema.js); the stylesheet writes none. `across`: how
// many across where the layout puts them (the rule's: `hugAt`); `style`: the part's own
// size, where no place of the layout gives it.
function Thumbnails({ source, pages, shownPages, size, across = 1, run = "down", style, onPage }) {
  const column = useRef(null);
  const first = usePageInfo(source, 1);
  const estimate = first && pageSize(first.view, first.rotate);
  const along = run === "along", box = thumbBox(size, along);
  const near = useNear(column, [source, pages, !!estimate, run], along ? "0px 100%" : "100% 0px");
  const marked = shownPages[0];
  // the current page's thumbnail stays in view: when the page changes, and when the
  // thumbnails are laid out again (their size, how many across, which way they run)
  useEffect(() => {
    column.current?.querySelector(`[data-page="${marked}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [marked, !!estimate, size, across, run]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={column} className={viewer.thumbs} data-run={run} style={{ ...thumbVars({ thumbs: size }, across, along), ...style }}
      data-testid="viewer-thumbnails" aria-label="Thumbnails">
      {estimate && Array.from({ length: pages }, (_, i) => (
        <button key={i + 1} type="button" className={viewer.thumb} aria-label={`Page ${i + 1}`}
          aria-current={shownPages.includes(i + 1) ? "page" : undefined} onClick={() => onPage(i + 1)}>
          <span className={viewer.tbox} data-testid="thumb-box">
            <PdfPage source={source} n={i + 1} inside={box} estimate={estimate} near={near.has(i + 1)} text={false} />
          </span>
          <span className={viewer.tnum}>{i + 1}</span>
        </button>
      ))}
    </div>
  );
}

export default function FileViewer({ file, entries, lead, onSelect, onUpdate }) {
  const { data } = file;

  const downloadUrl = `${constants.ROOT_URL}/documents/${file.id}`;

  // while a document is open, only its pages' text can be selected (#184): the browser's
  // Select all then takes the document, not the menus, folder tree and bars (App.scss)
  useEffect(() => {
    const el = document.documentElement;
    el.dataset.viewerOpen = "";
    return () => { delete el.dataset.viewerOpen; };
  }, []);

  // what the file is, for the loading and error text (the server sends every kind as a PDF)
  const kind = KINDS[file.data.type] || "document";

  // one pdf.js worker per open document, ended when the viewer closes
  const options = useMemo(() => ({ worker: new pdfjs.PDFWorker() }), []);
  useEffect(() => () => options.worker.destroy(), [options]);

  // Where the pages come from (design DC, step DC2; PageView.jsx):
  // - "pages": a notebook the server gives page by page. The viewer asks for its page
  //   list, then only for the pages it shows, each as its own small PDF.
  // - "whole": every other document. The viewer loads the export, one PDF of all pages.
  // A PDF or an EPUB is never given page by page, so the question is not asked for them.
  const [mode, setMode] = useState(() => (file.data.type === "pdf" || file.data.type === "epub" ? "whole" : null));
  const [source, setSource] = useState(null); // { pdf } or { list, url, options, changed, ahead }
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [jump, setJump] = useState(null); // { page, seq }: show this page (PageView)
  const show = (to) => setJump((j) => ({ page: to, seq: (j?.seq || 0) + 1 }));
  // where to start (#162): the page in the address (a reload, Back/Forward, a copied
  // link), else the page the server kept for this document, else 1. The kept page is
  // asked for while the PDF loads; the document is shown only once the start is known,
  // so page 1 is never drawn first and no page change can come before it.
  const started = useRef(false);
  const kept = useMemo(() => {
    const fromAddress = parseInt(new URLSearchParams(window.location.search).get("page"), 10);
    return fromAddress >= 1 ? Promise.resolve(fromAddress) : apiservice.getViewerPosition(file.id);
  }, [file.id]);
  const begin = async (src, count) => {
    const start = Math.min(count, Math.max(1, (await kept) || 1));
    saved.current.page = start; // already kept: not saved again until the page changes
    started.current = true;
    setPages(count);
    setPage(start);
    if (start > 1) show(start);
    // last: the source is what turns the toolbar on, so no page typed in the page box
    // can come before the page count and the starting page are in place
    setSource(src);
  };
  // the export has loaded
  const onLoadSuccess = (doc) => begin({ pdf: doc }, doc.numPages);

  // page by page: the page list, asked for while the last page read is; then a source that
  // gives each page's address. `changed` (the server says a page is no longer the one in
  // the list: the tablet wrote on it meanwhile) asks for the list again, once at a time,
  // and once per page until that page arrives: a page still "changed" after that shows that
  // it could not be shown. A page that arrived may change again later and is asked anew.
  const listSource = (list) => ({
    list,
    options,
    url: (entry) => apiservice.pageUrl(file.id, entry),
    // asked ahead: the browser keeps the answer, so the page turn finds it there
    ahead: (entry) => { if (entry && !entry.unreadable) fetch(apiservice.pageUrl(file.id, entry), { credentials: "same-origin" }).catch(() => {}); },
    arrived: (entry) => reasked.current.delete(entry.id),
    changed: (entry) => {
      if (reloading.current || reasked.current.has(entry.id)) return;
      reasked.current.add(entry.id);
      reloading.current = true;
      apiservice.getPageList(file.id)
        .then((answer) => {
          if (!alive.current || !answer.byPage || !answer.pages.length) return;
          setSource(listSource(answer.pages));
          setPages(answer.pages.length);
          setPage((p) => Math.min(p, answer.pages.length));
        })
        .finally(() => { reloading.current = false; });
    },
  });
  const reloading = useRef(false);
  const reasked = useRef(new Set()); // ids of pages the list was asked for again
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useEffect(() => {
    if (mode !== null) return;
    let live = true;
    apiservice.getPageList(file.id).then((answer) => {
      if (!live) return;
      // not given page by page, or a notebook without a page: the export, as before
      if (!answer.byPage || !answer.pages?.length) return setMode("whole");
      setMode("pages");
      begin(listSource(answer.pages), answer.pages.length);
    });
    return () => { live = false; };
  }, [file.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const goto = (n) => {
    const to = Math.min(pages, Math.max(1, n));
    setPage(to);
    show(to);
  };

  // the page shown goes in the address at once, and to the server 2 s after the last
  // change (and when the viewer closes), so a flick through pages is one save
  const saved = useRef({ page: 0, timer: null, pending: 0 });
  useEffect(() => {
    if (!source || !started.current) return;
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
  }, [page, source, file.id]);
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
      if (document.querySelector(".modal.show")) return; // an open window (Move to…) has the keys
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

  const { use, layout: labLayout, kind: screen } = useAppLayout();
  const narrow = screen === "phone";
  const lab = use === "lab" ? labLayout : null;
  const [viewerEl, viewerRef] = useState(null); // a callback ref: the element once drawn
  useHidingBars(viewerEl);

  // the thumbnails (when shown) and the pages; the same for both sources
  const loading = <p className={viewer.status}>Loading {kind}…</p>;
  // with the lab's layout, the thumbnails are a part of their own (LAB step 5c)
  // with the lab's layout: the page drawn once (LAB step 5f B) draws the Thumbnails part
  // only while it is shown here (not over the pages)
  const host = useLayoutHost();
  const thumbsPart = lab && allOf(lab.tree, (k) => k.p === "thumbs")[0];
  const overThumbs = thumbsPart && thumbsPart.o;
  const propsPart = lab && findPart(lab.tree, "props");
  const overProps = propsPart && overOn(propsPart, narrow);
  // shown and hidden as the folder tree is (usePanel); the default layout starts without Thumbnails
  const thumbsPanel = usePanel("thumbs", { over: narrow || !!overThumbs, start: !!lab });
  const propsPanel = usePanel("props", { over: narrow || !!overProps });
  const thumbnails = (!lab || !!thumbsPart) && thumbsPanel.shown, properties = !!propsPart && propsPanel.shown;
  // Thumbnails (LAB step 5k): their size is the layout's; which way they run and how many
  // across are the rule's (hugAt, schema.js: along a row above or under the pages, and when
  // they float; else down a column). Where no place of the layout gives the part its width
  // (the default layout's column, a card over the pages), it is the rule's too (partWidth,
  // as in the lab): on the part in the default layout, on the card itself over the pages
  const thumbSize = (lab || DEF_LAYOUT).size.thumbs;
  const thumbsAt = thumbsPart ? hugAt(lab.tree, thumbsPart, overThumbs, { narrow, over: (n) => !!overOn(n, narrow) }) : { along: false, across: 1 };
  const thumbsOwn = !lab || overThumbs === "card" ? { width: partWidth({ thumbs: thumbSize }, "thumbs", 1, barWidth()) } : undefined;
  const thumbsEl = source && thumbnails && <Thumbnails source={source} pages={pages} shownPages={shownPages} size={thumbSize}
    across={thumbsAt.across} run={thumbsAt.along ? "along" : "down"} style={lab ? undefined : thumbsOwn} onPage={goto} />;
  const thumbsInPart = !!(lab && thumbsEl && !overThumbs);
  // Properties (#155): a part of the lab's layout, where it puts it; over the pages it is a card
  // as wide as the layout says, or covers them (always on a phone)
  const propsEl = properties && <Properties file={file} entries={entries} onClose={propsPanel.close} />;
  const propsInPart = !!(propsEl && !overProps);
  // one effect, keyed on the stable setter (not on the host, new on each page render); each
  // update returns the same state when nothing changes, so the page does not render again
  const setShown = host && host.setShown;
  useEffect(() => {
    if (!setShown) return undefined;
    const say = (thumbs, props) => setShown((s) => (s.thumbs === thumbs && s.props === props ? s : { ...s, thumbs, props }));
    say(thumbsInPart, propsInPart);
    return () => say(false, false);
  }, [setShown, thumbsInPart, propsInPart]);
  const body = source && (
    <>
      {!lab && thumbsEl}
      <PageView source={source} pages={pages} layout={view.layout} page={page} fit={view.fit} margin={view.margin ?? defaultMargin()} manual={manual}
        rotation={rotation} jump={jump} onSeen={setPage} onZoom={setZoom} />
    </>
  );

  // the toolbar's values and handlers, for the toolbar of today and the layout's toolbars
  const bar = {
    loaded: !!source, page, pages, onPage: goto, onPrev: prev, onNext: next,
    canPrev: hasPrev(view.layout, page), canNext: hasNext(view.layout, page, pages),
    zoom, onZoomIn: actions.current.zoomIn, onZoomOut: actions.current.zoomOut, onRefit: refit,
    canZoomIn: !!zoom && zoom < MAX - 1e-6, canZoomOut: !!zoom && zoom > MIN + 1e-6,
    fit: view.fit, onFit: (fit) => { changeView({ fit }); setManual(null); },
    margin: view.margin ?? defaultMargin(), onMargin: (margin) => { changeView({ margin }); if (view.fit === "width") setManual(null); },
    layout: view.layout, onLayout: (layout) => { changeView({ layout }); setManual(null); goto(page); },
    onRotate: () => setRotation((r) => (r + 90) % 360),
    thumbnails, onThumbnails: thumbsPanel.toggle,
    properties, onProperties: propsPanel.toggle,
    onDownloadPdf, onDownloadRmdoc,
  };
  // the same, by function, for any button that calls them, wherever it is (#256, actions.js)
  const each = (set, keys, f) => Object.fromEntries(keys.map((k) => [`${set}-${k}`, () => f(k)]));
  // the open document as an item of the library: moved, or gone from its folder, which then shows
  const [askName, setAskName] = useState(false);
  const here = useRef(true); // still on the screen: an action that ends later never pulls the user back
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const acts = useItemActions({ items: [file], entries, currentFolderId: file.parent?.id, onDone: (id, ok) => { if (ok && here.current && (id === "trash" || id === "delete")) onSelect(file.parent?.id || "root"); onUpdate(); } });
  const named = !lab || hasPart(lab.tree, "crumbs"); // it is renamed in the Path
  useProvide("viewer", {
    now: { open: true, page: !!source },
    on: [`fit-${bar.fit}`, `margin-${bar.margin}`, `layout-${bar.layout}`, ...(thumbnails ? ["thumbs"] : []), ...(properties ? ["props"] : [])],
    off: [!bar.canPrev && "prev", !bar.canNext && "next", !bar.canZoomIn && "zoomin", !bar.canZoomOut && "zoomout", !named && "rename", ...(acts.busy ? Object.keys(acts.run) : [])].filter(Boolean),
    run: {
      prev, next, back, refit, rotate: bar.onRotate, thumbs: bar.onThumbnails, props: bar.onProperties, pdf: onDownloadPdf, rmdoc: onDownloadRmdoc,
      zoomin: actions.current.zoomIn, zoomout: actions.current.zoomOut,
      rename: () => setAskName(true), ...acts.run,
      ...each("fit", Object.keys(FIT_NAMES), bar.onFit), ...each("margin", MARGINS, bar.onMargin), ...each("layout", Object.keys(LAYOUT_NAMES), bar.onLayout),
    },
  });
  // the top line: the sidebar's button, back to the folder, the Path (the document's name)
  const topline = (
    <div className={styles.topline} data-hide={!lab && hidesOn(findPart(DEF_LAYOUT.tree, "crumbs"), narrow) ? "" : undefined}>
      {lead}
      <div className={styles.backslot}>
        <Button variant="outline" aria-label="Back to the folder" title="Back to the folder (Esc)"
          onClick={back}><FaArrowLeft /></Button>
      </div>
      <NameTag node={file} onSelect={onSelect} onRenamed={onUpdate} ask={askName} onAsked={() => setAskName(false)} />
    </div>
  );
  // the pages area
  const pagesArea = mode === "whole" ? (
    <Document file={downloadUrl} onLoadSuccess={onLoadSuccess} options={options} className={viewer.body}
      loading={loading}
      error={<p className={viewer.status}>The {kind} could not be loaded.</p>}>
      {body}
    </Document>
  ) : (
    <div className={viewer.body}>
      {!source && loading}
      {body}
    </div>
  );

  // With the lab's layout in use ("Use in the app"): the page is drawn once by the
  // documents page (LAB step 5f B); the viewer fills its places (Fill): the Path and each
  // docked toolbar (5b), outside react-pdf's document, so they are never rebuilt when the
  // PDF finishes loading; Thumbnails as a part, and the pages with the floating toolbars
  // and Thumbnails over them (5c), inside it, as they need it. The document draws no box of
  // its own in the page (`.ldoc`: display: contents).
  if (lab) {
    const outer = (
      <>
        {acts.dialog}
        <Fill name="crumbs">{topline}</Fill>
        {propsInPart && <Fill name="props">{propsEl}</Fill>}
        {dockedBars(lab).map(({ bar: b, key }) => <Fill key={key} name={key}><Bar layout={lab} bar={b} v={bar} /></Fill>)}
      </>
    );
    const inner = (shows) => (
      <>
        {!overThumbs && thumbsEl && <Fill name="thumbs"><div className={viewer.lthumbs}>{thumbsEl}</div></Fill>}
        <Fill name="pages">
          <div ref={viewerRef} className={viewer.stage}>
            <div className={viewer.body}>{shows}</div>
            {overThumbs && thumbsEl && <div className={`${viewer.tover} ${viewer["tover_" + overThumbs]}`} style={thumbsOwn} data-hide={hidesOn(findPart(lab.tree, "thumbs") || {}, narrow) ? "" : undefined}>{thumbsEl}</div>}
            {overProps && propsEl && <div className={`${viewer.tover} ${viewer["pover_" + overProps]}`} style={overProps === "card" ? { width: partWidth(lab.size, "props") } : undefined} data-hide={hidesOn(propsPart, narrow) ? "" : undefined}>{propsEl}</div>}
            <FloatingBars layout={lab} v={bar} narrow={narrow} />
          </div>
        </Fill>
      </>
    );
    return (
      <>
        {outer}
        {mode === "whole" ? (
          <Document file={downloadUrl} onLoadSuccess={onLoadSuccess} options={options} className={viewer.ldoc}
            loading={inner(loading)} error={inner(<p className={viewer.status}>The {kind} could not be loaded.</p>)}>
            {inner(body)}
          </Document>
        ) : inner(<>{!source && loading}{body}</>)}
      </>
    );
  }

  // The viewer: the top line, the toolbar, then the thumbnails (when shown) and the pages.
  return (
    <div ref={viewerRef} className={viewer.viewer}>
      {topline}

      <ViewerToolbar {...bar} hide={hidesOn(dockedBars(DEF_LAYOUT)[0].bar, narrow) ? "" : undefined} />

      {pagesArea}
      {acts.dialog}
    </div>
  );
}
