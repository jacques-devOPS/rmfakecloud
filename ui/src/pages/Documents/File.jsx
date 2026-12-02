import { useState, useEffect, useRef, useMemo } from "react";
import { Button, ButtonGroup, Dropdown } from "react-bootstrap";
import { FaChevronRight, FaChevronLeft, FaArrowLeft } from "react-icons/fa6";
import { AiOutlineDownload } from "react-icons/ai";
import constants from "../../common/constants";

import apiservice from "../../services/api.service"
import NameTag from "./NameTag"
import styles from "./Documents.module.scss"
import viewer from "./Viewer.module.scss"

import { saveBlob } from "../../common/download";
import { pdfjs, Document, Page } from "react-pdf";
// import 'react-pdf/dist/Page/AnnotationLayer.css';
// import 'react-pdf/dist/Page/TextLayer.css';
// import 'react-pdf/dist/Page/TextLayer.css';
//pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.js"
// pdfjs.GlobalWorkerOptions.workerSrc = new URL(
//   'pdfjs-dist/build/pdf.worker.min.mjs',
//   import.meta.url,
// ).toString(); 


export default function FileViewer({ file, lead, onSelect, onUpdate }) {
  const { data } = file;

  const downloadUrl = `${constants.ROOT_URL}/documents/${file.id}`;

  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const onLoadSuccess = (pdf) => {
    setPage(1);
    setPages(pdf.numPages);
  };
  const onPrev = () => {
    setPage((p) => {
      return Math.max(p - 1, 1);
    });
  };
  const onNext = () => {
    setPage((p) => {
      return Math.min(p + 1, pages);
    });
  };

  // The page fits the room the layout gives it, whole: as wide as the box allows, and no
  // taller than the box. One watcher on the box while the viewer is open (#121).
  const box = useRef(null);
  const [room, setRoom] = useState(null); // { width, height } of the box
  const [ratio, setRatio] = useState(null); // page width / height
  useEffect(() => {
    const watcher = new ResizeObserver(([entry]) => {
      const { inlineSize: width, blockSize: height } = entry.contentBoxSize[0];
      setRoom({ width, height });
    });
    watcher.observe(box.current);
    return () => watcher.disconnect();
  }, []);
  const onPageLoad = (p) => setRatio(p.originalWidth / p.originalHeight);
  const pageWidth = room && ratio ? Math.floor(Math.min(room.width, room.height * ratio)) : undefined;
  const pageHeight = room && !ratio ? Math.floor(room.height) : undefined;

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

  // Back to the folder the document is in: the arrow, or Esc. Esc typed in a field (the
  // rename box, the sidebar search) belongs to that field. The download menu keeps Esc
  // while its button has focus (react-bootstrap Dropdown): a click elsewhere frees it.
  const back = () => onSelect(file.parent.id);
  const backRef = useRef(back);
  backRef.current = back;
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return; // handled already (the drawer)
      if (e.target.closest?.("input, textarea, select, [contenteditable='true']")) return;
      backRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  let options = useMemo(()=> {
    return {
      worker: new pdfjs.PDFWorker()
    }
  },[pdfjs])

  // The viewer: the top line, the toolbar strip, then the page. The toolbar is one row;
  // when it holds more than fits it scrolls sideways and the page does not move.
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

      <div className={viewer.toolbar} data-testid="viewer-toolbar">
        {pages > 1 && (
          <>
            <ButtonGroup aria-label="Page">
              <Button size="sm" variant="outline-secondary" aria-label="Previous page" onClick={onPrev}><FaChevronLeft /></Button>
              <Button size="sm" variant="outline-secondary" aria-label="Next page" onClick={onNext}><FaChevronRight /></Button>
            </ButtonGroup>
            <span className={viewer.pagenumber}>
              Page: {page} of {pages}
            </span>
          </>
        )}

        {/* the menu is placed against the window, so the strip never cuts it */}
        <Dropdown align="end" className={viewer.end}>
          <Dropdown.Toggle size="sm" variant="secondary" aria-label="Download">
            <AiOutlineDownload />
          </Dropdown.Toggle>
          <Dropdown.Menu popperConfig={{ strategy: "fixed" }}>
            <Dropdown.Item onClick={onDownloadPdf}>Download PDF</Dropdown.Item>
            <Dropdown.Item onClick={onDownloadRmdoc}>Download .rmdoc</Dropdown.Item>
          </Dropdown.Menu>
        </Dropdown>
      </div>

      <div ref={box} className={viewer.pagebox} data-testid="viewer-page">
        <Document file={downloadUrl} onLoadSuccess={onLoadSuccess} options={options}>
          {room && (
            <Page pageNumber={page}
              width={pageWidth}
              height={pageHeight}
              onLoadSuccess={onPageLoad}
              renderAnnotationLayer={false}
              renderTextLayer={false}
            />
          )}
        </Document>
      </div>
    </div>
  );
}
