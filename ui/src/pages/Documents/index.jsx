import DocumentTree from "./Tree";
import apiservice from "../../services/api.service"
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useHistory } from "react-router-dom";
import File from "./File";
import Folder from "./Folder";
import Navbar from 'react-bootstrap/Navbar';
import { BsSearch, BsLayoutSidebar } from "react-icons/bs";
import usePanelWidth from "../../hooks/usePanelWidth";
import Form from 'react-bootstrap/Form';
import Button from 'react-bootstrap/Button';
import InputGroup from 'react-bootstrap/InputGroup';
import { toast } from "react-toastify";
import { useAuthState } from "../../common/useAuthContext";

import styles from "./Documents.module.scss";
import { dropOnFolder, foldersOnly } from "./documentActions";

const SIDEBAR_OPEN_KEY = "rmfc.sidebar.open";
const TREE_ROOT = "__REACT_ARBORIST_INTERNAL_ROOT__";
// narrow screens (phones, folded foldables): the folder list is a drawer over the list
const NARROW = "(max-width: 799px)";
const isNarrow = () => window.matchMedia && window.matchMedia(NARROW).matches;
function readSidebarOpen() {
  if (isNarrow()) return false;
  try {
    return localStorage.getItem(SIDEBAR_OPEN_KEY) !== "0";
  } catch {
    return true;
  }
}

