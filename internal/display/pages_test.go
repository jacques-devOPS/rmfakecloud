package display

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/rmformat"
	pdf "github.com/unidoc/unipdf/v3/model"
)

// memSource is a document held in memory: the display code needs nothing else. It has
// no hash tree, no sync version and no file store: whatever way a tablet syncs, a
// source like this is all that display asks for.
type memSource struct {
	notebook bool
	details  string
	files    map[string][]byte // page id -> page file
	prints   map[string]string // page id -> fingerprint
	failRead bool
	// failContent: the storing side cannot give the .content file
	failContent bool
	// reads counts the page files read, by page id
	reads   map[string]int
	readsMu sync.Mutex
}

func (m *memSource) IsNotebook() bool { return m.notebook }
func (m *memSource) ContentFile() ([]byte, error) {
	if m.failContent {
		return nil, errors.New("the store cannot be reached at /some/path")
	}
	return []byte(m.details), nil
}
func (m *memSource) PageFile(id string) ([]byte, bool, error) {
	m.readsMu.Lock()
	if m.reads == nil {
		m.reads = map[string]int{}
	}
	m.reads[id]++
	m.readsMu.Unlock()
	b, ok := m.files[id]
	if ok && m.failRead {
		return nil, true, errors.New("the store cannot be reached")
	}
	return b, ok, nil
}
func (m *memSource) PageFingerprint(id string) string { return m.prints[id] }

func pageFile(t *testing.T, name string) []byte {
	t.Helper()
	b, err := os.ReadFile(filepath.Join("..", "rmformat", "testdata", name))
	if err != nil {
		t.Fatal(err)
	}
	return b
}

func twoPages(t *testing.T) *memSource {
	return &memSource{
		notebook: true,
		details:  `{"cPages":{"pages":[{"id":"a"},{"id":"b"},{"id":"c"}]}}`,
		files:    map[string][]byte{"a": pageFile(t, "ballpoint_all_colours.rm"), "c": pageFile(t, "marker_and_brush.rm")},
		prints:   map[string]string{"a": "print-a", "c": "print-c"},
	}
}

