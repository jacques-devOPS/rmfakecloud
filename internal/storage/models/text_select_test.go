package models

import (
	"bytes"
	"fmt"
	"strings"
	"testing"

	"github.com/unidoc/unipdf/v3/core"

	"github.com/unidoc/unipdf/v3/extractor"
)

// #159: typed text in an exported notebook is real PDF text that reads back as the
// same characters, so the viewer's text layer can select and copy it.

func onePageContent(id string) []byte {
	return []byte(`{"fileType":"notebook","formatVersion":2,"cPages":{"pages":[{"id":"` + id + `","idx":{"timestamp":"1:2","value":"ba"}}]}}`)
}

func exportedText(t *testing.T, rm string) string {
	t.Helper()
	d, st := doc(map[string][]byte{
		"doc.content": onePageContent("p1"),
		"p1.rm":       testdata(t, rm),
	})
	r := pages(t, export(t, d, st))
	p, err := r.GetPage(1)
	if err != nil {
		t.Fatal(err)
	}
	ex, err := extractor.New(p)
	if err != nil {
		t.Fatal(err)
	}
	text, err := ex.ExtractText()
	if err != nil {
		t.Fatal(err)
	}
	return strings.Join(strings.Fields(text), " ")
}

func TestExportedTypedTextReadsBack(t *testing.T) {
	text := exportedText(t, "Normal_A_stroke_2_layers_v3.3.2.rm")
	for _, want := range []string{"Normal bold italic", "Bold italic normal", "Bold line", "Heading line"} {
		if !strings.Contains(text, want) {
			t.Errorf("exported text %q does not contain %q", text, want)
		}
	}
}

func TestExportedTypedTextKeepsAccents(t *testing.T) {
	// unipdf's extractor writes the ligature œ as "oe"; the font's own map is checked below
	want := "Été à Noël, ça va: où, être, coeur"
	if text := exportedText(t, "Accents_plain.rm"); !strings.Contains(text, want) {
		t.Errorf("exported text %q does not contain %q", text, want)
	}
}

// the ToUnicode maps of the page's fonts, which a viewer uses to turn glyphs back into text
func toUnicodeMaps(t *testing.T, rm string) string {
	t.Helper()
	d, st := doc(map[string][]byte{
		"doc.content": onePageContent("p1"),
		"p1.rm":       testdata(t, rm),
	})
	b := export(t, d, st)
	r := pages(t, b)
	p, err := r.GetPage(1)
	if err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	fonts := core.ResolveReference(p.Resources.Font)
	dict, ok := core.GetDict(fonts)
	if !ok {
		t.Fatal("page has no font dictionary")
	}
	for _, k := range dict.Keys() {
		fd, _ := core.GetDict(core.ResolveReference(dict.Get(k)))
		if fd == nil {
			continue
		}
		stream, ok := core.GetStream(core.ResolveReference(fd.Get("ToUnicode")))
		if !ok {
			fmt.Fprintf(&out, "%s: no ToUnicode\n", k)
			continue
		}
		data, _ := core.DecodeStream(stream)
		fmt.Fprintf(&out, "%s:\n%s\n", k, data)
	}
	return out.String()
}

// toUnicodeTargets lists the code points a ToUnicode map gives (bfchar and bfrange with
// one-character destinations; array ranges are skipped, which can only fail the test)
func toUnicodeTargets(cmap string) map[rune]bool {
	out := map[rune]bool{}
	hex := func(h string) int {
		var v int
		fmt.Sscanf(strings.Trim(h, "<>"), "%x", &v)
		return v
	}
	section := ""
	for _, line := range strings.Split(cmap, "\n") {
		f := strings.Fields(strings.ReplaceAll(line, "><", "> <"))
		switch {
		case len(f) == 2 && strings.HasSuffix(f[1], "beginbfchar"), len(f) == 2 && strings.HasSuffix(f[1], "beginbfrange"):
			section = f[1]
		case len(f) == 1 && strings.HasPrefix(f[0], "endbf"):
			section = ""
		case section == "beginbfchar" && len(f) == 2:
			out[rune(hex(f[1]))] = true
		case section == "beginbfrange" && len(f) == 3:
			lo, hi, dst := hex(f[0]), hex(f[1]), hex(f[2])
			for i := 0; i <= hi-lo; i++ {
				out[rune(dst+i)] = true
			}
		}
	}
	return out
}

// every accented character, œ included, maps back to its own code point
func TestExportedFontsMapAccents(t *testing.T) {
	maps := toUnicodeMaps(t, "Accents_plain.rm")
	got := toUnicodeTargets(maps)
	for _, r := range "Éàëçùêœ" {
		if !got[r] {
			t.Errorf("no ToUnicode entry maps to %c (U+%04X); maps:\n%s", r, r, maps)
		}
	}
}
