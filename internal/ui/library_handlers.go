package ui

// Library actions from the web interface: rename, move, trash, restore, delete for
// good, empty the trash. Every action is one change of the library, whatever the
// number of items, and the tablet is told to sync after it.

import (
	"errors"
	"net/http"
	"strings"

	"github.com/ddvk/rmfakecloud/internal/storage/fs"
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
		badReq(c, "no document given")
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
	err := app.getBackend(c).UpdateDocuments(uid, ids, upd.Name, upd.ParentID)
	libraryResponse(c, uid, "update", ids, err)
}

// deleteDocument removes one document for good
func (app *ReactAppWrapper) deleteDocument(c *gin.Context) {
	uid := userID(c)
	ids := []string{c.Param(docIDParam)}
	err := app.getBackend(c).DeleteDocuments(uid, ids)
	libraryResponse(c, uid, "delete", ids, err)
}

// deleteDocuments removes several documents for good
func (app *ReactAppWrapper) deleteDocuments(c *gin.Context) {
	req := viewmodel.DocumentIDs{}
	if err := c.ShouldBindJSON(&req); err != nil {
		badReq(c, err.Error())
		return
	}
	uid := userID(c)
	err := app.getBackend(c).DeleteDocuments(uid, req.DocumentIDs)
	libraryResponse(c, uid, "delete", req.DocumentIDs, err)
}

// emptyTrash removes everything in the trash for good
func (app *ReactAppWrapper) emptyTrash(c *gin.Context) {
	uid := userID(c)
	backend := app.getBackend(c)
	ids, err := backend.TrashIDs(uid)
	if err == nil {
		err = backend.DeleteDocuments(uid, ids)
	}
	libraryResponse(c, uid, "empty trash", ids, err)
}

// libraryResponse answers a library action: 200, 400 with the reason for a refused
// move, 500 otherwise
func libraryResponse(c *gin.Context, uid, action string, ids []string, err error) {
	switch {
	case err == nil:
		log.Info(uiLogger, action, " ", len(ids), " item(s) for ", uid)
		c.Status(http.StatusOK)
	case errors.Is(err, fs.ErrInvalidMove):
		log.Warn(uiLogger, action, " refused: ", err)
		badReq(c, strings.TrimPrefix(err.Error(), fs.ErrInvalidMove.Error()+": "))
	default:
		log.Error(uiLogger, action, ": ", err)
		c.AbortWithStatusJSON(http.StatusInternalServerError, viewmodel.NewErrorResponse(action+" failed"))
	}
}
