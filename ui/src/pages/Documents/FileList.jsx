import { useEffect, useMemo, useRef, useState } from "react";
import { Stack } from "react-bootstrap";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  flexRender,
} from "@tanstack/react-table";
import FileIcon from "./FileIcon";
import Thumbnail from "./Thumbnail";
import { DRAG_TYPE, acceptsDrop, readDrop } from "./documentActions";
import moment from "moment";
import InlineName from "./InlineName";

// optional: load user-specific locale from config
// moment.locale(locale); // eg. 'de' or 'fr'

// default order: by name, A to Z; the last order chosen is remembered in this browser
const SORT_KEY = "rmfc.files.sort";
const DEFAULT_SORT = [{ id: "name", desc: false }];
function readSorting() {
  try {
    const s = JSON.parse(localStorage.getItem(SORT_KEY));
    if (Array.isArray(s) && s.length === 1 && ["name", "metadata", "lastModified"].includes(s[0].id)) return s;
  } catch {
    // ignore: default order
  }
  return DEFAULT_SORT;
}

export function formatBytes(bytes) {
  if(bytes === 0) return '0 Bytes';
  let k = 1024,
    sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'],
    i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// SelectBox is a checkbox with a large click area; clicks on it never open the item
function SelectBox({ checked, indeterminate = false, onToggle, className = "" }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <label className={`select-box ${className}`} onClick={(e) => e.stopPropagation()}>
      <input ref={ref} type="checkbox" checked={checked} onChange={onToggle} />
    </label>
  );
}

