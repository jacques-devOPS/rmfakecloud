package ui

// The web viewer's last page per document (#162), kept by the server outside the
// library: reading or saving a position never changes a document and never tells the
// tablet to sync.

import (
	"net/http"

	"github.com/ddvk/rmfakecloud/internal/ui/viewmodel"
	"github.com/gin-gonic/gin"
	log "github.com/sirupsen/logrus"
)

type viewerPositionStore interface {
	GetViewerPosition(uid, docid string) (page int, ok bool, err error)
	SetViewerPosition(uid, docid string, page int) error
	KeepViewerPositions(uid string, keep func(docid string) bool) error
}

type viewerPositionBody struct {
	Page int `json:"page"`
}

// getViewerPosition answers {"page": n}, 0 when no page is kept
func (app *ReactAppWrapper) getViewerPosition(c *gin.Context) {
	if app.positions == nil {
		c.JSON(http.StatusOK, viewerPositionBody{})
		return
	}
	page, _, err := app.positions.GetViewerPosition(userID(c), c.Param(docIDParam))
	if err != nil {
		log.Error("[ui] viewer position: ", err)
		c.AbortWithStatus(http.StatusInternalServerError)
		return
	}
	c.JSON(http.StatusOK, viewerPositionBody{Page: page})
}

// setViewerPosition keeps {"page": n}, n of 1 or more
func (app *ReactAppWrapper) setViewerPosition(c *gin.Context) {
	body := viewerPositionBody{}
	if err := c.ShouldBindJSON(&body); err != nil {
		badReq(c, err.Error())
		return
	}
	if body.Page < 1 {
		badReq(c, "the page must be 1 or more")
		return
	}
	if app.positions == nil {
		c.AbortWithStatus(http.StatusInternalServerError)
		return
	}
	if err := app.positions.SetViewerPosition(userID(c), c.Param(docIDParam), body.Page); err != nil {
		log.Error("[ui] viewer position: ", err)
		c.AbortWithStatus(http.StatusInternalServerError)
		return
	}
	c.Status(http.StatusOK)
}

// forgetDeletedPositions drops the positions of documents that are no longer in the
// library or its trash; called after a delete from the web
func (app *ReactAppWrapper) forgetDeletedPositions(b backend, uid string) {
	if app.positions == nil {
		return
	}
	tree, err := b.GetDocumentTree(uid)
	if err != nil || tree == nil {
		if err != nil {
			log.Warn("[ui] viewer positions not cleaned: ", err)
		}
		return
	}
	ids := map[string]bool{}
	var walk func([]viewmodel.Entry)
	walk = func(entries []viewmodel.Entry) {
		for _, e := range entries {
			switch v := e.(type) {
			case *viewmodel.Directory:
				ids[v.ID] = true
				walk(v.Entries)
			case *viewmodel.Document:
				ids[v.ID] = true
			}
		}
	}
	walk(tree.Entries)
	walk(tree.Trash)
	if err := app.positions.KeepViewerPositions(uid, func(id string) bool { return ids[id] }); err != nil {
		log.Warn("[ui] viewer positions not cleaned: ", err)
	}
}
