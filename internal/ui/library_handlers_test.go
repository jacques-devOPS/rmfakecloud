package ui

import (
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/iotest"

	"github.com/ddvk/rmfakecloud/internal/common"
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/ui/viewmodel"
	"github.com/gin-gonic/gin"
)

// fakeLibrary records what the handlers ask for and answers with err
type fakeLibrary struct {
	ids    []string
	name   *string
	parent *string
	synced int
	err    error
	tree   *viewmodel.DocumentTree
	file   io.Reader // what Export gives
}

func (f *fakeLibrary) UpdateDocuments(uid string, ids []string, name, parent *string) error {
	f.ids, f.name, f.parent = ids, name, parent
	return f.err
}
func (f *fakeLibrary) DeleteDocuments(uid string, ids []string) error { f.ids = ids; return f.err }
func (f *fakeLibrary) EmptyTrash(uid string) error                    { return f.err }
func (f *fakeLibrary) Sync(uid string)                                { f.synced++ }
func (f *fakeLibrary) GetDocumentTree(string) (*viewmodel.DocumentTree, error) {
	return f.tree, nil
}
func (f *fakeLibrary) Export(string, string, string, storage.ExportOption) (io.ReadCloser, error) {
	return io.NopCloser(f.file), nil
}
func (f *fakeLibrary) CreateDocument(string, string, string, io.Reader) (*storage.Document, error) {
	return nil, nil
}
func (f *fakeLibrary) CreateFolder(string, string, string) (*storage.Document, error) {
	return nil, nil
}

func call(f *fakeLibrary, method, url, body string) *httptest.ResponseRecorder {
	gin.SetMode(gin.TestMode)
	app := &ReactAppWrapper{backends: map[common.SyncVersion]backend{common.Sync15: f}}
	r := gin.New()
	g := r.Group("", func(c *gin.Context) {
		c.Set(userIDContextKey, "u")
		c.Set(backendVersionKey, common.Sync15)
	})
	g.GET("documents/:docid", app.getDocument)
	g.PUT("documents", app.updateDocument)
	g.POST("documents/delete", app.deleteDocuments)
	g.DELETE("documents/:docid", app.deleteDocument)
	g.DELETE("trash", app.emptyTrash)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(method, url, strings.NewReader(body)))
	return w
}

func TestUpdateDocumentForms(t *testing.T) {
	// the older single-item form still works; a field left out is unchanged
	f := &fakeLibrary{}
	w := call(f, "PUT", "/documents", `{"documentId":"a","name":" new "}`)
	if w.Code != http.StatusOK || len(f.ids) != 1 || f.ids[0] != "a" || *f.name != "new" || f.parent != nil {
		t.Fatalf("single form: %d %v %v %v", w.Code, f.ids, f.name, f.parent)
	}
	if f.synced != 1 {
		t.Error("the tablet must be told to sync after a change")
	}
	f = &fakeLibrary{}
	w = call(f, "PUT", "/documents", `{"documentIds":["a","b"],"parentId":""}`)
	if w.Code != http.StatusOK || len(f.ids) != 2 || f.parent == nil || *f.parent != "" || f.name != nil {
		t.Fatalf("list form: %d %v %v %v", w.Code, f.ids, f.name, f.parent)
	}
	for _, body := range []string{`{}`, `{"documentIds":["a"],"name":"  "}`, `not json`} {
		if w := call(&fakeLibrary{}, "PUT", "/documents", body); w.Code != http.StatusBadRequest {
			t.Errorf("%s: want 400, got %d", body, w.Code)
		}
	}
}

func TestLibraryErrorCodes(t *testing.T) {
	cases := []struct {
		err  error
		code int
		text string
	}{
		{fmt.Errorf("%w: destination is not a folder", storage.ErrInvalidMove), http.StatusBadRequest, "destination is not a folder"},
		{fmt.Errorf("%w: x", storage.ErrNotFound), http.StatusNotFound, "no longer exists"},
		{fmt.Errorf("disk full"), http.StatusInternalServerError, "failed"},
	}
	for _, c := range cases {
		f := &fakeLibrary{err: c.err}
		for _, req := range [][3]string{
			{"PUT", "/documents", `{"documentIds":["a"],"parentId":"b"}`},
			{"POST", "/documents/delete", `{"documentIds":["a"]}`},
			{"DELETE", "/documents/a", ``},
			{"DELETE", "/trash", ``},
		} {
			w := call(f, req[0], req[1], req[2])
			if w.Code != c.code || !strings.Contains(w.Body.String(), c.text) {
				t.Errorf("%s %s with %v: got %d %s", req[0], req[1], c.err, w.Code, w.Body.String())
			}
		}
		if f.synced != 0 {
			t.Error("no sync after a failed change")
		}
	}
}

// A file that cannot be made is an error, never an empty file with status 200 (#191). The
// file is made while it is read, so the error comes from the first read
func TestDownloadThatCannotBeMadeIsAnError(t *testing.T) {
	for name, file := range map[string]io.Reader{
		"fails at once": iotest.ErrReader(errors.New("the document has no pages")),
		"empty":         strings.NewReader(""),
	} {
		if w := call(&fakeLibrary{file: file}, "GET", "/documents/d", ""); w.Code != http.StatusInternalServerError || w.Body.Len() != 0 {
			t.Errorf("%s: %d with %d bytes, want 500 and none", name, w.Code, w.Body.Len())
		}
	}
	if w := call(&fakeLibrary{file: strings.NewReader("%PDF-1.4 file")}, "GET", "/documents/d", ""); w.Code != http.StatusOK || w.Body.String() != "%PDF-1.4 file" {
		t.Errorf("a good file: %d %q", w.Code, w.Body.String())
	}
}
