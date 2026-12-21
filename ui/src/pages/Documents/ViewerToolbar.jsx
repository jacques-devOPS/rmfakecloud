import { useEffect, useState } from "react";
import { Button, ButtonGroup, Dropdown, Form, InputGroup } from "react-bootstrap";
import { FaChevronRight, FaChevronLeft, FaMinus, FaPlus, FaCheck } from "react-icons/fa6";
import { AiOutlineDownload } from "react-icons/ai";
import { BsEye } from "react-icons/bs";

import { MARGINS, percent } from "./zoom";
import viewer from "./Viewer.module.scss";

// The viewer's toolbar (V1): pages and zoom, then the View menu (fit, layout, rotate,
// thumbnails) and export. One row at every width. The pages and zoom part scrolls
// sideways if it ever holds more than fits, with no visible scroll bar, so the page never
// moves; the two menus stay outside it, so nothing cuts them.

export const FIT_NAMES = { page: "Whole page", width: "Width", height: "Height", actual: "Tablet size (100 %)" };
export const LAYOUT_NAMES = { single: "One page", continuous: "Continuous", spread: "Two pages" };

export function Choice({ checked, onClick, children }) {
  return (
    <Dropdown.Item as="button" role="menuitemradio" aria-checked={checked} onClick={onClick} className={viewer.choice}>
      <span>{children}</span>
      {checked && <FaCheck aria-hidden="true" />}
    </Dropdown.Item>
  );
}

// the choices of a viewer menu, in sections (menuSections in layout/schema.js): "fit" (with
// the margin at Width), "layout", then "rotate" and "thumbs"; `v` holds the values and
// handlers, `idp` makes the group ids unique when several menus exist (LAB step 5b)
export function Choices({ sections, v, idp = "view" }) {
  const out = [];
  const line = (k) => out.length > 0 && out.push(<Dropdown.Divider key={`d-${k}`} />);
  if (sections.includes("fit")) {
    out.push(
      <div key="fit" role="group" aria-labelledby={`${idp}-fit`}>
        <Dropdown.Header id={`${idp}-fit`}>Fit</Dropdown.Header>
        {Object.entries(FIT_NAMES).map(([key, name]) => (
          <Choice key={key} checked={v.fit === key} onClick={() => v.onFit(key)}>{name}</Choice>
        ))}
      </div>,
      <Dropdown.Divider key="d-m" />,
      <div key="margin" role="group" aria-labelledby={`${idp}-margin`}>
        <Dropdown.Header id={`${idp}-margin`}>Margin at Width</Dropdown.Header>
        {MARGINS.map((m) => (
          <Choice key={m} checked={v.margin === m} onClick={() => v.onMargin(m)}>{m ? `${m} % a side` : "None"}</Choice>
        ))}
      </div>,
    );
  }
  if (sections.includes("layout")) {
    line("l");
    out.push(
      <div key="layout" role="group" aria-labelledby={`${idp}-layout`}>
        <Dropdown.Header id={`${idp}-layout`}>Layout</Dropdown.Header>
        {Object.entries(LAYOUT_NAMES).map(([key, name]) => (
          <Choice key={key} checked={v.layout === key} onClick={() => v.onLayout(key)}>{name}</Choice>
        ))}
      </div>,
    );
  }
  if (sections.includes("rotate") || sections.includes("thumbs")) line("o");
  if (sections.includes("rotate")) out.push(<Dropdown.Item key="rotate" as="button" role="menuitem" onClick={v.onRotate}>Rotate</Dropdown.Item>);
  if (sections.includes("thumbs")) {
    out.push(
      <Dropdown.Item key="thumbs" as="button" role="menuitemcheckbox" aria-checked={v.thumbnails} onClick={v.onThumbnails} className={viewer.choice}>
        <span>Thumbnails</span>
        {v.thumbnails && <FaCheck aria-hidden="true" />}
      </Dropdown.Item>,
    );
  }
  return out;
}

// the page box: type a page number, Enter jumps; leaving it shows the page again
export function PageBox({ page, pages, onPage, disabled }) {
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
  fit, onFit, margin, onMargin, layout, onLayout, onRotate, thumbnails, onThumbnails,
  onDownloadPdf, onDownloadRmdoc, hide,
}) {
  return (
    <div className={viewer.toolbar} data-testid="viewer-toolbar" data-hide={hide}>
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
          <Choices sections={["fit", "layout", "rotate", "thumbs"]} v={{ fit, onFit, margin, onMargin, layout, onLayout, onRotate, thumbnails, onThumbnails }} />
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
