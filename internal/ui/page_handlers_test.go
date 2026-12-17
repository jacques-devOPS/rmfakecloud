package ui

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/common"
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/storage/models"
	"github.com/gin-gonic/gin"
)

// fakePages is a sync 1.5 storage that knows one notebook, "nb", with a readable page
// "p1" (version "v1") and a page "bad" that cannot be read; "pdf" has a document file
type fakePages struct{ blobHandler }

func (fakePages) PageList(uid, docid string) ([]models.PageEntry, error) {
	switch docid {
	case "nb":
		return []models.PageEntry{{ID: "p1", Width: 447.29, Height: 596.39, Version: "v1"}, {ID: "bad", Width: 447.29, Height: 596.39, Version: "v2", Unreadable: true}}, nil
	case "pdf":
		return nil, models.ErrNotByPage
	}
	return nil, storage.ErrNotFound
}

func (fakePages) PageCopy(uid, docid, pageID, version string) ([]byte, error) {
	switch {
	case docid == "pdf":
		return nil, models.ErrNotByPage
	case docid != "nb":
		return nil, storage.ErrNotFound
	case pageID == "bad":
		return nil, &models.PageUnreadableError{Reason: "unknown format"}
	case pageID != "p1":
		return nil, models.ErrPageNotFound
	case version != "v1":
		return nil, models.ErrPageChanged
	}
	return []byte("%PDF-1.7 one page"), nil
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
	want := `{"byPage":true,"pages":[{"id":"p1","width":447.29,"height":596.39,"version":"v1"},{"id":"bad","width":447.29,"height":596.39,"version":"v2","unreadable":true}]}`
	if w.Code != http.StatusOK || w.Body.String() != want {
		t.Errorf("notebook: %d %s", w.Code, w.Body)
	}
	if got := w.Header().Get("Cache-Control"); got != "no-store" {
		t.Errorf("the page list may be kept by a browser: Cache-Control %q", got)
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
}

func TestPageCopyRoute(t *testing.T) {
	w := callPages(common.Sync15, "/documents/nb/pages/p1?v=v1")
	if w.Code != http.StatusOK || w.Body.String() != "%PDF-1.7 one page" || w.Header().Get("Content-Type") != "application/pdf" {
		t.Fatalf("page: %d %q %q", w.Code, w.Header().Get("Content-Type"), w.Body)
	}
	if got := w.Header().Get("Cache-Control"); !strings.Contains(got, "immutable") || !strings.Contains(got, "private") {
		t.Errorf("a successful answer: Cache-Control %q, want private and immutable", got)
	}
	for url, want := range map[string]int{
		"/documents/nb/pages/p1":        http.StatusBadRequest,          // no version
		"/documents/nb/pages/p1?v=old":  http.StatusConflict,            // the page has changed
		"/documents/nb/pages/nope?v=v1": http.StatusNotFound,            // unknown page
		"/documents/nope/pages/p1?v=v1": http.StatusNotFound,            // unknown document
		"/documents/pdf/pages/p1?v=v1":  http.StatusNotFound,            // not shown page by page
		"/documents/nb/pages/bad?v=v2":  http.StatusUnprocessableEntity, // cannot be read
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
	if w := callPages(common.Sync10, "/documents/nb/pages/p1?v=v1"); w.Code != http.StatusNotFound {
		t.Errorf("sync 1.0: %d, want 404", w.Code)
	}
}
