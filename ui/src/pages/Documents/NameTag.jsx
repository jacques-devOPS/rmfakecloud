import { Fragment, useState } from "react";
import { BsChevronRight } from "react-icons/bs";
import { Button } from "react-bootstrap";
import RenameInput from "./Rename";

import styles from "./Documents.module.scss";

// Breadcrumb: the folders above the item on show, then the item. A click on a folder
// opens it; a click on the item's own name renames it in place (not My Files or Trash).
export default function NameTag({ node, onSelect, onRenamed }) {
  const [renaming, setRenaming] = useState(false);
  const canRename = node.id !== "root" && node.id !== "trash";

  const above = [];
  for (let n = node.parent; n; n = n.parent) above.unshift(n);

  return (
    <>
      {above.map((n) => (
        <Fragment key={n.id}>
          <Button variant="outline" onClick={() => onSelect(n.id)}>{n.data.name}</Button>
          <BsChevronRight />
        </Fragment>
      ))}
      {renaming ? (
        <RenameInput item={node} className={styles.crumbrename}
          onDone={() => setRenaming(false)} onRenamed={onRenamed} />
      ) : (
        <Button variant="outline" title={canRename ? "Click to rename" : undefined}
          onClick={() => canRename && setRenaming(true)}>{node.data.name}</Button>
      )}
    </>
  );
}
