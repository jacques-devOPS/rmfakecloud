package fs

// Where display keeps what it made (design DC, step DC3; doorway.CopyStore): one folder
// per user, apart from the synced files. This file knows how to keep files by name; it
// knows nothing about pages or drawing.

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/ddvk/rmfakecloud/internal/common"
	"github.com/ddvk/rmfakecloud/internal/doorway"
	log "github.com/sirupsen/logrus"
)

const (
	displayCopiesFolder = "display-copies"
	copyExt             = ".pdf"
	sizeExt             = ".size"
	failedFile          = "failed.json"
	// minFreeShare: below this share of the data disk free, no new display copy is kept
	minFreeShare = 0.10
)

// diskFree gives the share of the disk that is free (0 to 1); ok is false where it
// cannot be read. A variable, so that tests can give their own reading.
var diskFree = diskFreeShare

var guardOnce sync.Once

// displayCopies is one user's folder of display copies
type displayCopies struct {
	dir     string
	dataDir string
}

// failedLists: the list of failed pages of each user, read from its file once and kept
// in memory; only this server writes the file. One request at a time reads or changes
// it.
var failedLists sync.Map // folder -> *failedList

type failedList struct {
	sync.Mutex
	loaded   bool
	versions map[string]string // version -> reason
}

// DisplayCopies gives the place where display keeps what it made for a user.
func (fs *FileSystemStorage) DisplayCopies(uid string) doorway.CopyStore {
	return &displayCopies{dir: filepath.Join(fs.getUserPath(uid), displayCopiesFolder), dataDir: fs.Cfg.DataDir}
}

// a version is 16 hex characters (display.versionOf); anything else is refused, so that
// no name can reach outside the folder
func validVersion(v string) bool {
	if len(v) != 16 {
		return false
	}
	for _, c := range v {
		if !strings.ContainsRune("0123456789abcdef", c) {
			return false
		}
	}
	return true
}

func (d *displayCopies) path(version, ext string) string {
	return filepath.Join(d.dir, version+ext)
}

func (d *displayCopies) Copy(version string) ([]byte, bool) {
	if !validVersion(version) {
		return nil, false
	}
	b, err := os.ReadFile(d.path(version, copyExt))
	return b, err == nil
}

func (d *displayCopies) KeepCopy(version string, pdf []byte) error {
	if !validVersion(version) {
		return fmt.Errorf("not a version: %q", version)
	}
	free, ok := diskFree(d.dataDir)
	if !ok {
		guardOnce.Do(func() {
			log.Warn("[display copies] the free disk space cannot be read here: the disk guard does nothing")
		})
	} else if free < minFreeShare {
		return nil // the disk guard: nothing new is kept
	}
	if err := os.MkdirAll(d.dir, 0700); err != nil {
		return err
	}
	return common.WriteFileSafely(d.path(version, copyExt), pdf, 0600)
}

func (d *displayCopies) Size(version string) (float64, float64, bool) {
	if !validVersion(version) {
		return 0, 0, false
	}
	b, err := os.ReadFile(d.path(version, sizeExt))
	if err != nil {
		return 0, 0, false
	}
	var w, h float64
	if _, err := fmt.Sscanf(string(b), "%g %g", &w, &h); err != nil {
		return 0, 0, false
	}
	return w, h, true
}

func (d *displayCopies) KeepSize(version string, width, height float64) error {
	if !validVersion(version) {
		return fmt.Errorf("not a version: %q", version)
	}
	if err := os.MkdirAll(d.dir, 0700); err != nil {
		return err
	}
	return common.WriteFileSafely(d.path(version, sizeExt), []byte(fmt.Sprintf("%g %g", width, height)), 0600)
}

// failed gives the user's list, locked, read from its file the first time; the caller
// unlocks it
func (d *displayCopies) failed() *failedList {
	m, _ := failedLists.LoadOrStore(d.dir, &failedList{})
	l := m.(*failedList)
	l.Lock()
	if !l.loaded {
		l.versions = map[string]string{}
		if b, err := os.ReadFile(filepath.Join(d.dir, failedFile)); err == nil {
			_ = json.Unmarshal(b, &l.versions)
		}
		l.loaded = true
	}
	return l
}

func (d *displayCopies) writeFailed(failed map[string]string) error {
	b, err := json.Marshal(failed)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(d.dir, 0700); err != nil {
		return err
	}
	return common.WriteFileSafely(filepath.Join(d.dir, failedFile), b, 0600)
}

func (d *displayCopies) Failed(version string) (string, bool) {
	l := d.failed()
	defer l.Unlock()
	reason, ok := l.versions[version]
	return reason, ok
}

func (d *displayCopies) KeepFailed(version, reason string) error {
	if !validVersion(version) {
		return fmt.Errorf("not a version: %q", version)
	}
	l := d.failed()
	defer l.Unlock()
	l.versions[version] = reason
	return d.writeFailed(l.versions)
}

func (d *displayCopies) RemoveUnused(used map[string]bool, minAge time.Duration) error {
	entries, err := os.ReadDir(d.dir)
	if os.IsNotExist(err) {
		return nil
	}
	if err != nil {
		return err
	}
	for _, e := range entries {
		name := e.Name()
		ext := filepath.Ext(name)
		version := strings.TrimSuffix(name, ext)
		if e.IsDir() || (ext != copyExt && ext != sizeExt) || !validVersion(version) || used[version] {
			continue // only copies and sizes are removed here; anything else stays
		}
		info, err := e.Info()
		if err != nil || time.Since(info.ModTime()) < minAge {
			continue
		}
		if err := os.Remove(filepath.Join(d.dir, name)); err != nil && !os.IsNotExist(err) {
			return err
		}
	}
	l := d.failed()
	defer l.Unlock()
	changed := false
	for v := range l.versions {
		if !used[v] {
			delete(l.versions, v)
			changed = true
		}
	}
	if !changed {
		return nil
	}
	return d.writeFailed(l.versions)
}

var _ doorway.CopyStore = (*displayCopies)(nil)
