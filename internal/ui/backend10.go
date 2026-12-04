package ui

import (
	"errors"
	"fmt"
	"io"
	"os"
	"time"

	"github.com/ddvk/rmfakecloud/internal/app/hub"
	"github.com/ddvk/rmfakecloud/internal/common"
	"github.com/ddvk/rmfakecloud/internal/messages"
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/storage/models"
	"github.com/ddvk/rmfakecloud/internal/ui/viewmodel"
	log "github.com/sirupsen/logrus"
)

const webDevice = "web"

type backend10 struct {
	documentHandler documentHandler
	hub             *hub.Hub
}

func (d *backend10) Sync(uid string) {
	//nop
}

// DocumentInfo: sync 1.0 keeps the document as one archive; the panel shows its metadata only
func (d *backend10) DocumentInfo(uid, docID string) (*models.DocInfo, error) {
	m, err := d.documentHandler.GetMetadata(uid, docID)
	if errors.Is(err, os.ErrNotExist) {
		return nil, fmt.Errorf("%w: %s", storage.ErrNotFound, docID)
	}
	if err != nil {
		return nil, err
	}
	info := &models.DocInfo{Modified: m.ModifiedClient, Pinned: m.Bookmarked}
	if m.CurrentPage > 0 { // 0 is also "never opened"; same rule as sync 1.5
		info.LastOpenedPage = m.CurrentPage + 1
	}
	return info, nil
}

func (d *backend10) CreateFolder(uid, filename, parent string) (doc *storage.Document, err error) {
	doc, err = d.documentHandler.CreateFolder(uid, filename, parent)
	if err != nil {
		return
	}

	ntf := hub.DocumentNotification{
		ID:      doc.ID,
		Type:    common.CollectionType,
		Version: 1,
		Parent:  parent,
		Name:    doc.Name,
	}
	log.Info(uiLogger, "created folder", doc.ID)
	d.hub.Notify(uid, webDevice, ntf, messages.DocAddedEvent)
	return
}
func (d *backend10) CreateDocument(uid, filename, parent string, stream io.Reader) (doc *storage.Document, err error) {
	doc, err = d.documentHandler.CreateDocument(uid, filename, parent, stream)
	if err != nil {
		return
	}

	ntf := hub.DocumentNotification{
		ID:      doc.ID,
		Type:    common.DocumentType,
		Version: 1,
		Parent:  parent,
		Name:    doc.Name,
	}
	log.Info(uiLogger, ui10, "Uploaded document id", doc.ID)
	d.hub.Notify(uid, webDevice, ntf, messages.DocAddedEvent)
	return
}

func (d *backend10) GetDocumentTree(uid string) (tree *viewmodel.DocumentTree, err error) {
	documents, err := d.documentHandler.GetAllMetadata(uid)
	if err != nil {
		return nil, err
	}
	docs := make([]*viewmodel.InternalDoc, 0)
	for _, d := range documents {
		lastMod, err := time.Parse(time.RFC3339Nano, d.ModifiedClient)
		if err != nil {
			log.Warn("incorrect time for: ", d.VissibleName, " value: ", lastMod)
		}
		docs = append(docs, &viewmodel.InternalDoc{
			ID:           d.ID,
			Parent:       d.Parent,
			Name:         d.VissibleName,
			Type:         d.Type,
			FileType:     "TODO",
			LastModified: lastMod,
		})

	}
	return viewmodel.DocTreeFromRawMetadata(docs), nil
}
func (d *backend10) Export(uid, docID, exporttype string, opt storage.ExportOption) (stream io.ReadCloser, err error) {
	r, err := d.documentHandler.ExportDocument(uid, docID, exporttype, opt)
	if err != nil {
		return nil, err
	}
	log.Info(uiLogger, ui10, "Exported document id: ", docID)
	return r, nil
}

// libraryItems reads the library for the shared rules; sync 1.0 keeps only metadata
func (d *backend10) libraryItems(uid string) (storage.Items, error) {
	all, err := d.documentHandler.GetAllMetadata(uid)
	if err != nil {
		return nil, err
	}
	items := storage.Items{}
	for _, m := range all {
		items[m.ID] = storage.Item{ID: m.ID, Parent: m.Parent, IsFolder: m.Type == common.CollectionType}
	}
	return items, nil
}

// UpdateDocuments checks every item before changing any; sync 1.0 then writes them
// one by one (it has no single update for the whole library)
func (d *backend10) UpdateDocuments(uid string, ids []string, name, parent *string) (err error) {
	ids = storage.Unique(ids)
	if name != nil && len(ids) != 1 {
		return fmt.Errorf("%w: a name can only be set on one item", storage.ErrInvalidMove)
	}
	if parent != nil {
		p := storage.NormalizeParent(*parent)
		parent = &p
	}
	items, err := d.libraryItems(uid)
	if err != nil {
		return err
	}
	for _, id := range ids {
		if parent != nil {
			err = items.CheckDestination(id, *parent)
		} else if _, ok := items[id]; !ok {
			err = fmt.Errorf("%w: %s", storage.ErrNotFound, id)
		}
		if err != nil {
			return err
		}
	}
	for _, docID := range ids {
		metadata, err := d.documentHandler.GetMetadata(uid, docID)
		if err != nil {
			return err
		}
		if name != nil {
			metadata.VissibleName = *name
		}
		if parent != nil {
			metadata.Parent = *parent
		}
		metadata.Version++

		if err = d.documentHandler.UpdateMetadata(uid, metadata); err != nil {
			return err
		}
		ntf := hub.DocumentNotification{
			ID:      docID,
			Type:    metadata.Type,
			Version: metadata.Version,
			Parent:  metadata.Parent,
			Name:    metadata.VissibleName,
		}
		log.Info(uiLogger, "Updated document id: ", docID)
		d.hub.Notify(uid, webDevice, ntf, messages.DocAddedEvent)
	}
	return nil
}

func (d *backend10) DeleteDocuments(uid string, ids []string) (err error) {
	items, err := d.libraryItems(uid)
	if err != nil {
		return err
	}
	ids = storage.Unique(ids)
	for _, id := range ids {
		if err := items.CheckInTrash(id); err != nil {
			return err
		}
	}
	return d.remove(uid, items.WithDescendants(ids))
}

func (d *backend10) EmptyTrash(uid string) (err error) {
	items, err := d.libraryItems(uid)
	if err != nil {
		return err
	}
	return d.remove(uid, items.WithDescendants(items.InTrash()))
}

func (d *backend10) remove(uid string, ids []string) error {
	for _, id := range ids {
		if err := d.documentHandler.RemoveDocument(uid, id); err != nil {
			return err
		}
		log.Info(uiLogger, "Deleted document id: ", id)
		d.hub.Notify(uid, webDevice, hub.DocumentNotification{ID: id}, messages.DocDeletedEvent)
	}
	return nil
}
