import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import apiservice from "../../services/api.service";

// Renaming in place, the one way to rename: in the list and grid (right-click a name,
// or Rename in the action bar) and in the breadcrumb (click the name of the item on
// show). Not in the Trash. Enter, Tab or a click elsewhere on the page saves; Esc keeps
// the old name. Leaving the window does not save: the box stays open for a paste.
// While the request runs the old name shows; a refused name is reported in a toast.
export default function RenameInput({ item, onDone, onRenamed, className }) {
  const [value, setValue] = useState(item.data.name);
  const box = useRef(null);
  const finished = useRef(false);
  const latest = useRef(value);
  latest.current = value;

  const finish = async (save) => {
    if (finished.current) return;
    finished.current = true;
    const name = latest.current.trim();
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

  // opened from a menu: the menu gives the focus back to its button as it closes, after the box
  // was drawn; the box takes it again
  useEffect(() => {
    const t = setTimeout(() => { if (box.current && document.activeElement !== box.current) box.current.focus(); });
    return () => clearTimeout(t);
  }, []);

  // a click anywhere else on the page saves
  useEffect(() => {
    const outside = (e) => {
      if (box.current && !box.current.contains(e.target)) finish(true);
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  });

  return (
    <input
      ref={box}
      className={`form-control form-control-sm ${className || ""}`}
      aria-label="New name"
      autoFocus
      value={value}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "Tab") finish(true);
        if (e.key === "Escape") finish(false);
      }}
      // the row around it opens the item on a click
      onClick={(e) => e.stopPropagation()}
    />
  );
}
