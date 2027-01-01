package models

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"reflect"
	"strings"
	"testing"
)

func info(t *testing.T, files map[string][]byte, meta MetadataFile) *DocInfo {
	t.Helper()
	d, st := doc(files)
	d.MetadataFile = meta
	for _, f := range d.Files {
		f.Size = int64(len(st[f.Hash]))
	}
	got, err := DocumentInfo(d, st)
	if err != nil {
		t.Fatal(err)
	}
	return got
}

// firmware 3.x notebook: page list, templates, tags and last page from the .content
// file; typed text found in a page; one page deleted
func TestInfoNotebook(t *testing.T) {
	content := `{"fileType":"notebook","orientation":"portrait",
	 "customZoomPageWidth":1620,"customZoomPageHeight":2160,
	 "tags":[{"name":"work","timestamp":"1:1"}],
	 "pageTags":[{"name":"todo","pageId":"p2"},{"name":"todo","pageId":"p3"}],
	 "cPages":{"lastOpened":{"value":"p3"},"pages":[
	  {"id":"p1","template":{"value":"Blank"}},
	  {"id":"gone","deleted":{"value":1},"template":{"value":"Dots S"}},
	  {"id":"p2","template":{"value":"Lined"}},
	  {"id":"p3","template":{"value":"Grid"}}]}}`
	text := testdata(t, "Bold_Heading_Bullet_Normal.rm")
	got := info(t, map[string][]byte{
		"doc.content": []byte(content),
		"p2.rm":       text,
	}, MetadataFile{CreatedTime: "1700000000000", LastModified: "0", Pinned: true})

	want := &DocInfo{
		FileType: "notebook", Size: int64(len(content) + len(text)),
		Pages: 3, PagesWithInk: 1, Created: "2023-11-14T22:13:20Z",
		LastOpenedPage: 3, Pinned: true, Tags: []string{"work"}, PageTags: []string{"todo"},
		Orientation: "portrait",
		Templates:   []string{"Grid", "Lined"}, TypedText: true, LinesFormat: "6",
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got  %+v\nwant %+v", got, want)
	}
}

// firmware 2.x notebook: pages listed in "pages", templates in .pagedata, version 5 lines,
// no typed text; the last page from .metadata (0-based); plain-string tags. No fileType in
// the .content file and no PDF or EPUB: the type is left empty, not guessed.
func TestInfoOldNotebook(t *testing.T) {
	got := info(t, map[string][]byte{
		"doc.content":  []byte(`{"pages":["a","b"],"tags":["old"],"customZoomPageWidth":1404,"customZoomPageHeight":1872}`),
		"doc.pagedata": []byte("Blank\nLS Checklist\n"),
		"a.rm":         testdata(t, "test_v5.rm"),
	}, MetadataFile{LastOpenedPage: 1})
	if got.FileType != "" || got.Pages != 2 || got.LastOpenedPage != 2 || got.TypedText ||
		got.LinesFormat != "5" ||
		!reflect.DeepEqual(got.Templates, []string{"LS Checklist"}) || !reflect.DeepEqual(got.Tags, []string{"old"}) {
		t.Errorf("%+v", got)
	}
}

// a PDF uploaded from the web: no page list yet, so pages come from the PDF itself
func TestInfoPdf(t *testing.T) {
	pdf := backgroundPdf(t, 4)
	got := info(t, map[string][]byte{
		"doc.content": []byte(`{"fileType":"pdf","pages":[]}`),
		"doc.pdf":     pdf,
	}, MetadataFile{})
	if got.FileType != "pdf" || got.Pages != 4 || got.PayloadSize != int64(len(pdf)) {
		t.Errorf("%+v", got)
	}
	if got.PDF == nil || got.PDF.Pages != 4 || got.PDF.Version == "" || got.PDF.PageSize != "216 × 279 mm" {
		t.Errorf("pdf %+v", got.PDF)
	}
}

// a damaged PDF: the panel still gets the rest
func TestInfoDamagedPdf(t *testing.T) {
	got := info(t, map[string][]byte{"doc.content": []byte(`{"fileType":"pdf"}`), "doc.pdf": []byte("%PDF-1.4 broken")}, MetadataFile{})
	if got.FileType != "pdf" || got.PDF == nil || got.PDF.Pages != 0 {
		t.Errorf("%+v", got)
	}
}

// an EPUB: book data from the EPUB's package file when the .content file has none
func TestInfoEpub(t *testing.T) {
	var b bytes.Buffer
	z := zip.NewWriter(&b)
	for name, body := range map[string]string{
		"META-INF/container.xml": `<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`,
		"OEBPS/content.opf": `<package><metadata><title>A Book</title><creator>One</creator><creator>Two</creator>
			<publisher>Press</publisher><language>en</language><date>2020</date></metadata></package>`,
	} {
		w, _ := z.Create(name)
		w.Write([]byte(body))
	}
	z.Close()
	got := info(t, map[string][]byte{
		"doc.content": []byte(`{"fileType":"epub","documentMetadata":{"title":"Title from the tablet"}}`),
		"doc.epub":    b.Bytes(),
	}, MetadataFile{})
	if got.FileType != "epub" || got.Title != "Title from the tablet" || !reflect.DeepEqual(got.Authors, []string{"One", "Two"}) ||
		got.Publisher != "Press" || got.Language != "en" || got.Published != "2020" {
		t.Errorf("%+v", got)
	}
}

// a deleted page's .rm file left behind is not a page written on; a last page of 0 in
// .metadata is also "never opened", so no last page is shown
func TestInfoDeletedPageAndFirstPage(t *testing.T) {
	got := info(t, map[string][]byte{
		"doc.content": []byte(`{"cPages":{"pages":[{"id":"p1"},{"id":"gone","deleted":{"value":1}}]}}`),
		"p1.rm":       testdata(t, "test_v5.rm"),
		"gone.rm":     testdata(t, "Bold_Heading_Bullet_Normal.rm"),
	}, MetadataFile{LastOpenedPage: 0})
	// every .rm version found is listed, the deleted page's file included: it is in the
	// document; its typed text is not the document's
	if got.Pages != 1 || got.PagesWithInk != 1 || got.LastOpenedPage != 0 || got.LinesFormat != "5, 6" || got.TypedText {
		t.Errorf("%+v", got)
	}
}

// a .content file that cannot be read: the rest is still returned
func TestInfoUnreadableContent(t *testing.T) {
	d, st := doc(map[string][]byte{"doc.pdf": backgroundPdf(t, 2)})
	d.Files = append(d.Files, &HashEntry{Hash: "missing", EntryName: "doc.content"})
	got, err := DocumentInfo(d, st)
	if err != nil || got.FileType != "pdf" || got.Pages != 2 {
		t.Errorf("%+v %v", got, err)
	}
}

// a type the files do not give is left out of the answer, not sent empty; versions sort as
// numbers, 10 after 6
func TestInfoNoTypeAndVersions(t *testing.T) {
	v10 := append([]byte("reMarkable .lines file, version=10         "), make([]byte, 20)...)
	got := info(t, map[string][]byte{
		"doc.content": []byte(`{}`),
		"a.rm":        testdata(t, "Bold_Heading_Bullet_Normal.rm"),
		"b.rm":        v10,
	}, MetadataFile{})
	if got.LinesFormat != "6, 10" {
		t.Errorf("versions %q", got.LinesFormat)
	}
	b, _ := json.Marshal(got)
	if strings.Contains(string(b), `"fileType"`) {
		t.Errorf("empty type sent: %s", b)
	}
}
