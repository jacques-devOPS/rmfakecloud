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
      failed.push(findEntry(entries, id)?.name || id);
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
