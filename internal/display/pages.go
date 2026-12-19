// Package display makes what the web viewer shows from what the server stored: the page
// list of a notebook and the display copy of one page (design DC, step DC1,
// docs/rebuild-plan.md). Words: docs/START-HERE.md, "Words".
//
// Rule (docs/START-HERE.md, "Storing and display"): this package reads a document only
// through doorway.PageSource. It never writes to what was stored, and it does not know
// which way of syncing a user is on. Of this repository it may depend, directly or
// through other packages, only on the doorway, the page file formats (internal/rmformat,
// internal/rmscene) and the drawing code (internal/storage/exporter); a test
// (imports_test.go) fails on anything else.
//
// What is made can be kept (step DC3): PageList and PageCopy take a doorway.CopyStore,
// or nil to keep nothing (kept.go).
package display

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"

	"github.com/ddvk/rmfakecloud/internal/crash"
	"github.com/ddvk/rmfakecloud/internal/doorway"
	"github.com/ddvk/rmfakecloud/internal/rmformat"
	"github.com/ddvk/rmfakecloud/internal/storage/exporter"
	"github.com/juruen/rmapi/archive"
)

// DrawingVersion is one part of every page's version. Raise it by hand in any change
// that makes a page look different (pens, colours, typed text, fonts, page size), so
// that a display copy made by an earlier build is never taken for a current one.
const DrawingVersion = 1

var (
	// ErrNotByPage: the document is not shown page by page (it has a document file).
	ErrNotByPage = errors.New("the document is not shown page by page")
	// ErrPageNotFound: the document has no page with that id.
	ErrPageNotFound = errors.New("no such page")
	// ErrPageChanged: the page's version is not the one asked for.
	ErrPageChanged = errors.New("the page has changed")
	// ErrPageNotLoaded: the storing side could not give the page file, or the page could
	// not be made into a PDF. The server's fault, not the page's.
	ErrPageNotLoaded = errors.New("the page could not be loaded")
)

// PageUnreadableError: the page file itself cannot be shown: it is damaged, in a format
// the server does not know, too large, or reading it took too long.
type PageUnreadableError struct {
	Reason string
	// Retry: reading only ran out of time; the same file may be read on a quieter
	// server. False: the file will fail every time.
	Retry bool
}

func (e *PageUnreadableError) Error() string { return "the page could not be read: " + e.Reason }

// PageEntry is one line of a page list.
type PageEntry struct {
	// ID is the page's id, given by the tablet.
	ID string `json:"id"`
	// Width and Height are in points (1/72 inch).
	Width  float64 `json:"width"`
	Height float64 `json:"height"`
	// Version changes whenever the page would look different.
	Version string `json:"version"`
	// Unreadable: the page file could not be read; the size is the screen's.
	Unreadable bool `json:"unreadable,omitempty"`
}

// notebook is a document opened for display: its page order and screen, read through
// the doorway.
type notebook struct {
	refs []rmformat.PageRef
	dev  rmformat.Device
	src  doorway.PageSource
}

// openNotebook reads the document's .content file. A document with a document file (PDF, EPUB)
// and a folder give ErrNotByPage.
func openNotebook(src doorway.PageSource) (*notebook, error) {
	if !src.IsNotebook() {
		return nil, ErrNotByPage
	}
	content, err := src.ContentFile()
	if err != nil {
		return nil, fmt.Errorf("%w: the document's .content file: %v", ErrPageNotLoaded, err)
	}
	refs, dev, err := rmformat.ParseContent(content)
	if err != nil {
		return nil, fmt.Errorf("the document's page order could not be read: %w", err)
	}
	return &notebook{refs: refs, dev: dev, src: src}, nil
}

// version is the page's version: it changes whenever the page would look different.
func (n *notebook) version(pageID string) string {
	return versionOf(DrawingVersion, n.src.PageFingerprint(pageID), n.dev)
}

