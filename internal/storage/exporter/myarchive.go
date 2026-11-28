package exporter

import (
	"io"

	"github.com/ddvk/rmfakecloud/internal/rmscene"
	"github.com/juruen/rmapi/archive"
	"github.com/juruen/rmapi/log"
)

// rmapi's logging stuff
func init() {
	log.InitLog()
}

// MyArchive but having the payload reader
type MyArchive struct {
	archive.Zip
	PayloadReader io.ReadSeekCloser
	// Scenes holds the parsed v6 lines (firmware 3.x) per page, aligned with Pages; nil when absent
	Scenes []*rmscene.SceneTree
	// ScreenWidth/ScreenHeight: page size of a firmware 3.x notebook in screen units
	// (from .content customZoomPageWidth/Height), 0 when unknown
	ScreenWidth, ScreenHeight float64
}

// pdfDPI is the resolution of the v6 coordinates on pdf/epub pages
const pdfDPI = 226.0

type deviceProfile struct {
	width, height, dpi float64
}

var (
	deviceRM2  = deviceProfile{1404, 1872, 226}
	deviceRMPP = deviceProfile{1620, 2160, 229}
)

// device returns the screen the notebook was written on
func (f *MyArchive) device() deviceProfile {
	switch {
	case f.ScreenWidth == deviceRMPP.width:
		return deviceRMPP
	case f.ScreenWidth > 0 && f.ScreenHeight > 0:
		d := deviceRM2
		d.width, d.height = f.ScreenWidth, f.ScreenHeight
		return d
	}
	return deviceRM2
}

// hasV6 reports whether the document carries firmware 3.x lines
func (f *MyArchive) hasV6() bool {
	for _, s := range f.Scenes {
		if s != nil {
			return true
		}
	}
	return false
}

// scene returns the v6 scene of page i, or nil
func (f *MyArchive) scene(i int) *rmscene.SceneTree {
	if i < len(f.Scenes) {
		return f.Scenes[i]
	}
	return nil
}

func (f *MyArchive) Close() {
	if f.PayloadReader != nil {
		f.PayloadReader.Close()
	}
}

// hasAnyStrokes reports whether any page carries v3/v5 or v6 lines
func (f *MyArchive) hasAnyStrokes() bool {
	for i, p := range f.Pages {
		if p.Data != nil || f.scene(i) != nil {
			return true
		}
	}
	return false
}
