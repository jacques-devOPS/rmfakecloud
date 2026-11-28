import { useEffect, useRef, useState } from "react";

// A text field that replaces a name while it is being renamed.
// Enter or leaving the field saves, Esc cancels. Clicks inside do not reach the row
// (which would open the item) and the field cannot be dragged.
export default function InlineName({ name, onSave, onDone, className = "" }) {
  const [value, setValue] = useState(name);
  const [saving, setSaving] = useState(false);
  const input = useRef(null);
  const finished = useRef(false);

  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.focus();
    // select the name without its extension, if it has one
    const dot = name.lastIndexOf(".");
    el.setSelectionRange(0, dot > 0 ? dot : name.length);
  }, [name]);

  const finish = async (save) => {
    if (finished.current) return;
    finished.current = true;
    const next = value.trim();
    if (save && next && next !== name) {
      setSaving(true);
      try {
        await onSave(next);
      } catch {
        // the caller reports the error; keep the old name
      }
    }
    onDone();
  };

  const stop = (e) => e.stopPropagation();
  return (
    <input
      ref={input}
      className={"inline-name " + className}
      aria-label="New name"
      value={value}
      disabled={saving}
      draggable={false}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") finish(true);
        if (e.key === "Escape") finish(false);
      }}
      onBlur={() => finish(true)}
      onClick={stop}
      onDoubleClick={stop}
      onMouseDown={stop}
      onDragStart={(e) => e.preventDefault()}
    />
  );
}
