package fs

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"os"
	"path/filepath"
	"strings"

	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/storage/models"
)

// Thumbnails made by a browser are kept here so every device can reuse them (#91).
// One JPEG per document, named <docid>.<hash of its pages>.jpg: when the pages
// change the name changes, so an old thumbnail is never served.

// MaxThumbnailSize is the largest thumbnail accepted from a browser
const MaxThumbnailSize = 256 << 10

// ErrNoThumbnail means no thumbnail is stored for the current version of the document
var ErrNoThumbnail = errors.New("no thumbnail")

func (fs *FileSystemStorage) thumbnailDir(uid string) string {
	return filepath.Join(fs.getUserPath(uid), "thumbnails")
}

// thumbnailName checks the id (it becomes a file name) and gives the current file name
func (fs *FileSystemStorage) thumbnailName(uid, docid string) (string, error) {
	if docid == "" || strings.ContainsAny(docid, `/\.`) {
		return "", errors.New("invalid document id")
	}
	tree, err := fs.GetCachedTree(uid)
	if err != nil {
		return "", err
	}
	doc, err := tree.FindDoc(docid)
	if err != nil {
		return "", err
	}
	return docid + "." + pagesKey(doc) + ".jpg", nil
}

// pagesKey hashes the document's files except its metadata: renaming or moving
// the document does not change its pages, so its thumbnail stays valid
func pagesKey(doc *models.HashDoc) string {
	h := sha256.New()
	for _, f := range doc.Files {
		if !strings.HasSuffix(f.EntryName, storage.MetadataFileExt) {
			h.Write([]byte(f.EntryName + ":" + f.Hash + "\n"))
		}
	}
	return hex.EncodeToString(h.Sum(nil))[:16]
}

// GetThumbnail returns the stored thumbnail of the document's current version
func (fs *FileSystemStorage) GetThumbnail(uid, docid string) ([]byte, error) {
	name, err := fs.thumbnailName(uid, docid)
	if err != nil {
		return nil, err
	}
	data, err := os.ReadFile(filepath.Join(fs.thumbnailDir(uid), name))
	if errors.Is(err, os.ErrNotExist) {
		return nil, ErrNoThumbnail
	}
	return data, err
}

// PutThumbnail stores a JPEG thumbnail for the document's current version and
// removes the ones of older versions
func (fs *FileSystemStorage) PutThumbnail(uid, docid string, jpeg []byte) error {
	if len(jpeg) > MaxThumbnailSize || !bytes.HasPrefix(jpeg, []byte{0xFF, 0xD8, 0xFF}) {
		return errors.New("not a JPEG thumbnail")
	}
	name, err := fs.thumbnailName(uid, docid)
	if err != nil {
		return err
	}
	dir := fs.thumbnailDir(uid)
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	old, _ := filepath.Glob(filepath.Join(dir, docid+".*.jpg"))
	tmp := filepath.Join(dir, name+".tmp")
	if err := os.WriteFile(tmp, jpeg, 0600); err != nil {
		return err
	}
	if err := os.Rename(tmp, filepath.Join(dir, name)); err != nil {
		return err
	}
	for _, f := range old {
		if filepath.Base(f) != name {
			os.Remove(f)
		}
	}
	// documents deleted on the tablet leave their thumbnails behind: clear them here
	fs.pruneThumbnails(uid)
	return nil
}

// pruneThumbnails removes the thumbnails of documents that no longer exist
// (deleted permanently, from the web or from the tablet). Documents in the
// trash still exist and keep theirs.
func (fs *FileSystemStorage) pruneThumbnails(uid string) {
	files, _ := filepath.Glob(filepath.Join(fs.thumbnailDir(uid), "*.jpg"))
	if len(files) == 0 {
		return
	}
	tree, err := fs.GetCachedTree(uid)
	if err != nil {
		return
	}
	for _, f := range files {
		docid, _, _ := strings.Cut(filepath.Base(f), ".")
		if _, err := tree.FindDoc(docid); err != nil {
			os.Remove(f)
		}
	}
}
