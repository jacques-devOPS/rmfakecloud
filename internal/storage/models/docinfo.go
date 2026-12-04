package models

// The properties of a document, for the viewer's properties panel (V2). Read from the
// document's files as the tablet wrote them; nothing is written. A part that is missing or
// does not parse leaves its fields empty, and the rest is still returned.

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"io"
	"path"
	"sort"
	"strings"
	"time"

	"github.com/ddvk/rmfakecloud/internal/rmformat"
	"github.com/ddvk/rmfakecloud/internal/storage"
	log "github.com/sirupsen/logrus"
	"github.com/unidoc/unipdf/v3/model"
)

// maxTextScan bounds how many page files are decoded to find typed text
const maxTextScan = 300

// DocInfo is what the properties panel shows. Empty fields are left out of the JSON.
type DocInfo struct {
	FileType       string   `json:"fileType"` // pdf, epub, notebook
	Size           int64    `json:"size"`     // all files of the document
	PayloadSize    int64    `json:"payloadSize,omitempty"`
	Pages          int      `json:"pages,omitempty"`
	PagesWithInk   int      `json:"pagesWithInk,omitempty"` // pages with their own .rm file
	Created        string   `json:"created,omitempty"`      // RFC 3339
	Modified       string   `json:"modified,omitempty"`
	LastOpened     string   `json:"lastOpened,omitempty"`
	LastOpenedPage int      `json:"lastOpenedPage,omitempty"` // 1-based
	Pinned         bool     `json:"pinned,omitempty"`
	Tags           []string `json:"tags,omitempty"`
	PageTags       []string `json:"pageTags,omitempty"`

	Device      string   `json:"device,omitempty"`
	Orientation string   `json:"orientation,omitempty"`
	Templates   []string `json:"templates,omitempty"`
	TypedText   bool     `json:"typedText,omitempty"`
	LinesFormat string   `json:"linesFormat,omitempty"`

	// book data: from the .content file, else from the EPUB itself
	Title     string   `json:"title,omitempty"`
	Authors   []string `json:"authors,omitempty"`
	Publisher string   `json:"publisher,omitempty"`
	Published string   `json:"published,omitempty"`
	Language  string   `json:"language,omitempty"`

	PDF *PDFInfo `json:"pdf,omitempty"`
}

// PDFInfo is read from the PDF file itself
type PDFInfo struct {
	Title     string `json:"title,omitempty"`
	Author    string `json:"author,omitempty"`
	Subject   string `json:"subject,omitempty"`
	Keywords  string `json:"keywords,omitempty"`
	Creator   string `json:"creator,omitempty"`
	Producer  string `json:"producer,omitempty"`
	Created   string `json:"created,omitempty"`
	Modified  string `json:"modified,omitempty"`
	Version   string `json:"version,omitempty"`
	Pages     int    `json:"pages,omitempty"`
	PageSize  string `json:"pageSize,omitempty"`
	Encrypted bool   `json:"encrypted,omitempty"`
}

type lwwString struct {
	Value string `json:"value"`
}

type namedTag struct {
	Name string `json:"name"`
}

// UnmarshalJSON takes a tag as {"name": …} (firmware 3.x) or as a plain string
func (t *namedTag) UnmarshalJSON(b []byte) error {
	if json.Unmarshal(b, &t.Name) == nil {
		return nil
	}
	var o struct {
		Name string `json:"name"`
	}
	_ = json.Unmarshal(b, &o) // any other shape: no name
	t.Name = o.Name
	return nil
}

// infoContent: the .content keys the panel shows. The page list and the device come from
// rmformat.ParseContent, as for rendering; only what it does not read is read here.
type infoContent struct {
	FileType         string  `json:"fileType"`
	Orientation      string  `json:"orientation"`
	PageCount        int     `json:"pageCount"`
	ZoomWidth        float64 `json:"customZoomPageWidth"`
	DocumentMetadata struct {
		Title           string   `json:"title"`
		Authors         []string `json:"authors"`
		Publisher       string   `json:"publisher"`
		PublicationDate string   `json:"publicationDate"`
	} `json:"documentMetadata"`
	Tags     []namedTag `json:"tags"`
	PageTags []namedTag `json:"pageTags"`
	CPages   struct {
		LastOpened *lwwString `json:"lastOpened"`
		Pages      []struct {
			ID       string     `json:"id"`
			Template *lwwString `json:"template"`
		} `json:"pages"`
	} `json:"cPages"`
}

