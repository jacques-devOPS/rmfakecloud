import { useEffect, useRef, useState } from "react";
import { Button, InputGroup, Form } from "react-bootstrap";
import Modal from 'react-bootstrap/Modal';
import Spinner from 'react-bootstrap/Spinner';
import { BsFillGridFill } from "react-icons/bs";
import { FaList } from "react-icons/fa";
import { ToggleButton, ToggleButtonGroup } from "react-bootstrap";

import apiservice from "../../services/api.service"
import styles from "./Documents.module.scss"

import FileList from "./FileList";
import ActionBar from "./ActionBar";
import { dropTarget } from "./dnd";
import { ACCEPTED } from "./upload";
import NameTag from "./NameTag"
import { toast } from "react-toastify";

// true for the Trash and any folder inside it
const isInTrash = (node) => {
  for (let n = node; n; n = n.parent) if (n.id === "trash") return true;
  return false;
};

export default function Folder({ selection, lead, entries, onSelect, onUpdate, onDrop, uploading, lastViewed }) {
  const [listStyle, setListStyle] = useState("list");
  const [folderName, setFolderName] = useState("");
  const [showCreateFileModal, setShowCreateFolder] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const fileInput = useRef(null);
  const [renamingId, setRenamingId] = useState(null); // item whose name is being edited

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

  const onCreateFolderClick = async () => {
    const res = await apiservice.createFolder({ name: folderName, parentId: selection.id });
    console.log("created folder with id", res.ID);
    setFolderName("");
    setShowCreateFolder(false);

    onUpdate();
  }

  const onEmptyTrash = async () => {
    if (!window.confirm("Empty the trash? Everything in it is deleted permanently.")) return;
    try {
      await apiservice.emptyTrash();
      toast.success("Trash emptied");
    } catch (e) {
      toast.error(e?.message || String(e));
    }
    onUpdate();
  }

  const onActionDone = () => {
    setSelectedIds([]);
    onUpdate();
  }

  // the Upload button: same path as files dropped on the page
  const onFilesChosen = (e) => {
    const files = Array.from(e.currentTarget.files);
    e.currentTarget.value = "";
    if (files.length) onDrop(folder.id, { files });
  }

  const handleSelectItem = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSelectAll = (all) => setSelectedIds(all ? children.map((c) => c.id) : []);

  // this should generally not happen, but just in case
  if (!folder) {
    return "nothing selected"
  }
  // The folder's bars. `top`: the top line (sidebar button, breadcrumb) and the folder's
  // buttons, pinned in the wide layout only. `selection`: the action bar, pinned at every
  // width with the list's column headers (FileList.jsx).
  const top = (
    <>
      <div className={styles.topline}>
        {lead}
        <div className={styles.backslot} /> {/* the viewer's back arrow sits here: the breadcrumb never moves */}
        <NameTag key={folder.id} node={folder} onSelect={onSelect} onRenamed={onUpdate} />
      </div>

      <div className={styles.folderbar}>
        {!inTrash && <Button size="sm" variant="outline" onClick={() => setShowCreateFolder(true)}>Create Folder</Button>}
        {!inTrash && <Button size="sm" variant="outline" disabled={uploading} onClick={() => fileInput.current.click()}>
          {uploading ? <><Spinner animation="border" size="sm" /> Uploading…</> : "Upload"}
        </Button>}
        <input ref={fileInput} type="file" multiple hidden accept={ACCEPTED.join(",")} onChange={onFilesChosen} />
        {folder.id === "trash" && <Button size="sm" variant="outline-danger" onClick={onEmptyTrash} disabled={children.length === 0}>Empty Trash</Button>}
        <ToggleButtonGroup className={styles.viewswitch} value={listStyle} onChange={(v) => setListStyle(v)} name="abc">
          <ToggleButton id="grid" name="grid" size="sm" value="grid" variant="outline">
            <BsFillGridFill />
          </ToggleButton>
          <ToggleButton id="list" name="list" size="sm" value="list" variant="outline">
            <FaList />
          </ToggleButton>
        </ToggleButtonGroup>
      </div>
    </>
  );
  const selectionBar = (
    <ActionBar
      items={selectedItems}
      total={children.length}
      onToggleAll={handleSelectAll}
      inTrash={inTrash}
      entries={entries}
      currentFolderId={folder.id}
      onDone={onActionDone}
      onRename={setRenamingId}
    />
  );

  // the whole folder page takes drops into this folder
  return (
    <div className={styles.folderpage} data-testid="folder-page" {...dropTarget(folder.id, onDrop)}>
      <FileList
        top={top}
        head={selectionBar}
        listStyle={listStyle}
        files={children}
        onSelect={onSelect}
        selectedIds={selectedIds}
        onSelectItem={handleSelectItem}
        onDrop={onDrop}
        renamingId={renamingId}
        lastViewed={lastViewed}
        onRename={inTrash ? undefined : setRenamingId}
        onRenamed={onUpdate}
      />

      <Modal show={showCreateFileModal} onHide={() => setShowCreateFolder(false)}>
        <Modal.Header closeButton>
          Create a new folder
        </Modal.Header>

        <Modal.Body>
          <InputGroup className="mb-3">
            <Form.Control autoFocus={true} type="text" value={folderName} onChange={(e) => setFolderName(e.currentTarget.value)} />

            <Button variant="primary" onClick={onCreateFolderClick}>Create</Button>

          </InputGroup>
        </Modal.Body>
      </Modal>
    </div>
  );
}
