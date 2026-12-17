package fs

import (
	"archive/zip"
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/storage/models"
)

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
		data, err := os.ReadFile(filepath.Join("..", "..", "rmformat", "testdata", file))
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
func TestPageListAndPageCopyFromTheLibrary(t *testing.T) {
	fs, uid := newLibrary(t)
	if _, err := fs.CreateBlobDocument(uid, "Note.rmdoc", "", pagesRmdoc(t)); err != nil {
		t.Fatal(err)
	}
	list, err := fs.PageList(uid, pagesDoc)
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != 3 || list[0].ID != "pa" || list[1].ID != "pb" || list[2].ID != "pc" {
		t.Fatalf("page list: %+v", list)
	}
	for _, e := range list {
		b, err := fs.PageCopy(uid, pagesDoc, e.ID, e.Version)
		if err != nil {
			t.Fatalf("page %s: %v", e.ID, err)
		}
		if !bytes.HasPrefix(b, []byte("%PDF-")) {
			t.Errorf("page %s: not a PDF", e.ID)
		}
	}
	if _, err := fs.PageList(uid, "no-such-document"); !errors.Is(err, storage.ErrNotFound) {
		t.Errorf("unknown document: %v", err)
	}
	if _, err := fs.PageCopy(uid, "no-such-document", "pa", "x"); !errors.Is(err, storage.ErrNotFound) {
		t.Errorf("page of an unknown document: %v", err)
	}
	pdf, err := fs.CreateBlobDocument(uid, "Paper.pdf", "", bytes.NewReader([]byte("%PDF-1.4\n%%EOF\n")))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := fs.PageList(uid, pdf.ID); !errors.Is(err, models.ErrNotByPage) {
		t.Errorf("page list of a PDF: %v", err)
	}
}
