package models

import (
	"encoding/json"
	"io"
	"path"
	"strings"

	"github.com/ddvk/rmfakecloud/internal/rmformat"
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/storage/exporter"
	"github.com/juruen/rmapi/archive"
	log "github.com/sirupsen/logrus"
)

// ArchiveFromHashDoc reads an archive
func ArchiveFromHashDoc(doc *HashDoc, rs RemoteStorage) (*exporter.MyArchive, error) {
	uuid := doc.EntryName
	a := exporter.MyArchive{
		Zip: archive.Zip{
			UUID: uuid,
		},
	}

	files := filesOf(doc)
	var contentBytes []byte
	if files.content != "" {
		var err error
		if contentBytes, err = readBlob(rs, files.content); err != nil {
			return nil, err
		}
		if err := json.Unmarshal(contentBytes, &a.Content); err != nil {
			// newer firmware changed some fields; the page list is read by rmformat
			log.Warn("content: ", err)
		}
	}
	if files.docFile != "" {
		blob, err := rs.GetReader(files.docFile)
		if err != nil {
			return nil, err
		}
		//HACK:
		a.PayloadReader = blob.(io.ReadSeekCloser)
	}

	refs, dev, err := rmformat.ParseContent(contentBytes)
	if err != nil {
		log.Warn("content: ", err)
	}
	a.Device = dev
	opts := rmformat.Options{DPI: dev.DPI}
	if a.PayloadReader != nil {
		opts.DPI = rmformat.DeviceRM2.DPI // pdf/epub pages
	}

	// every listed page is kept, drawn on or not, so that page N of the
	// export stays aligned with page N of the document
	for _, ref := range refs {
		var decoded *rmformat.Page
		if hash, ok := files.pages[ref.ID]; ok {
			data, err := readBlob(rs, hash)
			if err != nil {
				return nil, err
			}
			if decoded, err = rmformat.Decode(data, opts); err != nil {
				log.Warnf("page %s: drawn without its content: %v", ref.ID, err)
			}
		}
		a.Pages = append(a.Pages, archive.Page{Pagedata: "Blank", DocPage: ref.DocPage - 1})
		a.Decoded = append(a.Decoded, decoded)
	}

	return &a, nil
}

// documentFiles is what a document's list of files holds, by kind. Sync 1.5 stores each
// file under its hash.
type documentFiles struct {
	content  string            // hash of the .content file; "" when there is none
	docFile  string            // hash of the document file (PDF or EPUB); "" when there is none
	docName  string            // its entry name (its extension says PDF or EPUB)
	docSize  int64             // its size in bytes
	pages    map[string]string // page id -> hash of its page file
	pagedata string            // hash of the .pagedata file (firmware 2.x templates); "" when none
}

// filesOf sorts a document's list of files by kind; it reads no file.
func filesOf(doc *HashDoc) documentFiles {
	files := documentFiles{pages: map[string]string{}}
	for _, f := range doc.Files {
		ext := path.Ext(f.EntryName)
		switch ext {
		case storage.ContentFileExt:
			files.content = f.Hash
		case storage.PdfFileExt, storage.EpubFileExt:
			files.docFile, files.docName, files.docSize = f.Hash, f.EntryName, f.Size
		case storage.RmFileExt:
			files.pages[strings.TrimSuffix(path.Base(f.EntryName), ext)] = f.Hash
		case ".pagedata":
			files.pagedata = f.Hash
		}
	}
	return files
}

// readBlob reads one stored file by its hash. A file larger than a page file may be
// (rmformat.MaxPageSize) is cut one byte past that limit, so that the reader of the
// file reports it as too large; no file of a document is larger in practice.
func readBlob(rs RemoteStorage, hash string) ([]byte, error) {
	return readBlobN(rs, hash, rmformat.MaxPageSize+1)
}

// readBlobN reads at most n bytes of one stored file (a page file's header, for one)
func readBlobN(rs RemoteStorage, hash string, n int64) ([]byte, error) {
	reader, err := rs.GetReader(hash)
	if err != nil {
		return nil, err
	}
	defer reader.Close()
	return io.ReadAll(io.LimitReader(reader, n))
}
