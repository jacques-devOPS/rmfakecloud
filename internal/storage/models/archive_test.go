package models

import (
	"bytes"
	"errors"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/storage/exporter"
	"github.com/unidoc/unipdf/v3/creator"
	pdf "github.com/unidoc/unipdf/v3/model"
)

type memBlob struct{ *bytes.Reader }

func (memBlob) Close() error { return nil }

type memStorage map[string][]byte

func (memStorage) GetRootIndex() (string, int64, error) { return "", 0, nil }
func (m memStorage) GetReader(hash string) (io.ReadCloser, error) {
	b, ok := m[hash]
	if !ok {
		return nil, errors.New("not found: " + hash)
	}
	return memBlob{bytes.NewReader(b)}, nil
}

func testdata(t *testing.T, name string) []byte {
	t.Helper()
	b, err := os.ReadFile(filepath.Join("..", "..", "rmformat", "testdata", name))
	if err != nil {
		t.Fatal(err)
	}
	return b
}

// doc builds a document from entry name -> content
func doc(files map[string][]byte) (*HashDoc, memStorage) {
	st := memStorage{}
	d := &HashDoc{HashEntry: HashEntry{EntryName: "doc"}}
	for name, data := range files {
		st[name] = data
		d.Files = append(d.Files, &HashEntry{Hash: name, EntryName: "doc/" + name})
	}
	return d, st
}

func export(t *testing.T, d *HashDoc, st memStorage) []byte {
	t.Helper()
	a, err := ArchiveFromHashDoc(d, st)
	if err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if err := exporter.RenderRmapi(a, &out); err != nil {
		t.Fatal(err)
	}
	return out.Bytes()
}

func pages(t *testing.T, b []byte) *pdf.PdfReader {
	t.Helper()
	r, err := pdf.NewPdfReader(bytes.NewReader(b))
	if err != nil {
		t.Fatal(err)
	}
	return r
}

func backgroundPdf(t *testing.T, n int) []byte {
	t.Helper()
	c := creator.New()
	for i := 0; i < n; i++ {
		c.NewPage()
	}
	var b bytes.Buffer
	if err := c.Write(&b); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

// firmware 3.x notebook: page list in cPages, v6 pages
func TestExportV6Notebook(t *testing.T) {
	d, st := doc(map[string][]byte{
		"doc.content": testdata(t, "multi2.content"),
		"611007e8-5642-4a16-abbc-899d40e8045b.rm": testdata(t, "611007e8-5642-4a16-abbc-899d40e8045b.rm"),
		"a2252521-4421-41ba-b3cb-e69a8d6f76d9.rm": testdata(t, "a2252521-4421-41ba-b3cb-e69a8d6f76d9.rm"),
	})
	r := pages(t, export(t, d, st))
	if n, _ := r.GetNumPages(); n != 2 {
		t.Fatalf("%d pages, want 2", n)
	}
	for i := 1; i <= 2; i++ {
		p, _ := r.GetPage(i)
		content, _ := p.GetAllContentStreams()
		if !bytes.Contains([]byte(content), []byte(" l\n")) && !bytes.Contains([]byte(content), []byte(" l ")) {
			t.Errorf("page %d: no strokes drawn", i)
		}
	}
}

// firmware 1.x/2.x notebook: page list in pages, v5 page
func TestExportV5Notebook(t *testing.T) {
	d, st := doc(map[string][]byte{
		"doc.content": []byte(`{"pages":["p1"]}`),
		"p1.rm":       testdata(t, "test_v5.rm"),
	})
	r := pages(t, export(t, d, st))
	p, _ := r.GetPage(1)
	content, _ := p.GetAllContentStreams()
	if len(content) < 100 {
		t.Errorf("page content %d bytes: nothing drawn", len(content))
	}
}

// a pdf with nothing drawn comes back byte for byte
func TestExportPdfPassthrough(t *testing.T) {
	bg := backgroundPdf(t, 2)
	d, st := doc(map[string][]byte{
		"doc.content": []byte(`{"cPages":{"pages":[{"id":"a","redir":{"value":0}},{"id":"b","redir":{"value":1}}]}}`),
		"doc.pdf":     bg,
	})
	if out := export(t, d, st); !bytes.Equal(out, bg) {
		t.Errorf("output differs from the original (%d vs %d bytes)", len(out), len(bg))
	}
}

// an annotated pdf keeps its pages, an inserted page gets no background,
// and a page in an unsupported format does not stop the export
func TestExportAnnotatedPdf(t *testing.T) {
	bad := append([]byte("reMarkable .lines file, version=9          "), make([]byte, 64)...)
	d, st := doc(map[string][]byte{
		"doc.content": []byte(`{"cPages":{"pages":[{"id":"a","redir":{"value":0}},{"id":"ins"},{"id":"b","redir":{"value":1}}]}}`),
		"doc.pdf":     backgroundPdf(t, 2),
		"a.rm":        testdata(t, "highlighter_all_colours.rm"),
		"b.rm":        bad,
	})
	r := pages(t, export(t, d, st))
	if n, _ := r.GetNumPages(); n != 3 {
		t.Fatalf("%d pages, want 3", n)
	}
}

// numbers in the drawn pages are written short: a position (of a stroke point or of typed
// text) with at most 2 decimals, any other number with at most 3 (a float written in
// full takes about 17 characters, which made a page of handwriting two to three times
// larger)
func TestExportWritesShortNumbers(t *testing.T) {
	long := regexp.MustCompile(`\d\.\d{4,}`)
	longPosition := regexp.MustCompile(`\.\d{3,} ([ml]|Td)\b|\.\d{3,} -?\d+(\.\d+)? ([ml]|Td)\b`)
	for _, name := range []string{"ballpoint_all_colours.rm", "marker_and_brush.rm", "highlighter_all_colours.rm", "Bold_Heading_Bullet_Normal.rm"} {
		d, st := doc(map[string][]byte{
			"doc.content": []byte(`{"cPages":{"pages":[{"id":"a"}]}}`),
			"a.rm":        testdata(t, name),
		})
		p, err := pages(t, export(t, d, st)).GetPage(1)
		if err != nil {
			t.Fatal(err)
		}
		content, _ := p.GetAllContentStreams()
		if len(content) < 100 {
			t.Fatalf("%s: nothing drawn", name)
		}
		if m := long.FindString(content); m != "" {
			t.Errorf("%s: a number with more than 3 decimals: %q", name, m)
		}
		if m := longPosition.FindString(content); m != "" {
			t.Errorf("%s: a position with more than 2 decimals: %q", name, m)
		}
	}
}
