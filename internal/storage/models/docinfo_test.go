package models

import (
	"archive/zip"
	"bytes"
	"os"
	"path/filepath"
	"testing"
)

func TestDocumentInfoNotebook(t *testing.T) {
	id := "nb"
	doc, st := loadTestDoc(t, id, map[string]string{
		id + ".content": "notebook.content",
		id + "/611007e8-5642-4a16-abbc-899d40e8045b.rm": "611007e8-5642-4a16-abbc-899d40e8045b.rm",
		id + "/a2252521-4421-41ba-b3cb-e69a8d6f76d9.rm": "a2252521-4421-41ba-b3cb-e69a8d6f76d9.rm",
	})
	doc.DocumentName = "Notes"
	doc.CreatedTime = "1762182146585"
	info, err := DocumentInfo(doc, st)
	if err != nil {
		t.Fatal(err)
	}
	if info.FileType != "notebook" || info.Pages != 2 || info.PagesWithInk != 2 {
		t.Errorf("type %q pages %d ink %d", info.FileType, info.Pages, info.PagesWithInk)
	}
	if info.Device != "reMarkable 1 or 2" || info.LinesFormat != "v6 (firmware 3.x)" {
		t.Errorf("device %q lines %q", info.Device, info.LinesFormat)
	}
	if info.LastOpenedPage != 2 {
		t.Errorf("last opened page %d, want 2", info.LastOpenedPage)
	}
	if info.Created != "2025-11-03T15:02:26Z" {
		t.Errorf("created %q", info.Created)
	}
}

func TestDocumentInfoTypedText(t *testing.T) {
	text, err := os.ReadFile(filepath.Join("..", "exporter", "testdata", "Bold_Heading_Bullet_Normal.rm"))
	if err != nil {
		t.Fatal(err)
	}
	st := memStorage{
		"c": []byte(`{"fileType":"notebook","customZoomPageWidth":1620,"customZoomPageHeight":2160,
			"tags":[{"name":"work","timestamp":"1:1"}],
			"cPages":{"pages":[{"id":"p","template":{"value":"P Lines small"}}]}}`),
		"r": text,
	}
	doc := &HashDoc{HashEntry: HashEntry{EntryName: "t"}, Files: []*HashEntry{
		{Hash: "c", EntryName: "t.content"}, {Hash: "r", EntryName: "t/p.rm"},
	}}
	info, err := DocumentInfo(doc, st)
	if err != nil {
		t.Fatal(err)
	}
	if !info.TypedText {
		t.Error("typed text not detected")
	}
	if info.Device != "reMarkable Paper Pro" {
		t.Errorf("device %q", info.Device)
	}
	if len(info.Templates) != 1 || info.Templates[0] != "P Lines small" {
		t.Errorf("templates %v", info.Templates)
	}
	if len(info.Tags) != 1 || info.Tags[0] != "work" {
		t.Errorf("tags %v", info.Tags)
	}
}

func TestDocumentInfoPDF(t *testing.T) {
	id := "doc"
	doc, st := loadTestDoc(t, id, map[string]string{
		id + ".content": `{"fileType":"pdf","cPages":{"pages":[{"id":"p1","redir":{"value":0}},{"id":"ins"}]}}`,
		id + ".pdf":     "doc.pdf",
	})
	info, err := DocumentInfo(doc, st)
	if err != nil {
		t.Fatal(err)
	}
	if info.FileType != "pdf" || info.Pages != 2 || info.PDF == nil {
		t.Fatalf("type %q pages %d pdf %v", info.FileType, info.Pages, info.PDF)
	}
	if info.PDF.Pages == 0 || info.PDF.PageSize == "" || info.PDF.Version == "" {
		t.Errorf("pdf info incomplete: %+v", info.PDF)
	}
}

func TestDocumentInfoEPUB(t *testing.T) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, _ := zw.Create("META-INF/container.xml")
	w.Write([]byte(`<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`))
	w, _ = zw.Create("OEBPS/content.opf")
	w.Write([]byte(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Gunnm</dc:title><dc:creator>Yukito Kishiro</dc:creator><dc:publisher>Kodansha</dc:publisher><dc:language>en</dc:language></metadata></package>`))
	zw.Close()
	st := memStorage{"c": []byte(`{"fileType":"epub","pageCount":12}`), "e": buf.Bytes()}
	doc := &HashDoc{HashEntry: HashEntry{EntryName: "b"}, Files: []*HashEntry{
		{Hash: "c", EntryName: "b.content"}, {Hash: "e", EntryName: "b.epub", Size: int64(buf.Len())},
	}}
	info, err := DocumentInfo(doc, st)
	if err != nil {
		t.Fatal(err)
	}
	if info.Title != "Gunnm" || len(info.Authors) != 1 || info.Publisher != "Kodansha" || info.Language != "en" {
		t.Errorf("epub metadata: %+v", info)
	}
	if info.Pages != 12 || info.PayloadSize == 0 {
		t.Errorf("pages %d payload %d", info.Pages, info.PayloadSize)
	}
}