export default function DocumentList() {
  const [selected, setSelected] = useState(null);
  // document just closed: the folder list scrolls to it and highlights it
  const [focusId, setFocusId] = useState(null);
  // library sidebar: drag its right edge to resize, button to collapse; both remembered
  const [sidebarWidth, startSidebarDrag] = usePanelWidth("rmfc.sidebar.width", 280, 160, 600, "left");
  const [sidebarOpen, setSidebarOpen] = useState(readSidebarOpen);
  const toggleSidebar = () =>
    setSidebarOpen((o) => {
      if (isNarrow()) return !o; // the drawer state is not remembered
      try {
        localStorage.setItem(SIDEBAR_OPEN_KEY, o ? "0" : "1");
      } catch {
        // not saved
      }
      return !o;
    });
  const [term, setTerm] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [counter, setCounter] = useState(0);
  const [entries, setEntries] = useState([])
  const [initialSelectionSet, setInitialSelectionSet] = useState(false);
  const [treeHeight, setTreeHeight] = useState(700);

  const { itemId } = useParams();
  const history = useHistory();
  const { state: { user } } = useAuthState();

  const treeRef = useRef(null);
  const treeContainerRef = useRef(null);
  const lastSelectedId = useRef(null);

  useEffect(() => {
    lastSelectedId.current = selected?.id || null;
  }, [selected]);

  useEffect(() => {
    if (lastSelectedId.current && treeRef.current && typeof treeRef.current.get === 'function') {
      const node = treeRef.current.get(lastSelectedId.current);
      if (node && node !== selected) {
        setSelected(node);
      } else if (!node) {
        // documents are not in the tree: refresh them from the full list
        const fresh = nodeFor(lastSelectedId.current);
        if (fresh) setSelected(fresh);
      }
    }
  }, [entries]);

  const toggleNode = (node) => {
    if (node == null) {
      return
    }
    if (typeof node.toggle !== 'function') {
      return
    }

    node.toggle()
  }

  // select from the tree (a react-arborist node) or from the file list (a plain
  // item, given its folder chain here for the breadcrumb)
  const onSelect = (item) => {
    // the tree library's hidden top node stands for My Files (#90)
    if (item && item.id === TREE_ROOT) item = nodeFor("root");
    let node = item;
    if (node && typeof node.toggle !== 'function') {
      node = nodeFor(item.id) || item;
    }
    // remember the document being closed; keep it while the same folder is re-selected
    // (the tree reports its own selection too)
    if (selected && selected.isLeaf && node && !node.isLeaf) setFocusId(selected.id);
    else if (!node || node.isLeaf || node.id !== selected?.id) setFocusId(null);
    setSelected(node);
    toggleNode(node);
    // the drawer closes once a folder or document is picked
    if (isNarrow() && item && typeof item.toggle === "function") setSidebarOpen(false);

    // Update URL with selected item ID
    if (node && node.id) {
      // Don't add root and trash to URL, keep as /documents
      const path = node.id === 'root' || node.id === 'trash' ? '/documents' : `/documents/${node.id}`;
      // same address: no new history entry (it would drop the browser's Forward)
      if (history.location.pathname !== path) history.push(path);
    }
  };

  const onUpdate = () => {
    setCounter(prev => prev+1);
  };

  // a drop on a folder of the tree: items move, files from the computer upload
  const onDropTo = async (folderId, dropped) => {
    await dropOnFolder(entries, folderId, dropped, toast);
    onUpdate();
  };

  // the sidebar shows folders only
  const treeEntries = useMemo(() => foldersOnly(entries), [entries]);

  useEffect(() => {
    // Only auto-select first item if there's no itemId in URL
    if (
      !initialSelectionSet &&
      !itemId &&
      selected === null &&
      treeRef.current &&
      treeRef.current.root &&
      treeRef.current.root.children[0]
    ) {
      setSelected(treeRef.current.root.children[0]);
      setInitialSelectionSet(true);
    }
  }, [entries, selected, initialSelectionSet, itemId]);

  useEffect(() => {
    const resizeObserver = new ResizeObserver((event) => {
      setTreeHeight(event[0].contentBoxSize[0].blockSize);
    });

    if (treeContainerRef.current) {
      resizeObserver.observe(treeContainerRef.current);
    }

    return () => {
      resizeObserver.disconnect();
    };
  }, []);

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

  // Helper function to recursively search for an item by ID in the tree
  // Returns both the item and its parent chain
  const findItemInEntries = (entries, targetId, parent = null) => {
    for (const entry of entries) {
      if (entry.id === targetId) {
        return { item: entry, parent };
      }
      if (entry.children && entry.children.length > 0) {
        const found = findItemInEntries(entry.children, targetId, entry);
        if (found) return found;
      }
    }
    return null;
  };

  // Helper to build parent chain for breadcrumb
  const buildParentChain = (parentItem) => {
    if (!parentItem) return null;

    const parentNode = {
      id: parentItem.id,
      data: parentItem,
      isLeaf: !parentItem.isFolder,
      isRoot: parentItem.id === 'root' || parentItem.id === 'trash',
      // Add a dummy toggle function for compatibility
      toggle: () => {},
    };

    // If this parent is not root/trash, try to find its parent
    if (parentItem.id !== 'root' && parentItem.id !== 'trash') {
      const grandparentResult = findItemInEntries(entries, parentItem.id);
      if (grandparentResult && grandparentResult.parent) {
        parentNode.parent = buildParentChain(grandparentResult.parent);
      }
    } else {
      // This is root or trash - add the internal react-arborist root above it
      parentNode.parent = {
        id: '__REACT_ARBORIST_INTERNAL_ROOT__',
        data: { id: '__REACT_ARBORIST_INTERNAL_ROOT__', name: '' },
        isLeaf: false,
        parent: null,
      };
    }

    return parentNode;
  };

  // a node-like object for an item of the full tree, with its parent chain
  const nodeFor = (id) => {
    const result = findItemInEntries(entries, id);
    if (!result) return null;
    const { item: foundItem, parent: parentItem } = result;
    return {
      id: foundItem.id,
      data: foundItem,
      isLeaf: !foundItem.isFolder,
      children: (foundItem.children || []).map(child => ({
        id: child.id,
        data: child,
        isLeaf: !child.isFolder,
      })),
      parent: parentItem ? buildParentChain(parentItem) : null,
      isRoot: foundItem.id === 'root' || foundItem.id === 'trash',
    };
  };

  // Handle URL navigation: restore selection from URL parameter
  useEffect(() => {
    // Only proceed if we have entries and an itemId
    if (!entries.length || !itemId || initialSelectionSet) {
      return;
    }
    if (itemId === TREE_ROOT) {
      history.replace('/documents');
      return;
    }

    // Find the item in our data
    const result = findItemInEntries(entries, itemId);

    if (!result) {
      // Item doesn't exist in our data
      toast.warning(`Item not found, returning to root`);
      history.push('/documents');
      return;
    }

    const { item: foundItem, parent: parentItem } = result;

    // Create a pseudo-node object that matches what onSelect expects
    // React-arborist wraps the data, so the node has both top-level properties
    // and a 'data' property containing the actual item
    const pseudoNode = {
      id: foundItem.id,
      data: foundItem,
      isLeaf: !foundItem.isFolder,
      children: (foundItem.children || []).map(child => ({
        id: child.id,
        data: child,
        isLeaf: !child.isFolder,
      })),
      parent: parentItem ? buildParentChain(parentItem) : null,
      isRoot: foundItem.id === 'root' || foundItem.id === 'trash',
    };

    // Set the selection directly
    setSelected(pseudoNode);
    setInitialSelectionSet(true);

    // Try to open parent folders in the tree if possible
    if (treeRef.current && typeof treeRef.current.openParents === 'function') {
      // Give tree a moment to render, then open parents
      setTimeout(() => {
        if (treeRef.current && typeof treeRef.current.openParents === 'function') {
          treeRef.current.openParents(itemId);
        }
      }, 100);
    }
  }, [entries, itemId, initialSelectionSet]);

  // browser Back / Forward: show the item of the new address
  const latest = useRef({});
  latest.current = { nodeFor, selected };
  useEffect(() => {
    return history.listen((location, action) => {
      if (action !== "POP") return;
      const m = location.pathname.match(/^\/documents\/([^/]+)/);
      const { nodeFor: find, selected: current } = latest.current;
      const node = find(m && m[1] !== TREE_ROOT ? m[1] : "root");
      if (!node || (current && current.id === node.id)) return;
      setFocusId(current && current.isLeaf && !node.isLeaf ? current.id : null);
      setSelected(node);
    });
  }, [history]);

  return (
    <div className={"docs-layout" + (sidebarOpen ? " sidebar-open" : "")}>
      {/* kept mounted when hidden: the tree also resolves the selected item */}
      {(
        <aside className="docs-sidebar" style={{ width: sidebarWidth, display: sidebarOpen ? undefined : "none" }}>
          <Navbar style={{flexShrink: 0}}>
            <div className={`${styles.stretch} ${styles.userid}`}>{user.UserID}</div>
            <Button variant="outline" onClick={() => { setShowSearch(!showSearch); setTerm("") }} title="Search"><BsSearch/></Button>
            <Button variant="outline" onClick={toggleSidebar} title="Hide the folder list"><BsLayoutSidebar/></Button>
          </Navbar>

          {showSearch && <div style={{flexShrink: 0}}>
            <InputGroup className="mb-3">
              <InputGroup.Text>
                <BsSearch />
              </InputGroup.Text>

              <Form.Control autoFocus size="sm" type="text" value={term} onChange={(e) => { setTerm(e.currentTarget.value); }} />
            </InputGroup>
          </div>}

          <div ref={treeContainerRef} className={styles.treeContainer} style={{flex: "1 1 auto", minHeight: 0, overflow: "hidden"}}>
            <DocumentTree selection={selected} onSelect={onSelect} treeRef={treeRef} term={term} entries={treeEntries} height={treeHeight} onDropTo={onDropTo} />
          </div>
        </aside>
      )}
      {sidebarOpen && <div className="docs-backdrop" onClick={toggleSidebar} aria-hidden="true" />}
      {sidebarOpen && <div className="docs-splitter" onMouseDown={startSidebarDrag} title="Drag to resize" role="separator" aria-orientation="vertical" />}
      {!sidebarOpen && (
        <div className="docs-rail">
          <Button variant="outline" onClick={toggleSidebar} title="Show the folder list"><BsLayoutSidebar/></Button>
        </div>
      )}
      <main className="docs-main">
        {selected && selected.isLeaf && <File file={selected} onSelect={onSelect} onUpdate={onUpdate} />}
        {selected && !selected.isLeaf && <Folder selection={selected} onSelect={onSelect} onUpdate={onUpdate} counter={counter} entries={entries} focusId={focusId} />}
      </main>
    </div>
  );
}
