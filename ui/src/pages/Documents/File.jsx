import { useState, useEffect, useRef, useMemo } from "react";
import { Button, ButtonGroup, Dropdown } from "react-bootstrap";
import Navbar from 'react-bootstrap/Navbar';
import { FaChevronRight, FaChevronLeft, FaArrowLeft } from "react-icons/fa6";
import { AiOutlineDownload } from "react-icons/ai";
import constants from "../../common/constants";

import apiservice from "../../services/api.service"
import NameTag from "./NameTag"
import styles from "./Documents.module.scss"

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


export default function FileViewer({ file, onSelect, onUpdate }) {
  const { data } = file;

  const downloadUrl = `${constants.ROOT_URL}/documents/${file.id}`;

  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  // const [width, setWidth] = useState(100);
  const [height, setHeight] = useState(100);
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
	const parent = useRef(null);
	useEffect(() => {
		const resizeObserver = new ResizeObserver((event) => {
			// Depending on the layout, you may need to swap inlineSize with blockSize
			// https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserverEntry/contentBoxSize
			// setWidth(event[0].contentBoxSize[0].inlineSize);
			setHeight(event[0].contentBoxSize[0].blockSize);
		});

		resizeObserver.observe(parent.current);
	});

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
      if (e.key !== "Escape") return;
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

  return (
    <>
      <Navbar style={{ marginLeft: '-12px' }}>
        <div className={styles.backslot}>
          <Button variant="outline" aria-label="Back to the folder" title="Back to the folder (Esc)"
            onClick={back}><FaArrowLeft /></Button>
        </div>
        { file && (<div><NameTag key={file.id} node={file} onSelect={onSelect} onRenamed={onUpdate} /></div>) }
      </Navbar>

      <Navbar>
        {pages > 1 && (
          <div>
            <ButtonGroup aria-label="Basic example">
              <Button size="sm" variant="outline-secondary" onClick={onPrev}><FaChevronLeft /></Button>
              <Button size="sm" variant="outline-secondary" onClick={onNext}><FaChevronRight /></Button>
            </ButtonGroup>
            <span style={{ margin: '0 10px' }}>
              Page: {page} of {pages}
            </span>
          </div>
        )}
        <div style={{ flex: 1 }}></div>

        <Dropdown align="end">
          <Dropdown.Toggle size="sm" variant="secondary">
            <AiOutlineDownload />
          </Dropdown.Toggle>
          <Dropdown.Menu>
            <Dropdown.Item onClick={onDownloadPdf}>Download PDF</Dropdown.Item>
            <Dropdown.Item onClick={onDownloadRmdoc}>Download .rmdoc</Dropdown.Item>
          </Dropdown.Menu>
        </Dropdown>

      </Navbar>


      {file && (
        <div ref={parent} style={{height: "95%"}}>
		  <Document file={downloadUrl} onLoadSuccess={onLoadSuccess} options={options}>
            <Page pageNumber={page} 
							// width={ width } 
							height={ height} 
							renderAnnotationLayer={false} 
							renderTextLayer={false}
						/>
          </Document>
        </div>
      )}
    </>
  );
}
