import { useState } from "react";
import { toast } from "react-toastify";

import apiservice from "../../services/api.service";
import MoveDialog from "./MoveDialog";

const count = (n) => (n === 1 ? "1 item" : `${n} items`);

// What can be done with items of the library, written once (#256): the selection of a folder
// (Folder.jsx) or the document that is open (File.jsx). Gives { busy, run: { move, trash,
// restore, delete }, dialog (the Move to… window, to be drawn) }. `onDone(id, ok)`: after each
// one, also after a failure (the library may have changed on the tablet).
export default function useItemActions({ items, entries, currentFolderId, onDone }) {
  const [moving, setMoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const ids = items.map((i) => i.id);

  const act = async (id, action, success) => {
    setBusy(true);
    let ok = true;
    try {
      await action();
      toast.success(success);
    } catch (e) {
      ok = false;
      toast.error(e?.message || String(e));
    }
    setBusy(false);
    onDone(id, ok);
  };
  const moveTo = (id, parentId, success) => act(id, () => apiservice.updateDocuments(ids, { parentId }), success);

  const run = {
    move: () => setMoving(true),
    trash: () => moveTo("trash", "trash", `Moved ${count(ids.length)} to Trash`),
    restore: () => moveTo("restore", "", `Restored ${count(ids.length)} to My Files`),
    delete: () => {
      if (!window.confirm(`Delete ${count(ids.length)} permanently? This cannot be undone.`)) return;
      act("delete", () => apiservice.deleteDocuments(ids), `Deleted ${count(ids.length)}`);
    },
  };
  const dialog = (
    <MoveDialog
      show={moving}
      items={items}
      entries={entries}
      currentFolderId={currentFolderId}
      onHide={() => setMoving(false)}
      onMove={(parentId) => { setMoving(false); moveTo("move", parentId, `Moved ${count(ids.length)}`); }}
    />
  );
  return { busy, run, dialog };
}
