package ui

// Which way of syncing can open a stored document for display is known here, with the
// one object per way of syncing (backend15, backend10), and not in the page routes.

import "github.com/ddvk/rmfakecloud/internal/doorway"

// pageStore is a backend that can open a stored document as a doorway.PageSource
// (docs/START-HERE.md, "Storing and display"). The page routes ask the signed-in user's
// backend whether it is one; they know nothing else about how that user syncs.
type pageStore interface {
	PageSource(uid, docid string) (doorway.PageSource, error)
	PageSources(uid string) ([]doorway.PageSource, error)
	DisplayCopies(uid string) doorway.CopyStore
}

// Sync 1.5 can: its storage keeps every page file on its own.
func (b *backend15) PageSource(uid, docid string) (doorway.PageSource, error) {
	return b.blobHandler.PageSource(uid, docid)
}

func (b *backend15) PageSources(uid string) ([]doorway.PageSource, error) {
	return b.blobHandler.PageSources(uid)
}

func (b *backend15) DisplayCopies(uid string) doorway.CopyStore {
	return b.blobHandler.DisplayCopies(uid)
}

var _ pageStore = (*backend15)(nil)

// Sync 1.0 has no page source yet (one packed file per document): backend10 is not a
// pageStore, and its documents keep today's flow. Giving it one means adding a
// PageSource method to backend10; the page routes and internal/display do not change.
