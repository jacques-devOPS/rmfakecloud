import { useEffect, useState } from "react";
import Navbar from 'react-bootstrap/Navbar';
import { Button, InputGroup, Form } from "react-bootstrap";
import Modal from 'react-bootstrap/Modal';
import { BsFillGridFill } from "react-icons/bs";
import { FaList } from "react-icons/fa";
import { ToggleButton, ToggleButtonGroup } from "react-bootstrap";

import apiservice from "../../services/api.service"
import styles from "./Documents.module.scss"

import Upload from "./Upload"
import FileList from "./FileList";
import ActionBar from "./ActionBar";
import NameTag from "../../components/NameTag"
import { toast } from "react-toastify";

// true for the Trash and any folder inside it
const isInTrash = (node) => {
  for (let n = node; n; n = n.parent) if (n.id === "trash") return true;
  return false;
};

export default function Folder({ selection, entries, onSelect, onUpdate }) {
  const [listStyle, setListStyle] = useState("list");
  const [folderName, setFolderName] = useState("");
  const [showCreateFileModal, setShowCreateFolder] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);

  const folder = selection
  const children = folder?.children || [];
  const inTrash = isInTrash(folder);
  const selectedItems = children.filter((c) => selectedIds.includes(c.id));

  // a new folder starts with nothing selected
  useEffect(() => setSelectedIds([]), [folder?.id]);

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

  const fileUploaded = () => {
    onUpdate();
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
  return (
    <>
      <Navbar style={{ marginLeft: '-12px' }}>
        { folder && (<div><NameTag node={folder} onSelect={onSelect} /></div>) }
      </Navbar>

      <Navbar className={styles.filedivider}>
        {!inTrash && <Button size="sm" variant="outline" onClick={() => setShowCreateFolder(true)}>Create Folder</Button>}
        {folder.id === "trash" && <Button size="sm" variant="outline-danger" onClick={onEmptyTrash} disabled={children.length === 0}>Empty Trash</Button>}
        <div className={styles.stretch}></div>
        <ToggleButtonGroup value={listStyle} onChange={(v) => setListStyle(v)} name="abc">
          <ToggleButton id="grid" name="grid" size="sm" value="grid" variant="outline">
            <BsFillGridFill />
          </ToggleButton>
          <ToggleButton id="list" name="list" size="sm" value="list" variant="outline">
            <FaList />
          </ToggleButton>
        </ToggleButtonGroup>
      </Navbar>

      {!inTrash && <Upload filesUploaded={fileUploaded} uploadFolder={selection.id}></Upload>}
      <ActionBar
        items={selectedItems}
        total={children.length}
        onToggleAll={handleSelectAll}
        inTrash={inTrash}
        entries={entries}
        currentFolderId={folder.id}
        onDone={onActionDone}
      >
        <FileList
          listStyle={listStyle}
          files={children}
          onSelect={onSelect}
          selectedIds={selectedIds}
          onSelectItem={handleSelectItem}
          onSelectAll={handleSelectAll}
        />
      </ActionBar>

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
    </>
  );
}
