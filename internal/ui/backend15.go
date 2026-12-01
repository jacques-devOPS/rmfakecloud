package ui

import (
	"io"

	"github.com/ddvk/rmfakecloud/internal/app/hub"
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/ui/viewmodel"
	"github.com/google/uuid"
)

type backend15 struct {
	blobHandler blobHandler
	h           *hub.Hub
}

func (b *backend15) GetDocumentTree(uid string) (tree *viewmodel.DocumentTree, err error) {
	hashTree, err := b.blobHandler.GetCachedTree(uid)
	if err != nil {
		return nil, err
	}

	return viewmodel.DocTreeFromHashTree(hashTree), nil
}
func (b *backend15) Export(uid, docid, exporttype string, opt storage.ExportOption) (r io.ReadCloser, err error) {
	if exporttype == "rmdoc" {
		return b.blobHandler.ExportRmDoc(uid, docid)
	}
	r, err = b.blobHandler.Export(uid, docid)
	return
}

func (b *backend15) CreateDocument(uid, filename, parent string, stream io.Reader) (doc *storage.Document, err error) {
	doc, err = b.blobHandler.CreateBlobDocument(uid, filename, parent, stream)
	return
}

func (b *backend15) UpdateDocuments(uid string, ids []string, name, parent *string) (err error) {
	if err = b.blobHandler.UpdateBlobDocuments(uid, ids, name, parent); err == nil {
		b.Sync(uid)
	}
	return err
}
func (b *backend15) CreateFolder(uid, name, parent string) (doc *storage.Document, err error) {
	if doc, err = b.blobHandler.CreateBlobFolder(uid, name, parent); err == nil {
		b.Sync(uid)
	}
	return doc, err
}

func (b *backend15) DeleteDocuments(uid string, ids []string) (err error) {
	if err = b.blobHandler.DeleteBlobDocuments(uid, ids); err == nil {
		b.Sync(uid)
	}
	return err
}

func (b *backend15) TrashIDs(uid string) ([]string, error) {
	return b.blobHandler.TrashIDs(uid)
}

func (b *backend15) Sync(uid string) {
	b.h.NotifySync(uid, uuid.NewString())
}
