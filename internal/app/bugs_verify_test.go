package app

import (
	"bytes"
	"encoding/json"
	"image"
	"image/png"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/app/hub"
	"github.com/ddvk/rmfakecloud/internal/common"
	"github.com/ddvk/rmfakecloud/internal/config"
	"github.com/ddvk/rmfakecloud/internal/model"
	"github.com/ddvk/rmfakecloud/internal/storage/fs"
	"github.com/gin-gonic/gin"
)

// verifyApp builds a device API app on a temporary data folder with user "u"
// holding a webhook integration "w1" that posts to webhookURL.
func verifyApp(t *testing.T, webhookURL string) *App {
	t.Helper()
	gin.SetMode(gin.TestMode)
	cfg := &config.Config{DataDir: t.TempDir(), JWTSecretKey: []byte("test-secret"), StorageURL: "https://example.invalid"}
	store := fs.NewStorage(cfg)
	u, err := model.NewUser("u", "pw")
	if err != nil {
		t.Fatal(err)
	}
	u.Integrations = []model.IntegrationConfig{{ID: "w1", Provider: "webhook", Name: "hook", Endpoint: webhookURL}}
	if err := store.RegisterUser(u); err != nil {
		t.Fatal(err)
	}
	return &App{cfg: cfg, docStorer: store, userStorer: store, metaStorer: store, blobStorer: store, hub: hub.NewHub()}
}

// serve runs one request as device "d1" of user "u", with recovery like gin.Default.
func serve(method, route, path string, h gin.HandlerFunc, contentType string, body []byte) *httptest.ResponseRecorder {
	r := gin.New()
	r.Use(gin.Recovery())
	r.Handle(method, route, func(c *gin.Context) {
		c.Set(userIDKey, "u")
		c.Set(deviceIDKey, "d1")
		c.Set(syncVersionKey, common.Sync15)
	}, h)
	w := httptest.NewRecorder()
	req := httptest.NewRequest(method, path, bytes.NewReader(body))
	req.Header.Set("Content-Type", contentType)
	r.ServeHTTP(w, req)
	return w
}

// #136 item 1: a v1 upload without "meta" must be refused, not panic.
func TestBug136_V1UploadWithoutMeta(t *testing.T) {
	app := verifyApp(t, "")
	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	fw, _ := mw.CreateFormFile("file", "a.pdf")
	fw.Write([]byte("%PDF-1.4\n%%EOF\n"))
	mw.Close()
	w := serve("POST", "/doc/v1/files", "/doc/v1/files", app.uploadDoc, mw.FormDataContentType(), body.Bytes())
	if w.Code != http.StatusBadRequest {
		t.Errorf("upload without meta answered %d (500 = handler panicked)", w.Code)
	}
}

// #136 item 2: an upload request with an empty ID must get one clean answer.
func TestBug136_UploadRequestEmptyID(t *testing.T) {
	app := verifyApp(t, "")
	w := serve("PUT", "/upload/request", "/upload/request", app.uploadRequest, "application/json", []byte(`[{"ID":""}]`))
	var v interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &v); err != nil {
		t.Errorf("answer %d is not one JSON value (%v): %s", w.Code, err, w.Body)
	}
}

// #136 item 3: messaging "data" that is not JSON must be refused.
func TestBug136_MessagingBadDataRefused(t *testing.T) {
	hits := 0
	hook := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits++
		w.Write([]byte("msg-1"))
	}))
	defer hook.Close()
	app := verifyApp(t, hook.URL)

	var img bytes.Buffer
	png.Encode(&img, image.NewGray(image.Rect(0, 0, 2, 2)))
	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	fw, _ := mw.CreateFormFile("attachment", "a.png")
	fw.Write(img.Bytes())
	mw.WriteField("data", "this is not json")
	mw.Close()

	w := serve("POST", "/message/:integrationid", "/message/w1", app.integrationsSendMessage, mw.FormDataContentType(), body.Bytes())
	if w.Code != http.StatusBadRequest {
		t.Errorf("bad data answered %d, webhook called %d time(s): %s", w.Code, hits, strings.TrimSpace(w.Body.String()))
	}
}
