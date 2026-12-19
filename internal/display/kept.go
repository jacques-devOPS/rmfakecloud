package display

// What display keeps (design DC, step DC3): display copies, page sizes and the list of
// pages that could not be built, in a doorway.CopyStore under each page's version. Only
// display decides what is kept; the store only holds files.

import (
	"errors"
	"sync"
	"time"

	"github.com/ddvk/rmfakecloud/internal/doorway"
	"github.com/ddvk/rmfakecloud/internal/storage/exporter"
	log "github.com/sirupsen/logrus"
)

// KeepAtLeast: a kept file younger than this is never removed, so a page that arrived a
// moment before is safe (docs/rebuild-plan.md, DC3)
const KeepAtLeast = time.Hour

// entry is one line of the page list, from the store when it can be
func (n *notebook) entry(pageID string, store doorway.CopyStore) PageEntry {
	e := PageEntry{ID: pageID, Version: n.version(pageID)}
	if store != nil {
		if _, failed := store.Failed(e.Version); failed {
			e.Unreadable = true
			e.Width, e.Height = exporter.NotebookPageSize(nil, n.dev)
			return e
		}
		if w, h, ok := store.Size(e.Version); ok {
			e.Width, e.Height = w, h
			return e
		}
	}
	p, err := n.decode(pageID)
	e.Unreadable = err != nil
	e.Width, e.Height = exporter.NotebookPageSize(p, n.dev)
	if store == nil || p == nil {
		// nothing kept: no store, a page with nothing written (its size costs nothing), or
		// a page not read (under the same version it may be read next time)
		return e
	}
	if err := store.KeepSize(e.Version, e.Width, e.Height); err != nil {
		log.Warn("[display] a page size could not be kept: ", err)
	}
	return e
}

// kept gives the display copy of a page through the store (see PageCopy)
func (n *notebook) kept(store doorway.CopyStore, pageID, version string) ([]byte, error) {
	if reason, failed := store.Failed(version); failed {
		return nil, &PageUnreadableError{Reason: reason}
	}
	if pdf, ok := store.Copy(version); ok {
		return pdf, nil
	}
	return once(version, func() ([]byte, error) {
		if pdf, ok := store.Copy(version); ok { // kept by the build just finished
			return pdf, nil
		}
		pdf, err := n.build(pageID)
		var unreadable *PageUnreadableError
		switch {
		case errors.As(err, &unreadable) && !unreadable.Retry:
			if err := store.KeepFailed(version, unreadable.Reason); err != nil {
				log.Warn("[display] a failed page could not be listed: ", err)
			}
		case err == nil && n.src.PageFingerprint(pageID) != "":
			if err := store.KeepCopy(version, pdf); err != nil {
				log.Warn("[display] a display copy could not be kept: ", err)
			}
		}
		return pdf, err
	})
}

// builds: the versions being built now. A second request for one waits for the first
// and gets its result, so a page is never built twice at the same time. Keyed by version
// alone: one version always draws the same, whoever asks.
var (
	buildsMu sync.Mutex
	builds   = map[string]*build{}
)

// waiting is called when a request starts waiting for another's build; nil but in a test
var waiting func()

type build struct {
	done chan struct{}
	pdf  []byte
	err  error
}

func once(version string, run func() ([]byte, error)) (pdf []byte, err error) {
	buildsMu.Lock()
	if b, ok := builds[version]; ok {
		buildsMu.Unlock()
		if waiting != nil {
			waiting()
		}
		<-b.done
		return b.pdf, b.err
	}
	b := &build{done: make(chan struct{})}
	builds[version] = b
	buildsMu.Unlock()
	defer func() {
		// a crash in the build is that build's error, for every request waiting on it
		if r := recover(); r != nil {
			b.pdf, b.err = nil, crashed("page version "+version, r)
			pdf, err = b.pdf, b.err
		}
		buildsMu.Lock()
		delete(builds, version)
		buildsMu.Unlock()
		close(b.done)
	}()
	b.pdf, b.err = run()
	return b.pdf, b.err
}

// Versions gives the versions of a notebook's pages, without reading any page file;
// nothing for a document that is not shown page by page.
func Versions(src doorway.PageSource) ([]string, error) {
	n, err := openNotebook(src)
	if errors.Is(err, ErrNotByPage) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	out := make([]string, 0, len(n.refs))
	for _, ref := range n.refs {
		out = append(out, n.version(ref.ID))
	}
	return out, nil
}

// RemoveUnused removes from a user's store what no page of the library uses any more,
// given every document of that library (one moment of it).
//   - A document whose .content file the storing side could not give stops the
//     removal: its pages are unknown, and its copies may be used again.
//   - A document whose page order cannot be read is skipped: its pages cannot be shown,
//     so its copies cannot be used; it must not stop the removal for good (the review
//     of #211, DC3a).
func RemoveUnused(store doorway.CopyStore, library []doorway.PageSource) error {
	used := map[string]bool{}
	for _, src := range library {
		vs, err := Versions(src)
		if errors.Is(err, ErrPageNotLoaded) {
			return err
		}
		if err != nil {
			log.Warn("[display copies] a document whose page order cannot be read is skipped: ", err)
			continue
		}
		for _, v := range vs {
			used[v] = true
		}
	}
	return store.RemoveUnused(used, KeepAtLeast)
}
