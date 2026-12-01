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

	pageMap := make(map[string]string)
	var contentBytes []byte
	for _, f := range doc.Files {
		filext := path.Ext(f.EntryName)
		name := strings.TrimSuffix(path.Base(f.EntryName), filext)
		switch filext {
		case storage.ContentFileExt:
			blob, err := rs.GetReader(f.Hash)
			if err != nil {
				return nil, err
			}
			defer blob.Close()
			contentBytes, err = io.ReadAll(blob)
			if err != nil {
				return nil, err
			}
			if err := json.Unmarshal(contentBytes, &a.Content); err != nil {
				// newer firmware changed some fields; the page list is read by rmformat
				log.Warn("content: ", err)
			}
		case storage.EpubFileExt:
			fallthrough
		case storage.PdfFileExt:
			blob, err := rs.GetReader(f.Hash)
			if err != nil {
				return nil, err
			}
			// defer blob.Close()
			// contentBytes, err := ioutil.ReadAll(blob)
			// if err != nil {
			// 	return nil, err
			// }
			// a.Payload = contentBytes
			//HACK:
			a.PayloadReader = blob.(io.ReadSeekCloser)

		case ".json":
			//metadata
		case storage.RmFileExt:
			log.Debug("adding page ", name)
			pageMap[name] = f.Hash
		}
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
		if hash, ok := pageMap[ref.ID]; ok {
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

func readBlob(rs RemoteStorage, hash string) ([]byte, error) {
	reader, err := rs.GetReader(hash)
	if err != nil {
		return nil, err
	}
	defer reader.Close()
	return io.ReadAll(io.LimitReader(reader, rmformat.MaxPageSize+1))
}
