import apiservice from "../../services/api.service";

// MIME type for items dragged inside the documents page
export const DRAG_TYPE = "application/x-rmfakecloud-ids";

// tree ids of the two top nodes, and the parent id the server uses for them
export const ROOT_ID = "root";
export const TRASH_ID = "trash";
export const toParentId = (folderId) => (folderId === ROOT_ID ? "" : folderId);

// find a raw entry (with its children) in the document tree
export function findEntry(entries, id) {
  for (const e of entries || []) {
    if (e.id === id) return e;
    const found = findEntry(e.children, id);
    if (found) return found;
  }
  return null;
}

// true when target is the item itself or inside it
export function isInside(entries, itemId, targetId) {
  if (itemId === targetId) return true;
  const item = findEntry(entries, itemId);
  return !!(item && findEntry(item.children, targetId));
}

// every folder of My files, flattened with its depth, for the move dialog
export function folderList(entries) {
  const out = [];
  const walk = (list, depth) => {
    for (const e of list || []) {
      if (!e.isFolder) continue;
      out.push({ id: e.id, name: e.name, depth });
      walk(e.children, depth + 1);
    }
  };
  const root = findEntry(entries, ROOT_ID);
  if (root) {
    out.push({ id: ROOT_ID, name: root.name || "My Files", depth: 0 });
    walk(root.children, 1);
  }
  return out;
}

// move items one by one; returns the names that failed
export async function moveItems(entries, ids, targetFolderId) {
  const failed = [];
  for (const id of ids) {
    if (isInside(entries, id, targetFolderId)) {
      failed.push(findEntry(entries, id)?.name || id);
      continue;
    }
    try {
      await apiservice.updateDocument(id, { parentId: toParentId(targetFolderId) });
    } catch (e) {
      // keep the server's reason (#86)
      const reason = e && e.message ? ` (${e.message})` : "";
      failed.push((findEntry(entries, id)?.name || id) + reason);
    }
  }
  return failed;
}

// ids carried by a drag event, or null when the drag is not ours
export function draggedIds(event) {
  if (!event.dataTransfer || !Array.from(event.dataTransfer.types || []).includes(DRAG_TYPE)) return null;
  try {
    return JSON.parse(event.dataTransfer.getData(DRAG_TYPE) || "[]");
  } catch {
    return [];
  }
}

export function isOurDrag(event) {
  return !!event.dataTransfer && Array.from(event.dataTransfer.types || []).includes(DRAG_TYPE);
}

// save a blob under a file name
export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// ---- uploads ----

const UPLOAD_TYPES = [".pdf", ".epub", ".rmdoc", ".zip"];
export const UPLOAD_ACCEPT = UPLOAD_TYPES.join(",");

// true when the drag carries files from the computer
export function hasFiles(event) {
  return !!event.dataTransfer && Array.from(event.dataTransfer.types || []).includes("Files");
}

// upload files into a folder; returns { uploaded, skipped } names
export async function uploadFiles(files, folderId) {
  const list = Array.from(files || []);
  const ok = list.filter((f) => UPLOAD_TYPES.some((ext) => f.name.toLowerCase().endsWith(ext)));
  const skipped = list.filter((f) => !ok.includes(f)).map((f) => f.name);
  const uploaded = [];
  for (const f of ok) {
    try {
      await apiservice.upload(folderId, [f]);
      uploaded.push(f.name);
    } catch (e) {
      if (e.status === 409 && e.docId && window.confirm(`${e.message}\n\nOverwrite?`)) {
        await apiservice.deleteDocument(e.docId);
        await apiservice.upload(folderId, [f]);
        uploaded.push(f.name);
      } else if (e.status !== 409) {
        skipped.push(f.name);
      }
    }
  }
  return { uploaded, skipped };
}

// ---- tree data ----

// the sidebar shows folders only
export function foldersOnly(entries) {
  return (entries || [])
    .filter((e) => e.isFolder)
    .map((e) => ({ ...e, children: foldersOnly(e.children) }));
}

// a raw entry in the shape the file list uses
export const toItem = (e) => ({ id: e.id, data: e, isLeaf: !e.isFolder, children: e.children || [] });

// ---- one drop gesture for moving and uploading ----

// true for drags a folder accepts: items of this page, or files from the computer
export const acceptsDrop = (event) => isOurDrag(event) || hasFiles(event);

// what was dropped: { files } from the computer, or { ids } of this page
export function readDrop(event) {
  const files = Array.from(event.dataTransfer?.files || []);
  if (files.length) return { files, ids: [] };
  return { files: [], ids: draggedIds(event) || [] };
}

// run a drop on a folder: upload files from the computer, or move items
export async function dropOnFolder(entries, folderId, { files, ids }, toast) {
  if (files.length) {
    if (folderId === TRASH_ID) {
      toast.error("Files cannot be uploaded to the trash");
      return;
    }
    const { uploaded, skipped } = await uploadFiles(files, folderId);
    if (uploaded.length) toast.success(`Uploaded ${uploaded.length} file${uploaded.length > 1 ? "s" : ""}`);
    if (skipped.length) toast.error(`Not uploaded (PDF, EPUB or .rmdoc only): ${skipped.join(", ")}`);
    return;
  }
  if (!ids.length) return;
  const failed = await moveItems(entries, ids, folderId);
  const moved = ids.length - failed.length;
  const where = folderId === TRASH_ID ? " to the trash" : "";
  if (moved) toast.success(`Moved ${moved} item${moved > 1 ? "s" : ""}${where}`);
  if (failed.length) toast.error(`Could not move: ${failed.join(", ")}`);
}
