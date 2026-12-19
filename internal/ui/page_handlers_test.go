package ui

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/common"
	"github.com/ddvk/rmfakecloud/internal/display"
	"github.com/ddvk/rmfakecloud/internal/doorway"
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/gin-gonic/gin"
)

// fakePages is a sync 1.5 storage that knows one notebook, "nb", with a readable page
// "p1" and a page "bad" whose file cannot be read; "pdf" has a document file
type fakePages struct{ blobHandler }

type fakeSource struct {
	notebook   bool
	noPages    bool // a notebook whose page order is empty
	storeFails bool // the storage cannot give a page file
	noContent  bool // the storage cannot give the .content file
	files      map[string][]byte
}

func (s fakeSource) IsNotebook() bool { return s.notebook }
func (s fakeSource) ContentFile() ([]byte, error) {
	if s.noContent {
		return nil, errors.New("disk error at /some/path")
	}
	if s.noPages {
		return []byte(`{"cPages":{"pages":[]}}`), nil
	}
	return []byte(`{"cPages":{"pages":[{"id":"p1"},{"id":"bad"}]}}`), nil
}
func (s fakeSource) PageFile(id string) ([]byte, bool, error) {
	if s.storeFails {
		return nil, true, errors.New("disk error at /some/path")
	}
	b, ok := s.files[id]
	return b, ok, nil
}
func (s fakeSource) PageFingerprint(id string) string { return "print-" + id }

// the route tests keep nothing; keeping is tested in internal/display and
// internal/storage/fs
func (fakePages) DisplayCopies(uid string) doorway.CopyStore { return nil }

func (fakePages) PageSource(uid, docid string) (doorway.PageSource, error) {
	switch docid {
	case "nb":
		page, err := os.ReadFile(filepath.Join("..", "rmformat", "testdata", "ballpoint_all_colours.rm"))
		if err != nil {
			return nil, err
		}
		bad := append([]byte("reMarkable .lines file, version=9          "), make([]byte, 64)...)
		return fakeSource{notebook: true, files: map[string][]byte{"p1": page, "bad": bad}}, nil
	case "empty":
		return fakeSource{notebook: true, noPages: true}, nil
	case "broken":
		return fakeSource{notebook: true, storeFails: true}, nil
	case "nocontent":
		return fakeSource{notebook: true, noContent: true}, nil
	case "pdf":
		return fakeSource{}, nil
	}
	return nil, storage.ErrNotFound
}

// the page list of "nb", as the route gives it
func listOf(t *testing.T) []display.PageEntry {
	t.Helper()
	w := callPages(common.Sync15, "/documents/nb/pages")
	var body struct {
		ByPage bool
		Pages  []display.PageEntry
	}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil || !body.ByPage || len(body.Pages) != 2 {
		t.Fatalf("page list: %d %s (%v)", w.Code, w.Body, err)
	}
	return body.Pages
}

func callPages(version common.SyncVersion, url string) *httptest.ResponseRecorder {
	gin.SetMode(gin.TestMode)
	app := &ReactAppWrapper{backends: map[common.SyncVersion]backend{
		common.Sync15: &backend15{blobHandler: fakePages{}},
		common.Sync10: &backend10{},
	}}
	r := gin.New()
	g := r.Group("", func(c *gin.Context) {
		c.Set(userIDContextKey, "u")
		c.Set(backendVersionKey, version)
	})
	g.GET("documents/:docid/pages", app.getPageList)
	g.GET("documents/:docid/pages/:pageid", app.getPageCopy)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest("GET", url, nil))
	return w
}

func TestPageListRoute(t *testing.T) {
	w := callPages(common.Sync15, "/documents/nb/pages")
	if w.Code != http.StatusOK {
		t.Fatalf("notebook: %d %s", w.Code, w.Body)
	}
	if got := w.Header().Get("Cache-Control"); got != "no-store" {
		t.Errorf("the page list may be kept by a browser: Cache-Control %q", got)
	}
	list := listOf(t)
	if list[0].ID != "p1" || list[0].Unreadable || list[0].Version == "" || list[0].Width < 400 || list[0].Height < 500 {
		t.Errorf("first line: %+v", list[0])
	}
	if list[1].ID != "bad" || !list[1].Unreadable {
		t.Errorf("second line: %+v", list[1])
	}
	// the names the viewer reads
	for _, key := range []string{`"byPage":true`, `"pages":[`, `"id":"p1"`, `"width":`, `"height":`, `"version":"`, `"unreadable":true`} {
		if !strings.Contains(w.Body.String(), key) {
			t.Errorf("no %s in %s", key, w.Body)
		}
	}
	// a document with a document file, and every document of a sync 1.0 user: today's flow
	for name, w := range map[string]*httptest.ResponseRecorder{
		"pdf":      callPages(common.Sync15, "/documents/pdf/pages"),
		"sync 1.0": callPages(common.Sync10, "/documents/nb/pages"),
	} {
		if w.Code != http.StatusOK || w.Body.String() != `{"byPage":false}` {
			t.Errorf("%s: %d %s", name, w.Code, w.Body)
		}
	}
	if w := callPages(common.Sync15, "/documents/nope/pages"); w.Code != http.StatusNotFound {
		t.Errorf("unknown document: %d", w.Code)
	}
	// a notebook without a page: byPage true and an empty list, never a missing "pages"
	if w := callPages(common.Sync15, "/documents/empty/pages"); w.Code != http.StatusOK || w.Body.String() != `{"byPage":true,"pages":[]}` {
		t.Errorf("notebook without a page: %d %s", w.Code, w.Body)
	}
}

