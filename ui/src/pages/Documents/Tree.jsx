import { useEffect, useMemo, useState } from "react";
import FileIcon from "./FileIcon";
import { dropTarget } from "./dnd";

import styles from "./Documents.module.scss";
import "./Tree.scss";

// The sidebar: My Files and Trash with their folders (documents are in the list). A click
// opens a folder and shows or hides its folders; every folder accepts drops.

export const folders = (children) => (children || []).filter((c) => c.isFolder);

// indent per level of a sidebar row, px (also used to fit the sidebar to the names)
export const INDENT = 36;

// with a search term: the folders whose name matches, and the folders above them
function matching(entries, term) {
  const t = term.toLowerCase();
  const keep = new Set();
  const walk = (entry, above) => {
    let found = entry.name.toLowerCase().includes(t);
    for (const c of folders(entry.children)) if (walk(c, [...above, entry.id])) found = true;
    if (found) {
      keep.add(entry.id);
      above.forEach((id) => keep.add(id));
    }
    return found;
  };
  entries.forEach((e) => walk(e, []));
  return keep;
}

export default function DocumentTree({ entries, selectedId, openIds, onSelect, onDrop, term }) {
  const [open, setOpen] = useState(() => new Set());

  // the folders above the item on show are open
  useEffect(() => {
    setOpen((prev) => new Set([...prev, ...openIds]));
  }, [openIds]);

  const shown = useMemo(() => (term ? matching(entries, term) : null), [entries, term]);

  const click = (entry) => {
    setOpen((prev) => {
      const next = new Set(prev);
      if (entry.id !== selectedId || !next.has(entry.id)) next.add(entry.id);
      else next.delete(entry.id);
      return next;
    });
    onSelect(entry.id);
  };

  const rows = [];
  const walk = (entry, depth) => {
    if (shown && !shown.has(entry.id)) return;
    const isOpen = shown ? true : open.has(entry.id);
    rows.push(
      <div
        key={entry.id}
        role="treeitem"
        aria-selected={entry.id === selectedId}
        aria-expanded={folders(entry.children).length > 0 ? isOpen : undefined}
        className={entry.id === selectedId ? styles.selected : ""}
        style={{ height: 36, paddingLeft: depth * INDENT }}
        tabIndex={0}
        onClick={() => click(entry)}
        onKeyDown={(e) => e.key === "Enter" && click(entry)}
        {...dropTarget(entry.id, onDrop)}
      >
        <div className="treeitem-nodename is-folder">
          <FileIcon file={entry} />
          {entry.name}
        </div>
      </div>
    );
    if (isOpen) folders(entry.children).forEach((c) => walk(c, depth + 1));
  };
  entries.forEach((e) => walk(e, 0));

  if (!entries.length) return <div>No documents</div>;
  if (!rows.length) return <div>No folder matches</div>;
  return (
    <div role="tree" className="documents-tree">
      {rows}
    </div>
  );
}
