package models

// One page of a notebook on its own (a display copy), and the page list (design DC,
// step DC1, docs/rebuild-plan.md). Words: docs/START-HERE.md, "Words". Nothing is kept
// here: each call reads the page files and builds its answer.

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"path"
	"strings"

	"github.com/ddvk/rmfakecloud/internal/common"
	"github.com/ddvk/rmfakecloud/internal/rmformat"
	"github.com/ddvk/rmfakecloud/internal/storage"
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
)

// PageUnreadableError: the page file could not be read.
type PageUnreadableError struct{ Reason string }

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

// notebook is what a document's pages are read from.
type notebook struct {
	refs  []rmformat.PageRef
	dev   rmformat.Device
	files map[string]string // page id -> hash of its page file
	rs    RemoteStorage
}

// openNotebook reads the document's details. A document with a document file (PDF, EPUB)
// gives ErrNotByPage.
func openNotebook(doc *HashDoc, rs RemoteStorage) (*notebook, error) {
	if doc.MetadataFile.CollectionType != common.DocumentType {
		return nil, ErrNotByPage // a folder
	}
	n := &notebook{files: map[string]string{}, rs: rs}
	var content []byte
	for _, f := range doc.Files {
		ext := path.Ext(f.EntryName)
		switch ext {
		case storage.PdfFileExt, storage.EpubFileExt:
			return nil, ErrNotByPage
		case storage.ContentFileExt:
			b, err := readBlob(rs, f.Hash)
			if err != nil {
				return nil, err
			}
			content = b
		case storage.RmFileExt:
			n.files[strings.TrimSuffix(path.Base(f.EntryName), ext)] = f.Hash
		}
	}
	refs, dev, err := rmformat.ParseContent(content)
	if err != nil {
		return nil, fmt.Errorf("the document's page order could not be read: %w", err)
	}
	n.refs, n.dev = refs, dev
	return n, nil
}

// version is a fingerprint of what decides how the page looks: its page file (by its
// hash; none for a page with nothing written), the screen, and the drawing version.
func (n *notebook) version(pageID string) string {
	h := sha256.New()
	fmt.Fprintf(h, "%d\n%s\n%g %g %g\n", DrawingVersion, n.files[pageID], n.dev.Width, n.dev.Height, n.dev.DPI)
	return hex.EncodeToString(h.Sum(nil))[:16]
}

// decode reads the page file; nil without error for a page with nothing written.
func (n *notebook) decode(pageID string) (*rmformat.Page, error) {
	hash, ok := n.files[pageID]
	if !ok {
		return nil, nil
	}
	data, err := readBlob(n.rs, hash)
	if err != nil {
		return nil, &PageUnreadableError{Reason: err.Error()}
	}
	if len(data) > rmformat.MaxPageSize {
		return nil, &PageUnreadableError{Reason: "the page file is too large"}
	}
	p, err := rmformat.Decode(data, rmformat.Options{DPI: n.dev.DPI})
	if err != nil {
		return nil, &PageUnreadableError{Reason: err.Error()}
	}
	return p, nil
}

// DocPageList gives the page list of a notebook: one line per page, in reading order.
// A page whose file cannot be read is in the list, marked, with the screen's size.
func DocPageList(doc *HashDoc, rs RemoteStorage) ([]PageEntry, error) {
	n, err := openNotebook(doc, rs)
	if err != nil {
		return nil, err
	}
	list := make([]PageEntry, 0, len(n.refs))
	for _, ref := range n.refs {
		e := PageEntry{ID: ref.ID, Version: n.version(ref.ID)}
		p, err := n.decode(ref.ID)
		if err != nil {
			e.Unreadable = true
		}
		e.Width, e.Height = exporter.NotebookPageSize(p, n.dev)
		list = append(list, e)
	}
	return list, nil
}

// DocPageCopy builds the display copy of one page: a PDF of that page alone, made by the
// code that makes the export. version is the page's version from the page list.
func DocPageCopy(doc *HashDoc, rs RemoteStorage, pageID, version string) ([]byte, error) {
	n, err := openNotebook(doc, rs)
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
	p, err := n.decode(pageID)
	if err != nil {
		return nil, err
	}
	a := exporter.MyArchive{Zip: archive.Zip{UUID: doc.EntryName}, Device: n.dev}
	a.Pages = append(a.Pages, archive.Page{Pagedata: "Blank", DocPage: -1})
	a.Decoded = append(a.Decoded, p)
	var out bytes.Buffer
	if err := exporter.RenderRmapi(&a, &out); err != nil {
		return nil, &PageUnreadableError{Reason: err.Error()}
	}
	return out.Bytes(), nil
}
