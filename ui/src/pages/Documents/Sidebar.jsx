import { useEffect, useRef, useState } from "react";
import { Button, CloseButton, Form, InputGroup } from "react-bootstrap";
import { BsSearch, BsLayoutSidebar } from "react-icons/bs";

import DocumentTree from "./Tree";
import { isWide } from "../../common/layout";
import styles from "./Layout.module.scss";

// The folder sidebar. Wide layout (md, 800 px, and up): a column beside the list, resized
// by dragging its edge and folded with the Folders button; both are kept in the browser.
// Phone layout: a drawer over the list, closed by default, closed after picking a folder,
// always opening at the top so My Files is fully visible (#79).

const KEY = "rmfakecloud.sidebar";
const MIN = 160; // px; the most is 60 % of the page (also in Layout.module.scss)

function load() {
  try {
    const { width, folded } = JSON.parse(localStorage.getItem(KEY)) || {};
    return { width: Number.isFinite(width) ? width : null, folded: folded === true };
  } catch {
    return { width: null, folded: false };
  }
}

function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // storage refused: the choice lasts until the page is reloaded
  }
}

// the sidebar's state, and the one button that shows or hides it, whatever the layout
export function useSidebar() {
  const [saved, setSaved] = useState(load);
  const [drawer, setDrawer] = useState(false);
  const latest = useRef(saved);
  latest.current = saved;
  const fold = () => {
    const next = { ...saved, folded: !saved.folded };
    setSaved(next);
    save(next);
  };
  return {
    width: saved.width,
    folded: saved.folded,
    drawer,
    toggle: () => (isWide() ? fold() : setDrawer(true)),
    close: () => setDrawer(false),
    // while the edge moves; kept in the browser once it is let go (keepWidth)
    resize: (width) => setSaved((prev) => ({ ...prev, width })),
    keepWidth: (width) => save({ ...latest.current, width }),
  };
}

// the button, placed by the page at the start of its top line
export function SidebarButton({ sidebar }) {
  return (
    <Button variant="outline" aria-label="Folders" title="Folders" onClick={sidebar.toggle}
      aria-controls="folders">
      <BsLayoutSidebar />
    </Button>
  );
}

export default function Sidebar({ sidebar, user, entries, selectedId, openIds, onSelect, onDrop }) {
  const [term, setTerm] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const panel = useRef(null);
  const tree = useRef(null);
  const [dragging, setDragging] = useState(null); // { left, max, grab } while the edge is dragged

  // the drawer opens at the top, with the focus in it (Esc closes it); on close the focus
  // goes back where it was (the Folders button)
  useEffect(() => {
    if (!sidebar.drawer) return;
    const before = document.activeElement;
    tree.current.scrollTop = 0;
    panel.current.focus();
    return () => {
      if (panel.current?.contains(document.activeElement) || document.activeElement === document.body) before?.focus?.();
    };
  }, [sidebar.drawer]);

  const pick = (id) => {
    sidebar.close();
    onSelect(id);
  };

  // Esc closes the drawer, and only the drawer (the viewer's Esc ignores a handled key)
  const onKeyDown = (e) => {
    if (e.key !== "Escape" || !sidebar.drawer) return;
    e.preventDefault();
    sidebar.close();
  };

  // the edge: drag with a pointer, or the arrow keys
  const limits = () => ({
    left: panel.current.getBoundingClientRect().left,
    max: panel.current.parentElement.clientWidth * 0.6,
  });
  const clamp = (w, max) => Math.round(Math.max(MIN, Math.min(w, max)));
  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    // where on the edge it was taken: the edge stays under the pointer
    const grab = e.clientX - panel.current.getBoundingClientRect().right;
    setDragging({ ...limits(), grab });
  };
  // while dragging, the window follows the pointer (it soon leaves the thin edge)
  useEffect(() => {
    if (!dragging) return;
    const widthAt = (e) => clamp(e.clientX - dragging.grab - dragging.left, dragging.max);
    const move = (e) => sidebar.resize(widthAt(e));
    const end = (e) => {
      const width = widthAt(e);
      sidebar.resize(width);
      sidebar.keepWidth(width);
      setDragging(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  }, [dragging]); // eslint-disable-line react-hooks/exhaustive-deps
  const onEdgeKey = (e) => {
    const step = { ArrowLeft: -16, ArrowRight: 16 }[e.key];
    if (!step) return;
    e.preventDefault();
    sidebar.resize(clamp(panel.current.offsetWidth + step, limits().max));
  };
  const onEdgeKeyUp = (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") sidebar.keepWidth(panel.current.offsetWidth);
  };

  return (
    <>
      {sidebar.drawer && <div className={styles.backdrop} onClick={sidebar.close} />}
      <aside
        ref={panel}
        id="folders"
        className={styles.sidebar}
        aria-label="Folders"
        // open on a phone: a dialog over the list
        role={sidebar.drawer ? "dialog" : undefined}
        aria-modal={sidebar.drawer || undefined}
        tabIndex={-1}
        data-testid="sidebar"
        data-open={sidebar.drawer || undefined}
        data-folded={sidebar.folded || undefined}
        onKeyDown={onKeyDown}
      >
        <div className={styles.sidebartop}>
          <div className={styles.userid}>{user.UserID}</div>
          <Button variant="outline" aria-label="Search folders" onClick={() => { setShowSearch(!showSearch); setTerm(""); }}><BsSearch /></Button>
          <CloseButton className={styles.drawerclose} aria-label="Close folders" onClick={sidebar.close} />
        </div>

        {showSearch && (
          <InputGroup size="sm" className={styles.search}>
            <InputGroup.Text>
              <BsSearch />
            </InputGroup.Text>
            <Form.Control autoFocus type="text" aria-label="Folder name" value={term} onChange={(e) => setTerm(e.currentTarget.value)} />
          </InputGroup>
        )}

        <div ref={tree} className={styles.tree}>
          {entries && <DocumentTree entries={entries} selectedId={selectedId} openIds={openIds} onSelect={pick} onDrop={onDrop} term={term} />}
        </div>
      </aside>
      <div
        className={styles.edge}
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize folders"
        aria-valuemin={MIN}
        aria-valuenow={sidebar.width ?? undefined}
        tabIndex={0}
        data-folded={sidebar.folded || undefined}
        data-dragging={dragging ? true : undefined}
        onPointerDown={onPointerDown}
        onKeyDown={onEdgeKey}
        onKeyUp={onEdgeKeyUp}
      />
    </>
  );
}
