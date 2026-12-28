import { Fragment, useEffect, useState } from "react";
import { BsChevronRight } from "react-icons/bs";
import { Button } from "react-bootstrap";
import RenameInput from "./Rename";

import styles from "./Documents.module.scss";

// Breadcrumb: the folders above the item on show, then the item. A click on a folder
// opens it; a click on the item's own name renames it in place (not My Files, the Trash
// or anything in it), and so does `ask` (a button elsewhere that renames; `onAsked`: taken). One line: names are cut with "…", the folders above first.
const inTrash = (node) => {
  for (let n = node; n; n = n.parent) if (n.id === "trash") return true;
  return false;
};
export default function NameTag({ node, onSelect, onRenamed, ask, onAsked }) {
  const [renaming, setRenaming] = useState(false);
  const canRename = node.id !== "root" && !inTrash(node);

  useEffect(() => { if (ask) { setRenaming(true); onAsked(); } }, [ask, onAsked]);

  const above = [];
  for (let n = node.parent; n; n = n.parent) above.unshift(n);

  return (
    <div className={styles.crumbs}>
      {above.map((n) => (
        <Fragment key={n.id}>
          <Button variant="outline" className={`${styles.crumb} ${styles.above}`} title={n.data.name}
            onClick={() => onSelect(n.id)}>{n.data.name}</Button>
          <BsChevronRight className={styles.crumbsep} />
        </Fragment>
      ))}
      {renaming ? (
        <RenameInput item={node} className={styles.crumbrename}
          onDone={() => setRenaming(false)} onRenamed={onRenamed} />
      ) : (
        <Button variant="outline" className={styles.crumb} title={node.data.name}
          onClick={() => canRename && setRenaming(true)}>{node.data.name}</Button>
      )}
    </div>
  );
}
