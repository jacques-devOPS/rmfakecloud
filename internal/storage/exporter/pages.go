package exporter

import (
	"bytes"
	"fmt"
	"strconv"
	"strings"

	"github.com/unidoc/unipdf/v3/model"
)

// ParsePageSpec turns "3", "1-3, 5" or "7-" into 1-based page numbers, in the order
// written, for a document of n pages. "7-" means 7 to the last page.
func ParsePageSpec(spec string, n int) ([]int, error) {
	var pages []int
	for _, part := range strings.Split(spec, ",") {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		from, to := part, part
		if i := strings.Index(part, "-"); i >= 0 {
			from, to = strings.TrimSpace(part[:i]), strings.TrimSpace(part[i+1:])
			if to == "" {
				to = strconv.Itoa(n)
			}
		}
		a, errA := strconv.Atoi(from)
		b, errB := strconv.Atoi(to)
		if errA != nil || errB != nil {
			return nil, fmt.Errorf("%q is not a page or a range like 3-5", part)
		}
		if a < 1 || b < 1 || a > n || b > n {
			return nil, fmt.Errorf("%q is outside pages 1-%d", part, n)
		}
		if a > b {
			return nil, fmt.Errorf("%q goes backwards", part)
		}
		for p := a; p <= b; p++ {
			pages = append(pages, p)
		}
	}
	if len(pages) == 0 {
		return nil, fmt.Errorf("no pages given")
	}
	return pages, nil
}

// ExtractPages returns a PDF made of the given pages of pdf, as written in spec
// (see ParsePageSpec).
func ExtractPages(pdf []byte, spec string) (out []byte, err error) {
	defer func() {
		// unipdf can panic on damaged files
		if r := recover(); r != nil {
			err = fmt.Errorf("cannot read the PDF: %v", r)
		}
	}()
	r, err := model.NewPdfReader(bytes.NewReader(pdf))
	if err != nil {
		return nil, err
	}
	if enc, _ := r.IsEncrypted(); enc {
		if ok, _ := r.Decrypt([]byte("")); !ok {
			return nil, fmt.Errorf("the PDF is password protected")
		}
	}
	n, err := r.GetNumPages()
	if err != nil {
		return nil, err
	}
	pages, err := ParsePageSpec(spec, n)
	if err != nil {
		return nil, &PageSpecError{err}
	}
	w := model.NewPdfWriter()
	for _, p := range pages {
		page, err := r.GetPage(p)
		if err != nil {
			return nil, err
		}
		if err := w.AddPage(page); err != nil {
			return nil, err
		}
	}
	var buf bytes.Buffer
	if err := w.Write(&buf); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// PageCount returns the number of pages of a PDF
func PageCount(pdf []byte) (n int, err error) {
	defer func() {
		if r := recover(); r != nil {
			err = fmt.Errorf("cannot read the PDF: %v", r)
		}
	}()
	r, err := model.NewPdfReader(bytes.NewReader(pdf))
	if err != nil {
		return 0, err
	}
	if enc, _ := r.IsEncrypted(); enc {
		if ok, _ := r.Decrypt([]byte("")); !ok {
			return 0, fmt.Errorf("the PDF is password protected")
		}
	}
	return r.GetNumPages()
}

// PageSpecError is a page selection that does not fit the document (the user's input)
type PageSpecError struct{ Err error }

func (e *PageSpecError) Error() string { return e.Err.Error() }
