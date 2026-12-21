package ui

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/storage/fs"
	"github.com/gin-gonic/gin"
)

// fakeUISettings keeps settings in memory, per user
type fakeUISettings struct{ by map[string][]byte }

func (f *fakeUISettings) GetUISettings(uid string) ([]byte, bool, error) {
	b, ok := f.by[uid]
	return b, ok, nil
}
func (f *fakeUISettings) SetUISettings(uid string, data []byte) error {
	f.by[uid] = data
	return nil
}

func callUISettings(store *fakeUISettings, uid, method, body string) *httptest.ResponseRecorder {
	gin.SetMode(gin.TestMode)
	app := &ReactAppWrapper{uiSettings: store}
	r := gin.New()
	g := r.Group("", func(c *gin.Context) { c.Set(userIDContextKey, uid) })
	g.GET("ui-settings", app.getUISettings)
	g.PUT("ui-settings", app.setUISettings)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(method, "/ui-settings", strings.NewReader(body)))
	return w
}

func TestUISettingsRoutes(t *testing.T) {
	store := &fakeUISettings{by: map[string][]byte{}}
	if w := callUISettings(store, "u", "GET", ""); w.Code != http.StatusNoContent {
		t.Fatalf("none kept: %d", w.Code)
	}
	body := `{"use":"lab","preset":{"format":"rmfakecloud-ui-lab/4"}}`
	if w := callUISettings(store, "u", "PUT", body); w.Code != http.StatusOK {
		t.Fatalf("put: %d %s", w.Code, w.Body)
	}
	if w := callUISettings(store, "u", "GET", ""); w.Code != http.StatusOK || w.Body.String() != body {
		t.Fatalf("read back: %d %s", w.Code, w.Body)
	}
	// per user: another user has none
	if w := callUISettings(store, "v", "GET", ""); w.Code != http.StatusNoContent {
		t.Fatalf("other user: %d", w.Code)
	}
	// not an object, too large: refused, nothing changed
	for _, bad := range []string{`[1,2]`, `"x"`, `not json`, `null`} {
		if w := callUISettings(store, "u", "PUT", bad); w.Code != http.StatusBadRequest {
			t.Fatalf("%s: %d", bad, w.Code)
		}
	}
	big := `{"a":"` + strings.Repeat("x", fs.MaxUISettings) + `"}`
	if w := callUISettings(store, "u", "PUT", big); w.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("too large: %d", w.Code)
	}
	if string(store.by["u"]) != body {
		t.Fatal("a refused body changed the settings")
	}
}