// the page list and a display copy from a source that is not a sync 1.5 document
func TestDisplayNeedsOnlyThePageSource(t *testing.T) {
	src := twoPages(t)
	list, err := PageList(src, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != 3 || list[0].ID != "a" || list[1].ID != "b" || list[2].ID != "c" {
		t.Fatalf("page list: %+v", list)
	}
	for _, e := range list {
		b, err := PageCopy(src, nil, e.ID, e.Version)
		if err != nil || len(b) < 100 || string(b[:5]) != "%PDF-" {
			t.Errorf("page %s: %d bytes, %v", e.ID, len(b), err)
		}
	}
}

// the version follows the fingerprint the storing side gives, not the bytes: display
// does not read a page file to learn whether it changed
func TestVersionFollowsTheFingerprint(t *testing.T) {
	src := twoPages(t)
	before, _ := PageList(src, nil)
	src.prints["a"] = "print-a-changed"
	after, _ := PageList(src, nil)
	if before[0].Version == after[0].Version {
		t.Error("page a: another fingerprint, the same version")
	}
	if before[1].Version != after[1].Version || before[2].Version != after[2].Version {
		t.Error("pages b and c changed version though their fingerprints did not")
	}
	if _, err := PageCopy(src, nil, "a", before[0].Version); !errors.Is(err, ErrPageChanged) {
		t.Errorf("the old version of page a: %v", err)
	}
}

// the storing side cannot give the page file: the page is not loaded (the server's
// fault, not a damaged page), never an empty page; in the list it is marked, so the
// other pages still show
func TestStoreFailureIsNotAnEmptyPage(t *testing.T) {
	src := twoPages(t)
	list, _ := PageList(src, nil)
	src.failRead = true
	_, err := PageCopy(src, nil, "a", list[0].Version)
	var unreadable *PageUnreadableError
	if !errors.Is(err, ErrPageNotLoaded) || errors.As(err, &unreadable) {
		t.Fatalf("got %v, want ErrPageNotLoaded and not a PageUnreadableError", err)
	}
	marked, err := PageList(src, nil)
	if err != nil || !marked[0].Unreadable || marked[1].Unreadable || !marked[2].Unreadable {
		t.Errorf("page list while the store fails: %+v, %v", marked, err)
	}
}

// a damaged page file is the page's fault, and will fail every time (Retry false)
func TestDamagedPageIsUnreadable(t *testing.T) {
	src := twoPages(t)
	src.files["a"] = append([]byte("reMarkable .lines file, version=9          "), make([]byte, 64)...)
	list, _ := PageList(src, nil)
	if !list[0].Unreadable {
		t.Errorf("the list does not mark the damaged page: %+v", list[0])
	}
	_, err := PageCopy(src, nil, "a", list[0].Version)
	var unreadable *PageUnreadableError
	if !errors.As(err, &unreadable) || unreadable.Retry {
		t.Fatalf("got %v, want a PageUnreadableError with Retry false", err)
	}
}

// a page file larger than the page reader accepts (as a source gives it: cut one byte past
// the limit) is unreadable, and not worth trying again
func TestTooLargePageIsUnreadable(t *testing.T) {
	src := twoPages(t)
	src.files["a"] = make([]byte, rmformat.MaxPageSize+1)
	list, _ := PageList(src, nil)
	if !list[0].Unreadable || list[2].Unreadable {
		t.Errorf("list: %+v", list)
	}
	_, err := PageCopy(src, nil, "a", list[0].Version)
	var unreadable *PageUnreadableError
	if !errors.As(err, &unreadable) || unreadable.Retry {
		t.Fatalf("got %v, want a PageUnreadableError with Retry false", err)
	}
}

// a panic while a page is made is an error of that page, not the end of the request
type panicSource struct{ *memSource }

func (panicSource) PageFile(string) ([]byte, bool, error) { panic("the store blew up") }

func TestPanicIsAnError(t *testing.T) {
	src := twoPages(t)
	list, _ := PageList(src, nil)
	if _, err := PageCopy(panicSource{src}, nil, "a", list[0].Version); !errors.Is(err, ErrPageNotLoaded) {
		t.Fatalf("display copy: got %v, want ErrPageNotLoaded", err)
	}
	// the page list reads every page file: the same crash there is an error too
	if list, err := PageList(panicSource{src}, nil); !errors.Is(err, ErrPageNotLoaded) || list != nil {
		t.Fatalf("page list: got %v, %v; want ErrPageNotLoaded and no list", list, err)
	}
}

// the storing side cannot give the .content file: the server's fault, for the list and
// for a page alike
func TestContentFileNotLoaded(t *testing.T) {
	src := twoPages(t)
	list, _ := PageList(src, nil)
	src.failContent = true
	if _, err := PageList(src, nil); !errors.Is(err, ErrPageNotLoaded) {
		t.Errorf("page list: %v", err)
	}
	if _, err := PageCopy(src, nil, "a", list[0].Version); !errors.Is(err, ErrPageNotLoaded) {
		t.Errorf("display copy: %v", err)
	}
}

// "try again later" against "will fail every time": Retry is true only when the page
// reader ran out of time, however the reader wrapped that
func TestRetryOnlyWhenReadingRanOutOfTime(t *testing.T) {
	if u := unreadable(fmt.Errorf("version 6: %w", rmformat.ErrTimeout)); !u.Retry {
		t.Error("ran out of time: Retry is false")
	}
	if u := unreadable(errors.New("version 6: unexpected end of the file")); u.Retry {
		t.Error("a damaged file: Retry is true")
	}
	if u := unreadable(rmformat.ErrUnsupported{Version: 9}); u.Retry {
		t.Error("an unknown format: Retry is true")
	}
}

// each of the three things a version is made of changes it
func TestVersionChangesWithEachOfItsParts(t *testing.T) {
	base := versionOf(1, "print", rmformat.DeviceRM2)
	if base != versionOf(1, "print", rmformat.DeviceRM2) {
		t.Error("the same three things give two versions")
	}
	for name, other := range map[string]string{
		"the drawing version":         versionOf(2, "print", rmformat.DeviceRM2),
		"the page file's fingerprint": versionOf(1, "print2", rmformat.DeviceRM2),
		"the screen":                  versionOf(1, "print", rmformat.DeviceRMPP),
	} {
		if other == base {
			t.Errorf("%s changed, the version did not", name)
		}
	}
	// and the version a page gets is made with the drawing version of this build
	src := twoPages(t)
	list, _ := PageList(src, nil)
	if list[0].Version != versionOf(DrawingVersion, "print-a", rmformat.DeviceRM2) {
		t.Error("a page's version is not made from DrawingVersion, its fingerprint and its screen")
	}
}

// DrawingVersion must be raised whenever pages look different, because a browser keeps
// a display copy for good under its version (and from DC3 the server does too). This
// test holds a fingerprint of how fixed test pages are drawn today. If it fails, the
// drawing changed: raise DrawingVersion in pages.go, and put the new number and the
// fingerprint printed below in this table. It also fails after an upgrade of the PDF
// library that writes the drawing differently, which is intended.
func TestDrawingVersionIsRaisedWhenTheDrawingChanges(t *testing.T) {
	drawn := map[int]string{
		1: "030f7aaeadfcf8be",
		2: "030f7aaeadfcf8be", // #286: pages whose typed text was missing; none of the pages below
		3: "e4af07db294b48c5", // #131 order of layers, handwriting on letters, the paintbrush
	}
	h := sha256.New()
	for _, name := range []string{"ballpoint_all_colours.rm", "marker_and_brush.rm", "highlighter_all_colours.rm", "Bold_Heading_Bullet_Normal.rm", "Accents_plain.rm", "test_v5.rm"} {
		src := &memSource{notebook: true, details: `{"cPages":{"pages":[{"id":"a"}]}}`, files: map[string][]byte{"a": pageFile(t, name)}, prints: map[string]string{"a": "x"}}
		list, err := PageList(src, nil)
		if err != nil {
			t.Fatal(err)
		}
		b, err := PageCopy(src, nil, "a", list[0].Version)
		if err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		r, err := pdf.NewPdfReader(bytes.NewReader(b))
		if err != nil {
			t.Fatal(err)
		}
		p, _ := r.GetPage(1)
		drawing, _ := p.GetAllContentStreams()
		box, _ := p.GetMediaBox()
		// what sits beside the drawing commands and changes the picture: the opacity of
		// strokes (highlighter, pencil) is kept in the page's graphics states
		states := ""
		if p.Resources != nil && p.Resources.ExtGState != nil {
			states = p.Resources.ExtGState.WriteString()
		}
		fmt.Fprintf(h, "%s\n%.3f %.3f\n%s\n%s\n", name, box.Urx-box.Llx, box.Ury-box.Lly, drawing, states)
	}
	got := hex.EncodeToString(h.Sum(nil))[:16]
	want, known := drawn[DrawingVersion]
	if !known {
		t.Fatalf("DrawingVersion %d has no fingerprint in this test: add  %d: %q", DrawingVersion, DrawingVersion, got)
	}
	if got != want {
		t.Fatalf("the test pages are drawn differently (fingerprint %q, recorded for DrawingVersion %d: %q). Raise DrawingVersion and record:  %d: %q", got, DrawingVersion, want, DrawingVersion+1, got)
	}
}

func TestNotANotebook(t *testing.T) {
	src := twoPages(t)
	src.notebook = false
	if _, err := PageList(src, nil); !errors.Is(err, ErrNotByPage) {
		t.Errorf("page list: %v", err)
	}
	if _, err := PageCopy(src, nil, "a", "x"); !errors.Is(err, ErrNotByPage) {
		t.Errorf("page: %v", err)
	}
}