// DocumentInfo collects the properties of a sync 1.5 document.
func DocumentInfo(doc *HashDoc, rs RemoteStorage) (*DocInfo, error) {
	info := &DocInfo{
		Created:    msTime(doc.CreatedTime),
		Modified:   msTime(doc.LastModified),
		LastOpened: msTime(doc.LastOpened),
		Pinned:     doc.Pinned,
	}

	var contentBytes, pagedata []byte
	var payload *HashEntry
	var lines []*HashEntry
	for _, f := range doc.Files {
		info.Size += f.Size
		switch path.Ext(f.EntryName) {
		case storage.ContentFileExt:
			contentBytes, _ = readAll(rs, f.Hash) // unreadable: its fields stay empty
		case storage.PdfFileExt, storage.EpubFileExt:
			payload = f
			info.PayloadSize = f.Size
		case storage.RmFileExt:
			lines = append(lines, f)
		case ".pagedata":
			pagedata, _ = readAll(rs, f.Hash)
		}
	}

	var c infoContent
	if err := json.Unmarshal(contentBytes, &c); err != nil && len(contentBytes) > 0 {
		log.Warn("docinfo content: ", err)
	}
	refs, dev, _ := rmformat.ParseContent(contentBytes)

	info.FileType = c.FileType
	if info.FileType == "" {
		info.FileType = "notebook"
		if payload != nil {
			info.FileType = strings.TrimPrefix(path.Ext(payload.EntryName), ".")
		}
	}
	info.Orientation = c.Orientation
	if c.ZoomWidth > 0 {
		info.Device = deviceName(dev)
	}
	info.Title = c.DocumentMetadata.Title
	info.Authors = c.DocumentMetadata.Authors
	info.Publisher = c.DocumentMetadata.Publisher
	info.Published = c.DocumentMetadata.PublicationDate
	info.Tags = tagNames(c.Tags)
	info.PageTags = tagNames(c.PageTags)
	info.Pages = len(refs)
	if info.Pages == 0 {
		info.Pages = c.PageCount
	}
	if c.CPages.LastOpened != nil {
		for i, r := range refs {
			if r.ID == c.CPages.LastOpened.Value {
				info.LastOpenedPage = i + 1
			}
		}
	}
	if info.LastOpenedPage == 0 && doc.LastOpenedPage > 0 && doc.LastOpenedPage < info.Pages {
		info.LastOpenedPage = doc.LastOpenedPage + 1 // .metadata counts from 0
	}
	info.Templates = templates(refs, c, pagedata)
	info.PagesWithInk = pagesWithInk(refs, lines)

	for i, l := range lines {
		if i >= maxTextScan || (info.TypedText && info.LinesFormat != "") {
			break
		}
		b, err := readAll(rs, l.Hash)
		if err != nil {
			continue
		}
		v, err := rmformat.Detect(b)
		if err != nil {
			continue
		}
		if info.LinesFormat == "" || v >= 6 {
			info.LinesFormat = linesFormat(v)
		}
		if !info.TypedText && v >= 6 { // typed text exists from version 6 on
			if p, err := rmformat.Decode(b, rmformat.Options{DPI: dev.DPI}); err == nil {
				info.TypedText = hasText(p)
			}
		}
	}

	if payload != nil {
		switch path.Ext(payload.EntryName) {
		case storage.PdfFileExt:
			info.PDF = pdfInfo(rs, payload.Hash)
			if info.Pages == 0 {
				info.Pages = info.PDF.Pages // uploaded from the web, not opened on the tablet yet
			}
		case storage.EpubFileExt:
			epubInfo(rs, payload.Hash, info)
		}
	}
	return info, nil
}

