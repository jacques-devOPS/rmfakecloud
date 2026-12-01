import { useRef, useState } from "react";
import { toast } from "react-toastify";
import apiservice from "../../services/api.service";

// Renaming in place, the one way to rename: in the list and grid (right-click a name,
// or Rename in the action bar) and in the breadcrumb (click the name of the item on
// show). Enter or leaving the box saves; Esc keeps the old name.
export default function RenameInput({ item, onDone, onRenamed, className }) {
  const [value, setValue] = useState(item.data.name);
  const finished = useRef(false);

  const finish = async (save) => {
    if (finished.current) return; // Enter, then the blur of the removed box
    finished.current = true;
    const name = value.trim();
    onDone();
    if (!save || !name || name === item.data.name) return;
    try {
      await apiservice.updateDocuments([item.id], { name });
      toast.success(`Renamed to "${name}"`);
    } catch (e) {
      toast.error(e?.message || String(e));
    }
    onRenamed(); // also after a failure: the library may have changed on the tablet
  };

  return (
    <input
      className={`form-control form-control-sm ${className || ""}`}
      aria-label="New name"
      autoFocus
      value={value}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") finish(true);
        if (e.key === "Escape") finish(false);
      }}
      onBlur={() => finish(true)}
      // the row around it opens the item on a click and starts a drag
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    />
  );
}
