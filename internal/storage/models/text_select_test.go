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
	want := "Été à Noël, ça va: où, être, cœur"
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
	p, _ := r.GetPage(1)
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

// diagnostic for #159: each accented character must have its own code point in a ToUnicode map
func TestExportedFontsMapAccents(t *testing.T) {
	maps := strings.ToUpper(toUnicodeMaps(t, "Accents_plain.rm"))
	for _, r := range "Éàëçùêœ" {
		cp := fmt.Sprintf("<%04X>", r)
		if !strings.Contains(maps, cp) {
			t.Errorf("no ToUnicode entry maps to %c (%s); maps:\n%s", r, cp, maps)
		}
	}
}
