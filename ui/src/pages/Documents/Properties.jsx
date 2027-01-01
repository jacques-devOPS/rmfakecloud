import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CloseButton } from "react-bootstrap";
import moment from "moment";

import apiservice from "../../services/api.service";
import { formatBytes } from "../../common/size";
import { layFields } from "../../layout/fields";
import { templateName } from "./templates";
import viewer from "./Viewer.module.scss";

// Properties (#155): what the server reads from the document's files (GET
// /documents/:id/metadata), in groups, drawn as the lab draws the block: the columns by the rule
// shared with it (layFields). Only rows that have a value are shown, and a group with no row is
// left out. Only what the files say: nothing is guessed. A row: its name, its value, and what
// hovering shows in place of the value (the value itself when left out).

const TYPES = { pdf: "PDF", epub: "EPUB", notebook: "Notebook" };
const ORIENTATIONS = { portrait: "Portrait", landscape: "Landscape" };
const when = (t) => (t ? [moment(t).format("L"), moment(t).format("L LT")] : []); // the day; the time too on hover
const list = (a) => a?.join(", ");
const yes = (b) => (b ? "Yes" : null);
const bytes = (n) => (n ? formatBytes(n) : null);

function groups(info, file, entries) {
  const pdf = info.pdf || {};
  return [
    ["Document", [
      ["Type", TYPES[info.fileType] || info.fileType],
      ["Size", bytes(info.size)],
      ["Pages", info.pages],
      ["Folder", file.parent?.data?.name],
      ["Last page read", info.lastOpenedPage],
      ["Orientation", ORIENTATIONS[info.orientation] || info.orientation],
      ["Created", ...when(info.created)],
      ["Modified", ...when(info.modified)],
      ["Last opened", ...when(info.lastOpened)],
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
      ["PDF version", pdf.version],
      ["File size", bytes(info.pdf && info.payloadSize)],
      ["Page size", pdf.pageSize],
      ["Producer", pdf.producer],
      ["Title", pdf.title],
      ["Author", pdf.author],
      ["Subject", pdf.subject],
      ["Keywords", pdf.keywords],
      ["Made with", pdf.creator],
      ["Created", ...when(pdf.created)],
      ["Modified", ...when(pdf.modified)],
      ["Protected", yes(pdf.encrypted)],
    ]],
    ["Content", [
      ["Page files", info.pagesWithInk],
      ["Typed text", yes(info.typedText)],
      ["Templates", list(info.templates?.map((t) => templateName(t, entries)))],
      ["Page format", info.linesFormat],
    ]],
  ]
    .map(([name, rows]) => [name, rows.filter(([, v]) => v)])
    .filter(([, rows]) => rows.length);
}

export default function Properties({ file, entries, onClose }) {
  const [info, setInfo] = useState(null); // null: not read yet; false: could not be read
  useEffect(() => {
    let live = true;
    apiservice.metadata(file.id).then((i) => live && setInfo(i)).catch(() => live && setInfo(false));
    return () => { live = false; };
  }, [file.id]);

  // the columns follow the width of the block, also while a line is dragged
  const fields = useRef(null);
  useLayoutEffect(() => {
    if (!fields.current) return undefined;
    const size = new ResizeObserver(() => layFields(fields.current));
    layFields(fields.current);
    size.observe(fields.current.parentElement);
    return () => size.disconnect();
  }, [info, entries]); // entries: a template renamed in the library

  return (
    <aside className={viewer.props} data-testid="viewer-properties" aria-label="Properties">
      <div className={viewer.propshead}>
        <h3>Properties</h3>
        <CloseButton aria-label="Close properties" onClick={onClose} />
      </div>
      {!info && <p>{info === null ? "Reading…" : "The properties could not be read."}</p>}
      {info && (
        <div className="fields" ref={fields}>
          {groups(info, file, entries).map(([name, rows]) => (
            <section key={name} aria-label={name}>
              <h4>{name}</h4>
              <dl>{rows.map(([k, v, full = v]) => <div key={k} title={`${k}: ${full}`}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            </section>
          ))}
        </div>
      )}
    </aside>
  );
}