// templates used by the document's pages, "Blank" left out
func templates(refs []rmformat.PageRef, c infoContent, pagedata []byte) []string {
	seen := map[string]bool{}
	if len(c.CPages.Pages) > 0 {
		live := map[string]bool{}
		for _, r := range refs {
			live[r.ID] = true
		}
		for _, p := range c.CPages.Pages {
			if live[p.ID] && p.Template != nil {
				seen[p.Template.Value] = true
			}
		}
	} else {
		// firmware 2.x: one template name per line, one line per page
		for _, t := range strings.Split(string(pagedata), "\n") {
			seen[strings.TrimSpace(t)] = true
		}
	}
	var out []string
	for t := range seen {
		if t != "" && t != "Blank" {
			out = append(out, t)
		}
	}
	sort.Strings(out)
	return out
}

// pagesWithInk counts the document's pages that have a .rm file; a file left behind by a
// deleted page is not counted. No page list (not opened on a tablet yet): every file.
func pagesWithInk(refs []rmformat.PageRef, lines []*HashEntry) int {
	if len(refs) == 0 {
		return len(lines)
	}
	files := map[string]bool{}
	for _, l := range lines {
		files[strings.TrimSuffix(path.Base(l.EntryName), storage.RmFileExt)] = true
	}
	n := 0
	for _, r := range refs {
		if files[r.ID] {
			n++
		}
	}
	return n
}

func hasText(p *rmformat.Page) bool {
	for _, t := range p.Text {
		if strings.TrimSpace(t.Text) != "" {
			return true
		}
	}
	return false
}

func linesFormat(v int) string {
	if v >= 6 {
		return fmt.Sprintf("version %d (firmware 3.x)", v)
	}
	return fmt.Sprintf("version %d (firmware 2.x or earlier)", v)
}

// deviceName names the tablet a page size belongs to
func deviceName(d rmformat.Device) string {
	w, h := d.Width, d.Height
	if w > h {
		w, h = h, w
	}
	switch {
	case w == rmformat.DeviceRM2.Width && h == rmformat.DeviceRM2.Height:
		return "reMarkable 1 or 2"
	case w == rmformat.DeviceRMPP.Width && h == rmformat.DeviceRMPP.Height:
		return "reMarkable Paper Pro"
	case w == 954 && h == 1696:
		return "reMarkable Paper Pro Move"
	}
	return fmt.Sprintf("%.0f × %.0f px", w, h)
}

func tagNames(tags []namedTag) []string {
	seen := map[string]bool{}
	var out []string
	for _, t := range tags {
		if t.Name != "" && !seen[t.Name] {
			seen[t.Name] = true
			out = append(out, t.Name)
		}
	}
	return out
}

// msTime turns Unix milliseconds (a string, as in .metadata) into RFC 3339; "" when unknown
func msTime(ms string) string {
	t, err := ToTime(ms)
	if err != nil || t.UnixMilli() <= 0 {
		return ""
	}
	return t.UTC().Format(time.RFC3339)
}

func readAll(rs RemoteStorage, hash string) ([]byte, error) {
	r, err := rs.GetReader(hash)
	if err != nil {
		return nil, err
	}
	defer r.Close()
	return io.ReadAll(io.LimitReader(r, rmformat.MaxPageSize+1))
}

// seekable opens a blob for random access; files on disk are not read into memory
func seekable(rs RemoteStorage, hash string) (io.ReadSeeker, io.Closer, error) {
	r, err := rs.GetReader(hash)
	if err != nil {
		return nil, nil, err
	}
	if s, ok := r.(io.ReadSeeker); ok {
		return s, r, nil
	}
	defer r.Close()
	b, err := io.ReadAll(r)
	if err != nil {
		return nil, nil, err
	}
	return bytes.NewReader(b), io.NopCloser(nil), nil
}

