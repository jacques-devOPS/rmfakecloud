package models

import (
	"bytes"
	"encoding/json"
	"io"
	"path"
	"strings"

	"github.com/ddvk/rmfakecloud/internal/rmscene"
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/storage/exporter"
	"github.com/juruen/rmapi/archive"
	"github.com/juruen/rmapi/encoding/rm"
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
				// newer firmware changed some fields; the page list is read from cPages below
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

	var cp cPagesContent
	if len(contentBytes) > 0 && json.Unmarshal(contentBytes, &cp) == nil {
		a.ScreenWidth, a.ScreenHeight = cp.PageWidth, cp.PageHeight
	}

	for _, p := range pageList(&a.Content, contentBytes) {
		// every listed page is kept, with or without strokes, so that
		// page N of the export stays aligned with page N of the document
		page := archive.Page{
			Pagedata: "Blank",
			DocPage:  p.docPage,
		}
		var scene *rmscene.SceneTree

		if hash, ok := pageMap[p.id]; ok {
			log.Debug("page ", hash)
			pageBin, err := readBlob(rs, hash)
			if err != nil {
				return nil, err
			}

			if bytes.HasPrefix(pageBin, []byte(rmV6Header)) {
				// firmware 3.x: lines format v6
				scene, err = rmscene.ReadSceneTree(bytes.NewReader(pageBin))
				if err != nil {
					log.Warnf("page %s: cannot parse v6 lines, rendering without strokes: %v", p.id, err)
					scene = nil
				}
			} else {
				rmpage := rm.New()
				if err := rmpage.UnmarshalBinary(pageBin); err != nil {
					log.Warnf("page %s: cannot parse lines, rendering without strokes: %v", p.id, err)
				} else {
					page.Data = rmpage
				}
			}
		}

		a.Pages = append(a.Pages, page)
		a.Scenes = append(a.Scenes, scene)
	}

	return &a, nil
}

const rmV6Header = "reMarkable .lines file, version=6"

type pageRef struct {
	id string
	// 1-based page of the underlying pdf/epub, 0 = no background page
	docPage int
}

// cPagesContent is the page list of the .content format used by firmware 3.x
type cPagesContent struct {
	PageWidth  float64 `json:"customZoomPageWidth"`
	PageHeight float64 `json:"customZoomPageHeight"`
	CPages     struct {
		Pages []struct {
			ID      string `json:"id"`
			Deleted *struct {
				Value int `json:"value"`
			} `json:"deleted"`
			Redir *struct {
				Value int `json:"value"`
			} `json:"redir"`
		} `json:"pages"`
	} `json:"cPages"`
}

// pageList returns the pages in order, from the legacy "pages" list or,
// when that is empty, from "cPages" (firmware 3.x)
func pageList(content *archive.Content, contentBytes []byte) []pageRef {
	var refs []pageRef

	if len(content.Pages) > 0 {
		for i, id := range content.Pages {
			docPage := i + 1
			if len(content.RedirectionMap) == len(content.Pages) {
				docPage = content.RedirectionMap[i] + 1 // -1 (inserted page) -> 0
			}
			refs = append(refs, pageRef{id: id, docPage: docPage})
		}
		return refs
	}

	var cp cPagesContent
	if err := json.Unmarshal(contentBytes, &cp); err != nil {
		log.Warn("cannot parse cPages: ", err)
		return refs
	}
	for _, pg := range cp.CPages.Pages {
		if pg.Deleted != nil && pg.Deleted.Value != 0 {
			continue
		}
		docPage := 0
		if pg.Redir != nil {
			docPage = pg.Redir.Value + 1
		}
		refs = append(refs, pageRef{id: pg.ID, docPage: docPage})
	}
	return refs
}

func readBlob(rs RemoteStorage, hash string) ([]byte, error) {
	reader, err := rs.GetReader(hash)
	if err != nil {
		return nil, err
	}
	defer reader.Close()
	return io.ReadAll(reader)
}
