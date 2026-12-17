package storage

// PageSource is the doorway between storing and display.
//
// Storing (sync) is the core of the server: it receives the tablet's files and keeps
// them, and knows nothing about showing them. Display (the web viewer, display copies,
// the page list) is built on top: it reads what was stored and never writes to it.
// Everything display may ask the storing side about one document is in this interface.
// Each way of syncing answers it in its own way, so that a change in how tablets sync
// needs a new PageSource and no change in the display code (internal/display).
//
// The methods use only bytes and text on purpose: a storing package can provide a
// PageSource without importing anything from display.
type PageSource interface {
	// IsNotebook reports whether the document is a notebook: a document, not a folder,
	// with no document file (PDF or EPUB).
	IsNotebook() bool
	// Details returns the document's .content file as stored: the order of the pages
	// and the screen the notebook was written on.
	Details() ([]byte, error)
	// PageFile returns the page file of a page, as stored. found is false for a page
	// with nothing written, which has no page file.
	PageFile(pageID string) (data []byte, found bool, err error)
	// PageFingerprint returns a short text that is different whenever the stored page
	// file is different, and the same as long as it is the same; "" for a page with no
	// page file. Display uses it to tell a changed page from an unchanged one without
	// reading the file.
	PageFingerprint(pageID string) string
}
