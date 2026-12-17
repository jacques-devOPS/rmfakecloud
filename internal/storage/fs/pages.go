package fs

// The page list of a notebook and the display copy of one page (design DC, step DC1).
// Sync 1.5 only: only there is each page stored on its own.

import (
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/storage/models"
)

// PageList gives the page list of a document; models.ErrNotByPage for a document that
// has a document file.
func (fs *FileSystemStorage) PageList(uid, docid string) ([]models.PageEntry, error) {
	doc, err := fs.findDoc(uid, docid)
	if err != nil {
		return nil, err
	}
	return models.DocPageList(doc, fs.BlobStorage(uid))
}

// PageCopy gives the display copy of one page, built now.
func (fs *FileSystemStorage) PageCopy(uid, docid, pageID, version string) ([]byte, error) {
	doc, err := fs.findDoc(uid, docid)
	if err != nil {
		return nil, err
	}
	return models.DocPageCopy(doc, fs.BlobStorage(uid), pageID, version)
}

func (fs *FileSystemStorage) findDoc(uid, docid string) (*models.HashDoc, error) {
	tree, err := fs.GetCachedTree(uid)
	if err != nil {
		return nil, err
	}
	doc, err := tree.FindDoc(docid)
	if err != nil {
		return nil, storage.ErrNotFound
	}
	return doc, nil
}
