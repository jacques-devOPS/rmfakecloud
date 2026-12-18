package pagetests

// The export and the display copies of fixed test documents: each page's size and drawing
// commands, unchanged. (Not the whole file: a PDF with typed text differs from one run to
// the next in how its fonts are named inside the file, so the file is never the same
// twice.) A change
// that must not change what is shown (such as removing repeated code, #201) leaves these
// numbers as they are; a change meant to change the drawing updates them on purpose, and
// says so.

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/common"
	"github.com/ddvk/rmfakecloud/internal/display"
	"github.com/ddvk/rmfakecloud/internal/storage/models"
)

// drawn gives a short fingerprint of a PDF's pages: their sizes and drawing commands
func drawn(t *testing.T, b []byte) string {
	t.Helper()
	r := pages(t, b)
	n, err := r.GetNumPages()
	if err != nil {
		t.Fatal(err)
	}
	h := sha256.New()
	for i := 1; i <= n; i++ {
		p, err := r.GetPage(i)
		if err != nil {
			t.Fatal(err)
		}
		box, err := p.GetMediaBox()
		if err != nil {
			t.Fatal(err)
		}
		cs, err := p.GetAllContentStreams()
		if err != nil {
			t.Fatal(err)
		}
		fmt.Fprintf(h, "page %d %.3f %.3f %.3f %.3f\n%s\n", i, box.Llx, box.Lly, box.Urx, box.Ury, cs)
	}
	return hex.EncodeToString(h.Sum(nil))[:16]
}

func TestExportAndPageCopiesStayTheSame(t *testing.T) {
	first, firstSt, _ := testNotebook(t, "", "test_v3.rm", "test_v5.rm", "ballpoint_all_colours.rm", "", "Bold_Heading_Bullet_Normal.rm", "Accents_plain.rm", "highlighter_all_colours.rm", "unreadable")
	pro, proSt, _ := testNotebook(t, `{"customZoomPageWidth":1620,"customZoomPageHeight":2160,"cPages":{"pages":[PAGES]}}`, "marker_and_brush.rm", "pen_with_shapes_and_text_boxes_bullets.rm", "Color_and_tool_v3.14.4.rm")
	paper, paperSt := doc(map[string][]byte{
		"doc.content": []byte(`{"cPages":{"pages":[{"id":"a","redir":{"value":0}},{"id":"b","redir":{"value":1}}]}}`),
		"doc.pdf":     backgroundPdf(t, 2),
		"b.rm":        testdata(t, "ballpoint_all_colours.rm"),
	})
	paper.MetadataFile.CollectionType = common.DocumentType

	got := map[string]string{}
	for _, c := range []struct {
		name string
		d    *models.HashDoc
		st   memStorage
	}{{"first tablets", first, firstSt}, {"paper pro", pro, proSt}, {"pdf", paper, paperSt}} {
		got[c.name+" export"] = drawn(t, export(t, c.d, c.st))
		list, err := display.PageList(models.NewPageSource(c.d, c.st))
		if err != nil {
			continue // not a notebook
		}
		for i, e := range list {
			key := fmt.Sprintf("%s page %d", c.name, i+1)
			if e.Unreadable {
				got[key] = "unreadable"
				continue
			}
			b, err := display.PageCopy(models.NewPageSource(c.d, c.st), e.ID, e.Version)
			if err != nil {
				t.Fatalf("%s: %v", key, err)
			}
			got[key] = drawn(t, b)
		}
	}
	for k, w := range sameBytes {
		if got[k] != w {
			t.Errorf("%s: %s, was %s", k, got[k], w)
		}
	}
	for k, g := range got {
		if _, ok := sameBytes[k]; !ok {
			t.Errorf("%s: %s, not recorded", k, g)
		}
	}
}

// recorded on rebuild at 1f929ce, before the repeated code was removed (#201)
var sameBytes = map[string]string{
	"first tablets export": "bd654988d8fe1484",
	"first tablets page 1": "f290f415e2d226aa",
	"first tablets page 2": "cb334387edb97c09",
	"first tablets page 3": "26cae8d8debbef95",
	"first tablets page 4": "18949f531dedf6fa",
	"first tablets page 5": "8e3cd5e753dfab1b",
	"first tablets page 6": "ca4d5a0a40033d77",
	"first tablets page 7": "feb7cfdc7eec9176",
	"first tablets page 8": "unreadable",
	"paper pro export":     "0ae98ad75c7adc69",
	"paper pro page 1":     "37f7762da612b149",
	"paper pro page 2":     "9b80179a64ccb6ac",
	"paper pro page 3":     "b0d4182eea050b44",
	"pdf export":           "385fd697ed3008db",
}
