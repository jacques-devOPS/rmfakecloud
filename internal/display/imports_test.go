package display

import (
	"go/parser"
	"go/token"
	"os"
	"strconv"
	"strings"
	"testing"
)

// The rule of docs/START-HERE.md, "Storing and display": the display code reads stored
// documents only through storage.PageSource. It must not import the packages that know
// how documents are synced and stored, so that a change there cannot reach the viewer.
func TestDisplayDoesNotImportTheSyncCode(t *testing.T) {
	forbidden := []string{
		"github.com/ddvk/rmfakecloud/internal/storage/models", // sync 1.5: hash tree, documents
		"github.com/ddvk/rmfakecloud/internal/storage/fs",     // the file store
		"github.com/ddvk/rmfakecloud/internal/app",            // the tablet's routes, the hub
		"github.com/ddvk/rmfakecloud/internal/ui",             // the web routes
	}
	entries, err := os.ReadDir(".")
	if err != nil {
		t.Fatal(err)
	}
	checked := 0
	for _, e := range entries {
		// test files may use anything; the rule is for the code that ships
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".go") || strings.HasSuffix(e.Name(), "_test.go") {
			continue
		}
		f, err := parser.ParseFile(token.NewFileSet(), e.Name(), nil, parser.ImportsOnly)
		if err != nil {
			t.Fatal(err)
		}
		checked++
		for _, imp := range f.Imports {
			p, _ := strconv.Unquote(imp.Path.Value)
			for _, bad := range forbidden {
				if p == bad || strings.HasPrefix(p, bad+"/") {
					t.Errorf("%s imports %s: display must read stored documents through storage.PageSource only", e.Name(), p)
				}
			}
		}
	}
	if checked == 0 {
		t.Fatal("no file checked")
	}
}
