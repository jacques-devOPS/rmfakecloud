package fs

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/config"
)

func TestThumbnails(t *testing.T) {
	uid := "test"
	dir := t.TempDir()
	if err := os.MkdirAll(dir+"/"+userDir+"/"+uid+"/sync", 0700); err != nil {
		t.Fatal(err)
	}
	fs := NewStorage(&config.Config{DataDir: dir})
	doc, err := fs.CreateBlobDocument(uid, "a.pdf", "", strings.NewReader("%PDF-1.4\n%%EOF\n"))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := fs.GetThumbnail(uid, doc.ID); !errors.Is(err, ErrNoThumbnail) {
		t.Fatalf("before upload: %v", err)
	}
	jpeg := append([]byte{0xFF, 0xD8, 0xFF, 0xE0}, []byte("data")...)
	if err := fs.PutThumbnail(uid, doc.ID, jpeg); err != nil {
		t.Fatal(err)
	}
	got, err := fs.GetThumbnail(uid, doc.ID)
	if err != nil || !bytes.Equal(got, jpeg) {
		t.Fatalf("after upload: %v", err)
	}
	if err := fs.PutThumbnail(uid, doc.ID, []byte("<svg/>")); err == nil {
		t.Error("non-JPEG accepted")
	}
	if err := fs.PutThumbnail(uid, "../x", jpeg); err == nil {
		t.Error("path in id accepted")
	}
	// renaming does not change the pages: the thumbnail still applies
	if err := fs.UpdateBlobDocument(uid, doc.ID, strp("renamed"), nil); err != nil {
		t.Fatal(err)
	}
	if _, err := fs.GetThumbnail(uid, doc.ID); err != nil {
		t.Fatalf("after rename: %v", err)
	}
	// the pages change: another key
	tree, _ := fs.GetCachedTree(uid)
	d, _ := tree.FindDoc(doc.ID)
	before := pagesKey(d)
	for _, f := range d.Files {
		if strings.HasSuffix(f.EntryName, ".pdf") {
			f.Hash = "changed"
		}
	}
	if pagesKey(d) == before {
		t.Fatal("page change kept the same key")
	}

	// in the trash: the thumbnail stays (the document can be restored)
	if err := fs.PutThumbnail(uid, doc.ID, jpeg); err != nil {
		t.Fatal(err)
	}
	if err := fs.UpdateBlobDocument(uid, doc.ID, nil, strp("trash")); err != nil {
		t.Fatal(err)
	}
	if _, err := fs.GetThumbnail(uid, doc.ID); err != nil {
		t.Fatalf("in the trash: %v", err)
	}
	// deleted for good: the file is removed
	if err := fs.DeleteBlobDocument(uid, doc.ID); err != nil {
		t.Fatal(err)
	}
	if left, _ := filepath.Glob(filepath.Join(fs.thumbnailDir(uid), doc.ID+".*")); len(left) != 0 {
		t.Fatalf("thumbnail left after delete: %v", left)
	}
}
