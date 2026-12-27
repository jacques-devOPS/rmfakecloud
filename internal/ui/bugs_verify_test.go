package ui

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/app/hub"
	"github.com/ddvk/rmfakecloud/internal/config"
	"github.com/ddvk/rmfakecloud/internal/model"
	"github.com/ddvk/rmfakecloud/internal/screenshare"
	"github.com/ddvk/rmfakecloud/internal/storage/fs"
	"github.com/gin-gonic/gin"
)

// verifyApp builds a web app on a temporary data folder with one user "a@b.c"
// (password "pw") holding a WebDAV integration with password "s3cret".
func verifyApp(t *testing.T) (*ReactAppWrapper, *config.Config) {
	t.Helper()
	gin.SetMode(gin.TestMode)
	cfg := &config.Config{DataDir: t.TempDir(), JWTSecretKey: []byte("test-secret")}
	store := fs.NewStorage(cfg)
	u, err := model.NewUser("a@b.c", "pw")
	if err != nil {
		t.Fatal(err)
	}
	u.Integrations = []model.IntegrationConfig{{ID: "i1", Provider: "webdav", Name: "dav", Password: "s3cret"}}
	if err := store.RegisterUser(u); err != nil {
		t.Fatal(err)
	}
	return &ReactAppWrapper{cfg: cfg, userStorer: store, h: hub.NewHub(), roomManager: screenshare.NewRoomManager()}, cfg
}

// serve runs one request as user uid through h, with panic recovery like gin.Default.
func serve(uid, method, path, route string, h gin.HandlerFunc, body string) *httptest.ResponseRecorder {
	r := gin.New()
	r.Use(gin.Recovery())
	r.Handle(method, route, func(c *gin.Context) {
		if uid != "" {
			c.Set(userIDContextKey, uid)
			c.Set(browserIDContextKey, "browser-1")
			c.Set(AdminRole, true)
		}
	}, h)
	w := httptest.NewRecorder()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	return w
}

// #133 item 1: the profile answer must not carry the password hash or integration secrets.
func TestBug133_ProfileAnswerHasNoSecrets(t *testing.T) {
	app, _ := verifyApp(t)
	w := serve("a@b.c", "POST", "/profile", "/profile", app.changePassword,
		`{"userid":"a@b.c","currentPassword":"pw","newPassword":""}`)
	if w.Code != http.StatusOK {
		t.Fatalf("status %d: %s", w.Code, w.Body)
	}
	if b := w.Body.String(); strings.Contains(b, "$argon2id$") || strings.Contains(b, "s3cret") {
		t.Errorf("profile answer contains the password hash or an integration password: %s", b)
	}
}

// #133 item 2: the integration list must not send stored passwords to the browser.
func TestBug133_IntegrationListHasNoSecrets(t *testing.T) {
	app, _ := verifyApp(t)
	w := serve("a@b.c", "GET", "/integrations", "/integrations", app.listIntegrations, "")
	if strings.Contains(w.Body.String(), "s3cret") {
		t.Errorf("integration list contains the stored password: %s", w.Body)
	}
}

// #133 item 3: a room of another user must not be readable.
func TestBug133_ScreenshareRoomOfOtherUser(t *testing.T) {
	app, _ := verifyApp(t)
	room := app.roomManager.CreateRoom("owner@x", "tablet-1")
	w := serve("a@b.c", "GET", "/room/"+room.RoomID, "/room/:roomId", app.screenshareGetRoom, "")
	if w.Code != http.StatusNotFound {
		t.Errorf("another user's room answered %d: %s", w.Code, w.Body)
	}
}

// #133 item 4: an answer whose payload is not an object must be refused, not panic.
func TestBug133_AnswerNonObjectPayload(t *testing.T) {
	app, _ := verifyApp(t)
	room := app.roomManager.CreateRoom("a@b.c", "tablet-1")
	w := serve("a@b.c", "POST", "/room/"+room.RoomID+"/answer", "/room/:roomId/answer", app.screenshareSendAnswer,
		`{"payload":null,"targetClientId":"tablet-1"}`)
	if w.Code != http.StatusBadRequest {
		t.Errorf("payload null answered %d (500 = handler panicked)", w.Code)
	}
}

// #133 item 5: creating a user that exists must be refused, not overwrite it.
func TestBug133_CreateUserRefusesExisting(t *testing.T) {
	app, _ := verifyApp(t)
	w := serve("admin", "POST", "/users", "/users", app.createUser,
		`{"userid":"a@b.c","email":"a@b.c","newpassword":"other"}`)
	if w.Code == http.StatusCreated {
		u, _ := app.userStorer.GetUser("a@b.c")
		t.Errorf("existing user was replaced (201); integrations now %d (was 1)", len(u.Integrations))
	}
}

// #133 item 7: the first sign-in with an email that sanitising changes must succeed.
func TestBug133_FirstLoginWithSanitisedEmail(t *testing.T) {
	gin.SetMode(gin.TestMode)
	cfg := &config.Config{DataDir: t.TempDir(), JWTSecretKey: []byte("test-secret"), CreateFirstUser: true}
	app := &ReactAppWrapper{cfg: cfg, userStorer: fs.NewStorage(cfg)}
	w := serve("", "POST", "/login", "/login", app.login, `{"email":"first-last@x.com","password":"pw"}`)
	if w.Code != http.StatusOK {
		users, _ := app.userStorer.GetUsers()
		ids := []string{}
		for _, u := range users {
			ids = append(ids, u.ID)
		}
		b, _ := json.Marshal(ids)
		t.Errorf("first sign-in answered %d; users created: %s", w.Code, b)
	}
}
