package ui

import (
	"os"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

// TestWebAPIDocumented fails when a /ui/api route is missing from docs/web-api.md.
// Each route must appear there as `METHOD /path`, with gin's parameter syntax.
func TestWebAPIDocumented(t *testing.T) {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	app := &ReactAppWrapper{prefix: "/assets"}
	app.RegisterRoutes(router)

	doc, err := os.ReadFile("../../docs/web-api.md")
	if err != nil {
		t.Fatal(err)
	}
	text := string(doc)

	n := 0
	for _, r := range router.Routes() {
		if !strings.HasPrefix(r.Path, "/ui/api") {
			continue
		}
		n++
		key := "`" + r.Method + " " + r.Path + "`"
		if !strings.Contains(text, key) {
			t.Errorf("route %s is not documented in docs/web-api.md", key)
		}
	}
	if n == 0 {
		t.Fatal("no /ui/api routes registered")
	}
}
