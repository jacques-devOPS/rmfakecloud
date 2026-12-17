package pagetests

// Sync 1.5 documents read through the doorway by the display code: each page on its own
// against the export of the same document.

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/common"
	"github.com/ddvk/rmfakecloud/internal/display"
	"github.com/ddvk/rmfakecloud/internal/doorway"
	"github.com/ddvk/rmfakecloud/internal/rmformat"
	"github.com/ddvk/rmfakecloud/internal/storage/exporter"
	"github.com/ddvk/rmfakecloud/internal/storage/models"
	"github.com/unidoc/unipdf/v3/creator"
	pdf "github.com/unidoc/unipdf/v3/model"
)

// memStorage holds stored files in memory, each under its name
type memStorage map[string][]byte

type memBlob struct{ *bytes.Reader }

func (memBlob) Close() error { return nil }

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
	b, err := os.ReadFile(filepath.Join("..", "rmformat", "testdata", name))
	if err != nil {
		t.Fatal(err)
	}
	return b
}

// doc builds a sync 1.5 document from entry name -> content
func doc(files map[string][]byte) (*models.HashDoc, memStorage) {
	st := memStorage{}
	d := &models.HashDoc{HashEntry: models.HashEntry{EntryName: "doc"}}
	for name, data := range files {
		st[name] = data
		d.Files = append(d.Files, &models.HashEntry{Hash: name, EntryName: "doc/" + name})
	}
	return d, st
}

