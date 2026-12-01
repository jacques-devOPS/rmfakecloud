package fs

// Library changes made from the web interface on sync 1.5: rename, move, trash,
// restore, permanent delete and empty trash. Each call is one root update, however
// many items it changes, and every check runs inside the update: when the tablet
// changes the library at the same moment, the update is retried on the tablet's new
// tree and checked again.

import (
	"bytes"
	"fmt"
	"io"
	"time"

	"github.com/ddvk/rmfakecloud/internal/common"
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/storage/models"
)

// UpdateBlobDocuments renames and/or moves documents. A nil name or parent is left
// unchanged; a name can only be given for a single document.
func (fs *FileSystemStorage) UpdateBlobDocuments(uid string, ids []string, name, parent *string) error {
	ids = storage.Unique(ids)
	if len(ids) == 0 {
		return nil
	}
	if name != nil && len(ids) != 1 {
		return fmt.Errorf("%w: a name can only be set on one item", storage.ErrInvalidMove)
	}
	if parent != nil {
		p := storage.NormalizeParent(*parent)
		parent = &p
	}
	now := models.FromTime(time.Now())
	return fs.changeTree(uid, func(t *models.HashTree, blobs *LocalBlobStorage) error {
		items := libraryItems(t)
		for _, id := range ids {
			if parent != nil {
				if err := items.CheckDestination(id, *parent); err != nil {
					return err
				}
			} else if _, ok := items[id]; !ok {
				return fmt.Errorf("%w: %s", storage.ErrNotFound, id)
			}
		}
		for _, id := range ids {
			doc, _ := t.FindDoc(id)
			if parent != nil {
				doc.Parent = *parent
			}
			if name != nil {
				doc.DocumentName = *name
			}
			doc.LastModified = now
			doc.Version++
			if err := writeDocMetadata(doc, blobs); err != nil {
				return err
			}
		}
		return t.Rehash()
	})
}

// DeleteBlobDocuments removes items in the trash for good, with everything inside the
// folders among them. Items outside the trash are refused.
func (fs *FileSystemStorage) DeleteBlobDocuments(uid string, ids []string) error {
	ids = storage.Unique(ids)
	return fs.changeTree(uid, func(t *models.HashTree, _ *LocalBlobStorage) error {
		items := libraryItems(t)
		for _, id := range ids {
			if err := items.CheckInTrash(id); err != nil {
				return err
			}
		}
		return removeDocs(t, items.WithDescendants(ids))
	})
}

// EmptyBlobTrash removes everything in the trash for good. What is in the trash is
// read inside the update, so an item restored on the tablet meanwhile is kept.
func (fs *FileSystemStorage) EmptyBlobTrash(uid string) error {
	return fs.changeTree(uid, func(t *models.HashTree, _ *LocalBlobStorage) error {
		items := libraryItems(t)
		return removeDocs(t, items.WithDescendants(items.InTrash()))
	})
}

func (fs *FileSystemStorage) changeTree(uid string, change func(*models.HashTree, *LocalBlobStorage) error) error {
	tree, err := fs.GetCachedTree(uid)
	if err != nil {
		return err
	}
	blobs := fs.BlobStorage(uid)
	return updateTree(tree, blobs, func(t *models.HashTree) error { return change(t, blobs) })
}

func libraryItems(t *models.HashTree) storage.Items {
	items := storage.Items{}
	for _, d := range t.Docs {
		items[d.EntryName] = storage.Item{
			ID:       d.EntryName,
			Parent:   d.Parent,
			IsFolder: d.CollectionType == common.CollectionType,
		}
	}
	return items
}

func removeDocs(t *models.HashTree, ids []string) error {
	for _, id := range ids {
		if err := t.Remove(id); err != nil {
			return fmt.Errorf("%w: %s", storage.ErrNotFound, id)
		}
	}
	return nil
}

// writeDocMetadata stores a document's changed metadata and its new index, with the
// size of the new metadata blob, so the index and the root summary stay exact.
func writeDocMetadata(doc *models.HashDoc, blobs *LocalBlobStorage) error {
	metadataHash, metadataReader, err := doc.MetadataReader()
	if err != nil {
		return err
	}
	metadata, err := io.ReadAll(metadataReader)
	if err != nil {
		return err
	}
	if err := blobs.Write(metadataHash, bytes.NewReader(metadata)); err != nil {
		return err
	}
	for _, f := range doc.Files {
		if f.IsMetadata() {
			// the document's size moves by the same amount as its metadata file
			doc.Size += int64(len(metadata)) - f.Size
			f.Hash = metadataHash
			f.Size = int64(len(metadata))
			break
		}
	}
	if err := doc.Rehash(); err != nil {
		return err
	}
	indexReader, err := doc.IndexReader()
	if err != nil {
		return err
	}
	return blobs.Write(doc.Hash, indexReader)
}
