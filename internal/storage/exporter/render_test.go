package exporter

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/rmscene"
	"github.com/juruen/rmapi/archive"
	pdf "github.com/unidoc/unipdf/v3/model"
)

type seekCloser struct{ *bytes.Reader }

func (seekCloser) Close() error { return nil }

func renderArchive(t *testing.T, a *MyArchive, out string) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := RenderRmapi(a, &buf); err != nil {
		t.Fatal(err)
	}
	_ = os.WriteFile(filepath.Join(os.TempDir(), out), buf.Bytes(), 0o644)
	r, err := pdf.NewPdfReader(bytes.NewReader(buf.Bytes()))
	if err != nil {
		t.Fatal(err)
	}
	if n, _ := r.GetNumPages(); n != len(a.Pages) {
		t.Fatalf("%s: %d pages, want %d", out, n, len(a.Pages))
	}
	return buf.Bytes()
}

// notebook pages with typed text, lists, inline formatting and strokes
func TestRenderNotebookText(t *testing.T) {
	files := []string{
		"Bold_Heading_Bullet_Normal.rm",
		"Normal_A_stroke_2_layers_v3.3.2.rm",
		"pen_with_shapes_and_text_boxes_bullets.rm",
		"With_SceneInfo_Block.rm",
	}
	for _, dev := range []struct {
		name string
		w, h float64
	}{{"rm2", 1404, 1872}, {"rmpp", 1620, 2160}} {
		a := &MyArchive{ScreenWidth: dev.w, ScreenHeight: dev.h}
		for _, f := range files {
			a.Pages = append(a.Pages, archive.Page{})
			a.Scenes = append(a.Scenes, readScene(t, f))
		}
		out := renderArchive(t, a, "rmfc-text-"+dev.name+".pdf")
		r, _ := pdf.NewPdfReader(bytes.NewReader(out))
		page, _ := r.GetPage(1)
		box, _ := page.GetMediaBox()
		wantW := dev.w * 72 / map[string]float64{"rm2": 226, "rmpp": 229}[dev.name]
		if w := box.Urx - box.Llx; w < wantW-1 || w > wantW+1 {
			t.Errorf("%s: page width %.1f, want %.1f", dev.name, w, wantW)
		}
	}
}

// text highlights and coloured highlighter on a pdf page
func TestRenderPdfHighlights(t *testing.T) {
	bg, err := os.ReadFile(filepath.Join("..", "models", "testdata", "v6", "doc.pdf"))
	if err != nil {
		t.Fatal(err)
	}
	a := &MyArchive{PayloadReader: seekCloser{bytes.NewReader(bg)}}
	a.Pages = []archive.Page{{DocPage: 1}, {DocPage: 2}}
	a.Scenes = []*rmscene.SceneTree{readScene(t, "Wikipedia_highlighted_p1.rm"), readScene(t, "Color_and_tool_v3.14.4.rm")}
	renderArchive(t, a, "rmfc-highlights.pdf")
}
