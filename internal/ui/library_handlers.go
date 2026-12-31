package ui

// Library actions from the web interface: rename, move, trash, restore, delete for
// good, empty the trash. Every action is one change of the library, whatever the
// number of items, and the tablet is told to sync after it.

import (
	"errors"
	"net/http"
	"strings"

	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/ui/viewmodel"
	"github.com/gin-gonic/gin"
	log "github.com/sirupsen/logrus"
)

// updateDocument renames and/or moves one or more documents
func (app *ReactAppWrapper) updateDocument(c *gin.Context) {
	upd := viewmodel.UpdateDoc{}
	if err := c.ShouldBindJSON(&upd); err != nil {
		badReq(c, err.Error())
		return
	}
	ids := upd.DocumentIDs
	if upd.DocumentID != "" {
		ids = append(ids, upd.DocumentID)
	}
	if len(ids) == 0 {
		badReq(c, "no item given")
		return
	}
	if upd.Name != nil {
		name := strings.TrimSpace(*upd.Name)
		if name == "" {
			badReq(c, "the name cannot be empty")
			return
		}
		upd.Name = &name
	}
	uid := userID(c)
	backend := app.getBackend(c)
	libraryResponse(c, backend, uid, "update", backend.UpdateDocuments(uid, ids, upd.Name, upd.ParentID))
}

// deleteDocument removes one item in the trash for good (DELETE documents/:docid)
func (app *ReactAppWrapper) deleteDocument(c *gin.Context) {
	ids := []string{c.Param(docIDParam)}
	app.removeForGood(c, "delete", func(b backend, uid string) error { return b.DeleteDocuments(uid, ids) })
}

// deleteDocuments removes items in the trash for good (POST documents/delete)
func (app *ReactAppWrapper) deleteDocuments(c *gin.Context) {
	req := viewmodel.DocumentIDs{}
	if err := c.ShouldBindJSON(&req); err != nil {
		badReq(c, err.Error())
		return
	}
	app.removeForGood(c, "delete", func(b backend, uid string) error { return b.DeleteDocuments(uid, req.DocumentIDs) })
}

// emptyTrash removes everything in the trash for good
func (app *ReactAppWrapper) emptyTrash(c *gin.Context) {
	app.removeForGood(c, "empty trash", func(b backend, uid string) error { return b.EmptyTrash(uid) })
}

// removeForGood runs a permanent removal, answers, and after a removal forgets the
// viewer positions of what is gone: the one place the three delete handlers do it
func (app *ReactAppWrapper) removeForGood(c *gin.Context, what string, remove func(b backend, uid string) error) {
	uid := userID(c)
	b := app.getBackend(c)
	err := remove(b, uid)
	libraryResponse(c, b, uid, what, err)
	if err == nil {
		app.forgetDeletedPositions(b, uid)
	}
}

// libraryResponse answers a library action and tells the tablet to sync after a
// change: 200; 400 with the reason for a refused change; 404 for an item that no
// longer exists (e.g. removed on the tablet); 500 otherwise.
func libraryResponse(c *gin.Context, b backend, uid, action string, err error) {
	switch {
	case err == nil:
		b.Sync(uid)
		c.Status(http.StatusOK)
	case errors.Is(err, storage.ErrInvalidMove):
		log.Warn(uiLogger, action, ": ", err)
		badReq(c, strings.TrimPrefix(err.Error(), storage.ErrInvalidMove.Error()+": "))
	case errors.Is(err, storage.ErrNotFound):
		log.Warn(uiLogger, action, ": ", err)
		c.AbortWithStatusJSON(http.StatusNotFound,
			viewmodel.NewErrorResponse("an item no longer exists, it may have changed on the tablet"))
	default:
		log.Error(uiLogger, action, ": ", err)
		c.AbortWithStatusJSON(http.StatusInternalServerError, viewmodel.NewErrorResponse(action+" failed"))
	}
}
