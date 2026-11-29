import { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from "react";
import { Button, Dropdown, Form, Modal, ToggleButton, ToggleButtonGroup } from "react-bootstrap";
import Navbar from "react-bootstrap/Navbar";
import { FaChevronRight, FaChevronLeft, FaMinus, FaPlus, FaArrowLeft } from "react-icons/fa6";
import { AiOutlineDownload, AiOutlineInfoCircle } from "react-icons/ai";
import {
  MdFitScreen,
  MdOutlineWidthNormal,
  MdRotateRight,
  MdOutlineCropPortrait,
  MdOutlineViewAgenda,
  MdOutlineMenuBook,
  MdOutlineViewSidebar,
} from "react-icons/md";

import apiservice from "../../services/api.service";
import NameTag from "../../components/NameTag";
import Properties from "./Properties";
import Thumbnails from "./Thumbnails";
import InlineName from "./InlineName";
import { BsChevronRight } from "react-icons/bs";
import { toast } from "react-toastify";
import {
  PAGE_GAP,
  PAGE_PAD,
  parseZoom,
  percentOf,
  rotated,
  scaleFor,
  spreadStart,
  stepZoom,
} from "./viewerZoom";

import { pdfjs, Document, Page } from "react-pdf";

const PREFS_KEY = "rmfc.viewer";
// export menu: kept inside the window, not inside the toolbar, which scrolls sideways
// on phones and would push the menu off screen
const MENU_POPPER = {
  strategy: "fixed",
  modifiers: [{ name: "preventOverflow", options: { boundary: document.documentElement, rootBoundary: "viewport", padding: 4 } }],
};
const DEFAULT_PREFS = { layout: "single", fit: "page", pct: 100, thumbs: false, props: false };
// pages rendered before and after the visible ones in continuous layout
const RENDER_AHEAD = 2;
const LETTER = { w: 612, h: 792 };

function readPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
    // the properties panel used its own key before
    if (saved.props === undefined && localStorage.getItem("rmfc.properties.open") === "1") saved.props = true;
    return { ...DEFAULT_PREFS, ...saved };
  } catch {
    return DEFAULT_PREFS;
  }
}

function savePrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // not saved: defaults on the next visit
  }
}

const isTyping = (el) =>
  el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);

