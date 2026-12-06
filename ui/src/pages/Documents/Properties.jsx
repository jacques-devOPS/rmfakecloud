import { useEffect, useState } from "react";
import { Button } from "react-bootstrap";
import { FaXmark } from "react-icons/fa6";
import moment from "moment";

import apiservice from "../../services/api.service";
import { formatBytes } from "../../common/size";
import viewer from "./Viewer.module.scss";

// The properties panel (V2): what the server reads from the document's files
// (GET /documents/:id/metadata), in groups. Only rows that have a value are shown, and a
// group with no row is left out. Only what the files say: nothing is guessed.

const TYPES = { pdf: "PDF", epub: "EPUB", notebook: "Notebook" };
const ORIENTATIONS = { portrait: "Portrait", landscape: "Landscape" };
const when = (t) => t && moment(t).format("L LT");
const list = (a) => a?.length ? a.join(", ") : null;
const yes = (b) => (b ? "Yes" : null);

function groups(info, file) {
  const pdf = info.pdf || {};
  return [
    ["Document", [
      ["Type", TYPES[info.fileType] || info.fileType],
      ["Size", info.size ? formatBytes(info.size) : null],
      ["Pages", info.pages],
      ["Pages with a page file", info.pagesWithInk],
      ["Folder", file.parent?.data?.name],
      ["Created", when(info.created)],
      ["Modified", when(info.modified)],
      ["Last opened", when(info.lastOpened)],
      ["Last page read", info.lastOpenedPage],
      ["Favourite", yes(info.pinned)],
      ["Tags", list(info.tags)],
      ["Page tags", list(info.pageTags)],
    ]],
    ["Book", [
      ["Title", info.title],
      ["Authors", list(info.authors)],
      ["Publisher", info.publisher],
      ["Published", info.published],
      ["Language", info.language],
    ]],
    ["PDF file", [
      ["Title", pdf.title],
      ["Author", pdf.author],
      ["Subject", pdf.subject],
      ["Keywords", pdf.keywords],
      ["Made with", pdf.creator],
      ["Producer", pdf.producer],
      ["Created", when(pdf.created)],
      ["Modified", when(pdf.modified)],
      ["Page size", pdf.pageSize],
      ["PDF version", pdf.version],
      ["Protected", yes(pdf.encrypted)],
      ["File size", info.payloadSize ? formatBytes(info.payloadSize) : null],
    ]],
    ["Content", [
      ["Orientation", ORIENTATIONS[info.orientation] || info.orientation],
      ["Templates", list(info.templates)],
      ["Typed text", yes(info.typedText)],
      ["Page file version", info.linesFormat],
    ]],
  ]
    .map(([name, rows]) => [name, rows.filter(([, v]) => v !== null && v !== undefined && v !== "" && v !== 0)])
    .filter(([, rows]) => rows.length);
}

export default function Properties({ file, onClose }) {
  const [info, setInfo] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setInfo(null);
    setFailed(false);
    apiservice.metadata(file.id)
      .then((i) => live && setInfo(i))
      .catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [file.id]);

  return (
    <aside className={viewer.props} data-testid="viewer-properties" aria-label="Properties">
      <div className={viewer.propshead}>
        <h2>Properties</h2>
        <Button variant="outline" size="sm" aria-label="Close properties" title="Close" onClick={onClose}><FaXmark /></Button>
      </div>
      {failed && <p className={viewer.status}>The properties could not be read.</p>}
      {!info && !failed && <p className={viewer.status}>Reading…</p>}
      {info && groups(info, file).map(([name, rows]) => (
        <section key={name} aria-label={name}>
          <h3>{name}</h3>
          <dl>
            {rows.map(([k, v]) => (
              <div key={k} className={viewer.proprow}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
        </section>
      ))}
    </aside>
  );
}
