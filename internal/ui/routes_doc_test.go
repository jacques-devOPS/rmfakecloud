package ui

import (
	"os"
	"regexp"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

// TestWebAPIDocumented keeps docs/web-api.md and the /ui/api routes in step: it
// fails when a registered route is missing from the doc, and when the doc names a
// route that is not registered. Routes appear in the doc as `METHOD /path`, with
// gin's parameter syntax.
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

	registered := map[string]bool{}
	for _, r := range router.Routes() {
		if strings.HasPrefix(r.Path, "/ui/api") {
			registered[r.Method+" "+r.Path] = true
		}
	}
	if len(registered) == 0 {
		t.Fatal("no /ui/api routes registered")
	}
	for route := range registered {
		if !strings.Contains(text, "`"+route+"`") {
			t.Errorf("route `%s` is not documented in docs/web-api.md", route)
		}
	}

	named := regexp.MustCompile("`((?:GET|POST|PUT|DELETE|HEAD) /ui/api[^`]*)`")
	for _, m := range named.FindAllStringSubmatch(text, -1) {
		if !registered[m[1]] {
			t.Errorf("docs/web-api.md names `%s`, which is not registered", m[1])
		}
	}
}
