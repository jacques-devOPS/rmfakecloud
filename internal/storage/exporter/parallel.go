package exporter

// The slow part of building a page is not shared with any other page: writing its drawing
// out as text and compressing it (about two thirds of the time to build a notebook of
// handwriting, #192). The pages are prepared one after the other, in order (the pdf
// library's creator, the original pdf's reader and the fonts are not safe to share), and
// each page is then finished by one of a few workers, on as many processor cores.

import (
	"fmt"
	"runtime"
	"sync"

	"github.com/unidoc/unipdf/v3/contentstream"
	"github.com/unidoc/unipdf/v3/core"
	pdf "github.com/unidoc/unipdf/v3/model"
)

// maxPageWorkers is the most pages one export finishes at the same time, also on a server
// with more cores: an export shares the server with the tablets' sync. It is a limit per
// export, not for the server: two exports at once use up to twice as many.
const maxPageWorkers = 5

// pageJob is one prepared page: what the original page draws, and the drawing to add.
type pageJob struct {
	page       *pdf.PdfPage
	background string
	drawing    *contentstream.ContentStreamOperations
}

// finish writes the page's content: the original content kept in its own graphics state,
// so that what it leaves behind (a transformation) cannot move the drawing, then the drawing.
func (j pageJob) finish() error {
	wrapper := []string{"q", j.background, "Q", j.drawing.String()}
	return j.page.SetContentStreams(wrapper, core.NewFlateEncoder())
}

// pageWorkers finishes pages on min(cores, maxPageWorkers) goroutines. A page waits in
// add while every worker is busy, so the drawings held in memory are one more than the
// workers (the one waiting); a worker also holds its drawing as text and compressed.
type pageWorkers struct {
	jobs    chan pageJob
	wg      sync.WaitGroup // the workers
	pending sync.WaitGroup // the pages added and not yet finished
	given   map[*pdf.PdfPage]bool
	mu      sync.Mutex
	err     error
	closed  sync.Once
}

func newPageWorkers() *pageWorkers {
	w := &pageWorkers{jobs: make(chan pageJob), given: map[*pdf.PdfPage]bool{}}
	n := min(runtime.GOMAXPROCS(0), maxPageWorkers)
	for i := 0; i < n; i++ {
		w.wg.Add(1)
		go func() {
			defer w.wg.Done()
			for j := range w.jobs {
				w.fail(run(j))
				w.pending.Done()
			}
		}()
	}
	return w
}

// run finishes one page; a panic there would stop the whole server (it is not in the
// goroutine of the request), so it is reported as a failed page.
func run(j pageJob) (err error) {
	defer func() {
		if r := recover(); r != nil {
			err = fmt.Errorf("page content: panic: %v", r)
		}
	}()
	return j.finish()
}

func (w *pageWorkers) fail(err error) {
	if err == nil {
		return
	}
	w.mu.Lock()
	if w.err == nil {
		w.err = err
	}
	w.mu.Unlock()
}

func (w *pageWorkers) add(j pageJob) {
	w.given[j.page] = true
	w.pending.Add(1)
	w.jobs <- j
}

// settle is called before a page of the original is read or added: if that page was
// already given to the workers (the same page of the original shown twice in the
// document), it waits until the pages added are finished, so the page is read as it was
// left, as when pages were built one after the other.
func (w *pageWorkers) settle(page *pdf.PdfPage) {
	if w.given[page] {
		w.pending.Wait()
	}
}

// stop tells the workers that no more pages come; they end once the pages added are
// finished. Safe to call more than once.
func (w *pageWorkers) stop() { w.closed.Do(func() { close(w.jobs) }) }

// wait lets the workers finish the pages added and returns the first error.
func (w *pageWorkers) wait() error {
	w.stop()
	w.wg.Wait()
	return w.err
}
