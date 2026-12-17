package models

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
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

// pages are finished several at a time (exporter/parallel.go): each page of the export
// still holds the drawing of its own page, in the document's order
func TestExportKeepsEachPagesDrawing(t *testing.T) {
	names := []string{"ballpoint_all_colours.rm", "marker_and_brush.rm", "highlighter_all_colours.rm", "Bold_Heading_Bullet_Normal.rm", "Normal_AB.rm"}
	alone := map[string]string{}
	for _, name := range names {
		d, st := doc(map[string][]byte{"doc.content": []byte(`{"cPages":{"pages":[{"id":"a"}]}}`), "a.rm": testdata(t, name)})
		p, _ := pages(t, export(t, d, st)).GetPage(1)
		alone[name], _ = p.GetAllContentStreams()
	}
	files := map[string][]byte{}
	list := ""
	const n = 30
	for i := 0; i < n; i++ {
		files[fmt.Sprintf("p%d.rm", i)] = testdata(t, names[i%len(names)])
		if i > 0 {
			list += ","
		}
		list += fmt.Sprintf(`{"id":"p%d"}`, i)
	}
	files["doc.content"] = []byte(`{"cPages":{"pages":[` + list + `]}}`)
	d, st := doc(files)
	r := pages(t, export(t, d, st))
	if got, _ := r.GetNumPages(); got != n {
		t.Fatalf("%d pages, want %d", got, n)
	}
	for i := 0; i < n; i++ {
		p, _ := r.GetPage(i + 1)
		content, _ := p.GetAllContentStreams()
		if content != alone[names[i%len(names)]] {
			t.Errorf("page %d does not hold the drawing of %s", i+1, names[i%len(names)])
		}
	}
}

// the same page of the original shown twice, both written on: the second is read only
// once the first is finished (run with -race on GitHub). The export holds that page once,
// with both drawings, as before pages were finished in parallel (#193).
func TestExportPdfPageShownTwice(t *testing.T) {
	d, st := doc(map[string][]byte{
		"doc.content": []byte(`{"cPages":{"pages":[{"id":"a","redir":{"value":0}},{"id":"b","redir":{"value":0}},{"id":"c","redir":{"value":1}}]}}`),
		"doc.pdf":     backgroundPdf(t, 2),
		"a.rm":        testdata(t, "highlighter_all_colours.rm"),
		"b.rm":        testdata(t, "ballpoint_all_colours.rm"),
		"c.rm":        testdata(t, "marker_and_brush.rm"),
	})
	r := pages(t, export(t, d, st))
	n, _ := r.GetNumPages()
	if n < 2 {
		t.Fatalf("%d pages, want at least 2", n)
	}
	// each drawing alone on that page of the original, to count its stroke segments
	segments := func(name string) int {
		d, st := doc(map[string][]byte{
			"doc.content": []byte(`{"cPages":{"pages":[{"id":"a","redir":{"value":0}}]}}`),
			"doc.pdf":     backgroundPdf(t, 2),
			"a.rm":        testdata(t, name),
		})
		p, _ := pages(t, export(t, d, st)).GetPage(1)
		content, _ := p.GetAllContentStreams()
		return strings.Count(content, " l\n") + strings.Count(content, " l ")
	}
	want := segments("highlighter_all_colours.rm") + segments("ballpoint_all_colours.rm")
	p, _ := r.GetPage(1)
	content, _ := p.GetAllContentStreams()
	if got := strings.Count(content, " l\n") + strings.Count(content, " l "); got != want {
		t.Errorf("the page shown twice holds %d stroke segments, want both drawings: %d", got, want)
	}
}