export default function FileListViewer({ listStyle, files, onSelect, counter, selectedIds = [], onSelectItem, onSelectAll, onDropTo, onRename, focusId }) {
  const [dropTarget, setDropTarget] = useState(null);
  // right-click on a name turns it into a text field (no menu)
  const [editingId, setEditingId] = useState(null);
  const startRename = (e, item) => {
    if (!onRename) return;
    e.preventDefault();
    e.stopPropagation();
    setEditingId(item.id);
  };

  // drag: the whole selection when the dragged item is selected, else that item
  const dragProps = (item) => (onDropTo && editingId !== item.id) ? {
    draggable: true,
    onDragStart: (e) => {
      e.stopPropagation(); // keep react-arborist's window listener from cancelling it
      const ids = selectedIds.includes(item.id) ? selectedIds : [item.id];
      e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(ids));
      e.dataTransfer.effectAllowed = "move";
    },
  } : {};

  // drop: folders accept items dragged from this list
  const dropProps = (item) => (onDropTo && !item.isLeaf) ? {
    // our drags stop here: react-arborist's drag backend, listening on the
    // window, would otherwise cancel drags it does not know
    onDragEnter: (e) => {
      if (!acceptsDrop(e)) return;
      e.preventDefault();
      e.stopPropagation();
    },
    onDragOver: (e) => {
      if (!acceptsDrop(e)) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = "move";
      if (dropTarget !== item.id) setDropTarget(item.id);
    },
    onDragLeave: () => setDropTarget((t) => (t === item.id ? null : t)),
    onDrop: (e) => {
      setDropTarget(null);
      if (!acceptsDrop(e)) return;
      e.preventDefault();
      e.stopPropagation();
      const { files, ids } = readDrop(e);
      onDropTo(item.id, { files, ids: ids.filter((id) => id !== item.id) });
    },
  } : {};
  const dropClass = (item) => (dropTarget === item.id ? " drop-target" : "");

  const allSelected = files.length > 0 && files.every((f) => selectedIds.includes(f.id));
  const someSelected = !allSelected && files.some((f) => selectedIds.includes(f.id));
  const toggleAll = () => onSelectAll && onSelectAll(allSelected ? [] : files.map((f) => f.id));

  const onClickItem = (file) => {
    onSelect(file);
  }

  const isFolderClassName = (item) => {
    if (item.isFolder) return "is-folder";
    return "";
  }

  // Define columns for TanStack Table
  const columns = useMemo(
    () => [
      {
        id: 'select',
        header: () => (
          <SelectBox checked={allSelected} indeterminate={someSelected} onToggle={toggleAll} />
        ),
        cell: ({ row }) => (
          <SelectBox
            checked={selectedIds.includes(row.original.id)}
            onToggle={() => onSelectItem && onSelectItem(row.original.id)}
          />
        ),
        enableSorting: false,
        size: 40,
      },
      {
        id: 'icon',
        header: '',
        cell: ({ row }) => <Thumbnail file={row.original.data} className="thumb-list" />,
        enableSorting: false,
        size: 40,
      },
      {
        accessorKey: 'data.name',
        id: 'name',
        header: 'Name',
        cell: ({ row }) =>
          editingId === row.original.id ? (
            <InlineName
              name={row.original.data.name}
              onSave={(name) => onRename(row.original.id, name)}
              onDone={() => setEditingId(null)}
            />
          ) : (
            <div
              className={"filelist-name " + isFolderClassName(row.original)}
              onContextMenu={(e) => startRename(e, row.original)}
              title={row.original.data.name + (onRename ? " (right-click to rename)" : "")}
            >
              {row.original.data.name}
            </div>
          ),
        sortingFn: (rowA, rowB) => {
          // natural order: "Page 2" before "Page 10", case ignored
          return rowA.original.data.name.localeCompare(rowB.original.data.name, undefined, { numeric: true, sensitivity: "base" });
        },
      },
      {
        id: 'metadata',
        header: 'Size',
        size: 110,
        accessorFn: (row) => row.isLeaf ? row.data.size : row.children?.length || 0,
        cell: ({ row }) => (
          <div className="filelist-metadata">
            {!row.original.isLeaf && <span>{row.original.children?.length || "empty"}</span>}
            {row.original.isLeaf && <span>{formatBytes(row.original.data.size)}</span>}
          </div>
        ),
        sortingFn: (rowA, rowB) => {
          const valA = rowA.original.isLeaf ? rowA.original.data.size : rowA.original.children?.length || 0;
          const valB = rowB.original.isLeaf ? rowB.original.data.size : rowB.original.children?.length || 0;
          return valA - valB;
        },
      },
      {
        accessorKey: 'data.lastModified',
        id: 'lastModified',
        header: 'Last Modified',
        size: 180,
        cell: ({ row }) => (
          <div className="filelist-metadata">
            {moment(row.original.data.lastModified).format('L')}{" "}
            {moment(row.original.data.lastModified).format('LT')}
          </div>
        ),
        sortingFn: (rowA, rowB) => {
          const dateA = new Date(rowA.original.data.lastModified);
          const dateB = new Date(rowB.original.data.lastModified);
          return dateA.getTime() - dateB.getTime();
        },
        sortDescFirst: true, // Default to newest first for this column
      },
    ],
    [selectedIds, onSelectItem, allSelected, someSelected, files, onSelectAll, editingId, onRename]
  );

  const [sorting, setSorting] = useState(readSorting);
  const table = useReactTable({
    data: files,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    enableSortingRemoval: false, // Always have a sort direction
    state: { sorting },
    onSortingChange: (updater) => {
      setSorting((old) => {
        const next = typeof updater === "function" ? updater(old) : updater;
        try {
          localStorage.setItem(SORT_KEY, JSON.stringify(next));
        } catch {
          // not saved: name order on the next visit
        }
        return next;
      });
    },
  });

  // Folders first, then documents; the chosen sort applies inside each group (list and grid).
  // the document just closed in the viewer: scroll it into view and highlight it.
  // The scroll is set on the list's scrolling container directly (scrollIntoView
  // would also scroll the page layout sideways).
  const listRef = useRef(null);
  useEffect(() => {
    if (!focusId || !listRef.current) return;
    const row = listRef.current.querySelector(`[data-id="${CSS.escape(focusId)}"]`);
    const scroller = row?.closest(".docs-main");
    if (!row || !scroller) return;
    const r = row.getBoundingClientRect();
    const sr = scroller.getBoundingClientRect();
    scroller.scrollTop += r.top - sr.top - scroller.clientHeight / 2 + r.height / 2;
  }, [focusId, files.length, listStyle]);

  const sortedRows = table.getRowModel().rows;
  const orderedRows = [
    ...sortedRows.filter(row => !row.original.isLeaf),
    ...sortedRows.filter(row => row.original.isLeaf),
  ];
  const orderedItems = orderedRows.map(row => row.original);

  const gridFolderItems = orderedItems.filter(file => !file.isLeaf).map(file =>
    <div className={"filegrid-folder-item" + dropClass(file)} key={file.id} {...dragProps(file)} {...dropProps(file)}>
      <SelectBox
        className="filegrid-select"
        checked={selectedIds.includes(file.id)}
        onToggle={() => onSelectItem && onSelectItem(file.id)}
      />
      <div className="filegrid-checkbox-spacer" onClick={() => onClickItem(file)}>
        <FileIcon file={file.data} />
        {editingId === file.id ? (
          <InlineName name={file.data.name} onSave={(name) => onRename(file.id, name)} onDone={() => setEditingId(null)} />
        ) : (
          <span onContextMenu={(e) => startRename(e, file)}>{file.data.name}</span>
        )}
      </div>
    </div>
  );

  const gridFileItems = orderedItems.filter(file => file.isLeaf).map(file =>
    <div className={"filegrid-file-item" + (file.id === focusId ? " just-closed" : "")} key={file.id} data-id={file.id} {...dragProps(file)}>
      <SelectBox
        className="filegrid-select"
        checked={selectedIds.includes(file.id)}
        onToggle={() => onSelectItem && onSelectItem(file.id)}
      />
      <div className="filegrid-checkbox-spacer fileicon" onClick={() => onClickItem(file)}>
        <Thumbnail file={file.data} className="thumb-grid" />
      </div>
      <div className="filename" onContextMenu={(e) => startRename(e, file)}>
        {editingId === file.id ? (
          <InlineName name={file.data.name} onSave={(name) => onRename(file.id, name)} onDone={() => setEditingId(null)} />
        ) : (
          file.data.name
        )}
      </div>
      <div className="filegrid-metadata">
        <span>{formatBytes(file.data.size)}</span>
      </div>
    </div>
  );

  return (
    <>
      {files && (listStyle === "list") && (
        <div ref={listRef}>
          <div style={{ height: '1em', width: '100%' }}></div>
          <div className="filelist">
            {/* Table header */}
            {table.getHeaderGroups().map(headerGroup => (
              <div key={headerGroup.id} className="filelist-header">
                {headerGroup.headers.map(header => (
                  <div
                    key={header.id}
                    className={`filelist-header-cell col-${header.column.id} ${header.column.getCanSort() ? 'sortable' : ''}`}
                    style={{
                      width: header.getSize() !== 150 ? `${header.getSize()}px` : 'auto',
                      flex: header.getSize() === 150 ? 1 : undefined,
                      cursor: header.column.getCanSort() ? 'pointer' : 'default',
                    }}
                    onClick={header.column.getToggleSortingHandler()}
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext()
                        )}
                    {header.column.getCanSort() && (
                      <span className="sort-indicator">
                        {header.column.getIsSorted() === 'asc' ? ' ↑' : header.column.getIsSorted() === 'desc' ? ' ↓' : ' ⇅'}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            ))}

            {/* Table body */}
            <Stack gap={1}>
              {orderedRows.map(row => (
                <div
                  key={row.id}
                  data-id={row.original.id}
                  className={"filelist-item p-2" + dropClass(row.original) + (row.original.id === focusId ? " just-closed" : "")}
                  onClick={() => onClickItem(row.original)}
                  {...dragProps(row.original)}
                  {...dropProps(row.original)}
                >
                  <Stack direction="horizontal">
                    {row.getVisibleCells().map(cell => (
                      <div
                        key={cell.id}
                        className={`filelist-cell col-${cell.column.id}`}
                        style={{
                          width: cell.column.getSize() !== 150 ? `${cell.column.getSize()}px` : 'auto',
                          flex: cell.column.getSize() === 150 ? 1 : undefined,
                        }}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </div>
                    ))}
                  </Stack>
                </div>
              ))}
            </Stack>
          </div>
        </div>
      )}

      {files && (listStyle === "grid") && (
        <div ref={listRef}>
          {/* the grid has no column header: select all lives in this bar, pinned like the list header */}
          <div className="filegrid-head">
            <SelectBox checked={allSelected} indeterminate={someSelected} onToggle={toggleAll} />
            <span>Select all</span>
          </div>
          <div className="filegrid">
            {gridFolderItems}
          </div>
          <div style={{ height: '1em', width: '100%' }}></div>
          <div className="filegrid">
            {gridFileItems}
          </div>
        </div>
      )}
    </>
  );
}
