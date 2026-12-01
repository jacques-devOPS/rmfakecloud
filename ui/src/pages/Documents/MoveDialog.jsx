import { useMemo, useState } from "react";
import { Button, ListGroup, Modal } from "react-bootstrap";
import { BsFolder, BsTablet } from "react-icons/bs";

// Folders a selection can move to: My Files and every folder in it, except the
// selected folders and what is inside them. My Files is sent as "" (the sync data's
// name for it), not the page's "root".
function destinations(myFiles, excluded) {
  const out = [{ id: "", name: myFiles.name, depth: 0 }];
  const walk = (children, depth) => {
    for (const c of children || []) {
      if (!c.isFolder || excluded.has(c.id)) continue;
      out.push({ id: c.id, name: c.name, depth });
      walk(c.children, depth + 1);
    }
  };
  walk(myFiles.children, 1);
  return out;
}

export default function MoveDialog({ show, items, entries, currentFolderId, onMove, onHide }) {
  const [target, setTarget] = useState(null);

  const list = useMemo(() => {
    const myFiles = (entries || []).find((e) => e.id === "root");
    if (!myFiles) return [];
    return destinations(myFiles, new Set(items.map((i) => i.id)));
  }, [entries, items]);

  // the folder the items are in now: not a useful destination
  const current = currentFolderId === "root" ? "" : currentFolderId;
  const close = () => { setTarget(null); onHide(); };
  const move = () => { onMove(target); setTarget(null); };

  return (
    <Modal show={show} onHide={close} onShow={() => setTarget(null)} scrollable>
      <Modal.Header closeButton>
        Move {items.length === 1 ? `"${items[0].data.name}"` : `${items.length} items`} to…
      </Modal.Header>
      <Modal.Body>
        <ListGroup data-testid="move-destinations">
          {list.map((d) => (
            <ListGroup.Item
              key={d.id || "my-files"}
              action
              active={target === d.id}
              disabled={d.id === current}
              onClick={() => setTarget(d.id)}
              onDoubleClick={() => d.id !== current && (setTarget(null), onMove(d.id))}
              style={{ paddingLeft: `${1 + d.depth * 1.25}em` }}
            >
              {d.id === "" ? <BsTablet /> : <BsFolder />} {d.name}
            </ListGroup.Item>
          ))}
        </ListGroup>
      </Modal.Body>
      <Modal.Footer>
        <Button variant="outline-secondary" onClick={close}>Cancel</Button>
        <Button onClick={move} disabled={target === null}>Move here</Button>
      </Modal.Footer>
    </Modal>
  );
}
