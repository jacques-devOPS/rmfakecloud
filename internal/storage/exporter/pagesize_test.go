package exporter

import (
	"math"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/rmformat"
)

// The size of a notebook page, as numbers. The export and the page list both take it
// from NotebookPageSize, so comparing one with the other proves nothing about it.
func TestNotebookPageSize(t *testing.T) {
	stroke := func(pts ...rmformat.Point) *rmformat.Page {
		return &rmformat.Page{Paths: []rmformat.Path{{Points: pts}}}
	}
	first := rmformat.DeviceRM2  // 1404 x 1872 at 226 per inch
	paper := rmformat.DeviceRMPP // 1620 x 2160 at 229 per inch
	for _, c := range []struct {
		name          string
		page          *rmformat.Page
		dev           rmformat.Device
		width, height float64
	}{
		{"nothing written, the first tablets' screen", nil, first, 1404 * 72 / 226.0, 1872 * 72 / 226.0},
		{"nothing written, the Paper Pro's screen", nil, paper, 1620 * 72 / 229.0, 2160 * 72 / 229.0},
		{"a page file with nothing to draw", &rmformat.Page{}, first, 447.2920, 596.3894},
		{"written inside the screen", stroke(rmformat.Point{X: -300, Y: 100}, rmformat.Point{X: 300, Y: 1500}), first, 447.2920, 596.3894},
		// x is measured from the middle of the page: 900 to the right makes it 1800 wide
		{"written past the right edge", stroke(rmformat.Point{X: 0, Y: 100}, rmformat.Point{X: 900, Y: 200}), first, 1800 * 72 / 226.0, 596.3894},
		{"written past the left edge", stroke(rmformat.Point{X: -1000, Y: 100}), first, 2000 * 72 / 226.0, 596.3894},
		{"written below the screen", stroke(rmformat.Point{X: 0, Y: 100}, rmformat.Point{X: 10, Y: 3000}), first, 447.2920, 3000 * 72 / 226.0},
		{"past the edge and below, on the Paper Pro", stroke(rmformat.Point{X: 1000, Y: 4000}), paper, 2000 * 72 / 229.0, 4000 * 72 / 229.0},
		{"typed text below the screen", &rmformat.Page{Text: []rmformat.TextRun{{X: 0, Y: 2500, Size: 40}}}, first, 447.2920, 2540 * 72 / 226.0},
		{"a firmware 2.x page: one fixed size, whatever is on it", &rmformat.Page{Fit: true, Paths: []rmformat.Path{{Points: []rmformat.Point{{X: 5000, Y: 5000}}}}}, first, 445, 594},
		{"no screen recorded: the first tablets' screen", nil, rmformat.Device{}, 447.2920, 596.3894},
	} {
		w, h := NotebookPageSize(c.page, c.dev)
		if math.Abs(w-c.width) > 0.001 || math.Abs(h-c.height) > 0.001 {
			t.Errorf("%s: %.4f x %.4f pt, want %.4f x %.4f", c.name, w, h, c.width, c.height)
		}
	}
}
