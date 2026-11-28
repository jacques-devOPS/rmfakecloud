package models

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"io"
	"strings"
	"testing"
	"time"
)

// unzip loads an .rmdoc archive as a document in memory storage
func unzip(t *testing.T, data []byte) (*HashDoc, memStorage, map[string][]byte) {
	t.Helper()
	zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		t.Fatal(err)
	}
	st := memStorage{}
	raw := map[string][]byte{}
	doc := &HashDoc{}
	for _, f := range zr.File {
		rc, _ := f.Open()
		b, _ := io.ReadAll(rc)
		rc.Close()
		raw[f.Name] = b
		st[f.Name] = b
		doc.Files = append(doc.Files, &HashEntry{Hash: f.Name, EntryName: f.Name, Size: int64(len(b))})
		if strings.HasSuffix(f.Name, ".metadata") {
			doc.EntryName = strings.TrimSuffix(f.Name, ".metadata")
			_ = json.Unmarshal(b, &doc.MetadataFile)
		}
	}
	return doc, st, raw
}

func TestExtractRmdocNotebookPage(t *testing.T) {
	id := "nb"
	src, st := loadTestDoc(t, id, map[string]string{
		id + ".content": "notebook.content",
		id + "/611007e8-5642-4a16-abbc-899d40e8045b.rm": "611007e8-5642-4a16-abbc-899d40e8045b.rm",
		id + "/a2252521-4421-41ba-b3cb-e69a8d6f76d9.rm": "a2252521-4421-41ba-b3cb-e69a8d6f76d9.rm",
	})
	src.DocumentName = "Notes"
	out, err := ExtractRmdoc(src, st, "2", "Notes - p2", time.Unix(1700000000, 0))
	if err != nil {
		t.Fatal(err)
	}
	doc, st2, raw := unzip(t, out)
	if doc.DocumentName != "Notes - p2" || doc.EntryName == id {
		t.Errorf("name %q id %q", doc.DocumentName, doc.EntryName)
	}
	if _, ok := raw[doc.EntryName+"/a2252521-4421-41ba-b3cb-e69a8d6f76d9.rm"]; !ok {
		t.Error("strokes of page 2 missing")
	}
	if _, ok := raw[doc.EntryName+"/611007e8-5642-4a16-abbc-899d40e8045b.rm"]; ok {
		t.Error("page 1 should not be copied")
	}
	info, err := DocumentInfo(doc, st2)
	if err != nil || info.Pages != 1 || info.FileType != "notebook" || info.LinesFormat == "" {
		t.Errorf("info %+v %v", info, err)
	}
	a, err := ArchiveFromHashDoc(doc, st2)
	if err != nil || len(a.Pages) != 1 || a.Scenes[0] == nil {
		t.Fatalf("re-read: %v pages=%d", err, len(a.Pages))
	}
}

func TestExtractRmdocAnnotatedPdf(t *testing.T) {
	id := "doc"
	content := `{"fileType":"pdf","pageCount":3,"originalPageCount":2,"extraKeep":"yes","cPages":{"original":{"timestamp":"1:1","value":2},"pages":[
		{"id":"p1","idx":{"timestamp":"1:1","value":"ba"},"redir":{"timestamp":"1:1","value":0},"template":{"timestamp":"1:1","value":"Blank"}},
		{"id":"ins","idx":{"timestamp":"1:1","value":"bb"}},
		{"id":"p2","idx":{"timestamp":"1:1","value":"bc"},"redir":{"timestamp":"1:1","value":1}},
		{"id":"gone","deleted":{"timestamp":"1:1","value":1},"redir":{"timestamp":"1:1","value":1}}]}}`
	src, st := loadTestDoc(t, id, map[string]string{
		id + ".content": content,
		id + ".pdf":     "doc.pdf",
		id + "/p1.rm":   "highlighter.rm",
	})

	// pages 3 then 1: PDF pages 2 then 1, re-ordered, highlight kept on p1
	out, err := ExtractRmdoc(src, st, "3,1", "x", time.Now())
	if err != nil {
		t.Fatal(err)
	}
	doc, st2, raw := unzip(t, out)
	var c struct {
		FileType string                 `json:"fileType"`
		Extra    string                 `json:"extraKeep"`
		Count    int                    `json:"pageCount"`
		CPages   map[string]interface{} `json:"cPages"`
	}
	_ = json.Unmarshal(raw[doc.EntryName+".content"], &c)
	if c.FileType != "pdf" || c.Count != 2 || c.Extra != "yes" {
		t.Errorf("content %+v", c)
	}
	pages := c.CPages["pages"].([]interface{})
	first := pages[0].(map[string]interface{})
	second := pages[1].(map[string]interface{})
	if first["id"] != "p2" || second["id"] != "p1" {
		t.Fatalf("order %v", pages)
	}
	redir := func(p map[string]interface{}) float64 { return p["redir"].(map[string]interface{})["value"].(float64) }
	idx := func(p map[string]interface{}) string { return p["idx"].(map[string]interface{})["value"].(string) }
	if redir(first) != 0 || redir(second) != 1 || !(idx(first) < idx(second)) {
		t.Errorf("redir %v %v idx %v %v", redir(first), redir(second), idx(first), idx(second))
	}
	if second["template"] == nil {
		t.Error("template of p1 lost")
	}
	if _, ok := raw[doc.EntryName+"/p1.rm"]; !ok {
		t.Error("annotation of p1 missing")
	}
	info, _ := DocumentInfo(doc, st2)
	if info.PDF == nil || info.PDF.Pages != 2 {
		t.Errorf("new pdf: %+v", info.PDF)
	}

	// only the inserted page: becomes a plain notebook without the PDF
	out, err = ExtractRmdoc(src, st, "2", "y", time.Now())
	if err != nil {
		t.Fatal(err)
	}
	_, _, raw = unzip(t, out)
	for name := range raw {
		if strings.HasSuffix(name, ".pdf") {
			t.Error("PDF kept although no page uses it")
		}
	}

	if _, err := ExtractRmdoc(src, st, "4", "z", time.Now()); err == nil {
		t.Error("page 4 of 3: expected an error")
	}
}

func TestPageIndexSorted(t *testing.T) {
	prev := ""
	for i := 0; i < 700; i++ {
		k := pageIndex(i, 700)
		if k <= prev {
			t.Fatalf("%d: %q not after %q", i, k, prev)
		}
		prev = k
	}
}

// a PDF uploaded from the web, never opened on a tablet: no page list in .content
func TestExtractRmdocPdfWithoutPageList(t *testing.T) {
	id := "web"
	src, st := loadTestDoc(t, id, map[string]string{
		id + ".content": `{"fileType":"pdf"}`,
		id + ".pdf":     "doc.pdf",
	})
	out, err := ExtractRmdoc(src, st, "2", "w", time.Now())
	if err != nil {
		t.Fatal(err)
	}
	doc, st2, _ := unzip(t, out)
	info, err := DocumentInfo(doc, st2)
	if err != nil || info.FileType != "pdf" || info.Pages != 1 || info.PDF == nil || info.PDF.Pages != 1 {
		t.Fatalf("info %+v pdf %+v err %v", info, info.PDF, err)
	}
	a, err := ArchiveFromHashDoc(doc, st2)
	if err != nil || len(a.Pages) != 1 || a.Pages[0].DocPage != 1 {
		t.Fatalf("re-read: %v %+v", err, a.Pages)
	}
}
