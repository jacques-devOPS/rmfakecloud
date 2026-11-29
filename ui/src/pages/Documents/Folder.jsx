import { useEffect, useRef, useState } from "react";
import Navbar from 'react-bootstrap/Navbar';
import { Button, Form } from "react-bootstrap";
import Modal from 'react-bootstrap/Modal';
import { BsFillGridFill } from "react-icons/bs";
import { FaList } from "react-icons/fa";
import { ToggleButton, ToggleButtonGroup } from "react-bootstrap";

import apiservice from "../../services/api.service"
import styles from "./Documents.module.scss"

import UploadButton from "./Upload"
import FileList from "./FileList";
import NameTag from "../../components/NameTag"
import { toast } from "react-toastify";
import { TRASH_ID, toParentId, acceptsDrop, dropOnFolder, findEntry, folderList, hasFiles, isInside, moveItems, readDrop, saveBlob, toItem } from "./documentActions";

export default function Folder({ selection, onSelect, onUpdate, entries, focusId }) {
  const [listStyle, setListStyle] = useState("list");
  // height of the pinned breadcrumb + action bar; the list header pins right below it
  const headRef = useRef(null);
  const [headHeight, setHeadHeight] = useState(0);
  useEffect(() => {
    const el = headRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeadHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [folderName, setFolderName] = useState("");
  const [showCreateFileModal, setShowCreateFolder] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [renameValue, setRenameValue] = useState(null); // null = dialog closed
  const [moveTarget, setMoveTarget] = useState(null); // null = dialog closed
  const [busy, setBusy] = useState(false);

  const folder = selection
  const inTrash = folder?.id === TRASH_ID;
  // contents come from the full tree: the sidebar only holds folders
  const children = (findEntry(entries, folder?.id)?.children || []).map(toItem);
  const [pageDrop, setPageDrop] = useState(false);
  const nameOf = (id) => children.find((f) => f.id === id)?.data?.name || findEntry(entries, id)?.name || id;

  // a selection only applies to the folder it was made in
  useEffect(() => {
    setSelectedIds([]);
  }, [selection.id]);

  const finish = () => {
    setSelectedIds([]);
    onUpdate();
  };

  const run = async (fn) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const onCreateFolderClick = async () => {
    if (!folderName.trim()) return;
    try {
      await apiservice.createFolder({ name: folderName.trim(), parentId: toParentId(selection.id) });
      setFolderName("");
      setShowCreateFolder(false);
      onUpdate();
    } catch (e) {
      toast.error(`Could not create the folder: ${e.message}`);
    }
  }

  // rename in place (right-click on a name in the list)
  const renameItem = async (id, name) => {
    try {
      await apiservice.updateDocument(id, { name });
      toast.success(`Renamed to ${name}`);
      onUpdate();
    } catch (e) {
      toast.error(`Rename failed: ${e.message}`);
      throw e;
    }
  };

  // rename
  const openRename = () => {
    if (selectedIds.length !== 1) return;
    setRenameValue(nameOf(selectedIds[0]));
  };
  const onRename = () => run(async () => {
    const name = (renameValue || "").trim();
    if (!name) return;
    try {
      await apiservice.updateDocument(selectedIds[0], { name });
      toast.success(`Renamed to ${name}`);
      setRenameValue(null);
      finish();
    } catch (e) {
      toast.error(`Rename failed: ${e.message}`);
    }
  });

  // move
  const moveChoices = folderList(entries).filter(
    (f) => f.id !== folder.id && !selectedIds.some((id) => isInside(entries, id, f.id))
  );
  const onMove = () => run(async () => {
    if (!moveTarget) return;
    const failed = await moveItems(entries, selectedIds, moveTarget);
    const moved = selectedIds.length - failed.length;
    if (moved) toast.success(`Moved ${moved} item${moved > 1 ? "s" : ""}`);
    if (failed.length) toast.error(`Could not move: ${failed.join(", ")}`);
    setMoveTarget(null);
    finish();
  });

  // trash and restore
  const onTrash = () => run(async () => {
    const failed = await moveItems(entries, selectedIds, TRASH_ID);
    const moved = selectedIds.length - failed.length;
    if (moved) toast.success(`Moved ${moved} item${moved > 1 ? "s" : ""} to the trash`);
    if (failed.length) toast.error(`Could not move to the trash: ${failed.join(", ")}`);
    finish();
  });
  const onRestore = () => run(async () => {
    const failed = await moveItems(entries, selectedIds, "root");
    const moved = selectedIds.length - failed.length;
    if (moved) toast.success(`Restored ${moved} item${moved > 1 ? "s" : ""} to My Files`);
    if (failed.length) toast.error(`Could not restore: ${failed.join(", ")}`);
    finish();
  });

  // permanent delete, contents of a folder first
  const deleteForever = async (ids) => {
    const order = [];
    const collect = (entry) => {
      for (const c of entry?.children || []) collect(c);
      if (entry) order.push(entry.id);
    };
    for (const id of ids) {
      const entry = findEntry(entries, id);
      if (entry) collect(entry); else order.push(id);
    }
    const failed = [];
    for (const id of order) {
      try {
        await apiservice.deleteDocument(id);
      } catch (e) {
        failed.push(nameOf(id));
      }
    }
    return failed;
  };
  const onDeleteForever = () => run(async () => {
    const n = selectedIds.length;
    if (!window.confirm(`Delete ${n} item${n > 1 ? "s" : ""} permanently? This cannot be undone.`)) return;
    const failed = await deleteForever(selectedIds);
    if (failed.length) toast.error(`Could not delete: ${failed.join(", ")}`);
    else toast.success(`Deleted ${n} item${n > 1 ? "s" : ""}`);
    finish();
  });
  const onEmptyTrash = () => run(async () => {
    const ids = children.map((c) => c.id);
    if (!ids.length) return;
    if (!window.confirm(`Empty the trash? ${ids.length} item${ids.length > 1 ? "s" : ""} will be deleted permanently.`)) return;
    const failed = await deleteForever(ids);
    if (failed.length) toast.error(`Could not delete: ${failed.join(", ")}`);
    else toast.success("Trash emptied");
    finish();
  });

  // download each selected document as a PDF
  const onDownload = () => run(async () => {
    const docs = selectedIds.filter((id) => !findEntry(entries, id)?.isFolder);
    if (docs.length < selectedIds.length) toast.info("Folders are skipped");
    for (const id of docs) {
      try {
        const blob = await apiservice.download(id);
        saveBlob(blob, `${nameOf(id)}.pdf`);
      } catch (e) {
        toast.error(`Download failed: ${nameOf(id)}`);
      }
    }
  });

  // F2 renames, Delete moves to the trash
  useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || renameValue !== null || moveTarget !== null) return;
      if (e.key === "F2" && !inTrash && selectedIds.length === 1) {
        e.preventDefault();
        openRename();
      } else if (e.key === "Delete" && selectedIds.length > 0) {
        e.preventDefault();
        if (inTrash) onDeleteForever(); else onTrash();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const handleSelectAll = (ids) => setSelectedIds(ids);

  const handleSelectItem = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  // one drop gesture: items move, files from the computer upload
  const onDropTo = (targetId, dropped) => run(async () => {
    await dropOnFolder(entries, targetId, dropped, toast);
    finish();
  });

  // files dropped anywhere on the page go into this folder
  const pageDropProps = inTrash ? {} : {
    onDragOver: (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.stopPropagation();
      if (!pageDrop) setPageDrop(true);
    },
    onDragLeave: (e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setPageDrop(false);
    },
    onDrop: (e) => {
      setPageDrop(false);
      if (!acceptsDrop(e)) return;
      e.preventDefault();
      e.stopPropagation();
      const dropped = readDrop(e);
      if (dropped.files.length) onDropTo(folder.id, { files: dropped.files, ids: [] });
    },
  };

  // this should generally not happen, but just in case
  if (!folder) {
    return "nothing selected"
  }
  const n = selectedIds.length;
  return (
    <div {...pageDropProps} className={pageDrop ? `${styles.folderpage} ${styles.folderpageDrop}` : styles.folderpage} style={{ "--folder-head-h": `${headHeight}px` }}>
      {/* breadcrumb and actions stay at the top while the list scrolls */}
      <div className="folder-head" ref={headRef}>
      <Navbar style={{ marginLeft: '-12px' }}>
        { folder && (<div><NameTag node={folder} onSelect={onSelect} /></div>) }
      </Navbar>

      <Navbar className={`${styles.filedivider} ${styles.actionbar}`}>
        {!inTrash && <UploadButton folderId={selection.id} onUploaded={onUpdate} />}
        {!inTrash && <Button size="sm" variant="outline" onClick={() => setShowCreateFolder(true)}>Create Folder</Button>}
        {inTrash && <Button size="sm" variant="outline" onClick={onEmptyTrash} disabled={busy || children.length === 0}>Empty trash</Button>}
        {n > 0 && <span className={styles.selcount}>{n} selected</span>}
        {n > 0 && !inTrash && (
          <>
            <Button size="sm" variant="outline" onClick={openRename} disabled={busy || n !== 1} title="F2">Rename</Button>
            <Button size="sm" variant="outline" onClick={() => setMoveTarget("")} disabled={busy}>Move to…</Button>
            <Button size="sm" variant="outline" onClick={onDownload} disabled={busy}>Download</Button>
            <Button size="sm" variant="outline" onClick={onTrash} disabled={busy} title="Delete">Move to trash</Button>
          </>
        )}
        {n > 0 && inTrash && (
          <>
            <Button size="sm" variant="outline" onClick={onRestore} disabled={busy}>Restore</Button>
            <Button size="sm" variant="danger" onClick={onDeleteForever} disabled={busy}>Delete permanently</Button>
          </>
        )}
        <div className={styles.stretch}></div>
        <ToggleButtonGroup value={listStyle} onChange={(v) => setListStyle(v)} name="abc">
          <ToggleButton id="grid" name="grid" size="sm" value="grid" variant="outline" aria-label="Grid view">
            <BsFillGridFill />
          </ToggleButton>
          <ToggleButton id="list" name="list" size="sm" value="list" variant="outline" aria-label="List view">
            <FaList />
          </ToggleButton>
        </ToggleButtonGroup>
      </Navbar>
      </div>

      {!inTrash && children.length === 0 && <p className={styles.emptyhint}>Empty folder. Drop files here or use Upload.</p>}
      <FileList
        listStyle={listStyle}
        files={children}
        onSelect={onSelect}
        selectedIds={selectedIds}
        onSelectItem={handleSelectItem}
        onSelectAll={handleSelectAll}
        onDropTo={inTrash ? null : onDropTo}
        onRename={inTrash ? null : renameItem}
        focusId={focusId}
      />

      <Modal show={showCreateFileModal} onHide={() => setShowCreateFolder(false)}>
        <Modal.Header closeButton>Create a new folder</Modal.Header>
        <Modal.Body>
          <Form onSubmit={(e) => { e.preventDefault(); onCreateFolderClick(); }}>
            <Form.Control autoFocus type="text" aria-label="Folder name" value={folderName} onChange={(e) => setFolderName(e.currentTarget.value)} />
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline" onClick={() => setShowCreateFolder(false)}>Cancel</Button>
          <Button variant="primary" onClick={onCreateFolderClick} disabled={!folderName.trim()}>Create</Button>
        </Modal.Footer>
      </Modal>

      <Modal show={renameValue !== null} onHide={() => setRenameValue(null)}>
        <Modal.Header closeButton>Rename</Modal.Header>
        <Modal.Body>
          <Form onSubmit={(e) => { e.preventDefault(); onRename(); }}>
            <Form.Control autoFocus type="text" aria-label="New name" value={renameValue || ""} onChange={(e) => setRenameValue(e.currentTarget.value)} />
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline" onClick={() => setRenameValue(null)}>Cancel</Button>
          <Button variant="primary" onClick={onRename} disabled={busy || !(renameValue || "").trim()}>Rename</Button>
        </Modal.Footer>
      </Modal>

      <Modal show={moveTarget !== null} onHide={() => setMoveTarget(null)}>
        <Modal.Header closeButton>Move {n} item{n > 1 ? "s" : ""} to</Modal.Header>
        <Modal.Body>
          <div className={styles.folderpicker} role="listbox" aria-label="Destination folder">
            {moveChoices.map((f) => (
              <button
                key={f.id}
                type="button"
                role="option"
                aria-selected={moveTarget === f.id}
                className={moveTarget === f.id ? styles.pickedfolder : ""}
                style={{ paddingLeft: `${0.75 + f.depth * 1.25}em` }}
                onClick={() => setMoveTarget(f.id)}
              >
                {f.name}
              </button>
            ))}
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline" onClick={() => setMoveTarget(null)}>Cancel</Button>
          <Button variant="primary" onClick={onMove} disabled={busy || !moveTarget}>Move here</Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}
