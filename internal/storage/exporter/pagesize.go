package exporter

import (
	"math"

	"github.com/ddvk/rmfakecloud/internal/rmformat"
)

// NotebookPageSize is the size, in points, of one page of a notebook (a document with
// no document file) in the export and in a display copy. A firmware 3.x page has the
// size of the screen it was written on, grown to hold what was written beside or below
// it; a page with nothing written (rp nil) has the screen's size; a firmware 2.x page
// (rp.Fit) has one fixed size.
func NotebookPageSize(rp *rmformat.Page, dev rmformat.Device) (width, height float64) {
	if rp != nil && rp.Fit {
		return rmPageSize[0], rmPageSize[1]
	}
	if dev.DPI == 0 {
		dev = rmformat.DeviceRM2
	}
	w, h := dev.Width, dev.Height
	if !rp.Empty() {
		xMin, xMax, yMax := rp.Bounds()
		w = math.Max(w, 2*math.Max(-xMin, xMax))
		h = math.Max(h, yMax)
	}
	return w * 72 / dev.DPI, h * 72 / dev.DPI
}
