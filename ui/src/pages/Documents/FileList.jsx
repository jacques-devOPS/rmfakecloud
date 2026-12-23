import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
} from "@tanstack/react-table";
import FileIcon from "./FileIcon";
import moment from "moment";
import { dragItems, dragEnd, dropTarget } from "./dnd";
import { loadSort, saveSort, sortItems } from "./sort";
import RenameInput from "./Rename";
import "./FileList.scss";

// optional: load user-specific locale from config
// moment.locale(locale); // eg. 'de' or 'fr'

function formatBytes(bytes) {
  if(bytes === 0) return '0 Bytes';
  let k = 1024,
    sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'],
    i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// The name of an item: one line, cut with "…" (the full name on hover); a right-click
// renames it in place, where renaming is offered (onRename; not in the Trash).
// Touch: iOS has no long-press right-click; Rename in the action bar works everywhere.
function Name({ item, renamingId, onRename, onRenamed, className }) {
  if (item.id === renamingId) {
    return <RenameInput item={item} onDone={() => onRename(null)} onRenamed={onRenamed} />;
  }
  return (
    <div
      className={`filename ${className || ""}`}
      title={item.data.name}
      onContextMenu={onRename && ((e) => { e.preventDefault(); e.stopPropagation(); onRename(item.id); })}
    >
      {item.data.name}
    </div>
  );
}

// The folder's content as a list or a grid. `top` (the folder's top bars) comes first;
// `head` (the action bar) and the list's column headers form the head, pinned while the
// items scroll: in the wide layout only the items scroll, so `top` stays too; on a phone
// the page scrolls and `top` goes away. `foot` (the lab's action bar at the bottom or
// floating, LAB step 5d) comes after the items; `floatFoot` (floating) is the last thing
// inside the scrolling items, held at the bottom of their area (as the lab places it), so
// the last items scroll above it; `card`: the grid's card width (the lab's). Column places and widths are in FileList.scss: on
// a phone a row is the name, then size and date on a small line below.
export default function FileListViewer({ top, head, foot, floatFoot, card, listStyle, files, onSelect, selectedIds = [], onSelectItem, onDrop, renamingId, onRename, onRenamed, lastViewed }) {
  // the document just viewed: marked (accent bar), scrolled into view when the folder
  // opens and when switching list/grid, before the browser paints
  // (below the head, pinned over the top of the items)
  const lastRef = useRef(null);
  const headRef = useRef(null);
  const footRef = useRef(null);
  useLayoutEffect(() => {
    const mark = lastRef.current;
    if (!mark) return;
    mark.style.scrollMarginTop = `${headRef.current.offsetHeight}px`;
    // (and above the floating action bar, held over the bottom of the items)
    mark.style.scrollMarginBottom = footRef.current ? `${footRef.current.offsetHeight + 24}px` : "";
    mark.scrollIntoView({ block: "nearest" });
  }, [lastViewed, listStyle]);
  const lastProps = (file) =>
    file.id === lastViewed ? { ref: lastRef, "data-last-viewed": true } : {};

  const [sort, setSort] = useState(loadSort);
  const sorted = useMemo(() => sortItems(files, sort), [files, sort]);

  const onClickItem = (file) => {
    onSelect(file.id);
  }

  // Every item can be dragged (not while its name is being edited); dragging a selected
  // item takes the whole selection. Folders take drops.
  const dragProps = (file) => ({
    draggable: file.id !== renamingId,
    onDragStart: (e) => dragItems(e, selectedIds.includes(file.id) ? selectedIds : [file.id]),
    onDragEnd: dragEnd,
    ...(file.isLeaf ? {} : dropTarget(file.id, onDrop)),
  });

  // Define columns for TanStack Table
  const columns = useMemo(
    () => [
      {
        id: 'select',
        // select all is in the action bar above, for list and grid alike
        header: '',
        // selection state comes from the table's meta, so the columns never change and
        // a clicked checkbox is not re-created (it keeps the keyboard focus)
        // the whole cell toggles the checkbox, so it is easy to hit
        cell: ({ row, table }) => {
          const { selectedIds, onSelectItem } = table.options.meta;
          return (
            <div
              className="filelist-select"
              onClick={(e) => { e.stopPropagation(); onSelectItem && onSelectItem(row.original.id); }}
            >
              <input
                type="checkbox"
                aria-label={`Select ${row.original.data.name}`}
                checked={selectedIds.includes(row.original.id)}
                readOnly
                className="form-check-input filelist-checkbox"
              />
            </div>
          );
        },
        enableSorting: false,
      },
      {
        id: 'icon',
        header: '',
        cell: ({ row }) => <FileIcon file={row.original.data} />,
        enableSorting: false,
      },
      {
        id: 'name',
        accessorFn: (r) => r.data.name, // makes the column sortable; the order is sortItems'
        header: 'Name',
        cell: ({ row, table }) => (
          <Name item={row.original} {...table.options.meta.rename}
            className={row.original.isLeaf ? "" : "is-folder"} />
        ),
      },
      {
        id: 'metadata',
        accessorFn: (r) => r.data.size,
        header: 'Size',
        cell: ({ row }) => (
          <div className="filelist-metadata">
            {!row.original.isLeaf && <span>{row.original.children?.length || "empty"}</span>}
            {row.original.isLeaf && <span>{formatBytes(row.original.data.size)}</span>}
          </div>
        ),
      },
      {
        id: 'lastModified',
        accessorFn: (r) => r.data.lastModified,
        header: 'Last Modified',
        cell: ({ row }) => (
          <div className="filelist-metadata">
            {moment(row.original.data.lastModified).format('L')}{" "}
            {moment(row.original.data.lastModified).format('LT')}
          </div>
        ),
        sortDescFirst: true, // newest first on the first click
      },
    ],
    []
  );

  const rename = { renamingId, onRename, onRenamed };
  const table = useReactTable({
    data: sorted,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (r) => r.id, // a row keeps its item (and an open rename box) when the list reloads
    meta: { selectedIds, onSelectItem, rename },
    // the rows come sorted (sortItems, shared with the grid); the table only keeps
    // the headers' state
    manualSorting: true,
    enableMultiSort: false,
    enableSortingRemoval: false, // always a sort direction
    state: { sorting: [sort] },
    onSortingChange: (updater) => {
      const next = (typeof updater === "function" ? updater([sort]) : updater)[0] || sort;
      setSort(next);
      saveSort(next);
    },
  });

  // the grid in the same order as the list: folders, then documents
  const gridItem = (file) => (
    <div className={file.isLeaf ? "filegrid-file-item" : "filegrid-folder-item"} key={file.id} {...dragProps(file)} {...lastProps(file)}>
      <input
        type="checkbox"
        aria-label={`Select ${file.data.name}`}
        checked={selectedIds.includes(file.id)}
        onClick={e => e.stopPropagation()}
        onChange={() => onSelectItem && onSelectItem(file.id)}
        className="form-check-input filelist-checkbox"
      />
      <div className={`filegrid-checkbox-spacer ${file.isLeaf ? "fileicon" : ""}`} onClick={() => onClickItem(file)}>
        <FileIcon file={file.data} />
        {!file.isLeaf && <Name item={file} {...rename} />}
      </div>
      {file.isLeaf && <Name item={file} {...rename} />}
      {file.isLeaf && (
        <div className="filegrid-metadata">
          <span>{formatBytes(file.data.size)}</span>
        </div>
      )}
    </div>
  );
  const gridFolderItems = sorted.filter((f) => !f.isLeaf).map(gridItem);
  const gridFileItems = sorted.filter((f) => f.isLeaf).map(gridItem);

  // a cell's place in the row comes from its column (FileList.scss)
  const cellClass = (column) => `filelist-cell filelist-cell-${column.id}`;

  return (
    <>
      <div className="filelist-top">{top}</div>
      <div className={`filelist-scroll ${floatFoot ? "filelist-scroll-float" : ""}`} data-testid="list-scroll">
        <div className="filelist-head" ref={headRef}>
          {head}
          {files && listStyle === "list" && table.getHeaderGroups().map(headerGroup => (
            <div key={headerGroup.id} className="filelist-header">
              {headerGroup.headers.map(header => (
                <div
                  key={header.id}
                  className={`filelist-header-cell ${cellClass(header.column)} ${header.column.getCanSort() ? 'sortable' : ''}`}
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
        </div>

        {files && (listStyle === "list") && (
          <div className="filelist">
            {table.getRowModel().rows.map(row => (
              <div
                key={row.id}
                className="filelist-item"
                onClick={() => onClickItem(row.original)}
                {...dragProps(row.original)}
                {...lastProps(row.original)}
              >
                {row.getVisibleCells().map(cell => (
                  <div key={cell.id} className={cellClass(cell.column)}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}

        {files && (listStyle === "grid") && (
          <div style={card ? { "--card": `${card}px` } : undefined} className={card ? "filegrid-sized" : undefined}>
            <div className="filegrid">
              {gridFolderItems}
            </div>
            <div className="filegrid">
              {gridFileItems}
            </div>
          </div>
        )}
        {floatFoot && <div className="filelist-float" ref={footRef}>{floatFoot}</div>}
      </div>
      {foot}
    </>
  );
}
