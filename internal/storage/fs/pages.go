package fs

// Sync 1.5: a stored document opened as a storage.PageSource, the doorway through which
// the display code reads it (internal/storage/pagesource.go).

import (
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/storage/models"
)

// PageSource opens a document of the user's library for display; storage.ErrNotFound
// when the library has no such document.
func (fs *FileSystemStorage) PageSource(uid, docid string) (storage.PageSource, error) {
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
