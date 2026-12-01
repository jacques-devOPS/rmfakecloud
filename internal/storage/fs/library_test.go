package fs

import (
	"errors"
	"io"
	"os"
	"path"
	"strings"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/config"
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/storage/models"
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

// synced reads the library the way the tablet does: from the stored blobs, not from
// the server's cache
func synced(t *testing.T, fs *FileSystemStorage, uid string) *models.HashTree {
	t.Helper()
	tree, err := models.BuildTree(fs.BlobStorage(uid))
	if err != nil {
		t.Fatal(err)
	}
	return tree
}

func doc(t *testing.T, tree *models.HashTree, id string) *models.HashDoc {
	t.Helper()
	d, err := tree.FindDoc(id)
	if err != nil {
		t.Fatalf("%s missing from the synced library", id)
	}
	return d
}

func ptr(s string) *string { return &s }

func TestMoveRenameAndRefusals(t *testing.T) {
	fs, uid := newLibrary(t)
	a := mustFolder(t, fs, uid, "A", "")
	b := mustFolder(t, fs, uid, "B", a)
	d1 := mustDoc(t, fs, uid, "one", "")
	d2 := mustDoc(t, fs, uid, "two", "")

	// two documents moved in one call; the same id twice is applied once
	if err := fs.UpdateBlobDocuments(uid, []string{d1, d2, d1}, nil, ptr(b)); err != nil {
		t.Fatal(err)
	}
	if err := fs.UpdateBlobDocuments(uid, []string{d1}, ptr("a much longer name than before"), nil); err != nil {
		t.Fatal(err)
	}
	tree := synced(t, fs, uid)
	one := doc(t, tree, d1)
	if one.DocumentName != "a much longer name than before" || one.Parent != b {
		t.Fatalf("got %q in %q", one.DocumentName, one.Parent)
	}
	if doc(t, tree, d2).Parent != b {
		t.Fatal("second document not moved")
	}
	// the index size of the metadata matches the stored blob
	for _, f := range one.Files {
		if !f.IsMetadata() {
			continue
		}
		r, err := fs.BlobStorage(uid).GetReader(f.Hash)
		if err != nil {
			t.Fatal(err)
		}
		blob, _ := io.ReadAll(r)
		r.Close()
		if f.Size != int64(len(blob)) {
			t.Errorf("metadata size in the index: %d, blob: %d", f.Size, len(blob))
		}
	}

	refused := []struct {
		name   string
		ids    []string
		parent string
		want   error
	}{
		{"folder into itself", []string{a}, a, storage.ErrInvalidMove},
		{"folder into its subfolder", []string{a}, b, storage.ErrInvalidMove},
		{"into a document", []string{d2}, d1, storage.ErrInvalidMove},
		{"into a missing folder", []string{d2}, "missing", storage.ErrInvalidMove},
		{"missing item", []string{"missing"}, "", storage.ErrNotFound},
	}
	for _, r := range refused {
		if err := fs.UpdateBlobDocuments(uid, r.ids, nil, ptr(r.parent)); !errors.Is(err, r.want) {
			t.Errorf("%s: want %v, got %v", r.name, r.want, err)
		}
	}
	if err := fs.UpdateBlobDocuments(uid, []string{d1, d2}, ptr("x"), nil); !errors.Is(err, storage.ErrInvalidMove) {
		t.Errorf("name on two items: want ErrInvalidMove, got %v", err)
	}
	// a refused batch changes nothing, not even its valid items
	if err := fs.UpdateBlobDocuments(uid, []string{d2, a}, nil, ptr(b)); !errors.Is(err, storage.ErrInvalidMove) {
		t.Fatalf("want refusal, got %v", err)
	}
	if doc(t, synced(t, fs, uid), d2).Parent != b {
		t.Error("refused batch moved an item")
	}
}

// #85: the web interface calls My Files "root"; the sync data uses the empty parent
func TestRootIsMyFiles(t *testing.T) {
	fs, uid := newLibrary(t)
	d := mustDoc(t, fs, uid, "doc", "")
	old := mustFolder(t, fs, uid, "made before the fix", storage.WebRootID)

	if err := fs.UpdateBlobDocuments(uid, []string{d}, nil, ptr(old)); err != nil {
		t.Fatalf("move into a folder whose parent is \"root\": %v", err)
	}
	// moving to "root" stores the empty parent, which also repairs old folders
	if err := fs.UpdateBlobDocuments(uid, []string{d, old}, nil, ptr(storage.WebRootID)); err != nil {
		t.Fatal(err)
	}
	tree := synced(t, fs, uid)
	for _, id := range []string{d, old} {
		if p := doc(t, tree, id).Parent; p != "" {
			t.Errorf("%s parent: want \"\", got %q", id, p)
		}
	}
}

func TestTrashRestoreAndDelete(t *testing.T) {
	fs, uid := newLibrary(t)
	a := mustFolder(t, fs, uid, "A", "")
	b := mustFolder(t, fs, uid, "B", a)
	inside := mustDoc(t, fs, uid, "inside", b)
	keep := mustDoc(t, fs, uid, "keep", "")
	live := mustDoc(t, fs, uid, "live", "")

	if err := fs.UpdateBlobDocuments(uid, []string{a, keep}, nil, ptr(storage.TrashID)); err != nil {
		t.Fatal(err)
	}
	if doc(t, synced(t, fs, uid), inside).Parent != b {
		t.Fatal("the contents of a trashed folder must stay inside it")
	}
	if err := fs.UpdateBlobDocuments(uid, []string{keep}, nil, ptr("")); err != nil {
		t.Fatal(err)
	}

	// only items in the trash can be deleted for good
	for _, id := range []string{live, keep} {
		if err := fs.DeleteBlobDocuments(uid, []string{id}); !errors.Is(err, storage.ErrInvalidMove) {
			t.Errorf("delete outside the trash: want refusal, got %v", err)
		}
	}
	// an item inside a trashed folder counts as in the trash
	if err := fs.DeleteBlobDocuments(uid, []string{inside}); err != nil {
		t.Fatal(err)
	}
	if err := fs.DeleteBlobDocuments(uid, []string{a}); err != nil {
		t.Fatal(err)
	}
	tree := synced(t, fs, uid)
	for _, id := range []string{a, b, inside} {
		if _, err := tree.FindDoc(id); err == nil {
			t.Errorf("%s should be gone", id)
		}
	}
	doc(t, tree, keep)
	doc(t, tree, live)
}

// Empty Trash reads the trash inside the update: an item restored on the tablet while
// the server's copy of the library is stale is kept.
func TestEmptyTrashKeepsItemRestoredMeanwhile(t *testing.T) {
	fs, uid := newLibrary(t)
	x := mustDoc(t, fs, uid, "x", "")
	y := mustDoc(t, fs, uid, "y", "")
	if err := fs.UpdateBlobDocuments(uid, []string{x, y}, nil, ptr(storage.TrashID)); err != nil {
		t.Fatal(err)
	}
	cache := path.Join(fs.getUserPath(uid), cachedTreeName)
	stale, err := os.ReadFile(cache)
	if err != nil {
		t.Fatal(err)
	}
	// "the tablet" restores x: a new root, then the server's cache goes back to the
	// state from before, as if the change came from another device
	if err := fs.UpdateBlobDocuments(uid, []string{x}, nil, ptr("")); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(cache, stale, 0600); err != nil {
		t.Fatal(err)
	}

	if err := fs.EmptyBlobTrash(uid); err != nil {
		t.Fatal(err)
	}
	tree := synced(t, fs, uid)
	if doc(t, tree, x).Parent != "" {
		t.Error("restored item changed")
	}
	if _, err := tree.FindDoc(y); err == nil {
		t.Error("y was in the trash and should be gone")
	}
}
