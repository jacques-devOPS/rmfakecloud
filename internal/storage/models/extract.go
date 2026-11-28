package models

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"path"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/storage/exporter"
	"github.com/google/uuid"
	"github.com/juruen/rmapi/archive"
)

// ErrExtractNotSupported is returned for documents whose pages cannot be taken apart
// (EPUB: the tablet lays out its pages itself)
var ErrExtractNotSupported = errors.New("pages of this kind of document cannot be saved as a notebook; save them as PDF")

// ExtractRmdoc builds a new document (.rmdoc archive) holding only the pages of doc
// given in spec ("3", "1-3, 5", "7-"; numbered as in the viewer). The pages keep their
// strokes, typed text and templates, so they stay editable on the tablet. For an
// annotated PDF, the new document carries only the PDF pages it uses.
// The source document is not changed.
func ExtractRmdoc(doc *HashDoc, rs RemoteStorage, spec, name string, now time.Time) ([]byte, error) {
	var contentBytes, pdfBytes, pagedata []byte
	files := map[string]*HashEntry{}
	for _, f := range doc.Files {
		files[f.EntryName] = f
		switch path.Ext(f.EntryName) {
		case storage.ContentFileExt:
			b, err := readBlob(rs, f.Hash)
			if err != nil {
				return nil, err
			}
			contentBytes = b
		case storage.EpubFileExt:
			return nil, ErrExtractNotSupported
		case storage.PdfFileExt:
			b, err := readBlob(rs, f.Hash)
			if err != nil {
				return nil, err
			}
			pdfBytes = b
		case ".pagedata":
			pagedata, _ = readBlob(rs, f.Hash)
		}
	}
	if contentBytes == nil {
		return nil, errors.New("document has no .content file")
	}

	var legacy archive.Content
	_ = json.Unmarshal(contentBytes, &legacy)
	refs := pageList(&legacy, contentBytes)
	if len(refs) == 0 && pdfBytes != nil {
		// a PDF never opened on a tablet has no page list yet: one page per PDF page
		n, err := exporter.PageCount(pdfBytes)
		if err != nil {
			return nil, err
		}
		for i := 1; i <= n; i++ {
			refs = append(refs, pageRef{docPage: i})
		}
	}
	selected, err := exporter.ParsePageSpec(spec, len(refs))
	if err != nil {
		return nil, &exporter.PageSpecError{Err: err}
	}
	picked := make([]pageRef, len(selected))
	for i, n := range selected {
		picked[i] = refs[n-1]
	}

	// PDF: keep only the pages the selection shows, renumbered in order of first use
	newDocPage := map[int]int{} // old 1-based PDF page -> new 1-based
	var newPDF []byte
	if pdfBytes != nil {
		var used []string
		for _, p := range picked {
			if p.docPage > 0 {
				if _, ok := newDocPage[p.docPage]; !ok {
					newDocPage[p.docPage] = len(newDocPage) + 1
					used = append(used, strconv.Itoa(p.docPage))
				}
			}
		}
		if len(used) > 0 {
			newPDF, err = exporter.ExtractPages(pdfBytes, strings.Join(used, ","))
			if err != nil {
				return nil, err
			}
		}
	}

	var raw map[string]json.RawMessage
	if err := json.Unmarshal(contentBytes, &raw); err != nil {
		return nil, fmt.Errorf("content: %w", err)
	}
	set := func(k string, v interface{}) {
		b, _ := json.Marshal(v)
		raw[k] = b
	}
	ascending := sort.SliceIsSorted(selected, func(i, j int) bool { return selected[i] < selected[j] })

	if len(legacy.Pages) > 0 {
		// firmware 2.x: "pages" list, optional redirection map, templates in .pagedata
		var ids []string
		var redirs []int
		lines := strings.Split(strings.TrimRight(string(pagedata), "\n"), "\n")
		var newLines []string
		for i, p := range picked {
			ids = append(ids, p.id)
			r := -1
			if p.docPage > 0 {
				r = newDocPage[p.docPage] - 1
			}
			redirs = append(redirs, r)
			if pagedata != nil {
				t := "Blank"
				if n := selected[i] - 1; n < len(lines) {
					t = lines[n]
				}
				newLines = append(newLines, t)
			}
		}
		set("pages", ids)
		if _, ok := raw["redirectionPageMap"]; ok || newPDF != nil {
			set("redirectionPageMap", redirs)
		}
		if pagedata != nil {
			pagedata = []byte(strings.Join(newLines, "\n") + "\n")
		}
	} else {
		// firmware 3.x: cPages with per-page objects; unknown fields are kept
		var cp struct {
			CPages map[string]json.RawMessage `json:"cPages"`
		}
		if err := json.Unmarshal(contentBytes, &cp); err != nil {
			return nil, fmt.Errorf("content: %w", err)
		}
		if cp.CPages == nil {
			cp.CPages = map[string]json.RawMessage{}
		}
		var pages []map[string]json.RawMessage
		if p := cp.CPages["pages"]; p != nil {
			if err := json.Unmarshal(p, &pages); err != nil {
				return nil, fmt.Errorf("content pages: %w", err)
			}
		}
		byID := map[string]map[string]json.RawMessage{}
		for _, pg := range pages {
			var id string
			_ = json.Unmarshal(pg["id"], &id)
			byID[id] = pg
		}
		var out []map[string]json.RawMessage
		for i, p := range picked {
			pg := map[string]json.RawMessage{}
			for k, v := range byID[p.id] {
				pg[k] = v
			}
			if p.id == "" {
				// page of a PDF without a page list: new page entry
				p.id = uuid.NewString()
				picked[i].id = p.id
				pg["id"], _ = json.Marshal(p.id)
			}
			delete(pg, "deleted")
			if p.docPage > 0 {
				pg["redir"] = crdtValue(newDocPage[p.docPage] - 1)
			} else {
				delete(pg, "redir")
			}
			if !ascending || pg["idx"] == nil || byID[p.id] == nil {
				pg["idx"] = crdtValue(pageIndex(i, len(picked)))
			}
			out = append(out, pg)
		}
		b, _ := json.Marshal(out)
		cp.CPages["pages"] = b
		cp.CPages["lastOpened"] = crdtValue(picked[0].id)
		original := -1
		if newPDF != nil {
			original = len(newDocPage)
		}
		cp.CPages["original"] = crdtValue(original)
		set("cPages", cp.CPages)
	}

	set("pageCount", len(picked))
	if newPDF != nil {
		set("originalPageCount", len(newDocPage))
		set("sizeInBytes", strconv.Itoa(len(newPDF)))
	} else if pdfBytes != nil {
		// the selection uses no page of the PDF: the new document is a plain notebook
		set("fileType", "notebook")
		delete(raw, "originalPageCount")
		set("sizeInBytes", "0")
	}
	newContent, err := json.Marshal(raw)
	if err != nil {
		return nil, err
	}

	meta := doc.MetadataFile
	meta.DocumentName = name
	meta.CollectionType = "DocumentType"
	ms := strconv.FormatInt(now.UnixMilli(), 10)
	meta.CreatedTime = ms
	meta.LastModified = ms
	meta.LastOpened = ""
	meta.LastOpenedPage = 0
	meta.Version = 0
	meta.Pinned = false
	meta.Deleted = false
	newMeta, err := json.Marshal(meta)
	if err != nil {
		return nil, err
	}

	id := uuid.NewString()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	add := func(name string, data []byte) error {
		w, err := zw.Create(name)
		if err != nil {
			return err
		}
		_, err = w.Write(data)
		return err
	}
	if err := add(id+storage.MetadataFileExt, newMeta); err != nil {
		return nil, err
	}
	if err := add(id+storage.ContentFileExt, newContent); err != nil {
		return nil, err
	}
	if newPDF != nil {
		if err := add(id+storage.PdfFileExt, newPDF); err != nil {
			return nil, err
		}
	}
	if pagedata != nil {
		if err := add(id+".pagedata", pagedata); err != nil {
			return nil, err
		}
	}
	// per-page files: strokes (.rm) and layer settings (-metadata.json)
	for _, p := range picked {
		for _, suffix := range []string{storage.RmFileExt, "-metadata.json"} {
			f := files[doc.EntryName+"/"+p.id+suffix]
			if f == nil {
				continue
			}
			b, err := readBlob(rs, f.Hash)
			if err != nil {
				return nil, err
			}
			if err := add(id+"/"+p.id+suffix, b); err != nil {
				return nil, err
			}
		}
	}
	if err := zw.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func crdtValue(v interface{}) json.RawMessage {
	b, _ := json.Marshal(struct {
		Timestamp string      `json:"timestamp"`
		Value     interface{} `json:"value"`
	}{"1:1", v})
	return b
}

// pageIndex gives page i of n an ordering key ("ba", "bb", ...): fixed-length strings,
// so they sort in page order
func pageIndex(i, n int) string {
	width := 1
	for c := 26; c < n; c *= 26 {
		width++
	}
	b := make([]byte, width)
	for k := width - 1; k >= 0; k-- {
		b[k] = byte('a' + i%26)
		i /= 26
	}
	return "b" + string(b)
}