// versionOf works a version out from the three things that decide how a page looks: the
// drawing version, the page file (by the fingerprint the storing side gives; "" for a
// page with nothing written) and the screen.
func versionOf(drawingVersion int, pageFingerprint string, dev rmformat.Device) string {
	h := sha256.New()
	fmt.Fprintf(h, "%d\n%s\n%g %g %g\n", drawingVersion, pageFingerprint, dev.Width, dev.Height, dev.DPI)
	return hex.EncodeToString(h.Sum(nil))[:16]
}

// decodePage is the page reader; a variable so that a test can make reading run out of
// time
var decodePage = rmformat.Decode

// decode reads the page file; nil without error for a page with nothing written.
func (n *notebook) decode(pageID string) (*rmformat.Page, error) {
	data, found, err := n.src.PageFile(pageID)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrPageNotLoaded, err)
	}
	if !found {
		return nil, nil
	}
	p, err := decodePage(data, rmformat.Options{DPI: n.dev.DPI})
	if err != nil {
		return nil, unreadable(err)
	}
	return p, nil
}

// unreadable turns the page reader's error into a PageUnreadableError; Retry is true
// only when reading ran out of time.
func unreadable(err error) *PageUnreadableError {
	return &PageUnreadableError{Reason: err.Error(), Retry: errors.Is(err, rmformat.ErrTimeout)}
}

// crashed: a crash while one document is shown is ErrPageNotLoaded (the server's fault),
// logged by crash.Error. (recover itself must be called in the deferred function.)
func crashed(what string, r interface{}) error {
	return fmt.Errorf("%w: %v", ErrPageNotLoaded, crash.Error("[display] "+what, r))
}

// PageList gives the page list of a notebook: one line per page, in reading order.
// A page that cannot be shown (its file cannot be read, or the storing side could not
// give it) is in the list, marked, with the screen's size, so the other pages still
// show.
//
// With a store, a page's size is taken from it when kept, and kept when worked out; a
// page on the list of failed pages is marked without reading its file.
func PageList(src doorway.PageSource, store doorway.CopyStore) (list []PageEntry, err error) {
	defer func() {
		if r := recover(); r != nil {
			list, err = nil, crashed("page list", r)
		}
	}()
	n, err := openNotebook(src)
	if err != nil {
		return nil, err
	}
	list = make([]PageEntry, 0, len(n.refs))
	for _, ref := range n.refs {
		list = append(list, n.entry(ref.ID, store))
	}
	return list, nil
}

// PageCopy gives the display copy of one page: a PDF of that page alone, made by the
// code that makes the export. version is the page's version from the page list.
//
// With a store: a kept copy is given as it is; a version on the list of failed pages
// gives its error without being built again; a copy built is kept (not for a page with
// nothing written); a page whose file cannot be read is put on the list, unless reading
// only ran out of time. One version is built once at a time (kept.go).
func PageCopy(src doorway.PageSource, store doorway.CopyStore, pageID, version string) (pdf []byte, err error) {
	defer func() {
		if r := recover(); r != nil {
			pdf, err = nil, crashed("page "+pageID, r)
		}
	}()
	n, err := openNotebook(src)
	if err != nil {
		return nil, err
	}
	found := false
	for _, ref := range n.refs {
		if ref.ID == pageID {
			found = true
			break
		}
	}
	if !found {
		return nil, ErrPageNotFound
	}
	if version != n.version(pageID) {
		return nil, ErrPageChanged
	}
	if store == nil {
		return n.build(pageID)
	}
	return n.kept(store, pageID, version)
}

// build makes the display copy of one page, keeping nothing.
func (n *notebook) build(pageID string) ([]byte, error) {
	p, err := n.decode(pageID)
	if err != nil {
		return nil, err
	}
	a := exporter.MyArchive{Zip: archive.Zip{UUID: pageID}, Device: n.dev}
	a.Pages = append(a.Pages, archive.Page{Pagedata: "Blank", DocPage: -1})
	a.Decoded = append(a.Decoded, p)
	var out bytes.Buffer
	if err := exporter.RenderRmapi(&a, &out); err != nil {
		return nil, fmt.Errorf("%w: %v", ErrPageNotLoaded, err)
	}
	return out.Bytes(), nil
}
