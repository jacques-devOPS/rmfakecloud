package rmformat

// The page list of a document's .content file. Firmware 1.x/2.x list page ids
// in "pages" (with "redirectionPageMap" for pdf pages); firmware 3.x lists them
// in "cPages". A new layout is added here only.

import (
	"encoding/json"
)

// PageRef is one page of a document, in order.
type PageRef struct {
	ID string
	// DocPage is the 1-based page of the pdf/epub behind it; 0 = no background page.
	DocPage int
}

// Device is the screen a notebook was written on, in screen units.
type Device struct {
	Width, Height, DPI float64
}

var (
	// DeviceRM2 is the reMarkable 1 and 2 screen; also the unit of pdf/epub pages.
	DeviceRM2 = Device{1404, 1872, 226}
	// DeviceRMPP is the Paper Pro screen.
	DeviceRMPP = Device{1620, 2160, 229}
)

// OrRM2 is the screen; or, when it is not known (no dpi), the reMarkable 1 and 2 screen,
// which older notebooks were written on.
func (d Device) OrRM2() Device {
	if d.DPI == 0 {
		return DeviceRM2
	}
	return d
}

type contentFile struct {
	Pages       []string `json:"pages"`
	Redirection []int    `json:"redirectionPageMap"`
	ZoomWidth   float64  `json:"customZoomPageWidth"`
	ZoomHeight  float64  `json:"customZoomPageHeight"`
	CPages      struct {
		Pages []struct {
			ID      string               `json:"id"`
			Deleted *struct{ Value int } `json:"deleted"`
			Redir   *struct{ Value int } `json:"redir"`
		} `json:"pages"`
	} `json:"cPages"`
}

// ParseContent returns the pages of a document and the device it was made on.
func ParseContent(data []byte) ([]PageRef, Device, error) {
	var c contentFile
	if err := json.Unmarshal(data, &c); err != nil {
		return nil, DeviceRM2, err
	}

	dev := DeviceRM2
	switch {
	case c.ZoomWidth == DeviceRMPP.Width:
		dev = DeviceRMPP
	case c.ZoomWidth > 0 && c.ZoomHeight > 0:
		dev.Width, dev.Height = c.ZoomWidth, c.ZoomHeight
	}

	var refs []PageRef
	if len(c.Pages) > 0 {
		for i, id := range c.Pages {
			doc := i + 1
			if len(c.Redirection) == len(c.Pages) {
				doc = c.Redirection[i] + 1 // -1 (inserted page) -> 0
			}
			refs = append(refs, PageRef{ID: id, DocPage: doc})
		}
		return refs, dev, nil
	}
	for _, pg := range c.CPages.Pages {
		if pg.Deleted != nil && pg.Deleted.Value != 0 {
			continue
		}
		doc := 0
		if pg.Redir != nil {
			doc = pg.Redir.Value + 1
		}
		refs = append(refs, PageRef{ID: pg.ID, DocPage: doc})
	}
	return refs, dev, nil
}
