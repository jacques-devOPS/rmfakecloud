package fs

import (
	"errors"
	"os"
	"strings"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/config"
)

func newLibrary(t *testing.T) (*FileSystemStorage, string) {
	t.Helper()
	fs := NewStorage(&config.Config{DataDir: t.TempDir()})
	uid := "user"
	if err := os.MkdirAll(fs.getUserBlobPath(uid), 0700); err != nil {
		t.Fatal(err)
	}
	return fs, uid
}

func mustFolder(t *testing.T, fs *FileSystemStorage, uid, name, parent string) string {
	t.Helper()
	d, err := fs.CreateBlobFolder(uid, name, parent)
	if err != nil {
		t.Fatal(err)
	}
	return d.ID
}

func mustDoc(t *testing.T, fs *FileSystemStorage, uid, name, parent string) string {
	t.Helper()
	d, err := fs.CreateBlobDocument(uid, name+".pdf", parent, strings.NewReader("%PDF-1.4\n%%EOF\n"))
	if err != nil {
		t.Fatal(err)
	}
	return d.ID
}

func parentOf(t *testing.T, fs *FileSystemStorage, uid, id string) string {
	t.Helper()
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

func ptr(s string) *string { return &s }

func TestMoveRenameAndRefusals(t *testing.T) {
	fs, uid := newLibrary(t)
	a := mustFolder(t, fs, uid, "A", "")
	b := mustFolder(t, fs, uid, "B", a)
	d1 := mustDoc(t, fs, uid, "one", "")
	d2 := mustDoc(t, fs, uid, "two", "")

	// two documents moved in one call
	if err := fs.UpdateBlobDocuments(uid, []string{d1, d2}, nil, ptr(b)); err != nil {
		t.Fatal(err)
	}
	if parentOf(t, fs, uid, d1) != b || parentOf(t, fs, uid, d2) != b {
		t.Fatal("documents not moved into B")
	}

	if err := fs.UpdateBlobDocuments(uid, []string{d1}, ptr("renamed"), nil); err != nil {
		t.Fatal(err)
	}
	tree, _ := fs.GetCachedTree(uid)
	if doc, _ := tree.FindDoc(d1); doc.DocumentName != "renamed" || doc.Parent != b {
		t.Fatalf("rename changed the wrong fields: %q in %q", doc.DocumentName, doc.Parent)
	}

	refused := []struct {
		name   string
		ids    []string
		parent string
	}{
		{"folder into itself", []string{a}, a},
		{"folder into its subfolder", []string{a}, b},
		{"into a document", []string{d2}, d1},
		{"into a missing folder", []string{d2}, "missing"},
	}
	for _, r := range refused {
		err := fs.UpdateBlobDocuments(uid, r.ids, nil, ptr(r.parent))
		if !errors.Is(err, ErrInvalidMove) {
			t.Errorf("%s: want ErrInvalidMove, got %v", r.name, err)
		}
	}
	if err := fs.UpdateBlobDocuments(uid, []string{d1, d2}, ptr("x"), nil); !errors.Is(err, ErrInvalidMove) {
		t.Errorf("name on two items: want ErrInvalidMove, got %v", err)
	}
}

// #85: the web interface calls My Files "root"; the sync data uses the empty parent
func TestRootIsMyFiles(t *testing.T) {
	fs, uid := newLibrary(t)
	d := mustDoc(t, fs, uid, "doc", "")
	old := mustFolder(t, fs, uid, "made before the fix", WebRootID)

	// a folder stored with parent "root" still accepts moved items
	if err := fs.UpdateBlobDocuments(uid, []string{d}, nil, ptr(old)); err != nil {
		t.Fatalf("move into a folder whose parent is \"root\": %v", err)
	}
	// moving to "root" stores the empty parent, which also repairs old folders
	if err := fs.UpdateBlobDocuments(uid, []string{d, old}, nil, ptr(WebRootID)); err != nil {
		t.Fatal(err)
	}
	if p := parentOf(t, fs, uid, d); p != "" {
		t.Errorf("document parent: want \"\", got %q", p)
	}
	if p := parentOf(t, fs, uid, old); p != "" {
		t.Errorf("repaired folder parent: want \"\", got %q", p)
	}
}

func TestTrashRestoreAndDelete(t *testing.T) {
	fs, uid := newLibrary(t)
	a := mustFolder(t, fs, uid, "A", "")
	b := mustFolder(t, fs, uid, "B", a)
	inside := mustDoc(t, fs, uid, "inside", b)
	keep := mustDoc(t, fs, uid, "keep", "")

	if err := fs.UpdateBlobDocuments(uid, []string{a, keep}, nil, ptr(TrashID)); err != nil {
		t.Fatal(err)
	}
	ids, err := fs.TrashIDs(uid)
	if err != nil || len(ids) != 2 {
		t.Fatalf("trash: want 2 items, got %v (%v)", ids, err)
	}
	if parentOf(t, fs, uid, inside) != b {
		t.Fatal("the contents of a trashed folder must stay inside it")
	}

	// restore
	if err := fs.UpdateBlobDocuments(uid, []string{keep}, nil, ptr("")); err != nil {
		t.Fatal(err)
	}
	if parentOf(t, fs, uid, keep) != "" {
		t.Fatal("restore to My Files failed")
	}

	// delete for good: the folder and everything inside it
	if err := fs.DeleteBlobDocuments(uid, []string{a}); err != nil {
		t.Fatal(err)
	}
	tree, _ := fs.GetCachedTree(uid)
	for _, id := range []string{a, b, inside} {
		if _, err := tree.FindDoc(id); err == nil {
			t.Errorf("%s should be gone", id)
		}
	}
	if _, err := tree.FindDoc(keep); err != nil {
		t.Error("unrelated document was removed")
	}
	if ids, _ := fs.TrashIDs(uid); len(ids) != 0 {
		t.Errorf("trash should be empty, has %v", ids)
	}
}
