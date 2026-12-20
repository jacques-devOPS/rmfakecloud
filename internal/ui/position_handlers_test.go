package ui

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/common"
	"github.com/ddvk/rmfakecloud/internal/ui/viewmodel"
	"github.com/gin-gonic/gin"
)

// fakePositions keeps positions in memory
type fakePositions struct{ pages map[string]int }

func (f *fakePositions) GetViewerPosition(uid, docid string) (int, bool, error) {
	p, ok := f.pages[docid]
	return p, ok, nil
}
func (f *fakePositions) SetViewerPosition(uid, docid string, page int) error {
	f.pages[docid] = page
	return nil
}
func (f *fakePositions) KeepViewerPositions(uid string, keep func(string) bool) error {
	for id := range f.pages {
		if !keep(id) {
			delete(f.pages, id)
		}
	}
	return nil
}

func callPositions(lib *fakeLibrary, pos *fakePositions, method, url, body string) *httptest.ResponseRecorder {
	gin.SetMode(gin.TestMode)
	app := &ReactAppWrapper{backends: map[common.SyncVersion]backend{common.Sync15: lib}, positions: pos}
	r := gin.New()
	g := r.Group("", func(c *gin.Context) {
		c.Set(userIDContextKey, "u")
		c.Set(backendVersionKey, common.Sync15)
	})
	g.GET("documents/:docid/position", app.getViewerPosition)
	g.PUT("documents/:docid/position", app.setViewerPosition)
	g.POST("documents/delete", app.deleteDocuments)
	g.DELETE("trash", app.emptyTrash)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(method, url, strings.NewReader(body)))
	return w
}

func TestViewerPositionRoutes(t *testing.T) {
	lib := &fakeLibrary{}
	pos := &fakePositions{pages: map[string]int{}}
	if w := callPositions(lib, pos, "GET", "/documents/d1/position", ""); w.Code != http.StatusOK || w.Body.String() != `{"page":0}` {
		t.Fatalf("none kept: %d %s", w.Code, w.Body)
	}
	if w := callPositions(lib, pos, "PUT", "/documents/d1/position", `{"page":31}`); w.Code != http.StatusOK {
		t.Fatalf("put: %d %s", w.Code, w.Body)
	}
	if w := callPositions(lib, pos, "GET", "/documents/d1/position", ""); w.Body.String() != `{"page":31}` {
		t.Fatalf("get: %s", w.Body)
	}
	for _, body := range []string{`{"page":0}`, `{"page":-2}`, `{}`, `nope`} {
		if w := callPositions(lib, pos, "PUT", "/documents/d1/position", body); w.Code != http.StatusBadRequest {
			t.Errorf("put %s: %d, want 400", body, w.Code)
		}
	}
	// saving a position is not a library change: the tablet is not told to sync
	if lib.synced != 0 {
		t.Errorf("tablet told to sync %d times", lib.synced)
	}
}

func TestDeleteForgetsViewerPositions(t *testing.T) {
	kept := &viewmodel.Document{ID: "kept"}
	inFolder := &viewmodel.Document{ID: "inside"}
	trashed := &viewmodel.Document{ID: "trashed"}
	lib := &fakeLibrary{tree: &viewmodel.DocumentTree{
		Entries: []viewmodel.Entry{kept, &viewmodel.Directory{ID: "folder", Entries: []viewmodel.Entry{inFolder}}},
		Trash:   []viewmodel.Entry{trashed},
	}}
	pos := &fakePositions{pages: map[string]int{"kept": 2, "inside": 3, "trashed": 4, "gone": 5}}
	if w := callPositions(lib, pos, "POST", "/documents/delete", `{"documentIds":["gone"]}`); w.Code != http.StatusOK {
		t.Fatalf("delete: %d %s", w.Code, w.Body)
	}
	if _, ok := pos.pages["gone"]; ok {
		t.Error("the deleted document's position is still kept")
	}
	for _, id := range []string{"kept", "inside", "trashed"} {
		if _, ok := pos.pages[id]; !ok {
			t.Errorf("%s's position was dropped", id)
		}
	}
}
