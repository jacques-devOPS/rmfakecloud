package exporter

import (
	"io"

	"github.com/ddvk/rmfakecloud/internal/rmformat"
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
	// Decoded holds the pages decoded with rmformat, aligned with Pages; nil = nothing drawn
	Decoded []*rmformat.Page
	// Device is the screen a notebook was written on
	Device rmformat.Device
}

// page returns page i in the rmformat model, or nil
func (f *MyArchive) page(i int) *rmformat.Page {
	if i < len(f.Decoded) && f.Decoded[i] != nil {
		return f.Decoded[i]
	}
	if f.Pages[i].Data != nil { // read by rmapi's archive reader (v3/v5)
		return rmformat.FromRm(f.Pages[i].Data)
	}
	return nil
}

// drawn reports whether any page has content
func (f *MyArchive) drawn() bool {
	for i := range f.Pages {
		if !f.page(i).Empty() {
			return true
		}
	}
	return false
}

func (f *MyArchive) Close() {
	if f.PayloadReader != nil {
		f.PayloadReader.Close()
	}
}
