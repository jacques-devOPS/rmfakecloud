package models

// The sync 1.5 answer to doorway.PageSource, the doorway between storing and display
// (internal/doorway). This file knows how sync 1.5 stores a document (a
// list of files, each under its hash); nothing in it knows how pages are shown.

import (
	"errors"

	"github.com/ddvk/rmfakecloud/internal/common"
)

// PageSource reads one sync 1.5 document for display.
type PageSource struct {
	rs         RemoteStorage
	isDocument bool
	files      documentFiles
}

// NewPageSource looks at the document's list of files; it reads no file yet.
func NewPageSource(doc *HashDoc, rs RemoteStorage) *PageSource {
	return &PageSource{rs: rs, isDocument: doc.MetadataFile.CollectionType == common.DocumentType, files: filesOf(doc)}
}

// IsNotebook: a document, not a folder, with no PDF or EPUB.
func (s *PageSource) IsNotebook() bool { return s.isDocument && s.files.docFile == "" }

// ContentFile returns the stored .content file.
func (s *PageSource) ContentFile() ([]byte, error) {
	if s.files.content == "" {
		return nil, errors.New("the document has no .content file")
	}
	return readBlob(s.rs, s.files.content)
}

// PageFile returns the stored page file; found is false for a page that has none
// (readBlob: a file too large is cut one byte past the limit).
func (s *PageSource) PageFile(pageID string) ([]byte, bool, error) {
	hash, ok := s.files.pages[pageID]
	if !ok {
		return nil, false, nil
	}
	data, err := readBlob(s.rs, hash)
	return data, true, err
}

// PageFingerprint is the hash the page file is stored under.
func (s *PageSource) PageFingerprint(pageID string) string { return s.files.pages[pageID] }
