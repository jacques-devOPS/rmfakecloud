package ui

import (
	"fmt"
	"io"
	"time"

	"github.com/ddvk/rmfakecloud/internal/app/hub"
	"github.com/ddvk/rmfakecloud/internal/common"
	"github.com/ddvk/rmfakecloud/internal/messages"
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/storage/fs"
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

func (d *backend10) UpdateDocuments(uid string, ids []string, name, parent *string) (err error) {
	if name != nil && len(ids) != 1 {
		return fmt.Errorf("%w: a name can only be set on one item", fs.ErrInvalidMove)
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
			metadata.Parent = fs.NormalizeParent(*parent)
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
	all, err := d.documentHandler.GetAllMetadata(uid)
	if err != nil {
		return err
	}
	children := map[string][]string{}
	for _, m := range all {
		children[m.Parent] = append(children[m.Parent], m.ID)
	}
	seen := map[string]bool{}
	var remove func(id string) error
	remove = func(id string) error {
		if seen[id] {
			return nil
		}
		seen[id] = true
		for _, c := range children[id] {
			if err := remove(c); err != nil {
				return err
			}
		}
		if err := d.documentHandler.RemoveDocument(uid, id); err != nil {
			return err
		}
		log.Info(uiLogger, "Deleted document id: ", id)
		d.hub.Notify(uid, webDevice, hub.DocumentNotification{ID: id}, messages.DocDeletedEvent)
		return nil
	}
	for _, id := range ids {
		if err := remove(id); err != nil {
			return err
		}
	}
	return nil
}

func (d *backend10) TrashIDs(uid string) ([]string, error) {
	all, err := d.documentHandler.GetAllMetadata(uid)
	if err != nil {
		return nil, err
	}
	var ids []string
	for _, m := range all {
		if m.Parent == fs.TrashID {
			ids = append(ids, m.ID)
		}
	}
	return ids, nil
}
