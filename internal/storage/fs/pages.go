package fs

// Sync 1.5: a stored document opened as a doorway.PageSource, through which the display
// code reads it (internal/doorway).

import (
	"sync"

	"github.com/ddvk/rmfakecloud/internal/doorway"
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/storage/models"
)

// PageSource opens a document of the user's library for display; storage.ErrNotFound
// when the library has no such document.
//
// The viewer asks for several pages of one notebook at the same moment. Each request
// reads the user's library list, and the first reads after a sync also rewrite its cache
// file (GetCachedTree). So that these requests do not rewrite that file on top of each
// other, they read the list one after the other, per user. This orders the display
// requests among themselves only; it changes nothing in how a sync or any other request
// reads or writes the list.
func (fs *FileSystemStorage) PageSource(uid, docid string) (doorway.PageSource, error) {
	lock := pageSourceLock(uid)
	lock.Lock()
	tree, err := fs.GetCachedTree(uid)
	lock.Unlock()
	if err != nil {
		return nil, err
	}
	doc, err := tree.FindDoc(docid)
	if err != nil {
		return nil, storage.ErrNotFound
	}
	return models.NewPageSource(doc, fs.BlobStorage(uid)), nil
}

// one lock per user, for PageSource
var pageSourceLocks sync.Map // uid -> *sync.Mutex

func pageSourceLock(uid string) *sync.Mutex {
	lock, _ := pageSourceLocks.LoadOrStore(uid, &sync.Mutex{})
	return lock.(*sync.Mutex)
}
