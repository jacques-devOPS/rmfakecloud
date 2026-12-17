package models

// The sync 1.5 answer to doorway.PageSource, the doorway between storing and display
// (internal/doorway). This file knows how sync 1.5 stores a document (a
// list of files, each under its hash); nothing in it knows how pages are shown.

import (
	"errors"
	"path"
	"strings"

	"github.com/ddvk/rmfakecloud/internal/common"
	"github.com/ddvk/rmfakecloud/internal/storage"
)

// PageSource reads one sync 1.5 document for display.
type PageSource struct {
	rs          RemoteStorage
	isDocument  bool
	hasDocFile  bool
	contentHash string
	pageHash    map[string]string // page id -> hash of its page file
}

// NewPageSource looks at the document's list of files; it reads no file yet.
func NewPageSource(doc *HashDoc, rs RemoteStorage) *PageSource {
	s := &PageSource{rs: rs, pageHash: map[string]string{}, isDocument: doc.MetadataFile.CollectionType == common.DocumentType}
	for _, f := range doc.Files {
		ext := path.Ext(f.EntryName)
		switch ext {
		case storage.PdfFileExt, storage.EpubFileExt:
			s.hasDocFile = true
		case storage.ContentFileExt:
			s.contentHash = f.Hash
		case storage.RmFileExt:
			s.pageHash[strings.TrimSuffix(path.Base(f.EntryName), ext)] = f.Hash
		}
	}
	return s
}

// IsNotebook: a document, not a folder, with no PDF or EPUB.
func (s *PageSource) IsNotebook() bool { return s.isDocument && !s.hasDocFile }

// ContentFile returns the stored .content file.
func (s *PageSource) ContentFile() ([]byte, error) {
	if s.contentHash == "" {
		return nil, errors.New("the document has no .content file")
	}
	return readBlob(s.rs, s.contentHash)
}

// PageFile returns the stored page file; found is false for a page that has none. A
// file larger than a page file may be is cut one byte past the limit
// (rmformat.MaxPageSize, the same number as doorway.MaxPageFile), which display then
// reports as too large.
func (s *PageSource) PageFile(pageID string) ([]byte, bool, error) {
	hash, ok := s.pageHash[pageID]
	if !ok {
		return nil, false, nil
	}
	data, err := readBlob(s.rs, hash)
	return data, true, err
}

// PageFingerprint is the hash the page file is stored under.
func (s *PageSource) PageFingerprint(pageID string) string { return s.pageHash[pageID] }
