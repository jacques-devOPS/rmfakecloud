import { Button } from "react-bootstrap";

import SelectAll from "../../components/SelectAll";
import styles from "./Documents.module.scss";

// The app's own action bar (without the lab's layout): the actions on the selected items of a
// folder. Outside the trash: Rename (in place), Move to…, Move to Trash. In the trash: Restore,
// Delete permanently. What they do: useItemActions.jsx.
// Keyboard shortcuts are planned with keyboard navigation (#62).
export default function ActionBar({ items, total, onToggleAll, inTrash, acts, onRename }) {
  const { busy, run } = acts;
  return (
    <div className={styles.actionbar} data-testid="action-bar">
      <SelectAll selected={items.length} total={total} onToggle={onToggleAll} className={styles.selectall} />
      {items.length > 0 && !inTrash && (
        <>
          <Button size="sm" variant="outline" disabled={busy || items.length !== 1} onClick={onRename}>Rename</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={run.move}>Move to…</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={run.trash}>Move to Trash</Button>
        </>
      )}
      {items.length > 0 && inTrash && (
        <>
          <Button size="sm" variant="outline" disabled={busy} onClick={run.restore}>Restore</Button>
          <Button size="sm" variant="outline-danger" disabled={busy} onClick={run.delete}>Delete permanently</Button>
        </>
      )}
    </div>
  );
}
