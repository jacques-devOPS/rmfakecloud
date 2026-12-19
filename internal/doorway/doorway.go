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

import "time"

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
	// PageFile returns the page file of a page, as stored. A source may cut a file one
	// byte past the largest page file the page reader accepts (rmformat.MaxPageSize; not
	// imported here, see above): the reader then reports the file as too large. found is
	// false for a page with nothing written, which has no page file. An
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

// CopyStore is where display keeps what it made for one user: display copies, page
// sizes, and the list of pages that could not be built, each under a page's version
// (design DC, step DC3). The storing side gives a folder of its own for it and knows
// nothing about what the files hold; nothing in it is a synced file, and display never
// reads a synced file through it.
type CopyStore interface {
	// Copy gives the kept display copy of a version; found is false when none is kept.
	Copy(version string) (pdf []byte, found bool)
	// KeepCopy keeps a display copy. It may decline without an error: while the disk is
	// nearly full (the disk guard), nothing new is kept.
	KeepCopy(version string, pdf []byte) error
	// Size gives the kept size of a version's page, in points.
	Size(version string) (width, height float64, found bool)
	KeepSize(version string, width, height float64) error
	// Failed gives the reason a version could not be built, when it is on the list.
	Failed(version string) (reason string, found bool)
	KeepFailed(version, reason string) error
	// RemoveUnused removes every kept copy and size, and every entry of the list, whose
	// version is not in used, except files kept less than minAge ago. It removes nothing
	// else.
	RemoveUnused(used map[string]bool, minAge time.Duration) error
}
