package fs

// Sync 1.5: a stored document opened as a doorway.PageSource, through which the display
// code reads it (internal/doorway).

import (
	"github.com/ddvk/rmfakecloud/internal/doorway"
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/storage/models"
)

// PageSource opens a document of the user's library for display; storage.ErrNotFound
// when the library has no such document.
// Several at the same moment are safe: the root is read under lockRoot, and the library
// list cache is written in one step (#202).
func (fs *FileSystemStorage) PageSource(uid, docid string) (doorway.PageSource, error) {
	tree, err := fs.GetCachedTree(uid)
	if err != nil {
		return nil, err
	}
	doc, err := tree.FindDoc(docid)
	if err != nil {
		return nil, storage.ErrNotFound
	}
	return models.NewPageSource(doc, fs.BlobStorage(uid)), nil
}

// PageSources opens every document of the user's library, from one reading of it.
func (fs *FileSystemStorage) PageSources(uid string) ([]doorway.PageSource, error) {
	tree, err := fs.GetCachedTree(uid)
	if err != nil {
		return nil, err
	}
	rs := fs.BlobStorage(uid)
	out := make([]doorway.PageSource, 0, len(tree.Docs))
	for _, doc := range tree.Docs {
		out = append(out, models.NewPageSource(doc, rs))
	}
	return out, nil
}
