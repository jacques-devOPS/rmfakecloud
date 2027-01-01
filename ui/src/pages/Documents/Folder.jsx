import { useEffect, useState } from "react";
import { Button } from "react-bootstrap";
import Spinner from 'react-bootstrap/Spinner';
import { BsFillGridFill } from "react-icons/bs";
import { FaList } from "react-icons/fa";
import { ToggleButton, ToggleButtonGroup } from "react-bootstrap";

import styles from "./Documents.module.scss"

import FileList from "./FileList";
import ActionBar from "./ActionBar";
import { dropTarget } from "./dnd";
import useItemActions from "./useItemActions";
import NameTag from "./NameTag"
import useAppLayout from "../../layout/useAppLayout";
import { keepView } from "../../layout/store";
import { useProvide } from "../../layout/actions";
import { FloatingBars, useFloatRoom } from "./LayoutBars";
import viewer from "./Viewer.module.scss";
import { Fill } from "./LayoutTree";
import { SORT_NAMES } from "../../layout/functions";
import { loadSort, nextSort, saveSort } from "./sort";

// A folder on show. What the documents page does for any button (Upload, New folder, Empty
// Trash) comes as `library`; what it does with its own items (the selection, list or grid) is
// said here, once, for the app's own bars and for any button of the lab's layout (actions.js).
// true for the Trash and any folder inside it
const isInTrash = (node) => {
  for (let n = node; n; n = n.parent) if (n.id === "trash") return true;
  return false;
};

export default function Folder({ selection, lead, entries, onSelect, onUpdate, onDrop, library, uploading, lastViewed }) {
  const [listStyle, setListStyle] = useState("list");
  // with the lab's layout in use (LAB step 5d): its library settings (`lib`) and its tree
  const { use, layout, kind } = useAppLayout();
  const lab = use === "lab" ? layout : null;
  const view = lab ? lab.lib.view : listStyle;
  const setView = (v) => (lab ? keepView(kind, { ...lab, lib: { ...lab.lib, view: v } }) : setListStyle(v));
  const [selectedIds, setSelectedIds] = useState([]);
  const [renamingId, setRenamingId] = useState(null); // item whose name is being edited

  // the order of the items, kept in the browser; a heading or a made button picks the column
  const [sort, setSort] = useState(loadSort);
  const onSort = (column) => {
    const next = nextSort(sort, column);
    setSort(next);
    saveSort(next);
  };

  const folder = selection
  const children = folder?.children || [];
  const inTrash = isInTrash(folder);
  const selectedItems = children.filter((c) => selectedIds.includes(c.id));

  // a new folder starts with nothing selected
  useEffect(() => { setSelectedIds([]); setRenamingId(null); }, [folder?.id]);

  // items that left the folder (moved by a drop, or on the tablet) leave the selection,
  // so a later drag or action never takes them along
  const childIds = children.map((c) => c.id).join();
  useEffect(() => {
    const here = new Set(childIds.split(","));
    setSelectedIds((prev) => (prev.every((id) => here.has(id)) ? prev : prev.filter((id) => here.has(id))));
  }, [childIds]);

  const onActionDone = () => {
    setSelectedIds([]);
    onUpdate();
  }

  const handleSelectItem = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  // all, or none when all are selected
  const toggleAll = () => setSelectedIds(selectedItems.length === children.length ? [] : children.map((c) => c.id));
  const renameSelected = () => setRenamingId(selectedItems[0].id);
  const acts = useItemActions({ items: selectedItems, entries, currentFolderId: folder?.id, onDone: onActionDone });
  useProvide("folder", {
    now: { selected: selectedItems.length, total: children.length, folders: selectedItems.some((i) => !i.isLeaf), sortDesc: sort.desc },
    on: [view, `sort-${sort.id}`],
    off: [...(acts.busy ? ["rename", ...Object.keys(acts.run)] : []), ...(children.length ? [] : ["selectall"])],
    run: { selectall: toggleAll, clear: () => setSelectedIds([]), rename: renameSelected, ...acts.run, list: () => setView("list"), grid: () => setView("grid"),
      ...Object.fromEntries(Object.keys(SORT_NAMES).map((column) => [`sort-${column}`, () => onSort(column)])) },
  });
  // the lab's floating toolbars at the bottom: the last items scroll above them
  const [floats, room] = useFloatRoom();

  // this should generally not happen, but just in case
  if (!folder) {
    return "nothing selected"
  }
  // The folder's bars. `topline`: the sidebar button and the breadcrumb (the Path).
  // `folderbar`: the folder's buttons. `selectionBar`: the action bar. With the lab's layout
  // both are its library toolbar (LayoutBars.jsx, MenuItems.jsx). Without it, the top line and the buttons are pinned above the list in the wide layout only;
  // the action bar is pinned at every width with the list's column headers (FileList.jsx).
  const topline = (
    <div className={styles.topline}>
      {lead}
      <div className={styles.backslot} /> {/* the viewer's back arrow sits here: the breadcrumb never moves */}
      <NameTag key={folder.id} node={folder} onSelect={onSelect} onRenamed={onUpdate} />
    </div>
  );
  const folderbar = (
    <div className={styles.folderbar}>
      {!inTrash && <Button size="sm" variant="outline" onClick={library.newfolder}>Create Folder</Button>}
      {!inTrash && <Button size="sm" variant="outline" disabled={uploading} onClick={library.upload}>
        {uploading ? <><Spinner animation="border" size="sm" /> Uploading…</> : "Upload"}
      </Button>}
      {folder.id === "trash" && <Button size="sm" variant="outline-danger" onClick={library.emptytrash} disabled={children.length === 0}>Empty Trash</Button>}
      <ToggleButtonGroup className={styles.viewswitch} value={view} onChange={setView} name="abc">
        <ToggleButton id="grid" name="grid" size="sm" value="grid" variant="outline">
          <BsFillGridFill />
        </ToggleButton>
        <ToggleButton id="list" name="list" size="sm" value="list" variant="outline">
          <FaList />
        </ToggleButton>
      </ToggleButtonGroup>
    </div>
  );
  const selectionBar = (
    <ActionBar
      items={selectedItems}
      total={children.length}
      onToggleAll={toggleAll}
      inTrash={inTrash}
      acts={acts}
      onRename={renameSelected}
    />
  );

  const list = (
    <FileList
      top={lab ? null : <>{topline}{folderbar}</>}
      head={lab ? null : selectionBar}
      room={lab ? room : 0}
      card={lab ? lab.lib.card : null}
      listStyle={view}
      files={children}
      sort={sort}
      onSort={onSort}
      onSelect={onSelect}
      selectedIds={selectedIds}
      onSelectItem={handleSelectItem}
      onDrop={onDrop}
      renamingId={renamingId}
      lastViewed={lastViewed}
      onRename={inTrash ? undefined : setRenamingId}
      onRenamed={onUpdate}
    />
  );
  // the whole folder page takes drops into this folder
  const page = (
    <div className={`${styles.folderpage} ${lab ? styles.inlib : ""}`} data-testid="folder-page" {...dropTarget(folder.id, onDrop)}>
      {list}
      {acts.dialog}
    </div>
  );
  // with the lab's layout: the page is drawn once by the documents page (LAB step 5f B); the
  // folder fills the Path's place and the pages' place, with the floating toolbars over it
  // (the docked ones: index.jsx)
  return lab ? <><Fill name="crumbs">{topline}</Fill><Fill name="pages"><div className={viewer.stage} ref={floats}>{page}<FloatingBars layout={lab} narrow={kind === "phone"} /></div></Fill></> : page;
}
