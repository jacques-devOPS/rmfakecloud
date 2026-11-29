package fs

import (
	"os"
	"strings"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/config"
	"github.com/ddvk/rmfakecloud/internal/storage/models"
)

func strp(s string) *string { return &s }

func TestUpdateBlobDocument(t *testing.T) {
	uid := "test"
	dir := t.TempDir()
	if err := os.MkdirAll(dir+"/"+userDir+"/"+uid+"/sync", 0700); err != nil {
		t.Fatal(err)
	}
	fs := NewStorage(&config.Config{DataDir: dir})

	outer, err := fs.CreateBlobFolder(uid, "outer", "")
	if err != nil {
		t.Fatal(err)
	}
	inner, err := fs.CreateBlobFolder(uid, "inner", outer.ID)
	if err != nil {
		t.Fatal(err)
	}
	doc, err := fs.CreateBlobDocument(uid, "notes.pdf", inner.ID, strings.NewReader("%PDF-1.4\n%%EOF\n"))
	if err != nil {
		t.Fatal(err)
	}

	get := func(id string) (name, parent string) {
		tree, err := fs.GetCachedTree(uid)
		if err != nil {
			t.Fatal(err)
		}
		d, err := tree.FindDoc(id)
		if err != nil {
			t.Fatal(err)
		}
		return d.DocumentName, d.Parent
	}

	// rename keeps the folder
	if err := fs.UpdateBlobDocument(uid, doc.ID, strp("renamed"), nil); err != nil {
		t.Fatal(err)
	}
	if n, p := get(doc.ID); n != "renamed" || p != inner.ID {
		t.Fatalf("rename: got %q in %q", n, p)
	}

	// move keeps the name
	if err := fs.UpdateBlobDocument(uid, doc.ID, nil, strp(outer.ID)); err != nil {
		t.Fatal(err)
	}
	if n, p := get(doc.ID); n != "renamed" || p != outer.ID {
		t.Fatalf("move: got %q in %q", n, p)
	}

	// trash and restore
	if err := fs.UpdateBlobDocument(uid, doc.ID, nil, strp("trash")); err != nil {
		t.Fatal(err)
	}
	if _, p := get(doc.ID); p != "trash" {
		t.Fatalf("trash: parent %q", p)
	}
	if err := fs.UpdateBlobDocument(uid, doc.ID, nil, strp("")); err != nil {
		t.Fatal(err)
	}

	// refused moves
	if err := fs.UpdateBlobDocument(uid, outer.ID, nil, strp(inner.ID)); err == nil {
		t.Error("folder moved into its own subfolder")
	}
	if err := fs.UpdateBlobDocument(uid, outer.ID, nil, strp(outer.ID)); err == nil {
		t.Error("folder moved into itself")
	}
	if err := fs.UpdateBlobDocument(uid, inner.ID, nil, strp(doc.ID)); err == nil {
		t.Error("folder moved into a document")
	}
	if err := fs.UpdateBlobDocument(uid, doc.ID, nil, strp("no-such-folder")); err == nil {
		t.Error("moved into a missing folder")
	}
}

// #85: "root" (the web page's name for My Files) is stored as the empty parent,
// and folders stored with "root" before the fix accept moved items
func TestRootParent(t *testing.T) {
	uid := "test"
	dir := t.TempDir()
	if err := os.MkdirAll(dir+"/"+userDir+"/"+uid+"/sync", 0700); err != nil {
		t.Fatal(err)
	}
	fs := NewStorage(&config.Config{DataDir: dir})
	parentOf := func(id string) string {
		tree, err := fs.GetCachedTree(uid)
		if err != nil {
			t.Fatal(err)
		}
		d, err := tree.FindDoc(id)
		if err != nil {
			t.Fatal(err)
		}
		return d.Parent
	}

	folder, err := fs.CreateBlobFolder(uid, "made from the web", "root")
	if err != nil {
		t.Fatal(err)
	}
	if p := parentOf(folder.ID); p != "" {
		t.Fatalf("new folder parent %q, want empty", p)
	}

	// a folder stored the old way: parent "root"
	old, err := fs.CreateBlobFolder(uid, "old", "")
	if err != nil {
		t.Fatal(err)
	}
	tree, _ := fs.GetCachedTree(uid)
	if err := UpdateTree(tree, fs.BlobStorage(uid), func(t2 *models.HashTree) error {
		d, _ := t2.FindDoc(old.ID)
		d.Parent = "root"
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	doc, err := fs.CreateBlobDocument(uid, "a.pdf", "root", strings.NewReader("%PDF-1.4\n%%EOF\n"))
	if err != nil {
		t.Fatal(err)
	}
	if err := fs.UpdateBlobDocument(uid, doc.ID, nil, strp(old.ID)); err != nil {
		t.Fatalf("move into a folder stored with parent root: %v", err)
	}
	// moving it back to My Files with "root" stores the empty parent
	if err := fs.UpdateBlobDocument(uid, doc.ID, nil, strp("root")); err != nil {
		t.Fatal(err)
	}
	if p := parentOf(doc.ID); p != "" {
		t.Fatalf("moved to My Files: parent %q, want empty", p)
	}
}
