import { useCallback, useEffect, useRef, useState } from "react";

// Width of a side panel that the user resizes by dragging one of its edges,
// remembered in this browser.
//   key      localStorage key
//   side     "left" for a panel on the left (drag its right edge), "right" for the opposite
// Returns [width, startDrag]; give startDrag to the handle's onMouseDown.
export default function usePanelWidth(key, initial, min, max, side = "left") {
  const read = () => {
    try {
      const w = parseInt(localStorage.getItem(key), 10);
      if (w >= min && w <= max) return w;
    } catch {
      // storage unavailable
    }
    return initial;
  };
  const [width, setWidth] = useState(read);
  const drag = useRef(null);

  useEffect(() => {
    const move = (e) => {
      if (!drag.current) return;
      const dx = e.clientX - drag.current.x;
      const w = drag.current.w + (side === "left" ? dx : -dx);
      setWidth(Math.min(max, Math.max(min, w)));
    };
    const up = () => {
      if (!drag.current) return;
      drag.current = null;
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      setWidth((w) => {
        try {
          localStorage.setItem(key, String(w));
        } catch {
          // not saved
        }
        return w;
      });
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    return () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
  }, [key, min, max, side]);

  const startDrag = useCallback(
    (e) => {
      e.preventDefault();
      drag.current = { x: e.clientX, w: width };
      document.body.style.userSelect = "none";
      document.body.style.cursor = "col-resize";
    },
    [width]
  );

  return [width, startDrag];
}
