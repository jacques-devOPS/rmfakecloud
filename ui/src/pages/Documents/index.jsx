import apiservice from "../../services/api.service"
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useHistory } from "react-router-dom";
import File from "./File";
import Folder from "./Folder";
import useAppLayout from "../../layout/useAppLayout";
import LayoutTree, { LayoutHost, Slot, barKey } from "./LayoutTree";
import { Bar, barIds, useBarItems } from "./LayoutBars";
import { useProvide } from "../../layout/actions";
import { hasPart } from "../../layout/schema";
import Sidebar, { SidebarButton, useSidebar } from "./Sidebar";
import { toast } from "react-toastify";
import { useAuthState } from "../../common/useAuthContext";
import { ACCEPTED, acceptedFiles, uploadFiles } from "./upload";
import NewFolder from "./NewFolder";

import styles from "./Layout.module.scss";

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
  const sidebar = useSidebar();
  const [counter, setCounter] = useState(0);
  const [entries, setEntries] = useState(null);
  const [failed, setFailed] = useState(false); // the library could not be loaded, and nothing is on show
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

  // the phone's folder drawer closes whenever the item on show changes (a pick, Back)
  useEffect(() => sidebar.close(), [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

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
			setFailed(false);
		}

		loadDocs().catch(e => { setFailed(!entries); toast.error(e); });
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
      if (viewing) toast.success(`Uploaded ${count(ok.length)} to ${nameOf(folderId)}`); // no list on the screen shows it
    } catch (e) {
      toast.error(`Upload failed: ${e?.message || e}`);
    } finally {
      setUploads((u) => u - 1);
      onUpdate();
    }
  };

  const onEmptyTrash = async () => {
    if (!window.confirm("Empty the trash? Everything in it is deleted permanently.")) return;
    try {
      await apiservice.emptyTrash();
      toast.success("Trash emptied");
    } catch (e) {
      toast.error(e?.message || String(e));
    }
    onUpdate();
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

  // The page: the folder sidebar and the content (a folder or the viewer). The content
  // starts its top line with the sidebar's button, so the sidebar can be folded or hidden
  // and every folder is still reached through the breadcrumb and the list.
  const viewing = !!selected?.isLeaf;
  // Upload and New folder: into the folder on show, or the one the open document is in. One
  // file box and one window for every button that asks for them
  const into = viewing ? selected.parent?.id : selected?.id;
  const fileInput = useRef(null);
  const [naming, setNaming] = useState(null); // the folder it was asked for: kept if another one shows meanwhile
  const uploadTo = useRef(null);
  const library = { upload: () => { uploadTo.current = into; fileInput.current.click(); }, newfolder: () => setNaming(into), emptytrash: onEmptyTrash };
  const onFilesChosen = (e) => {
    const files = Array.from(e.currentTarget.files);
    e.currentTarget.value = "";
    if (files.length) uploadInto(uploadTo.current || into, files);
  };
  const asks = (
    <>
      <input ref={fileInput} type="file" multiple hidden accept={ACCEPTED.join(",")} onChange={onFilesChosen} />
      <NewFolder show={!!naming} parentId={naming} onHide={() => setNaming(null)} onDone={(name) => { if (viewing) toast.success(`Created the folder ${name}`); onUpdate(); }} />
    </>
  );
  const lead = <SidebarButton sidebar={sidebar} />;
  // with the lab's layout in use: the page drawn once from it (LAB step 5f B); the folder
  // (5d) or the viewer (5c) fills its places
  const { use, layout: lab, kind } = useAppLayout();
  const inLayout = use === "lab" && selected;
  const host = useLayoutHostState();
  const menu = useBarItems(lab);
  // what the documents page does, for any button (actions.js): the folder tree and its search, My
  // Files, the Trash, uploads, a new folder, Empty Trash. What is there now: the list of a folder, the Trash, the parts this layout
  // can show
  useProvide("documents", {
    // `bars`: the layout's toolbars are on the screen, or about to be (the top menu then leaves
    // them their items); not when the library cannot be loaded
    now: { bars: use === "lab" && !failed, list: !!selected && !viewing, inTrash: inTrash(selectedId), emptying: selectedId === "trash", uploading: uploads > 0, parts: inLayout ? ["side", "thumbs", "props"].filter((p) => hasPart(lab.tree, p) && lab.groups[p] !== "hidden") : [] },
    on: sidebar.shown ? ["tree"] : [],
    off: [...(entries ? [] : ["myfiles", "gotrash"]), ...(!selected ? ["upload", "newfolder"] : uploads > 0 ? ["upload"] : []), ...(selectedId === "trash" && selected?.children.length ? [] : ["emptytrash"])],
    run: { tree: sidebar.toggle, search: sidebar.search, myfiles: () => onSelect("root"), gotrash: () => onSelect("trash"), ...library },
  });
  const side = <Sidebar sidebar={sidebar} user={user} entries={entries} selectedId={selectedId} openIds={openIds} onSelect={onSelect} onDrop={onDrop} />;
  if (inLayout) {
    return (
      <div className={`${styles.documents} ${styles.inlayout}`}>
        <div className={styles.content} data-testid="content">
          <LayoutHost.Provider value={host}>
            <LayoutTree layout={lab} kind={kind}
              slots={{
                side: sidebar.folded ? null : side, // folded: its part not drawn (no empty column)
                crumbs: <Slot name="crumbs" />,
                pages: <Slot name="pages" />,
                thumbs: viewing && host.shown.thumbs ? <Slot name="thumbs" /> : null,
                props: viewing && host.shown.props ? <Slot name="props" /> : null,
              }}
              bars={{
                // the viewer fills its toolbars; with the list on show they are drawn here
                shows: (n) => barIds(lab, n, viewing, menu).length > 0,
                draw: (n, path) => (viewing ? <Slot name={barKey(path)} /> : <Bar layout={lab} bar={n} />),
              }} />
            {/* on a phone the folder tree is a drawer over the page, not a part of the tree
                (overOn, schema.js; LAB step 5e) */}
            {kind === "phone" && !sidebar.folded && side}
            {viewing
              ? <File key={selected.id} file={selected} entries={entries} lead={lead} onSelect={onSelect} onUpdate={onUpdate} />
              : <Folder selection={selected} lead={lead} entries={entries} onSelect={onSelect} onUpdate={onUpdate} onDrop={onDrop} library={library} uploading={uploads > 0} lastViewed={lastViewed} />}
          </LayoutHost.Provider>
          {asks}
        </div>
      </div>
    );
  }
  return (
    <div className={styles.documents} style={sidebar.width ? { "--sidebar-width": `${sidebar.width}px` } : undefined}>
      {side}
      <div className={styles.content} data-testid="content">
        {selected && selected.isLeaf && <File key={selected.id} file={selected} entries={entries} lead={lead} onSelect={onSelect} onUpdate={onUpdate} />}
        {selected && !selected.isLeaf && <Folder selection={selected} lead={lead} entries={entries} onSelect={onSelect} onUpdate={onUpdate} onDrop={onDrop} library={library} uploading={uploads > 0} lastViewed={lastViewed} />}
        {asks}
      </div>
    </div>
  );
}

// the places of the page drawn from the layout (LAB step 5f B): each place's element, once
// drawn, by name; one ref callback per name, so a place is not dropped on every render;
// what the content shows now (Thumbnails, Properties: a part drawn or not)
function useLayoutHostState() {
  const [targets, setTargets] = useState({});
  const [shown, setShown] = useState({ thumbs: false, props: false });
  const refs = useRef({});
  const refFor = useCallback((name) => {
    if (!refs.current[name]) {
      refs.current[name] = (el) => setTargets((t) => (t[name] === (el || undefined) ? t : { ...t, [name]: el || undefined }));
    }
    return refs.current[name];
  }, []);
  // one host per change of places or of what is shown, not per render
  return useMemo(() => ({ targets, refFor, shown, setShown }), [targets, refFor, shown]);
}
