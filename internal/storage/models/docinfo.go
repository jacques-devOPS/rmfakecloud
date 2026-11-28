package models

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"io"
	"path"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/ddvk/rmfakecloud/internal/rmscene"
	"github.com/ddvk/rmfakecloud/internal/storage"
	log "github.com/sirupsen/logrus"
	"github.com/unidoc/unipdf/v3/model"
)

// maxTextScan bounds how many notebook pages are parsed to detect typed text
const maxTextScan = 300

// DocInfo is what the web viewer's properties panel shows about a document
type DocInfo struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	FileType   string `json:"fileType"` // pdf, epub, notebook
	Created    string `json:"created,omitempty"`
	Modified   string `json:"modified,omitempty"`
	LastOpened string `json:"lastOpened,omitempty"`
	// 1-based; 0 when unknown
	LastOpenedPage int      `json:"lastOpenedPage,omitempty"`
	Pinned         bool     `json:"pinned"`
	Tags           []string `json:"tags,omitempty"`
	// total size of all files of the document
	Size int64 `json:"size"`
	// size of the PDF or EPUB alone
	PayloadSize int64 `json:"payloadSize,omitempty"`
	Pages       int   `json:"pages"`
	// pages that have their own lines file (written or annotated)
	PagesWithInk int `json:"pagesWithInk"`

	Orientation   string   `json:"orientation,omitempty"`
	FormatVersion int      `json:"formatVersion,omitempty"`
	LinesFormat   string   `json:"linesFormat,omitempty"`
	Device        string   `json:"device,omitempty"`
	Templates     []string `json:"templates,omitempty"`
	TypedText     bool     `json:"typedText"`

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

type lww[T any] struct {
	Value T `json:"value"`
}

// infoContent is the part of the .content file used here (old and new formats)
type infoContent struct {
	FileType         string  `json:"fileType"`
	Orientation      string  `json:"orientation"`
	FormatVersion    int     `json:"formatVersion"`
	PageCount        int     `json:"pageCount"`
	CoverPageNumber  int     `json:"coverPageNumber"`
	PageWidth        float64 `json:"customZoomPageWidth"`
	PageHeight       float64 `json:"customZoomPageHeight"`
	DocumentMetadata struct {
		Title           string   `json:"title"`
		Authors         []string `json:"authors"`
		Publisher       string   `json:"publisher"`
		PublicationDate string   `json:"publicationDate"`
	} `json:"documentMetadata"`
	Tags   []json.RawMessage `json:"tags"`
	Pages  []string          `json:"pages"`
	CPages struct {
		LastOpened *lww[string] `json:"lastOpened"`
		Pages      []struct {
			ID       string       `json:"id"`
			Deleted  *lww[int]    `json:"deleted"`
			Template *lww[string] `json:"template"`
		} `json:"pages"`
	} `json:"cPages"`
}

// DocumentInfo collects the properties of a document from its metadata,
// content, payload and pages. Missing or unreadable parts are skipped.
func DocumentInfo(doc *HashDoc, rs RemoteStorage) (*DocInfo, error) {
	info := &DocInfo{
		ID:         doc.EntryName,
		Name:       doc.DocumentName,
		Created:    msToTime(doc.CreatedTime),
		Modified:   msToTime(doc.LastModified),
		LastOpened: msToTime(doc.LastOpened),
		Pinned:     doc.Pinned,
	}

	var content infoContent
	var payload *HashEntry
	var lines []*HashEntry
	var pagedata []byte
	for _, f := range doc.Files {
		info.Size += f.Size
		switch path.Ext(f.EntryName) {
		case storage.ContentFileExt:
			b, err := readBlob(rs, f.Hash)
			if err != nil {
				return nil, err
			}
			if err := json.Unmarshal(b, &content); err != nil {
				log.Warn("docinfo content: ", err)
			}
		case storage.PdfFileExt, storage.EpubFileExt:
			payload = f
			info.PayloadSize = f.Size
		case storage.RmFileExt:
			lines = append(lines, f)
		case ".pagedata":
			pagedata, _ = readBlob(rs, f.Hash)
		}
	}

	info.FileType = content.FileType
	if info.FileType == "" {
		info.FileType = "notebook"
		if payload != nil {
			info.FileType = strings.TrimPrefix(path.Ext(payload.EntryName), ".")
		}
	}
	info.Orientation = content.Orientation
	info.FormatVersion = content.FormatVersion
	info.Device = deviceFor(content.PageWidth, content.PageHeight)
	info.Title = content.DocumentMetadata.Title
	info.Authors = content.DocumentMetadata.Authors
	info.Publisher = content.DocumentMetadata.Publisher
	info.Published = content.DocumentMetadata.PublicationDate
	info.Tags = tagNames(content.Tags)
	info.PagesWithInk = len(lines)

	// page list, templates, last opened page
	templates := map[string]bool{}
	var pageIDs []string
	if len(content.Pages) > 0 {
		pageIDs = content.Pages
		for _, t := range strings.Split(string(pagedata), "\n") {
			if t = strings.TrimSpace(t); t != "" {
				templates[t] = true
			}
		}
	} else {
		for _, p := range content.CPages.Pages {
			if p.Deleted != nil && p.Deleted.Value != 0 {
				continue
			}
			pageIDs = append(pageIDs, p.ID)
			if p.Template != nil && p.Template.Value != "" {
				templates[p.Template.Value] = true
			}
		}
	}
	info.Pages = len(pageIDs)
	if info.Pages == 0 {
		info.Pages = content.PageCount
	}
	if content.CPages.LastOpened != nil {
		for i, id := range pageIDs {
			if id == content.CPages.LastOpened.Value {
				info.LastOpenedPage = i + 1
			}
		}
	}
	if info.LastOpenedPage == 0 && doc.LastOpenedPage > 0 && doc.LastOpenedPage < info.Pages {
		// metadata counts from 0
		info.LastOpenedPage = doc.LastOpenedPage + 1
	}
	delete(templates, "Blank")
	for t := range templates {
		info.Templates = append(info.Templates, t)
	}
	sort.Strings(info.Templates)

	// lines format and typed text
	for i, l := range lines {
		if i >= maxTextScan {
			break
		}
		b, err := readBlob(rs, l.Hash)
		if err != nil {
			continue
		}
		if !bytes.HasPrefix(b, []byte(rmV6Header)) {
			if info.LinesFormat == "" {
				info.LinesFormat = "v5 or earlier (firmware 2.x)"
			}
			continue
		}
		info.LinesFormat = "v6 (firmware 3.x)"
		if info.TypedText {
			continue
		}
		scene, err := rmscene.ReadSceneTree(bytes.NewReader(b))
		if err == nil && hasText(scene) {
			info.TypedText = true
		}
	}

	if payload != nil {
		switch path.Ext(payload.EntryName) {
		case storage.PdfFileExt:
			info.PDF = pdfInfo(rs, payload.Hash)
			if info.Pages == 0 {
				// uploaded from the web, never opened on the tablet: no page list yet
				info.Pages = info.PDF.Pages
			}
		case storage.EpubFileExt:
			epubInfo(rs, payload.Hash, info)
		}
	}
	return info, nil
}

