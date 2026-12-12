package fs

// Web viewer positions (#162): the last page the web viewer showed, per document and
// per user, in <data>/users/<user id>/.viewer.json. The file is outside the library:
// it is never synced and the tablet never sees it; the tablet keeps its own position.

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"sort"
	"sync"
	"time"

	log "github.com/sirupsen/logrus"
)

const (
	viewerPositionsFile = ".viewer.json"
	// maxViewerPositions is how many documents are remembered; the oldest go first
	maxViewerPositions = 500
)

type viewerPosition struct {
	Page int   `json:"page"`
	At   int64 `json:"at"` // Unix milliseconds of the last change
}

type viewerPositionsData struct {
	Positions map[string]viewerPosition `json:"positions"`
}

var (
	viewerPositionsMu sync.Mutex
	viewerNow         = func() int64 { return time.Now().UnixMilli() }
)

func (fs *FileSystemStorage) viewerPositionsPath(uid string) string {
	return filepath.Join(fs.getUserPath(uid), viewerPositionsFile)
}

func (fs *FileSystemStorage) readViewerPositions(uid string) (*viewerPositionsData, error) {
	d := &viewerPositionsData{Positions: map[string]viewerPosition{}}
	b, err := os.ReadFile(fs.viewerPositionsPath(uid))
	if errors.Is(err, os.ErrNotExist) {
		return d, nil
	}
	if err != nil {
		return nil, err
	}
	if err := json.Unmarshal(b, d); err != nil {
		// a broken file (e.g. cut short) is read as empty; the next save replaces it
		log.Warn("viewer positions: ", err, ", starting again")
		return &viewerPositionsData{Positions: map[string]viewerPosition{}}, nil
	}
	if d.Positions == nil {
		d.Positions = map[string]viewerPosition{}
	}
	return d, nil
}

// writeViewerPositions replaces the file in one step (a temporary file, then a rename)
func (fs *FileSystemStorage) writeViewerPositions(uid string, d *viewerPositionsData) error {
	b, err := json.Marshal(d)
	if err != nil {
		return err
	}
	p := fs.viewerPositionsPath(uid)
	tmp, err := os.CreateTemp(filepath.Dir(p), viewerPositionsFile+".*")
	if err != nil {
		return err
	}
	if _, err := tmp.Write(b); err != nil {
		tmp.Close()
		os.Remove(tmp.Name())
		return err
	}
	if err := tmp.Close(); err != nil {
		os.Remove(tmp.Name())
		return err
	}
	return os.Rename(tmp.Name(), p)
}

// GetViewerPosition gives the last page the web viewer showed for a document; ok is
// false when none is kept
func (fs *FileSystemStorage) GetViewerPosition(uid, docid string) (page int, ok bool, err error) {
	viewerPositionsMu.Lock()
	defer viewerPositionsMu.Unlock()
	d, err := fs.readViewerPositions(uid)
	if err != nil {
		return 0, false, err
	}
	p, ok := d.Positions[docid]
	return p.Page, ok, nil
}

// SetViewerPosition keeps the page the web viewer shows for a document (1 or more);
// past maxViewerPositions documents, the ones changed longest ago are dropped
func (fs *FileSystemStorage) SetViewerPosition(uid, docid string, page int) error {
	if docid == "" || page < 1 {
		return errors.New("viewer position: a document and a page of 1 or more are needed")
	}
	viewerPositionsMu.Lock()
	defer viewerPositionsMu.Unlock()
	d, err := fs.readViewerPositions(uid)
	if err != nil {
		return err
	}
	d.Positions[docid] = viewerPosition{Page: page, At: viewerNow()}
	if extra := len(d.Positions) - maxViewerPositions; extra > 0 {
		ids := make([]string, 0, len(d.Positions))
		for id := range d.Positions {
			ids = append(ids, id)
		}
		sort.Slice(ids, func(i, j int) bool {
			a, b := d.Positions[ids[i]], d.Positions[ids[j]]
			if a.At != b.At {
				return a.At < b.At
			}
			return ids[i] < ids[j]
		})
		for _, id := range ids[:extra] {
			delete(d.Positions, id)
		}
	}
	return fs.writeViewerPositions(uid, d)
}

// KeepViewerPositions drops the positions of documents for which keep is false (used
// after a delete, with the documents that are left)
func (fs *FileSystemStorage) KeepViewerPositions(uid string, keep func(docid string) bool) error {
	viewerPositionsMu.Lock()
	defer viewerPositionsMu.Unlock()
	d, err := fs.readViewerPositions(uid)
	if err != nil {
		return err
	}
	changed := false
	for id := range d.Positions {
		if !keep(id) {
			delete(d.Positions, id)
			changed = true
		}
	}
	if !changed {
		return nil
	}
	return fs.writeViewerPositions(uid, d)
}
