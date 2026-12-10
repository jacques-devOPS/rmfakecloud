package models

import (
	"strings"
	"testing"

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
