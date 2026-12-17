// Package doorway holds the one thing shared by the two sides of the server: storing
// and display (docs/START-HERE.md, "Storing and display").
//
// Storing (sync) is the core: it receives the tablet's files and keeps them, and knows
// nothing about showing them. Display (the web viewer, display copies, the page list) is
// built on top: it reads what was stored and never writes to it. Everything display may
// ask the storing side about one document is PageSource. Each way of syncing answers it
// in its own way, so that a change in how tablets sync needs a new PageSource and no
// change in the display code (internal/display) or in the web routes.
//
// This package imports nothing, on purpose: display code can import it without getting
// within reach of anything that knows how documents are synced or stored, and storing
// code can import it without getting within reach of display code.
package doorway

// MaxPageFile is the largest page file display will read, in bytes. A source may stop
// reading a page file one byte past it; display treats a longer file as too large.
const MaxPageFile = 50 << 20

// PageSource is one stored document, opened for display.
//
// What both sides agree on, beyond the methods:
//   - One PageSource answers from one moment of the library: the fingerprint and the
//     page file it gives for a page belong together, even if a sync changes the document
//     meanwhile. (Open a new PageSource to see the change.)
//   - It only reads. Nothing in it changes what was stored.
//   - The methods use only bytes and text, so that neither side needs a type of the other.
type PageSource interface {
	// IsNotebook reports whether the document is a notebook: a document, not a folder,
	// with no document file (PDF or EPUB).
	IsNotebook() bool
	// ContentFile returns the document's .content file as stored: the tablet's own
	// record of the order of the pages and of the screen the notebook was written on
	// (docs/protocol.md section 7.2; the same file in every way of syncing).
	ContentFile() ([]byte, error)
	// PageFile returns the page file of a page, as stored (at most MaxPageFile+1 bytes of
	// it). found is false for a page with nothing written, which has no page file. An
	// error means the storing side could not give the file; it says nothing about the
	// file's content.
	PageFile(pageID string) (data []byte, found bool, err error)
	// PageFingerprint returns a short text that is different whenever the stored page
	// file is different, and the same as long as it is the same; "" for a page with no
	// page file. Display uses it to tell a changed page from an unchanged one without
	// reading the file. It must be cheap and cannot fail: a source that has to open
	// something to know it does so when the source is made.
	PageFingerprint(pageID string) string
}
