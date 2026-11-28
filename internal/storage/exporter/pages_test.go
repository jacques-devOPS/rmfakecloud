package exporter

import (
	"bytes"
	"errors"
	"reflect"
	"testing"

	"github.com/unidoc/unipdf/v3/creator"
	"github.com/unidoc/unipdf/v3/model"
)

func TestParsePageSpec(t *testing.T) {
	ok := map[string][]int{
		"3":      {3},
		"1-3, 5": {1, 2, 3, 5},
		" 9 - ":  {9, 10},
		"5,1":    {5, 1},
		"2-2,,4": {2, 4},
	}
	for spec, want := range ok {
		got, err := ParsePageSpec(spec, 10)
		if err != nil || !reflect.DeepEqual(got, want) {
			t.Errorf("%q: got %v %v, want %v", spec, got, err, want)
		}
	}
	for _, bad := range []string{"", "0", "11", "3-1", "a", "1-x", "4-12"} {
		if _, err := ParsePageSpec(bad, 10); err == nil {
			t.Errorf("%q: expected an error", bad)
		}
	}
}

func makePDF(t *testing.T, n int) []byte {
	t.Helper()
	c := creator.New()
	for i := 0; i < n; i++ {
		c.NewPage()
		p := c.NewParagraph(string(rune('A' + i)))
		if err := c.Draw(p); err != nil {
			t.Fatal(err)
		}
	}
	var buf bytes.Buffer
	if err := c.Write(&buf); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func TestExtractPages(t *testing.T) {
	src := makePDF(t, 6)
	out, err := ExtractPages(src, "2-3, 6")
	if err != nil {
		t.Fatal(err)
	}
	r, err := model.NewPdfReader(bytes.NewReader(out))
	if err != nil {
		t.Fatal(err)
	}
	if n, _ := r.GetNumPages(); n != 3 {
		t.Fatalf("got %d pages, want 3", n)
	}
	_, err = ExtractPages(src, "7")
	var pe *PageSpecError
	if !errors.As(err, &pe) {
		t.Fatalf("page out of range: got %v, want a PageSpecError", err)
	}
}
