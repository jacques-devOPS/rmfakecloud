import DocumentTree from "./Tree";
import apiservice from "../../services/api.service"
import { useEffect, useMemo, useState } from "react";
import { useParams, useHistory } from "react-router-dom";
import { Container, Row, Col } from "react-bootstrap";
import File from "./File";
import Folder from "./Folder";
import Navbar from 'react-bootstrap/Navbar';
import { BsSearch } from "react-icons/bs";
import Form from 'react-bootstrap/Form';
import Button from 'react-bootstrap/Button';
import InputGroup from 'react-bootstrap/InputGroup';
import { toast } from "react-toastify";
import { useAuthState } from "../../common/useAuthContext";
import { acceptedFiles, uploadFiles } from "./upload";

import styles from "./Documents.module.scss";

const count = (n) => (n === 1 ? "1 item" : `${n} items`);

// Where every entry of the library is: id -> { entry, parentId }
function indexEntries(entries) {
  const index = new Map();
  const walk = (list, parentId) => {
    for (const entry of list || []) {
      index.set(entry.id, { entry, parentId });
      walk(entry.children, entry.id);
    }
  };
  walk(entries, null);
  return index;
}

// The item on show, as the pages use it: { id, data, isLeaf, children, parent }, with
// the folders above it in parent (for the breadcrumb) and its children in children.
function makeNode(index, id) {
  const at = index.get(id);
  if (!at) return null;
  const { entry, parentId } = at;
  return {
    id,
    data: entry,
    isLeaf: !entry.isFolder,
    children: (entry.children || []).map((c) => ({
      id: c.id,
      data: c,
      isLeaf: !c.isFolder,
      children: c.children,
    })),
    parent: parentId ? makeNode(index, parentId) : null,
  };
}

// the folders above an item, nearest first
function ancestors(index, id) {
  const out = [];
  for (let p = index.get(id)?.parentId; p; p = index.get(p)?.parentId) out.push(p);
  return out;
}

