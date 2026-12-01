package fs

// Library changes made from the web interface: rename, move, trash, restore and
// permanent delete. Each call changes any number of documents in one root update,
// so the tablet syncs once per action, not once per item.

import (
	"errors"
	"fmt"
	"time"

	"github.com/ddvk/rmfakecloud/internal/common"
	"github.com/ddvk/rmfakecloud/internal/storage/models"
)

// WebRootID is the web interface's id for My Files. In the sync data My Files is
// the empty parent. Folders created from the web before this was handled were
// stored with "root" as parent; they are treated as top-level folders.
const WebRootID = "root"

// TrashID is the parent of documents in the trash, on the tablet and in the sync data.
const TrashID = "trash"

// ErrInvalidMove is returned when a destination is refused. The message says why.
var ErrInvalidMove = errors.New("invalid move")

// NormalizeParent maps the web interface's id for My Files to the empty parent.
func NormalizeParent(parent string) string {
	if parent == WebRootID {
		return ""
	}
	return parent
}

// UpdateBlobDocuments renames and/or moves documents. A nil name or parent is left
// unchanged; a name can only be given for a single document.
func (fs *FileSystemStorage) UpdateBlobDocuments(uid string, ids []string, name, parent *string) error {
	if len(ids) == 0 {
		return nil
	}
	if name != nil && len(ids) != 1 {
		return fmt.Errorf("%w: a name can only be set on one item", ErrInvalidMove)
	}
	tree, err := fs.GetCachedTree(uid)
	if err != nil {
		return err
	}
	if parent != nil {
		p := NormalizeParent(*parent)
		parent = &p
	}
	blobStorage := fs.BlobStorage(uid)
	now := models.FromTime(time.Now())

	return updateTree(tree, blobStorage, func(t *models.HashTree) error {
		for _, id := range ids {
			doc, err := t.FindDoc(id)
			if err != nil {
				return err
			}
			if parent != nil {
				if err := checkDestination(t, id, *parent); err != nil {
					return err
				}
				doc.Parent = *parent
			}
			if name != nil {
				doc.DocumentName = *name
			}
			doc.LastModified = now
			doc.Version++
			if err := writeDocMetadata(doc, blobStorage); err != nil {
				return err
			}
		}
		t.Rehash()
		return nil
	})
}

// DeleteBlobDocuments removes documents for good, with everything inside the folders
// among them.
func (fs *FileSystemStorage) DeleteBlobDocuments(uid string, ids []string) error {
	if len(ids) == 0 {
		return nil
	}
	tree, err := fs.GetCachedTree(uid)
	if err != nil {
		return err
	}
	return updateTree(tree, fs.BlobStorage(uid), func(t *models.HashTree) error {
		for _, id := range withDescendants(t, ids) {
			if err := t.Remove(id); err != nil {
				return err
			}
		}
		return nil
	})
}

// TrashIDs returns the documents directly in the trash.
func (fs *FileSystemStorage) TrashIDs(uid string) ([]string, error) {
	tree, err := fs.GetCachedTree(uid)
	if err != nil {
		return nil, err
	}
	var ids []string
	for _, d := range tree.Docs {
		if d.Parent == TrashID && !d.Deleted {
			ids = append(ids, d.EntryName)
		}
	}
	return ids, nil
}

// checkDestination refuses a parent that is missing or not a folder, and moving a
// folder into itself or one of its own subfolders.
func checkDestination(t *models.HashTree, id, parent string) error {
	if parent == "" || parent == TrashID {
		return nil
	}
	for p, hops := parent, 0; p != "" && p != TrashID && p != WebRootID; hops++ {
		if p == id {
			return fmt.Errorf("%w: a folder cannot go inside itself", ErrInvalidMove)
		}
		if hops > len(t.Docs) {
			return fmt.Errorf("%w: folder loop", ErrInvalidMove)
		}
		d, err := t.FindDoc(p)
		if err != nil {
			return fmt.Errorf("%w: destination not found", ErrInvalidMove)
		}
		if hops == 0 && d.CollectionType != common.CollectionType {
			return fmt.Errorf("%w: destination is not a folder", ErrInvalidMove)
		}
		p = d.Parent
	}
	return nil
}

// withDescendants returns ids followed by every document inside them, each once.
func withDescendants(t *models.HashTree, ids []string) []string {
	children := map[string][]string{}
	for _, d := range t.Docs {
		children[d.Parent] = append(children[d.Parent], d.EntryName)
	}
	seen := map[string]bool{}
	var out []string
	var walk func(id string)
	walk = func(id string) {
		if seen[id] {
			return
		}
		seen[id] = true
		out = append(out, id)
		for _, c := range children[id] {
			walk(c)
		}
	}
	for _, id := range ids {
		walk(id)
	}
	return out
}

// writeDocMetadata stores a document's changed metadata and its new index.
func writeDocMetadata(doc *models.HashDoc, blobStorage *LocalBlobStorage) error {
	metadataHash, metadataReader, err := doc.MetadataReader()
	if err != nil {
		return err
	}
	if err := blobStorage.Write(metadataHash, metadataReader); err != nil {
		return err
	}
	for _, f := range doc.Files {
		if f.IsMetadata() {
			f.Hash = metadataHash
			break
		}
	}
	doc.Rehash()
	indexReader, err := doc.IndexReader()
	if err != nil {
		return err
	}
	return blobStorage.Write(doc.Hash, indexReader)
}