func pdfInfo(rs RemoteStorage, hash string) (pi *PDFInfo) {
	pi = &PDFInfo{}
	defer func() {
		// unipdf can panic on a damaged file; the rest of the panel still shows
		if r := recover(); r != nil {
			log.Warn("docinfo pdf: ", r)
		}
	}()
	rsr, closer, err := seekable(rs, hash)
	if err != nil {
		return pi
	}
	defer closer.Close()
	r, err := model.NewPdfReaderLazy(rsr)
	if err != nil {
		log.Warn("docinfo pdf: ", err)
		return pi
	}
	pi.Version = r.PdfVersion().String()
	if enc, _ := r.IsEncrypted(); enc {
		pi.Encrypted = true
		if ok, _ := r.Decrypt([]byte("")); !ok {
			return pi
		}
	}
	if n, err := r.GetNumPages(); err == nil {
		pi.Pages = n
	}
	if p, err := r.GetPage(1); err == nil {
		if box, err := p.GetMediaBox(); err == nil {
			pi.PageSize = paperSize(box.Width(), box.Height())
		}
	}
	if d, err := r.GetPdfInfo(); err == nil && d != nil {
		pi.Title, pi.Author, pi.Subject = d.Title.Decoded(), d.Author.Decoded(), d.Subject.Decoded()
		pi.Keywords, pi.Creator, pi.Producer = d.Keywords.Decoded(), d.Creator.Decoded(), d.Producer.Decoded()
		if d.CreationDate != nil {
			pi.Created = d.CreationDate.ToGoTime().UTC().Format(time.RFC3339)
		}
		if d.ModifiedDate != nil {
			pi.Modified = d.ModifiedDate.ToGoTime().UTC().Format(time.RFC3339)
		}
	}
	return pi
}

// paperSize gives PDF points in millimetres, with the paper name when one matches
func paperSize(wPt, hPt float64) string {
	w, h := wPt*25.4/72, hPt*25.4/72
	near := func(a, b float64) bool { return a-b < 2 && b-a < 2 }
	s := fmt.Sprintf("%.0f × %.0f mm", w, h)
	for _, p := range []struct {
		n    string
		w, h float64
	}{{"A4", 210, 297}, {"A5", 148, 210}, {"Letter", 215.9, 279.4}, {"Legal", 215.9, 355.6}} {
		if (near(w, p.w) && near(h, p.h)) || (near(w, p.h) && near(h, p.w)) {
			return s + " (" + p.n + ")"
		}
	}
	return s
}

// epubInfo fills the book fields the .content file left empty, from the EPUB's package file
func epubInfo(rs RemoteStorage, hash string, info *DocInfo) {
	rsr, closer, err := seekable(rs, hash)
	if err != nil {
		return
	}
	defer closer.Close()
	ra, ok := rsr.(io.ReaderAt)
	if !ok {
		return
	}
	size, err := rsr.Seek(0, io.SeekEnd)
	if err != nil {
		return
	}
	zr, err := zip.NewReader(ra, size)
	if err != nil {
		return
	}
	open := func(name string) []byte {
		f, err := zr.Open(name)
		if err != nil {
			return nil
		}
		defer f.Close()
		b, _ := io.ReadAll(io.LimitReader(f, 4<<20))
		return b
	}
	var container struct {
		Rootfiles []struct {
			Path string `xml:"full-path,attr"`
		} `xml:"rootfiles>rootfile"`
	}
	if xml.Unmarshal(open("META-INF/container.xml"), &container) != nil || len(container.Rootfiles) == 0 {
		return
	}
	var opf struct {
		Title     []string `xml:"metadata>title"`
		Creator   []string `xml:"metadata>creator"`
		Publisher []string `xml:"metadata>publisher"`
		Language  []string `xml:"metadata>language"`
		Date      []string `xml:"metadata>date"`
	}
	if xml.Unmarshal(open(container.Rootfiles[0].Path), &opf) != nil {
		return
	}
	first := func(s []string) string {
		if len(s) > 0 {
			return strings.TrimSpace(s[0])
		}
		return ""
	}
	if info.Title == "" {
		info.Title = first(opf.Title)
	}
	if len(info.Authors) == 0 {
		for _, c := range opf.Creator {
			if c = strings.TrimSpace(c); c != "" {
				info.Authors = append(info.Authors, c)
			}
		}
	}
	if info.Publisher == "" {
		info.Publisher = first(opf.Publisher)
	}
	if info.Published == "" {
		info.Published = first(opf.Date)
	}
	info.Language = first(opf.Language)
}
