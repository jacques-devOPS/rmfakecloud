package models

import (
	"bytes"
	"errors"
	"io"
	"os"
	"path/filepath"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/storage/exporter"
	pdf "github.com/unidoc/unipdf/v3/model"
)

type memBlob struct{ *bytes.Reader }

func (memBlob) Close() error { return nil }

type memStorage map[string][]byte

func (m memStorage) GetRootIndex() (string, int64, error) { return "", 0, nil }
func (m memStorage) GetReader(hash string) (io.ReadCloser, error) {
	b, ok := m[hash]
	if !ok {
		return nil, errors.New("not found: " + hash)
	}
	return memBlob{bytes.NewReader(b)}, nil
}

func loadTestDoc(t *testing.T, docID string, files map[string]string) (*HashDoc, memStorage) {
	t.Helper()
	st := memStorage{}
	doc := &HashDoc{HashEntry: HashEntry{EntryName: docID}}
	for entry, src := range files {
		var data []byte
		if src[0] == '{' {
			data = []byte(src)
		} else {
			var err error
			data, err = os.ReadFile(filepath.Join("testdata", "v6", src))
			if err != nil {
				t.Fatal(err)
			}
		}
		st[entry] = data
		doc.Files = append(doc.Files, &HashEntry{Hash: entry, EntryName: entry})
	}
	return doc, st
}

func render(t *testing.T, doc *HashDoc, st memStorage) []byte {
	t.Helper()
	a, err := ArchiveFromHashDoc(doc, st)
	if err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if err := exporter.RenderRmapi(a, &out); err != nil {
		t.Fatal(err)
	}
	return out.Bytes()
}

func pageCount(t *testing.T, b []byte) int {
	t.Helper()
	r, err := pdf.NewPdfReader(bytes.NewReader(b))
	if err != nil {
		t.Fatal(err)
	}
	n, err := r.GetNumPages()
	if err != nil {
		t.Fatal(err)
	}
	return n
}

// notebook written by firmware 3.x: cPages page list, v6 lines
func TestV6Notebook(t *testing.T) {
	id := "nb"
	doc, st := loadTestDoc(t, id, map[string]string{
		id + ".content": "notebook.content",
		id + "/611007e8-5642-4a16-abbc-899d40e8045b.rm": "611007e8-5642-4a16-abbc-899d40e8045b.rm",
		id + "/a2252521-4421-41ba-b3cb-e69a8d6f76d9.rm": "a2252521-4421-41ba-b3cb-e69a8d6f76d9.rm",
	})
	a, err := ArchiveFromHashDoc(doc, st)
	if err != nil {
		t.Fatal(err)
	}
	if len(a.Pages) != 2 || a.Scenes[0] == nil || a.Scenes[1] == nil {
		t.Fatalf("expected 2 parsed v6 pages, got %d pages, scenes %v", len(a.Pages), a.Scenes)
	}
	out := render(t, doc, st)
	if n := pageCount(t, out); n != 2 {
		t.Fatalf("expected 2 pdf pages, got %d", n)
	}
	_ = os.WriteFile(filepath.Join(os.TempDir(), "rmfc-v6-notebook.pdf"), out, 0o644)
}

// pdf with: page 1 annotated (v6 highlighter), a page inserted on the tablet,
// page 2 untouched, and a deleted page that must be skipped
func TestV6AnnotatedPdf(t *testing.T) {
	id := "doc"
	content := `{"fileType":"pdf","cPages":{"pages":[
		{"id":"p1","redir":{"value":0}},
		{"id":"ins"},
		{"id":"p2","redir":{"value":1}},
		{"id":"gone","deleted":{"value":1},"redir":{"value":1}}]}}`
	doc, st := loadTestDoc(t, id, map[string]string{
		id + ".content": content,
		id + ".pdf":     "doc.pdf",
		id + "/p1.rm":   "highlighter.rm",
	})
	a, err := ArchiveFromHashDoc(doc, st)
	if err != nil {
		t.Fatal(err)
	}
	want := []int{1, 0, 2}
	if len(a.Pages) != len(want) {
		t.Fatalf("expected %d pages, got %d", len(want), len(a.Pages))
	}
	for i, w := range want {
		if a.Pages[i].DocPage != w {
			t.Errorf("page %d: docPage %d, want %d", i, a.Pages[i].DocPage, w)
		}
	}
	if a.Scenes[0] == nil {
		t.Fatal("page 1 strokes not parsed")
	}
	out := render(t, doc, st)
	if n := pageCount(t, out); n != 3 {
		t.Fatalf("expected 3 pdf pages, got %d", n)
	}
	_ = os.WriteFile(filepath.Join(os.TempDir(), "rmfc-v6-annotated.pdf"), out, 0o644)
}

// pdf without any strokes is returned byte for byte
func TestV6PdfWithoutStrokesPassthrough(t *testing.T) {
	id := "plain"
	doc, st := loadTestDoc(t, id, map[string]string{
		id + ".content": `{"fileType":"pdf","cPages":{"pages":[{"id":"a","redir":{"value":0}},{"id":"b","redir":{"value":1}}]}}`,
		id + ".pdf":     "doc.pdf",
	})
	out := render(t, doc, st)
	if !bytes.Equal(out, st[id+".pdf"]) {
		t.Fatal("expected the original pdf unchanged")
	}
}
