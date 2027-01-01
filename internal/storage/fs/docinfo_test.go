package fs

import (
	"errors"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/storage"
)

// properties read from the files on disk, as the server does; an unknown id is not found
func TestDocumentInfo(t *testing.T) {
	fs, uid := newLibrary(t)
	id := mustDoc(t, fs, uid, "a", "")
	info, err := fs.DocumentInfo(uid, id)
	if err != nil || info.FileType != "pdf" || info.Size == 0 || info.PDF == nil {
		t.Fatalf("%+v %v", info, err)
	}
	if _, err := fs.DocumentInfo(uid, "missing"); !errors.Is(err, storage.ErrNotFound) {
		t.Errorf("unknown id: %v", err)
	}
}
