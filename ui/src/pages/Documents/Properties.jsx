import { useEffect, useRef, useState } from "react";
import moment from "moment";
import apiservice from "../../services/api.service";
import { formatBytes } from "./FileList";

const TYPE_LABEL = { pdf: "PDF", epub: "EPUB", notebook: "Notebook" };
const WIDTH_KEY = "rmfc.properties.width";
const MIN_WIDTH = 220;
const MAX_WIDTH = 640;

function readWidth() {
  try {
    const w = parseInt(localStorage.getItem(WIDTH_KEY), 10);
    if (w >= MIN_WIDTH && w <= MAX_WIDTH) return w;
  } catch {
    // storage unavailable: default width
  }
  return 300;
}

const date = (v) => (v ? moment(v).format("L LT") : null);

function folderPath(node) {
  const names = [];
  for (let n = node?.parent; n; n = n.parent) if (n.data?.name) names.unshift(n.data.name);
  return names.join(" / ");
}

// rows with an empty value are not shown; a section with no rows is not shown
function Section({ title, rows }) {
  const shown = rows.filter(([, v]) => v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && v.length === 0));
  if (shown.length === 0) return null;
  return (
    <div className="props-section">
      <div className="props-title">{title}</div>
      <dl>
        {shown.map(([k, v]) => (
          <div className="props-row" key={k}>
            <dt>{k}</dt>
            <dd>{Array.isArray(v) ? v.join(", ") : v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

// Properties panel of the viewer: document, book, PDF file and reMarkable data.
// The left edge can be dragged to change the width.
export default function Properties({ file }) {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [width, setWidth] = useState(readWidth);
  const dragging = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setInfo(null);
    setError(null);
    apiservice
      .documentInfo(file.id)
      .then((i) => !cancelled && setInfo(i))
      .catch((e) => !cancelled && setError(e?.message || "not available"));
    return () => {
      cancelled = true;
    };
  }, [file.id]);

  useEffect(() => {
    const move = (e) => {
      if (!dragging.current) return;
      const right = document.documentElement.clientWidth;
      const w = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, right - e.clientX));
      setWidth(w);
    };
    const up = () => {
      if (!dragging.current) return;
      dragging.current = false;
      document.body.style.userSelect = "";
      setWidth((w) => {
        try {
          localStorage.setItem(WIDTH_KEY, String(w));
        } catch {
          // not saved: width resets on reload
        }
        return w;
      });
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    return () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
  }, []);

  const startDrag = (e) => {
    e.preventDefault();
    dragging.current = true;
    document.body.style.userSelect = "none";
  };

  const pdf = info?.pdf;
  return (
    <aside className="props-panel" style={{ width }} aria-label="Properties">
      <div className="props-handle" onMouseDown={startDrag} title="Drag to resize" />
      <div className="props-body">
        {error && <div className="props-empty">Properties not available: {error}</div>}
        {!info && !error && <div className="props-empty">Loading…</div>}
        {info && (
          <>
            <Section
              title="Document"
              rows={[
                ["Name", info.name],
                ["Type", TYPE_LABEL[info.fileType] || info.fileType],
                ["Folder", folderPath(file) || "My Files"],
                ["Size", info.size ? formatBytes(info.size) : null],
                ["File size", info.payloadSize ? formatBytes(info.payloadSize) : null],
                ["Pages", info.pages || null],
                ["Created", date(info.created)],
                ["Modified", date(info.modified)],
                ["Last opened", date(info.lastOpened)],
                ["Last opened page", info.lastOpenedPage || null],
                ["Favourite", info.pinned ? "Yes" : null],
                ["Tags", info.tags],
              ]}
            />
            <Section
              title="Book"
              rows={[
                ["Title", info.title],
                ["Authors", info.authors],
                ["Publisher", info.publisher],
                ["Published", info.published],
                ["Language", info.language],
              ]}
            />
            {pdf && (
              <Section
                title="PDF file"
                rows={[
                  ["Title", pdf.title],
                  ["Author", pdf.author],
                  ["Subject", pdf.subject],
                  ["Keywords", pdf.keywords],
                  ["Created with", pdf.creator],
                  ["Producer", pdf.producer],
                  ["Created", date(pdf.created)],
                  ["Modified", date(pdf.modified)],
                  ["Pages in file", pdf.pages || null],
                  ["Page size", pdf.pageSize],
                  ["PDF version", pdf.version],
                  ["Password protected", pdf.encrypted ? "Yes" : null],
                ]}
              />
            )}
            <Section
              title="reMarkable"
              rows={[
                ["Made on", info.device],
                ["Orientation", info.orientation],
                ["Pages written on", info.pagesWithInk || null],
                ["Typed text", info.typedText ? "Yes" : null],
                ["Templates", info.templates],
                ["Lines format", info.linesFormat],
                ["Content format", info.formatVersion ? `version ${info.formatVersion}` : null],
              ]}
            />
          </>
        )}
      </div>
    </aside>
  );
}
