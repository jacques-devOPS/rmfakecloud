package display

import (
	"go/parser"
	"go/token"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

const module = "github.com/ddvk/rmfakecloud/"

// deps asks Go for everything the named packages depend on, directly or through other
// packages (test files not counted), and returns those of this repository.
func deps(t *testing.T, patterns ...string) []string {
	t.Helper()
	cmd := exec.Command("go", append([]string{"list", "-deps"}, patterns...)...)
	cmd.Dir = "../.." // the repository's root
	out, err := cmd.Output()
	if err != nil {
		t.Fatalf("go list: %v", err)
	}
	var own []string
	for _, p := range strings.Fields(string(out)) {
		if strings.HasPrefix(p, module) {
			own = append(own, strings.TrimPrefix(p, module))
		}
	}
	if len(own) == 0 {
		t.Fatalf("go list %v found no package of this repository", patterns)
	}
	return own
}

// The rule of docs/START-HERE.md, "Storing and display", one way: the display code may
// depend, directly or through other packages, only on the doorway, the page file
// formats and the drawing code. Anything else of this repository is refused: a new
// dependency of display is a decision, and this list is where it is taken. In
// particular nothing that knows how documents are synced or stored may be here.
func TestDisplayDependsOnlyOnWhatItMay(t *testing.T) {
	allowed := map[string]string{
		"internal/display":          "itself",
		"internal/doorway":          "the doorway: all display may ask about a stored document",
		"internal/crash":            "a crash turned into an error (imports nothing of this repository)",
		"internal/rmformat":         "the tablet's page file formats",
		"internal/rmscene":          "the tablet's page file formats (firmware 3.x)",
		"internal/storage/exporter": "the drawing code (display code, in upstream's folder for it)",
	}
	for _, p := range deps(t, "./internal/display/...") {
		if _, ok := allowed[p]; !ok {
			t.Errorf("internal/display depends on %s, which is not on the list of what display may use (docs/START-HERE.md, \"Storing and display\")", p)
		}
	}
}

// The other way: the storing code and the doorway never depend on the display code. (The
// older export, which the storing packages still call, is the drawing code, not this
// package; docs/START-HERE.md names it as not yet in line.)
func TestStoringDoesNotDependOnDisplay(t *testing.T) {
	for _, storing := range []string{"./internal/storage/...", "./internal/app/hub/...", "./internal/doorway/..."} {
		for _, p := range deps(t, storing) {
			if p == "internal/display" || strings.HasPrefix(p, "internal/display/") || p == "internal/ui" || strings.HasPrefix(p, "internal/ui/") {
				t.Errorf("%s depends on %s: storing must not depend on display or on the web interface", storing, p)
			}
		}
	}
}

// internal/app is upstream's package for two things: it holds the tablet's sync routes,
// and it puts the server together (app.go), which is where the web interface is wired
// in. So the package as a whole depends on the web interface; the files with the
// tablet's routes must not import it or the display code themselves.
func TestTabletRoutesDoNotImportDisplay(t *testing.T) {
	dir := "../app"
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	checked := 0
	for _, e := range entries {
		name := e.Name()
		if e.IsDir() || !strings.HasSuffix(name, ".go") || strings.HasSuffix(name, "_test.go") || name == "app.go" {
			continue
		}
		f, err := parser.ParseFile(token.NewFileSet(), filepath.Join(dir, name), nil, parser.ImportsOnly)
		if err != nil {
			t.Fatal(err)
		}
		checked++
		for _, imp := range f.Imports {
			p, _ := strconv.Unquote(imp.Path.Value)
			if p == module+"internal/display" || p == module+"internal/ui" || strings.HasPrefix(p, module+"internal/ui/") {
				t.Errorf("internal/app/%s imports %s: the tablet's routes must not depend on display or on the web interface", name, p)
			}
		}
	}
	if checked == 0 {
		t.Fatal("no file checked")
	}
}

// The doorway imports nothing of this repository, so that neither side reaches the
// other through it.
func TestTheDoorwayImportsNothing(t *testing.T) {
	for _, p := range deps(t, "./internal/doorway/...") {
		if p != "internal/doorway" {
			t.Errorf("internal/doorway depends on %s; it must import nothing of this repository", p)
		}
	}
}
