package pagetests

// Through the real sync 1.5 storage: an uploaded notebook opened as a page source.

import (
	"archive/zip"
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/ddvk/rmfakecloud/internal/config"
	"github.com/ddvk/rmfakecloud/internal/display"
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/storage/fs"
)

// newLibrary is an empty sync 1.5 library in a temporary data folder
func newLibrary(t *testing.T) (*fs.FileSystemStorage, string) {
	t.Helper()
	cfg := &config.Config{DataDir: t.TempDir()}
	uid := "user"
	if err := os.MkdirAll(filepath.Join(cfg.DataDir, "users", uid, "sync"), 0700); err != nil {
		t.Fatal(err)
	}
	return fs.NewStorage(cfg), uid
}

const pagesDoc = "22222222-3333-4444-5555-666666666666"

// a notebook of two written pages and one page with nothing written, as an .rmdoc
func pagesRmdoc(t *testing.T) *bytes.Buffer {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	add := func(name string, data []byte) {
		w, _ := zw.Create(name)
		w.Write(data)
	}
	add(pagesDoc+".metadata", []byte(`{"visibleName":"Note","type":"DocumentType","parent":""}`))
	add(pagesDoc+".content", []byte(`{"fileType":"notebook","cPages":{"pages":[{"id":"pa"},{"id":"pb"},{"id":"pc"}]}}`))
	for id, file := range map[string]string{"pa": "ballpoint_all_colours.rm", "pc": "marker_and_brush.rm"} {
		data, err := os.ReadFile(filepath.Join("..", "rmformat", "testdata", file))
		if err != nil {
			t.Fatal(err)
		}
		add(pagesDoc+"/"+id+".rm", data)
	}
	zw.Close()
	return &buf
}

// through the stored library: the page list of an uploaded notebook, one page of it, an
// unknown document, a PDF
func TestPageSourceFromTheLibrary(t *testing.T) {
	fs, uid := newLibrary(t)
	if _, err := fs.CreateBlobDocument(uid, "Note.rmdoc", "", pagesRmdoc(t)); err != nil {
		t.Fatal(err)
	}
	src, err := fs.PageSource(uid, pagesDoc)
	if err != nil {
		t.Fatal(err)
	}
	list, err := display.PageList(src, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != 3 || list[0].ID != "pa" || list[1].ID != "pb" || list[2].ID != "pc" {
		t.Fatalf("page list: %+v", list)
	}
	for _, e := range list {
		b, err := display.PageCopy(src, nil, e.ID, e.Version)
		if err != nil {
			t.Fatalf("page %s: %v", e.ID, err)
		}
		if !bytes.HasPrefix(b, []byte("%PDF-")) {
			t.Errorf("page %s: not a PDF", e.ID)
		}
	}
	if _, err := fs.PageSource(uid, "no-such-document"); !errors.Is(err, storage.ErrNotFound) {
		t.Errorf("unknown document: %v", err)
	}
	pdf, err := fs.CreateBlobDocument(uid, "Paper.pdf", "", bytes.NewReader([]byte("%PDF-1.4\n%%EOF\n")))
	if err != nil {
		t.Fatal(err)
	}
	src, err = fs.PageSource(uid, pdf.ID)
	if err != nil {
		t.Fatal(err)
	}
	if src.IsNotebook() {
		t.Error("a PDF is taken for a notebook")
	}
	if _, err := display.PageList(src, nil); !errors.Is(err, display.ErrNotByPage) {
		t.Errorf("page list of a PDF: %v", err)
	}
	folder, err := fs.CreateBlobFolder(uid, "Folder", "")
	if err != nil {
		t.Fatal(err)
	}
	if src, err = fs.PageSource(uid, folder.ID); err != nil || src.IsNotebook() {
		t.Errorf("a folder: notebook %v, error %v", src != nil && src.IsNotebook(), err)
	}
}

// the viewer asks for several pages at the same moment, right after the library changed:
// every request finds the document (#199, #202)
func TestPageSourcesAtTheSameMoment(t *testing.T) {
	fs, uid := newLibrary(t)
	if _, err := fs.CreateBlobDocument(uid, "Note.rmdoc", "", pagesRmdoc(t)); err != nil {
		t.Fatal(err)
	}
	// the cache of the library list is gone, as after a sync: several readers rebuild it
	if err := os.Remove(filepath.Join(fs.Cfg.DataDir, "users", uid, ".tree")); err != nil && !os.IsNotExist(err) {
		t.Fatal(err)
	}
	const n = 24
	errs := make(chan error, n)
	for i := 0; i < n; i++ {
		go func() {
			src, err := fs.PageSource(uid, pagesDoc)
			if err == nil && !src.IsNotebook() {
				err = errors.New("not a notebook")
			}
			if err == nil {
				_, err = display.PageList(src, nil)
			}
			errs <- err
		}()
	}
	for i := 0; i < n; i++ {
		if err := <-errs; err != nil {
			t.Errorf("request %d: %v", i, err)
		}
	}
}

// through the stored library: kept display copies stay while their document is in the
// trash, and go once it is deleted for good (design DC, step DC3)
func TestKeptCopiesFollowTheLibrary(t *testing.T) {
	fs, uid := newLibrary(t)
	if _, err := fs.CreateBlobDocument(uid, "Note.rmdoc", "", pagesRmdoc(t)); err != nil {
		t.Fatal(err)
	}
	store := fs.DisplayCopies(uid)
	src, err := fs.PageSource(uid, pagesDoc)
	if err != nil {
		t.Fatal(err)
	}
	list, err := display.PageList(src, store)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := display.PageCopy(src, store, list[0].ID, list[0].Version); err != nil {
		t.Fatal(err)
	}
	dir := filepath.Join(fs.Cfg.DataDir, "users", uid, "display-copies")
	age := func() {
		old := time.Now().Add(-2 * display.KeepAtLeast)
		entries, _ := os.ReadDir(dir)
		for _, e := range entries {
			os.Chtimes(filepath.Join(dir, e.Name()), old, old)
		}
	}
	removeUnused := func() {
		t.Helper()
		library, err := fs.PageSources(uid)
		if err == nil {
			err = display.RemoveUnused(store, library)
		}
		if err != nil {
			t.Fatal(err)
		}
	}
	age()
	trash := storage.TrashID
	if err := fs.UpdateBlobDocuments(uid, []string{pagesDoc}, nil, &trash); err != nil {
		t.Fatal(err)
	}
	removeUnused()
	if _, ok := store.Copy(list[0].Version); !ok {
		t.Fatal("the copy of a document in the trash was removed")
	}
	if err := fs.DeleteBlobDocuments(uid, []string{pagesDoc}); err != nil {
		t.Fatal(err)
	}
	removeUnused()
	if _, ok := store.Copy(list[0].Version); ok {
		t.Error("the copy of a document deleted for good was kept")
	}
	if _, _, ok := store.Size(list[0].Version); ok {
		t.Error("the size of a document deleted for good was kept")
	}
}
