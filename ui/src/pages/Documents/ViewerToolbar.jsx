import { useEffect, useState } from "react";
import { Button, ButtonGroup, Dropdown, Form, InputGroup } from "react-bootstrap";
import { FaChevronRight, FaChevronLeft, FaMinus, FaPlus, FaCheck } from "react-icons/fa6";
import { AiOutlineDownload } from "react-icons/ai";
import { BsEye } from "react-icons/bs";

import { MARGINS, percent } from "./zoom";
import viewer from "./Viewer.module.scss";

// The viewer's toolbar (V1): pages and zoom, then the View menu (fit, layout, rotate,
// thumbnails, properties) and export. One row at every width. The pages and zoom part scrolls
// sideways if it ever holds more than fits, with no visible scroll bar, so the page never
// moves; the two menus stay outside it, so nothing cuts them.

const FIT_NAMES = { page: "Whole page", width: "Width", height: "Height", actual: "Tablet size (100 %)" };
const LAYOUT_NAMES = { single: "One page", continuous: "Continuous", spread: "Two pages" };

function Choice({ checked, onClick, children }) {
  return (
    <Dropdown.Item as="button" role="menuitemradio" aria-checked={checked} onClick={onClick} className={viewer.choice}>
      <span>{children}</span>
      {checked && <FaCheck aria-hidden="true" />}
    </Dropdown.Item>
  );
}

// the page box: type a page number, Enter jumps; leaving it shows the page again
function PageBox({ page, pages, onPage, disabled }) {
  const [draft, setDraft] = useState(String(page));
  useEffect(() => setDraft(String(page)), [page]);
  const go = () => {
    const n = parseInt(draft, 10);
    if (n >= 1 && n <= pages) onPage(n);
    else setDraft(String(page));
  };
  return (
    <Form.Control
      size="sm"
      className={viewer.pagebox_input}
      aria-label="Page"
      inputMode="numeric"
      disabled={disabled}
      value={disabled ? "–" : draft}
      onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
      onKeyDown={(e) => {
        if (e.key === "Enter") go();
        if (e.key === "Escape") {
          // Esc in the box: back to the page shown (the viewer leaves keys in fields alone)
          setDraft(String(page));
          e.currentTarget.blur();
        }
      }}
      onBlur={() => setDraft(String(page))}
    />
  );
}

export default function ViewerToolbar({
  loaded, page, pages, onPage, onPrev, onNext, canPrev, canNext,
  zoom, onZoomIn, onZoomOut, onRefit, canZoomIn, canZoomOut,
  fit, onFit, margin, onMargin, layout, onLayout, onRotate, thumbnails, onThumbnails, properties, onProperties,
  onDownloadPdf, onDownloadRmdoc,
}) {
  return (
    <div className={`${viewer.toolbar} ${viewer.bar}`} data-testid="viewer-toolbar">
      <div className={viewer.strip} data-testid="viewer-strip">
        {/* one group: previous, next, the page box and "/ n", joined, one height */}
        <InputGroup size="sm" className={viewer.pagesgroup} aria-label="Pages" role="group">
          <Button variant="outline-secondary" aria-label="Previous page" title="Previous page (←)" onClick={onPrev} disabled={!loaded || !canPrev}><FaChevronLeft /></Button>
          <Button variant="outline-secondary" aria-label="Next page" title="Next page (→)" onClick={onNext} disabled={!loaded || !canNext}><FaChevronRight /></Button>
          <PageBox page={page} pages={pages} onPage={onPage} disabled={!loaded} />
          <InputGroup.Text className={viewer.pages}>/ {loaded ? pages : "–"}</InputGroup.Text>
        </InputGroup>

        <ButtonGroup aria-label="Zoom">
          <Button size="sm" variant="outline-secondary" aria-label="Zoom out" title="Zoom out (Ctrl −)" onClick={onZoomOut} disabled={!loaded || !canZoomOut}><FaMinus /></Button>
          <Button size="sm" variant="outline-secondary" className={viewer.percent} title="Back to the fit (Ctrl 0)" aria-label={`Zoom ${zoom ? percent(zoom) : ""}, back to the fit`} onClick={onRefit} disabled={!loaded}>
            {loaded && zoom ? percent(zoom) : "–"}
          </Button>
          <Button size="sm" variant="outline-secondary" aria-label="Zoom in" title="Zoom in (Ctrl +)" onClick={onZoomIn} disabled={!loaded || !canZoomIn}><FaPlus /></Button>
        </ButtonGroup>
      </div>

      <Dropdown align="end">
        <Dropdown.Toggle size="sm" variant="outline-secondary" aria-label="View" title="View" disabled={!loaded}>
          <BsEye /> <span className={viewer.label}>View</span>
        </Dropdown.Toggle>
        <Dropdown.Menu role="menu" aria-label="View">
          <div role="group" aria-labelledby="view-fit">
            <Dropdown.Header id="view-fit">Fit</Dropdown.Header>
            {Object.entries(FIT_NAMES).map(([key, name]) => (
              <Choice key={key} checked={fit === key} onClick={() => onFit(key)}>{name}</Choice>
            ))}
          </div>
          <Dropdown.Divider />
          <div role="group" aria-labelledby="view-margin">
            <Dropdown.Header id="view-margin">Margin at Width</Dropdown.Header>
            {MARGINS.map((m) => (
              <Choice key={m} checked={margin === m} onClick={() => onMargin(m)}>{m ? `${m} % a side` : "None"}</Choice>
            ))}
          </div>
          <Dropdown.Divider />
          <div role="group" aria-labelledby="view-layout">
            <Dropdown.Header id="view-layout">Layout</Dropdown.Header>
            {Object.entries(LAYOUT_NAMES).map(([key, name]) => (
              <Choice key={key} checked={layout === key} onClick={() => onLayout(key)}>{name}</Choice>
            ))}
          </div>
          <Dropdown.Divider />
          <Dropdown.Item as="button" role="menuitem" onClick={onRotate}>Rotate</Dropdown.Item>
          <Dropdown.Item as="button" role="menuitemcheckbox" aria-checked={thumbnails} onClick={onThumbnails} className={viewer.choice}>
            <span>Thumbnails</span>
            {thumbnails && <FaCheck aria-hidden="true" />}
          </Dropdown.Item>
          <Dropdown.Item as="button" role="menuitemcheckbox" aria-checked={properties} onClick={onProperties} className={viewer.choice}>
            <span>Properties</span>
            {properties && <FaCheck aria-hidden="true" />}
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown>

      <Dropdown align="end" className={viewer.end}>
        <Dropdown.Toggle size="sm" variant="outline-secondary" aria-label="Download" title="Download">
          <AiOutlineDownload />
        </Dropdown.Toggle>
        <Dropdown.Menu>
          <Dropdown.Item onClick={onDownloadPdf}>Download PDF</Dropdown.Item>
          <Dropdown.Item onClick={onDownloadRmdoc}>Download .rmdoc</Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown>
    </div>
  );
}
