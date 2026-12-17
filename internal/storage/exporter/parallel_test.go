package exporter

import (
	"fmt"
	"strings"
	"testing"

	"github.com/unidoc/unipdf/v3/contentstream"
	pdf "github.com/unidoc/unipdf/v3/model"
)

// a panic while a page is finished is an error of the export, not the end of the server
func TestPageWorkersReportAPanic(t *testing.T) {
	w := newPageWorkers()
	w.add(pageJob{page: nil, drawing: contentstream.NewContentCreator().Operations()})
	err := w.wait()
	if err == nil || !strings.Contains(err.Error(), "panic") {
		t.Fatalf("got %v, want the panic as an error", err)
	}
}

// every page added is finished, each with its own drawing
func TestPageWorkersFinishEveryPage(t *testing.T) {
	w := newPageWorkers()
	var made []*pdf.PdfPage
	for i := 0; i < 40; i++ {
		page := pdf.NewPdfPage()
		made = append(made, page)
		cc := contentstream.NewContentCreator()
		cc.Add_m(float64(i), 0)
		cc.Add_l(float64(i), 10)
		cc.Add_S()
		w.settle(page)
		w.add(pageJob{page: page, drawing: cc.Operations()})
	}
	if err := w.wait(); err != nil {
		t.Fatal(err)
	}
	for i, page := range made {
		content, err := page.GetAllContentStreams()
		if err != nil {
			t.Fatal(err)
		}
		// its own drawing, after the (empty) original content kept in q … Q
		if !strings.HasPrefix(content, "q") || !strings.Contains(content, fmt.Sprintf("%d 0 m", i)) || !strings.Contains(content, " 10 l") {
			t.Fatalf("page %d: content %q", i, content)
		}
	}
}

// a page already given to the workers is finished when settle returns, however long
// finishing it takes: the same page of the original shown twice is read as it was left
func TestSettleWaitsForAPageAlreadyGiven(t *testing.T) {
	w := newPageWorkers()
	defer w.wait()
	page := pdf.NewPdfPage()
	cc := contentstream.NewContentCreator()
	for i := 0; i < 30000; i++ { // slow to write out and compress
		cc.Add_l(float64(i)*1.0000001, float64(i)*0.3333333)
	}
	w.add(pageJob{page: page, drawing: cc.Operations()})
	w.settle(page)
	if page.Contents == nil {
		t.Fatal("settle returned before the page was finished")
	}
	other := pdf.NewPdfPage()
	w.settle(other) // a page not given: no wait, nothing to finish
	if other.Contents != nil {
		t.Fatal("a page never given has content")
	}
}

// stop may be called again after wait (Generate defers it)
func TestPageWorkersStopTwice(t *testing.T) {
	w := newPageWorkers()
	if err := w.wait(); err != nil {
		t.Fatal(err)
	}
	w.stop()
}