export default function FileViewer({ file, onSelect, onUpdate }) {
  const { data } = file;
  const [renaming, setRenaming] = useState(false);
  // back to the folder the document is in (button, Esc, Backspace)
  const backToFolder = useCallback(() => {
    if (file.parent) onSelect(file.parent);
  }, [file.parent, onSelect]);
  // "Save pages…" dialog: null = closed
  // pages dialog: null = closed; mode "copy" (new document) or "download"
  const [pagesDialog, setPagesDialog] = useState(null);
  const [pagesSpec, setPagesSpec] = useState("");
  const [pagesBusy, setPagesBusy] = useState(false);
  // shown right after a rename, until the refreshed list brings the new name
  const [shownName, setShownName] = useState(null);
  useEffect(() => setShownName(null), [data.name, file.id]);
  const rename = async (name) => {
    try {
      await apiservice.updateDocument(file.id, { name });
      setShownName(name);
      toast.success(`Renamed to ${name}`);
      onUpdate && onUpdate();
    } catch (e) {
      toast.error(`Rename failed: ${e.message}`);
      throw e;
    }
  };

  // fetch the whole export first, then hand the local copy to the viewer:
  // streaming large files into pdf.js stalls behind slow proxies (Cloudflare tunnel)
  const [pdfUrl, setPdfUrl] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [pages, setPages] = useState(0);
  const [sizes, setSizes] = useState([]); // page sizes in pt, index = page - 1
  const [page, setPage] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [prefs, setPrefs] = useState(readPrefs);
  const [view, setView] = useState({ w: 0, h: 0 });
  const [pageText, setPageText] = useState("1");
  const [zoomText, setZoomText] = useState("");
  const [scrollEl, setScrollEl] = useState(null);
  const scroller = useRef(null);
  const attachScroller = useCallback((el) => {
    scroller.current = el;
    setScrollEl(el);
  }, []);
  const [scrollTop, setScrollTop] = useState(0);
  const pdfDoc = useRef(null);
  const wheelAt = useRef(0);
  // continuous layout: set while the view scrolls itself, so the scroll handler leaves `page` alone
  const programmaticScroll = useRef(false);

  useEffect(() => {
    let url;
    let cancelled = false;
    setPdfUrl(null);
    setLoadError(null);
    setPage(1);
    setPages(0);
    setSizes([]);
    setRotation(0);
    apiservice
      .download(file.id)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setPdfUrl(url);
      })
      .catch((e) => {
        if (!cancelled) setLoadError(e?.message || "download failed");
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file.id]);

  const updatePrefs = useCallback((change) => {
    setPrefs((p) => {
      const next = { ...p, ...change };
      savePrefs(next);
      return next;
    });
  }, []);

  // size of the scrolling area
  useEffect(() => {
    const el = scrollEl;
    if (!el) return;
    const ro = new ResizeObserver(() => setView({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [scrollEl]);

  const onLoadSuccess = (pdf) => {
    pdfDoc.current = pdf;
    setPages(pdf.numPages);
    setPage(1);
    // page sizes (rotation set in the file included); cheap, no rendering
    const all = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      all.push(
        pdf.getPage(i).then((p) => {
          const vp = p.getViewport({ scale: 1 });
          return { w: vp.width, h: vp.height };
        })
      );
    }
    Promise.all(all)
      .then((s) => pdfDoc.current === pdf && setSizes(s))
      .catch(() => {});
  };

  const sizeOf = useCallback((n) => rotated(sizes[n - 1] || sizes[0] || LETTER, rotation), [sizes, rotation]);

  const layout = prefs.layout;
  const cols = layout === "two" ? 2 : 1;
  // what the fit modes fit: the current page in single-page layout; in continuous and
  // two-page layouts one size for the whole document, so the zoom does not change while
  // scrolling through pages of different sizes (notebook pages written past the screen
  // edge are exported larger): the widest page and the most common page height
  const fitSize = useMemo(() => {
    if (layout === "single" || sizes.length === 0) return null;
    const all = sizes.map((s) => rotated(s, rotation));
    const counts = new Map();
    let common = all[0];
    let best = 0;
    for (const sz of all) {
      const k = `${Math.round(sz.w)}x${Math.round(sz.h)}`;
      const n = (counts.get(k) || 0) + 1;
      counts.set(k, n);
      if (n > best) {
        best = n;
        common = sz;
      }
    }
    return { w: Math.max(...all.map((sz) => sz.w)), h: common.h };
  }, [layout, sizes, rotation]);
  const scale = scaleFor(prefs.fit, prefs.pct, fitSize || sizeOf(page), view, cols);
  const pct = percentOf(scale);

  useEffect(() => setZoomText(`${pct}%`), [pct]);
  useEffect(() => setPageText(String(page)), [page]);

  // continuous layout: top of each page in the scrolling area
  const offsets = useMemo(() => {
    const o = [];
    let y = PAGE_PAD;
    for (let n = 1; n <= pages; n++) {
      o.push(y);
      y += sizeOf(n).h * scale + PAGE_GAP;
    }
    return o;
  }, [pages, sizeOf, scale]);

  const scrollToPage = useCallback(
    (n) => {
      const el = scroller.current;
      if (!el) return;
      programmaticScroll.current = true;
      el.scrollTop = layout === "continuous" ? Math.max(0, (offsets[n - 1] ?? 0) - PAGE_PAD) : 0;
      requestAnimationFrame(() => (programmaticScroll.current = false));
    },
    [layout, offsets]
  );

  const goTo = useCallback(
    (n) => {
      if (!pages) return;
      const target = Math.min(pages, Math.max(1, n));
      setPage(target);
      scrollToPage(target);
    },
    [pages, scrollToPage]
  );

  const onPrev = () => goTo(layout === "two" ? spreadStart(page) - 2 : page - 1);
  const onNext = () => goTo(layout === "two" ? spreadStart(page) + 2 : page + 1);

  // keep the current page in view when zoom, rotation or layout change
  useLayoutEffect(() => {
    scrollToPage(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale, rotation, layout]);

  const onScroll = () => {
    const el = scroller.current;
    setScrollTop(el.scrollTop);
    if (layout !== "continuous" || programmaticScroll.current) return;
    const probe = el.scrollTop + el.clientHeight / 3;
    let n = 1;
    while (n < offsets.length && offsets[n] <= probe) n++;
    if (n !== page) setPage(n);
  };

  const zoomTo = useCallback((p) => updatePrefs({ fit: "custom", pct: p }), [updatePrefs]);
  const zoomStep = useCallback((dir) => zoomTo(stepZoom(pct, dir)), [pct, zoomTo]);
  const toggleFit = () => updatePrefs({ fit: prefs.fit === "page" ? "width" : "page" });
  const rotate = () => setRotation((r) => (r + 90) % 360);

  // Ctrl/Cmd + wheel (and trackpad pinch, which browsers report the same way) zooms the pages
  useEffect(() => {
    const el = scrollEl;
    if (!el) return;
    const onWheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const now = Date.now();
      if (now - wheelAt.current < 120) return;
      wheelAt.current = now;
      zoomStep(e.deltaY < 0 ? 1 : -1);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomStep, scrollEl]);

  // keyboard: arrows change page, Ctrl/Cmd + / - / 0 zoom
  useEffect(() => {
    const onKey = (e) => {
      // keys pressed in a dialog belong to the dialog (Esc closes it, nothing more)
      // (a dialog may have moved focus to the page body, hence the modal-open check)
      const inDialog = document.body.classList.contains("modal-open") || (e.target.closest && e.target.closest(".modal"));
      if (isTyping(e.target) || !pages || inDialog) return;
      const mod = e.ctrlKey || e.metaKey;
      if (pagesDialog !== null || renaming || document.querySelector(".dropdown-menu.show")) return;
      if (e.key === "F2") {
        e.preventDefault();
        setRenaming(true);
      } else if (!mod && (e.key === "Escape" || e.key === "Backspace")) {
        e.preventDefault();
        backToFolder();
      } else if (mod && (e.key === "+" || e.key === "=")) {
        e.preventDefault();
        zoomStep(1);
      } else if (mod && e.key === "-") {
        e.preventDefault();
        zoomStep(-1);
      } else if (mod && e.key === "0") {
        e.preventDefault();
        updatePrefs({ fit: "page" });
      } else if (!mod && !e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        if (e.key === "ArrowLeft") onPrev();
        else onNext();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const commitPage = () => {
    const n = parseInt(pageText, 10);
    if (Number.isFinite(n)) goTo(n);
    else setPageText(String(page));
  };
  const commitZoom = () => {
    const p = parseZoom(zoomText);
    if (p) zoomTo(p);
    else setZoomText(`${pct}%`);
  };

  const triggerDownload = (blob, filename) => {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  };
  const onDownloadPdf = () => {
    apiservice.download(data.id).then((blob) => triggerDownload(blob, data.name + ".pdf")).catch(() => {});
  };
  const onDownloadRmdoc = () => {
    apiservice.download(data.id, "rmdoc").then((blob) => triggerDownload(blob, data.name + ".rmdoc")).catch(() => {});
  };

  const pagesLabel = (spec) => spec.replace(/\s+/g, "");
  const openPages = (mode) => {
    setPagesSpec(String(page));
    setPagesDialog(mode);
  };
  // editable: .rmdoc keeping strokes and typed text (for a reMarkable); else PDF (for reading anywhere)
  const runPages = async (editable, asDocument) => {
    const spec = pagesSpec.trim();
    if (!spec) return;
    setPagesBusy(true);
    try {
      const name = `${data.name} - p${pagesLabel(spec)}`;
      const blob = editable
        ? await apiservice.download(data.id, "rmdoc", spec, name)
        : await apiservice.download(data.id, null, spec);
      if (asDocument) {
        const parent = file.parent && file.parent.id !== "root" ? file.parent.id : "";
        await apiservice.upload(parent, [new File([blob], `${name}.rmdoc`, { type: "application/zip" })]);
        toast.success(`Created ${name}`);
        onUpdate && onUpdate();
      } else {
        triggerDownload(blob, `${name}.${editable ? "rmdoc" : "pdf"}`);
      }
      setPagesDialog(null);
    } catch (e) {
      toast.error(`Export failed: ${e.message}`);
    } finally {
      setPagesBusy(false);
    }
  };

  const options = useMemo(() => ({ worker: new pdfjs.PDFWorker() }), []);

  const renderPage = (n) => {
    const s = sizeOf(n);
    return (
      <div
        key={n}
        className={"viewer-page" + (n === page && layout !== "single" ? " current" : "")}
        data-page={n}
        style={{ width: Math.round(s.w * scale), height: Math.round(s.h * scale) }}
      >
        <Page
          pageNumber={n}
          width={Math.round(s.w * scale)}
          rotate={rotation}
          renderAnnotationLayer={false}
          renderTextLayer={false}
          loading=""
        />
      </div>
    );
  };

  let body = null;
  if (pages) {
    if (layout === "continuous") {
      // render the pages near the visible area; the others keep their size as empty boxes
      const top = scrollTop - view.h;
      const bottom = scrollTop + 2 * view.h;
      body = (
        <div className="viewer-stack">
          {offsets.map((y, i) => {
            const n = i + 1;
            const s = sizeOf(n);
            const near = y + s.h * scale >= top && y <= bottom;
            if (near || Math.abs(n - page) <= RENDER_AHEAD) return renderPage(n);
            return (
              <div
                key={n}
                className="viewer-page placeholder"
                data-page={n}
                style={{ width: Math.round(s.w * scale), height: Math.round(s.h * scale) }}
              />
            );
          })}
        </div>
      );
    } else if (layout === "two") {
      const first = spreadStart(page);
      body = (
        <div className="viewer-spread">
          {renderPage(first)}
          {first + 1 <= pages && renderPage(first + 1)}
        </div>
      );
    } else {
      body = <div className="viewer-spread">{renderPage(page)}</div>;
    }
  }

  const fitIsPage = prefs.fit === "page";
  return (
    <>
      <Navbar style={{ marginLeft: "-12px" }}>
        {file && (
          <div className="viewer-crumbs">
            {file.parent && (
              <Button variant="outline" className="crumb-back" onClick={backToFolder} title="Back to the folder (Esc)" aria-label="Back to the folder">
                <FaArrowLeft />
              </Button>
            )}
            {file.parent && (
              <>
                <NameTag node={file.parent} onSelect={onSelect} />
                <BsChevronRight />
              </>
            )}
            {renaming ? (
              <InlineName name={shownName || data.name} onSave={rename} onDone={() => setRenaming(false)} className="crumb-edit" />
            ) : (
              <button type="button" className="crumb-name" onClick={() => setRenaming(true)} title="Click to rename (F2)">
                {shownName || data.name}
              </button>
            )}
          </div>
        )}
      </Navbar>

      <div className="viewer-toolbar" role="toolbar" aria-label="Document viewer">
        <div className="tb-group">
          <Button
            size="sm"
            variant={prefs.thumbs ? "light" : "outline-secondary"}
            onClick={() => updatePrefs({ thumbs: !prefs.thumbs })}
            title="Page thumbnails"
            aria-pressed={prefs.thumbs}
          >
            <MdOutlineViewSidebar />
          </Button>
        </div>

        <div className="tb-group">
          <Button size="sm" variant="outline-secondary" onClick={onPrev} disabled={page <= 1} title="Previous page (←)">
            <FaChevronLeft />
          </Button>
          <input
            className="tb-input tb-page"
            aria-label="Page number"
            value={pageText}
            onChange={(e) => setPageText(e.target.value)}
            onBlur={commitPage}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            onFocus={(e) => e.target.select()}
          />
          <span className="tb-total">/ {pages || "–"}</span>
          <Button
            size="sm"
            variant="outline-secondary"
            onClick={onNext}
            disabled={!pages || (layout === "two" ? spreadStart(page) + 2 > pages : page >= pages)}
            title="Next page (→)"
          >
            <FaChevronRight />
          </Button>
        </div>

        <div className="tb-group">
          <Button size="sm" variant="outline-secondary" onClick={() => zoomStep(-1)} title="Zoom out (Ctrl −)">
            <FaMinus />
          </Button>
          <input
            className="tb-input tb-zoom"
            aria-label="Zoom"
            value={zoomText}
            onChange={(e) => setZoomText(e.target.value)}
            onBlur={commitZoom}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            onFocus={(e) => e.target.select()}
          />
          <Button size="sm" variant="outline-secondary" onClick={() => zoomStep(1)} title="Zoom in (Ctrl +)">
            <FaPlus />
          </Button>
          <Button
            size="sm"
            variant="outline-secondary"
            onClick={toggleFit}
            title={fitIsPage ? "Fit to width" : "Fit to page (Ctrl 0)"}
            aria-label={fitIsPage ? "Fit to width" : "Fit to page"}
          >
            {fitIsPage ? <MdOutlineWidthNormal /> : <MdFitScreen />}
          </Button>
          <Button size="sm" variant="outline-secondary" onClick={rotate} title="Rotate clockwise">
            <MdRotateRight />
          </Button>
        </div>

        <ToggleButtonGroup
          type="radio"
          name="viewer-layout"
          size="sm"
          className="tb-group"
          value={layout}
          onChange={(v) => updatePrefs({ layout: v })}
        >
          <ToggleButton id="layout-single" value="single" variant="outline-secondary" title="One page">
            <MdOutlineCropPortrait />
          </ToggleButton>
          <ToggleButton id="layout-continuous" value="continuous" variant="outline-secondary" title="Continuous scroll">
            <MdOutlineViewAgenda />
          </ToggleButton>
          <ToggleButton id="layout-two" value="two" variant="outline-secondary" title="Two pages">
            <MdOutlineMenuBook />
          </ToggleButton>
        </ToggleButtonGroup>

        <div className="tb-spacer" />

        <div className="tb-group">
          <Button
            size="sm"
            variant={prefs.props ? "light" : "outline-secondary"}
            onClick={() => updatePrefs({ props: !prefs.props })}
            title="Properties"
            aria-pressed={prefs.props}
          >
            <AiOutlineInfoCircle />
          </Button>
          <Dropdown align="end">
            <Dropdown.Toggle size="sm" variant="secondary" title="Export">
              <AiOutlineDownload />
            </Dropdown.Toggle>
            {/* fixed: the toolbar scrolls sideways on phones and would clip the menu */}
            <Dropdown.Menu popperConfig={MENU_POPPER}>
              <Dropdown.Header>Whole document</Dropdown.Header>
              <Dropdown.Item onClick={onDownloadPdf}>Download for reading anywhere (PDF)</Dropdown.Item>
              <Dropdown.Item onClick={onDownloadRmdoc}>Download for a reMarkable, editable (.rmdoc)</Dropdown.Item>
              <Dropdown.Divider />
              <Dropdown.Header>Pages</Dropdown.Header>
              <Dropdown.Item onClick={() => openPages("copy")} disabled={!pages}>Copy pages to a new document…</Dropdown.Item>
              <Dropdown.Item onClick={() => openPages("download")} disabled={!pages}>Download pages…</Dropdown.Item>
            </Dropdown.Menu>
          </Dropdown>
        </div>
      </div>

      {file && (
        <div className="viewer-row">
          {pdfUrl && (
            <Document file={pdfUrl} onLoadSuccess={onLoadSuccess} options={options} className="viewer-document" loading="">
              {prefs.thumbs && pages > 0 && (
                <Thumbnails pages={pages} sizeOf={sizeOf} rotation={rotation} current={page} onPick={goTo} />
              )}
              <div ref={attachScroller} className={"viewer-pages layout-" + layout} onScroll={onScroll} tabIndex={-1}>
                {body}
              </div>
            </Document>
          )}
          {!pdfUrl && (
            <div className="viewer-pages">
              {loadError ? <div className="viewer-msg">Failed to load document: {loadError}</div> : <div className="viewer-msg">Loading…</div>}
            </div>
          )}
          {prefs.props && <Properties file={file} />}
        </div>
      )}
      <Modal show={pagesDialog !== null} onHide={() => setPagesDialog(null)}>
        <Modal.Header closeButton>{pagesDialog === "copy" ? "Copy pages to a new document" : "Download pages"}</Modal.Header>
        <Modal.Body>
          <Form onSubmit={(e) => { e.preventDefault(); if (pagesDialog === "copy") runPages(true, true); }}>
            <Form.Label htmlFor="pages-spec">Pages (of {pages}): 3, or 1-3, 5, or 7- for 7 to the end</Form.Label>
            <Form.Control
              id="pages-spec"
              autoFocus
              type="text"
              value={pagesSpec}
              onChange={(e) => setPagesSpec(e.currentTarget.value)}
            />
            <Form.Text muted>
              {pagesDialog === "copy"
                ? "Creates an editable notebook in this folder. It appears on the tablet at the next sync."
                : "Saved to your computer only. PDF opens anywhere, with your writing drawn onto the pages. .rmdoc keeps everything editable, for a reMarkable."}
            </Form.Text>
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline" onClick={() => setPagesDialog(null)}>Cancel</Button>
          {pagesDialog === "copy" ? (
            <Button variant="primary" onClick={() => runPages(true, true)} disabled={pagesBusy || !pagesSpec.trim()}>
              Create
            </Button>
          ) : (
            <>
              <Button variant="outline-secondary" onClick={() => runPages(false, false)} disabled={pagesBusy || !pagesSpec.trim()}>
                For reading anywhere (PDF)
              </Button>
              <Button variant="outline-secondary" onClick={() => runPages(true, false)} disabled={pagesBusy || !pagesSpec.trim()}>
                For a reMarkable (.rmdoc)
              </Button>
            </>
          )}
        </Modal.Footer>
      </Modal>
    </>
  );
}
