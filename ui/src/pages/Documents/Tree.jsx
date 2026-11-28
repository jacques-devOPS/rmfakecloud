import { Tree } from 'react-arborist';
import FileIcon from './FileIcon';
import { ROOT_ID, TRASH_ID, acceptsDrop, readDrop } from './documentActions';

import styles from "./Documents.module.scss"

const DocumentTree = ({ selection, onSelect, treeRef, term, entries, height = 700, onDropTo }) => {

  const onTreeSelect = (sel) => {
    if (sel.length > 0) {
      const node = sel[0];
      onSelect(node);
    }
  }

  // every folder (My Files and Trash too) takes items from the list and files from the computer
  const dropProps = (node) => (onDropTo && node.data.isFolder) ? {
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
      // highlight without re-rendering: a re-render remounts the rows mid-drag
      e.currentTarget.classList.add("drop-target");
    },
    onDragLeave: (e) => e.currentTarget.classList.remove("drop-target"),
    onDrop: (e) => {
      e.currentTarget.classList.remove("drop-target");
      if (!acceptsDrop(e)) return;
      e.preventDefault();
      e.stopPropagation();
      const { files, ids } = readDrop(e);
      onDropTo(node.id, { files, ids: ids.filter((id) => id !== node.id) });
    },
  } : {};

  function Node({ node, style, dragHandle }) {
    const classes = [node.isSelected ? styles.selected : "", node.willReceiveDrop ? "drop-target" : ""].join(" ");
    return (
      <div
        style={style}
        ref={dragHandle}
        className={classes}
        {...dropProps(node)}
      >
        <div className={itemClassName(node.data)}>
          <FileIcon file={node.data} />
          {node.data.name}
        </div>
      </div>
    );
  }

  function Cursor({ top, left }) {
    return <div style={{ top, left }}></div>;
  }

  const itemClassName = (item) => {
    if (item.isFolder) return "treeitem-nodename is-folder";
    return "treeitem-nodename";
  }

  if (entries && !entries.length) {
    return <div>No documents</div>;
  }
  return (
    <div>
      <Tree
        ref={(arg) => {
          if (treeRef.current == null) {
            if (arg) treeRef.current = arg
          }

          return treeRef.current
        }}
        data={entries}
        selection={selection?.id}
        rowHeight={36}
        indent={36}
        width="100%"
        height={height}
        renderCursor={Cursor}
        searchTerm={term}
        onSelect={onTreeSelect}
        className="documents-tree"
        disableEdit={true}
        disableDrag={(d) => !onDropTo || d.id === ROOT_ID || d.id === TRASH_ID}
        disableDrop={({ parentNode }) => !onDropTo || !parentNode || parentNode.isRoot || !parentNode.data.isFolder}
        onMove={({ dragIds, parentId }) => { if (parentId) onDropTo(parentId, { files: [], ids: dragIds }); }}
        openByDefault={false}
      >
        {Node}
      </Tree>
    </div>
  )
}
export default DocumentTree;