// the storage cannot give the page file: the server's fault, 500, and the cause (which
// may name a path) stays in the log
func TestPageCopyRouteWhenTheStoreFails(t *testing.T) {
	list := callPages(common.Sync15, "/documents/broken/pages")
	if list.Code != http.StatusOK || !strings.Contains(list.Body.String(), `"unreadable":true`) {
		t.Fatalf("page list: %d %s", list.Code, list.Body)
	}
	var body struct{ Pages []display.PageEntry }
	json.Unmarshal(list.Body.Bytes(), &body)
	w := callPages(common.Sync15, "/documents/broken/pages/p1?v="+body.Pages[0].Version)
	if w.Code != http.StatusInternalServerError || w.Header().Get("Cache-Control") != "no-store" {
		t.Errorf("got %d, Cache-Control %q; want 500 and no-store", w.Code, w.Header().Get("Cache-Control"))
	}
	if strings.Contains(w.Body.String(), "/some/path") || !strings.Contains(w.Body.String(), `"error"`) {
		t.Errorf("the answer names the cause or has no reason: %s", w.Body)
	}
}

// the same for the page list when the document's .content file cannot be loaded
func TestPageListRouteWhenTheStoreFails(t *testing.T) {
	w := callPages(common.Sync15, "/documents/nocontent/pages")
	if w.Code != http.StatusInternalServerError || w.Header().Get("Cache-Control") != "no-store" {
		t.Errorf("got %d, Cache-Control %q; want 500 and no-store", w.Code, w.Header().Get("Cache-Control"))
	}
	if strings.Contains(w.Body.String(), "/some/path") || !strings.Contains(w.Body.String(), `"error"`) {
		t.Errorf("the answer names the cause or has no reason: %s", w.Body)
	}
}

// the page routes take whichever backend can open documents for display; they are not
// told which way of syncing that is. A sync 1.0 backend that could would be used as is.
type pagesFor10 struct {
	backend
	fakePages
}

func TestPageRoutesDoNotKnowTheWayOfSyncing(t *testing.T) {
	gin.SetMode(gin.TestMode)
	app := &ReactAppWrapper{backends: map[common.SyncVersion]backend{common.Sync10: pagesFor10{}}}
	r := gin.New()
	g := r.Group("", func(c *gin.Context) {
		c.Set(userIDContextKey, "u")
		c.Set(backendVersionKey, common.Sync10)
	})
	g.GET("documents/:docid/pages", app.getPageList)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest("GET", "/documents/nb/pages", nil))
	if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), `"byPage":true`) {
		t.Errorf("a sync 1.0 backend with a page source: %d %s", w.Code, w.Body)
	}
}

func TestPageCopyRoute(t *testing.T) {
	list := listOf(t)
	good, bad := list[0].Version, list[1].Version
	w := callPages(common.Sync15, "/documents/nb/pages/p1?v="+good)
	if w.Code != http.StatusOK || !strings.HasPrefix(w.Body.String(), "%PDF-") || w.Header().Get("Content-Type") != "application/pdf" {
		t.Fatalf("page: %d %q %.20q", w.Code, w.Header().Get("Content-Type"), w.Body)
	}
	if got := w.Header().Get("Cache-Control"); !strings.Contains(got, "immutable") || !strings.Contains(got, "private") {
		t.Errorf("a successful answer: Cache-Control %q, want private and immutable", got)
	}
	for url, want := range map[string]int{
		"/documents/nb/pages/p1":             http.StatusBadRequest,          // no version
		"/documents/nb/pages/p1?v=old":       http.StatusConflict,            // the page has changed
		"/documents/nb/pages/nope?v=" + good: http.StatusNotFound,            // unknown page
		"/documents/nope/pages/p1?v=" + good: http.StatusNotFound,            // unknown document
		"/documents/pdf/pages/p1?v=" + good:  http.StatusNotFound,            // not shown page by page
		"/documents/nb/pages/bad?v=" + bad:   http.StatusUnprocessableEntity, // cannot be read
	} {
		w := callPages(common.Sync15, url)
		if w.Code != want {
			t.Errorf("%s: %d, want %d", url, w.Code, want)
		}
		// only a successful answer may be kept by a browser
		if got := w.Header().Get("Cache-Control"); got != "no-store" {
			t.Errorf("%s: Cache-Control %q, want no-store", url, got)
		}
		if !strings.Contains(w.Body.String(), `"error"`) {
			t.Errorf("%s: no reason in %s", url, w.Body)
		}
	}
	if w := callPages(common.Sync10, "/documents/nb/pages/p1?v="+good); w.Code != http.StatusNotFound {
		t.Errorf("sync 1.0: %d, want 404", w.Code)
	}
}
