import { useEffect, useRef, useState } from "react";
import { Button, CloseButton, Form, InputGroup } from "react-bootstrap";
import { BsSearch, BsLayoutSidebar } from "react-icons/bs";

import DocumentTree, { folders, INDENT } from "./Tree";
import { isWide, wideQuery } from "../../common/layout";
import styles from "./Layout.module.scss";

// The folder sidebar. Wide layout (md, 800 px, and up): a column beside the list, resized
// by dragging its edge and folded with the Folders button; both are kept in the browser.
// Until the edge is dragged, the column is as wide as the longest folder name in the whole
// library (closed folders included), worked out once when the page opens: browsing never
// changes it. A double-click on the edge (or Enter) fits it to the names again.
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
  const [fit, setFit] = useState(null); // px: the longest folder name, once per page open
  const [searching, setSearching] = useState(false); // the search box of the folder tree
  const opener = useRef(null); // what had the focus when the drawer was opened
  const latest = useRef(saved);
  latest.current = saved;
  const fold = () => {
    const next = { ...saved, folded: !saved.folded };
    setSaved(next);
    save(next);
    setSearching(false);
  };
  const shown = isWide() ? !saved.folded : drawer; // is the folder tree on the screen
  const toggle = () => {
    if (isWide()) return fold();
    opener.current = document.activeElement;
    setDrawer(true);
  };
  return {
    // the width in use: dragged (kept in the browser), else fitted to the names
    width: saved.width ?? fit,
    dragged: saved.width,
    setFit,
    folded: saved.folded,
    drawer,
    shown,
    opener,
    toggle,
    searching,
    // the search box: shown or not; asked for with the folder tree hidden, both show
    search: () => {
      if (!shown) toggle();
      setSearching(!shown || !searching);
    },
    close: () => setDrawer(false),
    // while the edge moves; kept in the browser once it is let go (keepWidth)
    resize: (width) => setSaved((prev) => ({ ...prev, width })),
    keepWidth: (width) => save({ ...latest.current, width }),
    // back to the fitted width: the dragged width is forgotten
    refit: (width) => {
      setFit(width);
      const next = { ...latest.current, width: null };
      setSaved(next);
      save(next);
    },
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
  const panel = useRef(null);
  const tree = useRef(null);
  const [dragging, setDragging] = useState(null); // { left, max, grab } while the edge is dragged

  // the drawer opens at the top, with the focus in it (Esc closes it); on close the focus
  // goes back where it was (the Folders button)
  useEffect(() => {
    if (!sidebar.drawer) return;
    const before = sidebar.opener.current;
    tree.current.scrollTop = 0;
    if (!panel.current.contains(document.activeElement)) panel.current.focus(); // (the search box took it)
    return () => {
      if (panel.current?.contains(document.activeElement) || document.activeElement === document.body) before?.focus?.();
    };
  }, [sidebar.drawer]);

  // the search starts and ends with every folder
  useEffect(() => setTerm(""), [sidebar.searching]);

  // The width that shows every folder name whole: the longest row (indent, icon, name)
  // plus the sidebar's own padding and a small margin. Rows are measured with the font
  // the sidebar draws them in; the icon's room is read from the first row.
  const measure = () => {
    const first = tree.current?.querySelector(".treeitem-nodename");
    if (!first || !entries || !panel.current.offsetWidth) return null; // folded: not drawn
    const ctx = document.createElement("canvas").getContext("2d");
    const font = getComputedStyle(first);
    ctx.font = `${font.fontStyle} ${font.fontWeight} ${font.fontSize} ${font.fontFamily}`;
    const text = (name) => ctx.measureText(name).width;
    const icon = first.firstElementChild?.getBoundingClientRect().width || 0;
    let widest = 0;
    const walk = (entry, depth) => {
      widest = Math.max(widest, depth * INDENT + icon + text(entry.name));
      folders(entry.children).forEach((c) => walk(c, depth + 1));
    };
    entries.forEach((e) => walk(e, 0));
    const chrome = panel.current.offsetWidth - tree.current.clientWidth;
    return Math.ceil(widest + chrome + 16);
  };

  // Once per page open, in the wide layout (the phone's drawer has other padding), when the
  // library and the fonts are there and the sidebar is drawn: folded at the start, it is
  // fitted when first shown; opened on a phone, when the window first becomes wide.
  const fitted = useRef(false);
  useEffect(() => {
    if (fitted.current || !entries || sidebar.folded) return;
    let gone = false;
    const wide = wideQuery();
    const attempt = () => document.fonts.ready.then(() => {
      if (gone || fitted.current || !wide.matches) return;
      const width = measure();
      if (!width) return;
      fitted.current = true;
      sidebar.setFit(width);
    });
    attempt();
    wide.addEventListener("change", attempt);
    return () => {
      gone = true;
      wide.removeEventListener("change", attempt);
    };
  }, [entries, sidebar.folded]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (id) => {
    sidebar.close();
    onSelect(id);
  };

  // Esc closes the drawer, and only the drawer (the viewer leaves keys in the sidebar alone)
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
    setDragging({ ...limits(), grab, from: e.clientX });
  };
  // while dragging, the window follows the pointer (it soon leaves the thin edge)
  useEffect(() => {
    if (!dragging) return;
    const widthAt = (e) => clamp(e.clientX - dragging.grab - dragging.left, dragging.max);
    let moved = false; // a click on the edge is not a drag: it changes and keeps nothing
    const move = (e) => {
      if (!moved && Math.abs(e.clientX - dragging.from) < 2) return;
      moved = true;
      sidebar.resize(widthAt(e));
    };
    const end = (e) => {
      if (moved) {
        const width = widthAt(e);
        sidebar.resize(width);
        sidebar.keepWidth(width);
      }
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
    if (e.key === "Enter") return refit();
    const step = { ArrowLeft: -16, ArrowRight: 16 }[e.key];
    if (!step) return;
    e.preventDefault();
    sidebar.resize(clamp(panel.current.offsetWidth + step, limits().max));
  };
  const refit = () => {
    const width = measure();
    if (width) sidebar.refit(width);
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
          <Button variant="outline" aria-label="Search folders" onClick={sidebar.search}><BsSearch /></Button>
          <CloseButton className={styles.drawerclose} aria-label="Close folders" onClick={sidebar.close} />
        </div>

        {sidebar.searching && (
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
        onDoubleClick={refit}
        title="Drag to resize; double-click (or Enter) to fit the folder names"
        aria-keyshortcuts="Enter ArrowLeft ArrowRight"
        onKeyDown={onEdgeKey}
        onKeyUp={onEdgeKeyUp}
      />
    </>
  );
}
