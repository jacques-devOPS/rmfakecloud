package exporter

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/rmscene"
)

func readScene(t *testing.T, name string) *rmscene.SceneTree {
	t.Helper()
	f, err := os.Open(filepath.Join("testdata", name))
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	tree, err := rmscene.ReadSceneTree(f)
	if err != nil {
		t.Fatal(err)
	}
	return tree
}

type styledLine struct {
	style rmscene.ParagraphStyle
	text  string
}

// formatted mirrors rmscene's test helper: <b>/<i> around inline formatting
func formatted(paras []textParagraph) []styledLine {
	var out []styledLine
	for _, p := range paras {
		var sb strings.Builder
		bold, italic := false, false
		for _, c := range p.chars {
			if c.deleted {
				continue
			}
			if c.italic != italic && italic {
				sb.WriteString("</i>")
			}
			if c.bold != bold && bold {
				sb.WriteString("</b>")
			}
			if c.bold != bold && c.bold {
				sb.WriteString("<b>")
			}
			if c.italic != italic && c.italic {
				sb.WriteString("<i>")
			}
			bold, italic = c.bold, c.italic
			sb.WriteRune(c.r)
		}
		if italic {
			sb.WriteString("</i>")
		}
		if bold {
			sb.WriteString("</b>")
		}
		out = append(out, styledLine{p.style, sb.String()})
	}
	return out
}

func checkText(t *testing.T, file string, want []styledLine) {
	t.Helper()
	got := formatted(textParagraphs(readScene(t, file).RootText))
	if len(got) != len(want) {
		t.Fatalf("%s: got %v, want %v", file, got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("%s paragraph %d: got %v, want %v", file, i, got[i], want[i])
		}
	}
}

// expectations from rmscene tests/test_text_files.py
func TestTextParagraphs(t *testing.T) {
	checkText(t, "Normal_AB.rm", []styledLine{{rmscene.StylePlain, "AB"}})
	checkText(t, "Bold_Heading_Bullet_Normal.rm", []styledLine{
		{rmscene.StyleBold, "A"},
		{rmscene.StyleHeading, "new line"},
		{rmscene.StyleBullet, "B is a letter of the alphabet"},
		{rmscene.StylePlain, "C"},
	})
	checkText(t, "Normal_A_stroke_2_layers_v3.3.2.rm", []styledLine{
		{rmscene.StylePlain, "A"},
		{rmscene.StylePlain, "v3.2.2"},
		{rmscene.StylePlain, "Normal <b>bold</b> <i>italic</i>"},
		{rmscene.StylePlain, "<b>Bold</b> <i>italic</i> normal"},
		{rmscene.StyleBold, "Bold line"},
		{rmscene.StylePlain, "Normal line"},
		{rmscene.StyleHeading, "Heading line"},
	})
	checkText(t, "test-crdt-ordering.rm", []styledLine{{rmscene.StyleHeading, "A12_Z"}})
}

func TestGlyphRanges(t *testing.T) {
	var glyphs []*rmscene.GlyphRange
	var walk func(g *rmscene.Group)
	walk = func(g *rmscene.Group) {
		for _, it := range g.Children.Ordered() {
			switch v := it.Value.(type) {
			case *rmscene.Group:
				walk(v)
			case *rmscene.GlyphRange:
				glyphs = append(glyphs, v)
			}
		}
	}
	walk(readScene(t, "Wikipedia_highlighted_p1.rm").Root)
	if len(glyphs) != 4 || glyphs[0].Text != "The reMarkable uses electronic paper" || len(glyphs[3].Rectangles) != 2 {
		t.Fatalf("unexpected glyph ranges: %+v", glyphs)
	}

	glyphs = nil
	walk(readScene(t, "Color_and_tool_v3.14.4.rm").Root)
	if len(glyphs) != 6 || glyphs[0].ColorOverride == nil || *glyphs[0].ColorOverride != (rmscene.RGBA{R: 255, G: 237, B: 117, A: 255}) {
		t.Fatalf("unexpected highlight colours: %+v", glyphs)
	}
}

func TestLayoutWraps(t *testing.T) {
	var fonts textFonts
	tree := readScene(t, "Bold_Heading_Bullet_Normal.rm")
	tl := layoutText(tree.RootText, &fonts, 226)
	if len(tl.paragraphs) != 4 {
		t.Fatalf("got %d paragraphs", len(tl.paragraphs))
	}
	for i := 1; i < len(tl.paragraphs); i++ {
		if tl.paragraphs[i].y <= tl.paragraphs[i-1].y {
			t.Errorf("paragraph %d not below paragraph %d", i, i-1)
		}
	}
	if tl.paragraphs[2].style.marker != markerBullet {
		t.Error("bullet style not applied")
	}
}