// export compiles the export of the document, as Download PDF does
func export(t *testing.T, d *models.HashDoc, st memStorage) []byte {
	t.Helper()
	a, err := models.ArchiveFromHashDoc(d, st)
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

// the two sides agree on the largest page file
func TestTheTwoSidesAgreeOnTheLargestPageFile(t *testing.T) {
	if doorway.MaxPageFile != rmformat.MaxPageSize {
		t.Fatalf("doorway.MaxPageFile is %d, rmformat.MaxPageSize is %d", doorway.MaxPageFile, rmformat.MaxPageSize)
	}
}

// the bytes of a page file in a format no decoder knows
var unreadablePage = append([]byte("reMarkable .lines file, version=9          "), make([]byte, 64)...)

// testNotebook builds a notebook whose pages are the named test files, in order; "" is a
// page with nothing written (in the page order, without a page file)
func testNotebook(t *testing.T, content string, pageFiles ...string) (*models.HashDoc, memStorage, []string) {
	t.Helper()
	files := map[string][]byte{}
	var ids []string
	list := ""
	for i, name := range pageFiles {
		id := fmt.Sprintf("p%d", i)
		ids = append(ids, id)
		if i > 0 {
			list += ","
		}
		list += `{"id":"` + id + `"}`
		switch name {
		case "":
		case "unreadable":
			files[id+".rm"] = unreadablePage
		default:
			files[id+".rm"] = testdata(t, name)
		}
	}
	if content == "" {
		content = `{"cPages":{"pages":[` + list + `]}}`
	}
	files["doc.content"] = []byte(strings.Replace(content, "PAGES", list, 1))
	d, st := doc(files)
	d.MetadataFile.CollectionType = common.DocumentType
	return d, st, ids
}

func near(a, b float64) bool { return math.Abs(a-b) < 0.01 }

// each readable page's display copy has the page size and the drawing commands of that
// page of the export, and the page list has the export's page sizes
func TestPageCopyIsThatPageOfTheExport(t *testing.T) {
	// on the first tablets' screen, and on the Paper Pro's (typed text is sized from the
	// screen's sharpness: the page reader must be given the same screen as the export's)
	for _, content := range []string{"", `{"customZoomPageWidth":1620,"customZoomPageHeight":2160,"cPages":{"pages":[PAGES]}}`} {
		pageCopyIsThatPageOfTheExport(t, content)
	}
}

func pageCopyIsThatPageOfTheExport(t *testing.T, content string) {
	names := []string{"ballpoint_all_colours.rm", "", "marker_and_brush.rm", "Bold_Heading_Bullet_Normal.rm", "highlighter_all_colours.rm", "test_v5.rm", "Normal_AB.rm", "Accents_plain.rm"}
	d, st, ids := testNotebook(t, content, names...)
	whole := pages(t, export(t, d, st))
	list, err := display.PageList(models.NewPageSource(d, st))
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != len(names) {
		t.Fatalf("%d lines in the page list, want %d", len(list), len(names))
	}
	for i, e := range list {
		if e.ID != ids[i] {
			t.Fatalf("line %d is page %q, want %q (reading order)", i, e.ID, ids[i])
		}
		if e.Unreadable || e.Version == "" {
			t.Errorf("page %d: unreadable %v, version %q", i, e.Unreadable, e.Version)
		}
		want, _ := whole.GetPage(i + 1)
		box, _ := want.GetMediaBox()
		if !near(e.Width, box.Urx-box.Llx) || !near(e.Height, box.Ury-box.Lly) {
			t.Errorf("page %d: the list says %.2f x %.2f, the export %.2f x %.2f", i, e.Width, e.Height, box.Urx-box.Llx, box.Ury-box.Lly)
		}
		b, err := display.PageCopy(models.NewPageSource(d, st), e.ID, e.Version)
		if err != nil {
			t.Fatalf("page %d: %v", i, err)
		}
		one := pages(t, b)
		if n, _ := one.GetNumPages(); n != 1 {
			t.Fatalf("page %d: the display copy has %d pages", i, n)
		}
		got, _ := one.GetPage(1)
		gbox, _ := got.GetMediaBox()
		if !near(gbox.Urx-gbox.Llx, e.Width) || !near(gbox.Ury-gbox.Lly, e.Height) {
			t.Errorf("page %d: the display copy is %.2f x %.2f, the list says %.2f x %.2f", i, gbox.Urx-gbox.Llx, gbox.Ury-gbox.Lly, e.Width, e.Height)
		}
		wantDrawing, _ := want.GetAllContentStreams()
		gotDrawing, _ := got.GetAllContentStreams()
		if gotDrawing != wantDrawing {
			t.Errorf("page %d (%s): the display copy's drawing differs from the export's (%d and %d characters)", i, names[i], len(gotDrawing), len(wantDrawing))
		}
		if names[i] != "" && len(gotDrawing) < 80 {
			t.Errorf("page %d (%s): nothing drawn", i, names[i])
		}
	}
}

// a page with nothing written: no page file, the screen's size, an empty page
func TestPageWithNothingWritten(t *testing.T) {
	d, st, ids := testNotebook(t, `{"customZoomPageWidth":1620,"customZoomPageHeight":2160,"cPages":{"pages":[PAGES]}}`, "")
	list, err := display.PageList(models.NewPageSource(d, st))
	if err != nil {
		t.Fatal(err)
	}
	// the Paper Pro screen: 1620 x 2160 at 229 per inch
	if e := list[0]; !near(e.Width, 1620*72/229.0) || !near(e.Height, 2160*72/229.0) || e.Unreadable {
		t.Fatalf("got %+v", e)
	}
	b, err := display.PageCopy(models.NewPageSource(d, st), ids[0], list[0].Version)
	if err != nil {
		t.Fatal(err)
	}
	p, _ := pages(t, b).GetPage(1)
	if drawing, _ := p.GetAllContentStreams(); strings.Contains(drawing, " l") {
		t.Errorf("an empty page has strokes: %q", drawing)
	}
}

// a page file that cannot be read: in the list with the screen's size and a mark; its
// display copy is an error, never an empty page
func TestPageThatCannotBeRead(t *testing.T) {
	d, st, ids := testNotebook(t, "", "ballpoint_all_colours.rm", "unreadable")
	list, err := display.PageList(models.NewPageSource(d, st))
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != 2 || list[0].Unreadable || !list[1].Unreadable {
		t.Fatalf("got %+v", list)
	}
	if e := list[1]; !near(e.Width, 1404*72/226.0) || !near(e.Height, 1872*72/226.0) {
		t.Errorf("unreadable page: %.2f x %.2f, want the screen's size", e.Width, e.Height)
	}
	var unreadable *display.PageUnreadableError
	if _, err := display.PageCopy(models.NewPageSource(d, st), ids[1], list[1].Version); !errors.As(err, &unreadable) {
		t.Fatalf("got %v, want a PageUnreadableError", err)
	}
	if _, err := display.PageCopy(models.NewPageSource(d, st), ids[0], list[0].Version); err != nil {
		t.Errorf("the readable page beside it: %v", err)
	}
}

func TestPageUnknownIDAndChangedVersion(t *testing.T) {
	d, st, ids := testNotebook(t, "", "ballpoint_all_colours.rm")
	list, _ := display.PageList(models.NewPageSource(d, st))
	if _, err := display.PageCopy(models.NewPageSource(d, st), "nope", list[0].Version); !errors.Is(err, display.ErrPageNotFound) {
		t.Errorf("unknown page id: %v", err)
	}
	if _, err := display.PageCopy(models.NewPageSource(d, st), ids[0], "0000000000000000"); !errors.Is(err, display.ErrPageChanged) {
		t.Errorf("a version that never was: %v", err)
	}
	// the tablet writes on the page again: another hash, another version; the old
	// version is refused
	old := list[0].Version
	d2, st2 := doc(map[string][]byte{"doc.content": st["doc.content"], "p0-changed.rm": testdata(t, "marker_and_brush.rm")})
	d2.MetadataFile.CollectionType = common.DocumentType
	for _, f := range d2.Files {
		if f.Hash == "p0-changed.rm" {
			f.EntryName = "doc/p0.rm"
		}
	}
	list2, err := display.PageList(models.NewPageSource(d2, st2))
	if err != nil {
		t.Fatal(err)
	}
	if list2[0].Version == old {
		t.Fatal("a changed page file kept its version")
	}
	if _, err := display.PageCopy(models.NewPageSource(d2, st2), ids[0], old); !errors.Is(err, display.ErrPageChanged) {
		t.Errorf("the old version of a changed page: %v", err)
	}
}

// the version depends on the page file, the screen and the drawing version, and on
// nothing else: the same page asked twice has the same version
func TestPageVersion(t *testing.T) {
	d, st, _ := testNotebook(t, "", "ballpoint_all_colours.rm", "ballpoint_all_colours.rm", "marker_and_brush.rm", "", "")
	a, _ := display.PageList(models.NewPageSource(d, st))
	b, _ := display.PageList(models.NewPageSource(d, st))
	for i := range a {
		if a[i].Version != b[i].Version {
			t.Errorf("page %d: the version changed between two calls", i)
		}
	}
	if a[0].Version == a[1].Version || a[0].Version == a[2].Version {
		t.Error("pages with different page files (different hashes) share a version")
	}
	if a[3].Version != a[4].Version {
		t.Error("two pages with nothing written have different versions")
	}
	// another screen: every version changes
	d2, st2, _ := testNotebook(t, `{"customZoomPageWidth":1620,"customZoomPageHeight":2160,"cPages":{"pages":[PAGES]}}`, "ballpoint_all_colours.rm", "ballpoint_all_colours.rm", "marker_and_brush.rm", "", "")
	c, _ := display.PageList(models.NewPageSource(d2, st2))
	for i := range a {
		if a[i].Version == c[i].Version {
			t.Errorf("page %d: the same version on another screen", i)
		}
	}
}

// a document with a document file, and a folder, are not shown page by page
func TestPagesOnlyForNotebooks(t *testing.T) {
	d, st := doc(map[string][]byte{
		"doc.content": []byte(`{"cPages":{"pages":[{"id":"a","redir":{"value":0}}]}}`),
		"doc.pdf":     backgroundPdf(t, 1),
	})
	d.MetadataFile.CollectionType = common.DocumentType
	if _, err := display.PageList(models.NewPageSource(d, st)); !errors.Is(err, display.ErrNotByPage) {
		t.Errorf("page list of a PDF: %v", err)
	}
	if _, err := display.PageCopy(models.NewPageSource(d, st), "a", "x"); !errors.Is(err, display.ErrNotByPage) {
		t.Errorf("page of a PDF: %v", err)
	}
	folder, fst := doc(map[string][]byte{})
	folder.MetadataFile.CollectionType = common.CollectionType
	if _, err := display.PageList(models.NewPageSource(folder, fst)); !errors.Is(err, display.ErrNotByPage) {
		t.Errorf("page list of a folder: %v", err)
	}
}

// a page file that the document lists but the storage does not hold: marked in the
// list, and its display copy is "not loaded" (the server's fault), never an empty page
func TestPageFileMissingFromStorage(t *testing.T) {
	d, st, ids := testNotebook(t, "", "ballpoint_all_colours.rm", "marker_and_brush.rm")
	delete(st, "p1.rm")
	list, err := display.PageList(models.NewPageSource(d, st))
	if err != nil {
		t.Fatal(err)
	}
	if list[0].Unreadable || !list[1].Unreadable {
		t.Fatalf("got %+v", list)
	}
	if _, err := display.PageCopy(models.NewPageSource(d, st), ids[1], list[1].Version); !errors.Is(err, display.ErrPageNotLoaded) {
		t.Errorf("got %v, want ErrPageNotLoaded", err)
	}
}

// a notebook whose page order is empty: an empty page list, not an error
func TestNotebookWithoutAPage(t *testing.T) {
	d, st, _ := testNotebook(t, "")
	list, err := display.PageList(models.NewPageSource(d, st))
	if err != nil || list == nil || len(list) != 0 {
		t.Fatalf("got %+v, %v; want an empty list", list, err)
	}
}
