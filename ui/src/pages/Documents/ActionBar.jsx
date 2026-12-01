import { useState } from "react";
import { Button, Form, Modal } from "react-bootstrap";
import { toast } from "react-toastify";

import apiservice from "../../services/api.service";
import { saveBlob } from "../../common/download";
import MoveDialog from "./MoveDialog";
import styles from "./Documents.module.scss";

const count = (n) => (n === 1 ? "1 item" : `${n} items`);

// Actions on the selected items of a folder. Outside the trash: Rename, Move to…,
// Download, Move to Trash. In the trash: Restore, Delete permanently.
// Keyboard shortcuts are planned with keyboard navigation (#62).
export default function ActionBar({ items, total, onToggleAll, inTrash, entries, currentFolderId, onDone }) {
  const [renaming, setRenaming] = useState(null);
  const [moving, setMoving] = useState(false);
  const [busy, setBusy] = useState(false);

  const ids = items.map((i) => i.id);
  const hasFolder = items.some((i) => !i.isLeaf);
  const allSelected = total > 0 && items.length === total;

  const run = async (action, success) => {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      onDone();
    } catch (e) {
      toast.error(e?.message || String(e));
      onDone(); // reload: the library may have changed on the tablet
    } finally {
      setBusy(false);
    }
  };

  const moveTo = (parentId, success) =>
    run(() => apiservice.updateDocuments(ids, { parentId }), success);
  const trash = () => moveTo("trash", `Moved ${count(ids.length)} to Trash`);
  const restore = () => moveTo("", `Restored ${count(ids.length)} to My Files`);
  const deleteForGood = () => {
    if (!window.confirm(`Delete ${count(ids.length)} permanently? This cannot be undone.`)) return;
    run(() => apiservice.deleteDocuments(ids), `Deleted ${count(ids.length)}`);
  };
  const rename = () => {
    const name = renaming.trim();
    setRenaming(null);
    if (!name || name === items[0].data.name) return;
    run(() => apiservice.updateDocuments(ids, { name }), `Renamed to "${name}"`);
  };
  const download = async () => {
    for (const item of items) {
      try {
        saveBlob(await apiservice.download(item.id), `${item.data.name}.pdf`);
      } catch (e) {
        toast.error(`Could not download "${item.data.name}"`);
      }
    }
  };

  return (
    <div className={styles.actionbar} data-testid="action-bar">
      <Form.Check
        type="checkbox"
        id="select-all"
        className={styles.selectall}
        label={items.length ? `${items.length} selected` : "Select all"}
        checked={allSelected}
        ref={(el) => el && (el.indeterminate = items.length > 0 && !allSelected)}
        disabled={total === 0}
        onChange={() => onToggleAll(!allSelected)}
      />
      {items.length > 0 && !inTrash && (
        <>
          <Button size="sm" variant="outline" disabled={busy || items.length !== 1}
            onClick={() => setRenaming(items[0].data.name)}>Rename</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setMoving(true)}>Move to…</Button>
          <Button size="sm" variant="outline" disabled={busy || hasFolder}
            title={hasFolder ? "Folders cannot be downloaded" : undefined} onClick={download}>Download</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={trash}>Move to Trash</Button>
        </>
      )}
      {items.length > 0 && inTrash && (
        <>
          <Button size="sm" variant="outline" disabled={busy} onClick={restore}>Restore</Button>
          <Button size="sm" variant="outline-danger" disabled={busy} onClick={deleteForGood}>Delete permanently</Button>
        </>
      )}

      <Modal show={renaming !== null} onHide={() => setRenaming(null)}>
        <Modal.Header closeButton>Rename</Modal.Header>
        <Modal.Body>
          <Form onSubmit={(e) => { e.preventDefault(); rename(); }}>
            <Form.Control autoFocus aria-label="New name" value={renaming ?? ""}
              onFocus={(e) => e.target.select()} onChange={(e) => setRenaming(e.target.value)} />
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={() => setRenaming(null)}>Cancel</Button>
          <Button onClick={rename} disabled={!renaming?.trim()}>Rename</Button>
        </Modal.Footer>
      </Modal>

      <MoveDialog
        show={moving}
        items={items}
        entries={entries}
        currentFolderId={currentFolderId}
        onHide={() => setMoving(false)}
        onMove={(parentId) => { setMoving(false); moveTo(parentId, `Moved ${count(ids.length)}`); }}
      />
    </div>
  );
}
