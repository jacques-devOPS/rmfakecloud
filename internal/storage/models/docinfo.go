package models

// The properties of a document, for the viewer's properties panel (V2). Read from the
// document's files as the tablet wrote them; nothing is written. Only what the files say:
// nothing is guessed or named from another value (no device from a page size, no paper name). A part that is missing or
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

// rmHeaderRead: bytes read from a page file to find its version (the header is 43)
const rmHeaderRead = 64

// DocInfo is what the properties panel shows. Empty fields are left out of the JSON.
type DocInfo struct {
	FileType       string   `json:"fileType,omitempty"` // pdf, epub, notebook: from .content, else the PDF or EPUB file
	Size           int64    `json:"size"`               // all files of the document
	PayloadSize    int64    `json:"payloadSize,omitempty"`
	Pages          int      `json:"pages,omitempty"`
	PagesWithInk   int      `json:"pagesWithInk,omitempty"` // live pages with a .rm file; strokes not read
	Created        string   `json:"created,omitempty"`      // RFC 3339
	Modified       string   `json:"modified,omitempty"`
	LastOpened     string   `json:"lastOpened,omitempty"`
	LastOpenedPage int      `json:"lastOpenedPage,omitempty"` // 1-based
	Pinned         bool     `json:"pinned,omitempty"`
	Tags           []string `json:"tags,omitempty"`
	PageTags       []string `json:"pageTags,omitempty"`

	Orientation string   `json:"orientation,omitempty"`
	Templates   []string `json:"templates,omitempty"`
	TypedText   bool     `json:"typedText,omitempty"`
	LinesFormat string   `json:"linesFormat,omitempty"` // .rm versions found, e.g. "6" or "5, 6"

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
	FileType         string `json:"fileType"`
	Orientation      string `json:"orientation"`
	PageCount        int    `json:"pageCount"`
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
	if info.FileType == "" && payload != nil {
		info.FileType = strings.TrimPrefix(path.Ext(payload.EntryName), ".")
	}
	info.Orientation = c.Orientation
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

	live := map[string]bool{}
	for _, r := range refs {
		live[r.ID] = true
	}
	versions := map[int]bool{}
	decoded := 0
	for _, l := range lines {
		head, err := readN(rs, l.Hash, rmHeaderRead) // the version is in the header
		if err != nil {
			continue
		}
		v, err := rmformat.Detect(head)
		if err != nil {
			continue
		}
		versions[v] = true
		onPage := len(refs) == 0 || live[strings.TrimSuffix(path.Base(l.EntryName), storage.RmFileExt)]
		// typed text exists from version 6 on; deleted pages left out; at most maxTextScan decoded
		if info.TypedText || v < 6 || !onPage || decoded >= maxTextScan {
			continue
		}
		decoded++
		if b, err := readAll(rs, l.Hash); err == nil {
			if p, err := rmformat.Decode(b, rmformat.Options{DPI: dev.DPI}); err == nil {
				info.TypedText = hasText(p)
			}
		}
	}

	info.LinesFormat = versionList(versions)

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

// versionList: the .rm versions found, lowest first, e.g. "5, 6"
func versionList(found map[int]bool) string {
	var vs []int
	for v := range found {
		vs = append(vs, v)
	}
	sort.Ints(vs)
	s := make([]string, len(vs))
	for i, v := range vs {
		s[i] = fmt.Sprint(v)
	}
	return strings.Join(s, ", ")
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
	return readN(rs, hash, rmformat.MaxPageSize+1)
}

func readN(rs RemoteStorage, hash string, n int64) ([]byte, error) {
	r, err := rs.GetReader(hash)
	if err != nil {
		return nil, err
	}
	defer r.Close()
	return io.ReadAll(io.LimitReader(r, n))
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
			pi.PageSize = pageSize(box.Width(), box.Height())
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

// pageSize gives the first page's media box, PDF points (1/72 inch) in millimetres
func pageSize(wPt, hPt float64) string {
	return fmt.Sprintf("%.0f × %.0f mm", wPt*25.4/72, hPt*25.4/72)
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
