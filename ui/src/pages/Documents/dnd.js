// Drag and drop in the library: items dragged from the list or grid, files dragged in
// from the computer. Every drop target (a folder row, a grid folder, a sidebar folder,
// the open folder's page) uses dropTarget() and hands the drop to the same handler.

// the ids of the dragged items travel under this type
const ITEMS = "application/x-rmfakecloud-items";
const OVER = "drop-over";

// call from onDragStart of a list row or grid item
export function dragItems(e, ids) {
  e.stopPropagation();
  e.dataTransfer.setData(ITEMS, JSON.stringify(ids));
  e.dataTransfer.effectAllowed = "move";
}

// what is being dropped: { ids } for items, { files } for files, null otherwise
export function dropped(dataTransfer) {
  if (dataTransfer.types.includes(ITEMS)) {
    return { ids: JSON.parse(dataTransfer.getData(ITEMS) || "[]") };
  }
  if (dataTransfer.files && dataTransfer.files.length > 0) {
    return { files: Array.from(dataTransfer.files) };
  }
  return null;
}

const accepts = (dataTransfer) =>
  dataTransfer.types.includes(ITEMS) || dataTransfer.types.includes("Files");

const clearHighlight = () =>
  document.querySelectorAll(`.${OVER}`).forEach((el) => el.classList.remove(OVER));

// The highlight is a class set on the element itself, not React state: no re-render of
// the list on every dragover. A re-render during a drag may drop it; the next dragover
// (several per second) puts it back.

// Props for an element that accepts drops into the folder folderId. The innermost
// target takes the drop, so a folder row inside the folder page gets it, not the page.
export function dropTarget(folderId, onDrop) {
  return {
    onDragOver: (e) => {
      if (!accepts(e.dataTransfer)) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = e.dataTransfer.types.includes(ITEMS) ? "move" : "copy";
      if (!e.currentTarget.classList.contains(OVER)) {
        clearHighlight();
        e.currentTarget.classList.add(OVER);
      }
    },
    onDragLeave: (e) => {
      if (e.currentTarget.contains(e.relatedTarget)) return;
      e.currentTarget.classList.remove(OVER);
    },
    onDrop: (e) => {
      if (!accepts(e.dataTransfer)) return;
      e.preventDefault();
      e.stopPropagation();
      clearHighlight();
      const what = dropped(e.dataTransfer);
      if (what) onDrop(folderId, what);
    },
  };
}

// the drag ended without a drop on a target (e.g. Esc): no highlight left behind
export const dragEnd = clearHighlight;