export default function DocumentList() {
  const [term, setTerm] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [counter, setCounter] = useState(0);
  const [entries, setEntries] = useState(null);
  const [uploads, setUploads] = useState(0); // uploads running

  // the address is where the item on show is: /documents is My Files
  const { itemId } = useParams();
  const history = useHistory();
  const { state: { user } } = useAuthState();
  const selectedId = itemId || "root";

  const index = useMemo(() => indexEntries(entries), [entries]);
  const selected = useMemo(() => makeNode(index, selectedId), [index, selectedId]);
  // the sidebar shows the folder on show open, and the folders above it
  // (keyed by value: a reload of the library does not reopen a folder closed by hand)
  const openKey = [selectedId, ...ancestors(index, selectedId)].join();
  const openIds = useMemo(() => openKey.split(","), [openKey]);

  // The document just left for its folder (arrow, Esc, Back or the breadcrumb): the
  // folder marks it and scrolls to it. Any other move forgets it. Worked out while
  // rendering, when the item on show changes, so the folder's first paint has the mark.
  const [shown, setShown] = useState({ id: selectedId, lastViewed: null });
  if (shown.id !== selectedId) {
    const left = index.get(shown.id);
    const backToFolder = left && !left.entry.isFolder && left.parentId === selectedId;
    setShown({ id: selectedId, lastViewed: backToFolder ? shown.id : null });
  }
  const lastViewed = shown.lastViewed;

  const onSelect = (id) => {
    if (id === selectedId) return;
    history.push(id === "root" ? "/documents" : `/documents/${id}`);
  };

  const onUpdate = () => {
    setCounter(prev => prev+1);
  };

  // a file, link or image dropped outside a drop target is not opened by the browser
  // in place of the page
  useEffect(() => {
    const refuse = (e) => {
      const types = e.dataTransfer?.types || [];
      if (!types.includes("Files") && !types.includes("text/uri-list")) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "none";
    };
    window.addEventListener("dragover", refuse);
    window.addEventListener("drop", refuse);
    return () => {
      window.removeEventListener("dragover", refuse);
      window.removeEventListener("drop", refuse);
    };
  }, []);

  // an address of an item that is not (or no longer) in the library
  useEffect(() => {
    if (entries && !selected) {
      toast.warning(`Item not found, returning to My Files`);
      history.replace('/documents');
    }
  }, [entries, selected, history]);

	useEffect(() => {
		const loadDocs = async () => {
			const { Trash, Entries } = await apiservice.listDocument()

			const root = {
				id: "root",
				name: "My Files",
				isFolder: true,
				icon: "device",
				children: Entries,
			}
			const trash = {
				id: "trash",
				name: "Trash",
				isFolder: true,
				icon: "trash",
				children: Trash,
			}
			setEntries([root, trash]);
		}

		loadDocs().catch(e => toast.error(e));
	},[counter])

  const inTrash = (id) => id === "trash" || ancestors(index, id).includes("trash");
  const nameOf = (id) => index.get(id)?.entry.name || "the folder";

  // uploads files into a folder: from the Upload button or dropped from the computer
  const uploadInto = async (folderId, files) => {
    if (inTrash(folderId)) {
      toast.error("Files cannot be uploaded to the Trash");
      return;
    }
    const { ok, refused } = acceptedFiles(files);
    if (refused.length) {
      toast.error(`Not uploaded (PDF, EPUB or .rmdoc up to 1 GB only): ${refused.map((f) => f.name).join(", ")}`);
    }
    if (!ok.length) return;
    setUploads((u) => u + 1);
    try {
      await uploadFiles(ok, folderId);
    } catch (e) {
      toast.error(`Upload failed: ${e?.message || e}`);
    } finally {
      setUploads((u) => u - 1);
      onUpdate();
    }
  };

  // moves items into a folder: dropped from the list or grid
  const moveInto = async (folderId, ids) => {
    // released on itself (a short drag) or where the items already are: nothing to do;
    // a folder dropped inside its own folders is refused by the server
    if (ids.includes(folderId)) return;
    if (ids.every((id) => index.get(id)?.parentId === folderId)) return;
    try {
      await apiservice.updateDocuments(ids, { parentId: folderId === "root" ? "" : folderId });
      toast.success(`Moved ${count(ids.length)} to ${nameOf(folderId)}`);
    } catch (e) {
      toast.error(e?.message || String(e));
    }
    onUpdate(); // also after a failure: the library may have changed on the tablet
  };

  // the one handler for every drop target
  const onDrop = (folderId, { ids, files }) =>
    ids ? moveInto(folderId, ids) : uploadInto(folderId, files);

  return (
    <Container fluid style={{height: "100%", display: "flex", flexDirection: "column", overflow: "hidden", padding: "25px 0 20px 0"}}>
        <Row style={{flex: "1 1 auto", minHeight: 0}}>
          <Col md={4} style={{display: "flex", flexDirection: "column", height: "100%"}}>
            <Navbar style={{flexShrink: 0}}>
              <div className={`${styles.stretch} ${styles.userid}`}>{user.UserID}</div>
              <Button variant="outline" aria-label="Search folders" onClick={() => { setShowSearch(!showSearch); setTerm("") }}><BsSearch/></Button>
            </Navbar>

            {showSearch && <div style={{flexShrink: 0}}>
              <InputGroup className="mb-3">
                <InputGroup.Text>
                  <BsSearch />
                </InputGroup.Text>

                <Form.Control autoFocus size="sm" type="text" aria-label="Folder name" value={term} onChange={(e) => { setTerm(e.currentTarget.value); }} />
              </InputGroup>
            </div>}

            <div className={styles.treeContainer} style={{flex: "1 1 auto", minHeight: 0, overflow: "auto"}}>
              {entries && <DocumentTree entries={entries} selectedId={selectedId} openIds={openIds} onSelect={onSelect} onDrop={onDrop} term={term} />}
            </div>
          </Col>
          <Col md={8} style={{display: "flex", flexDirection: "column", height: "100%"}}>
            <div style={{flex: "1 1 auto", minHeight: 0, overflow: "auto"}}>
              {selected && selected.isLeaf && <File file={selected} onSelect={onSelect} onUpdate={onUpdate} />}
              {selected && !selected.isLeaf && <Folder selection={selected} entries={entries} onSelect={onSelect} onUpdate={onUpdate} onDrop={onDrop} uploading={uploads > 0} lastViewed={lastViewed} />}
            </div>
          </Col>
        </Row>
    </Container>
  );
}