func hasText(scene *rmscene.SceneTree) bool {
	if scene == nil || scene.RootText == nil || scene.RootText.Items == nil {
		return false
	}
	for _, it := range scene.RootText.Items.Items {
		if s, ok := it.Value.(string); ok && it.DeletedLength == 0 && strings.TrimSpace(s) != "" {
			return true
		}
	}
	return false
}

// deviceFor names the tablet a page size belongs to
func deviceFor(w, h float64) string {
	if w > h {
		w, h = h, w
	}
	switch {
	case w == 0:
		return ""
	case w == 1404 && h == 1872:
		return "reMarkable 1 or 2"
	case w == 1620 && h == 2160:
		return "reMarkable Paper Pro"
	case w == 954 && h == 1696:
		return "reMarkable Paper Pro Move"
	}
	return fmt.Sprintf("%.0f × %.0f px", w, h)
}

func tagNames(raw []json.RawMessage) []string {
	var names []string
	for _, r := range raw {
		var s string
		if json.Unmarshal(r, &s) == nil && s != "" {
			names = append(names, s)
			continue
		}
		var t struct {
			Name string `json:"name"`
		}
		if json.Unmarshal(r, &t) == nil && t.Name != "" {
			names = append(names, t.Name)
		}
	}
	return names
}

func msToTime(ms string) string {
	if ms == "" || ms == "0" {
		return ""
	}
	n, err := strconv.ParseInt(ms, 10, 64)
	if err != nil || n <= 0 {
		return ""
	}
	t := time.UnixMilli(n)
	if t.Year() > 9999 {
		return ""
	}
	return t.UTC().Format(time.RFC3339)
}

func pdfInfo(rs RemoteStorage, hash string) (pi *PDFInfo) {
	pi = &PDFInfo{}
	defer func() {
		// unipdf can panic on damaged files; the rest of the panel still shows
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
		pi.Title = d.Title.Decoded()
		pi.Author = d.Author.Decoded()
		pi.Subject = d.Subject.Decoded()
		pi.Keywords = d.Keywords.Decoded()
		pi.Creator = d.Creator.Decoded()
		pi.Producer = d.Producer.Decoded()
		if d.CreationDate != nil {
			pi.Created = d.CreationDate.ToGoTime().UTC().Format(time.RFC3339)
		}
		if d.ModifiedDate != nil {
			pi.Modified = d.ModifiedDate.ToGoTime().UTC().Format(time.RFC3339)
		}
	}
	return pi
}

// pageSize gives points as millimetres, with the paper name when it matches
func pageSize(wPt, hPt float64) string {
	w, h := wPt*25.4/72, hPt*25.4/72
	near := func(a, b float64) bool { return a-b < 2 && b-a < 2 }
	names := []struct {
		n    string
		w, h float64
	}{{"A4", 210, 297}, {"A5", 148, 210}, {"Letter", 215.9, 279.4}, {"Legal", 215.9, 355.6}}
	s := fmt.Sprintf("%.0f × %.0f mm", w, h)
	for _, p := range names {
		if (near(w, p.w) && near(h, p.h)) || (near(w, p.h) && near(h, p.w)) {
			return s + " (" + p.n + ")"
		}
	}
	return s
}

// epubInfo reads title, authors, publisher and language from the EPUB package file
// when the .content file does not have them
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
		for _, f := range zr.File {
			if f.Name == name {
				rc, err := f.Open()
				if err != nil {
					return nil
				}
				defer rc.Close()
				data, _ := io.ReadAll(io.LimitReader(rc, 4<<20))
				return data
			}
		}
		return nil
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

// seekable opens a blob for random access without loading it in memory
// when the storage allows it (files on disk do)
func seekable(rs RemoteStorage, hash string) (io.ReadSeeker, io.Closer, error) {
	blob, err := rs.GetReader(hash)
	if err != nil {
		return nil, nil, err
	}
	if s, ok := blob.(io.ReadSeeker); ok {
		return s, blob, nil
	}
	defer blob.Close()
	b, err := io.ReadAll(blob)
	if err != nil {
		return nil, nil, err
	}
	return bytes.NewReader(b), io.NopCloser(nil), nil
}
