package ui

// The page list of a notebook and the display copy of one page (design DC, step DC1,
// docs/rebuild-plan.md; answers: docs/web-api.md section 3.7).

import (
	"errors"
	"net/http"

	"github.com/ddvk/rmfakecloud/internal/common"
	"github.com/ddvk/rmfakecloud/internal/display"
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/gin-gonic/gin"
	log "github.com/sirupsen/logrus"
)

// pageStore opens a stored document for display, as a storage.PageSource: the doorway
// between storing and display (internal/storage/pagesource.go). This file and
// internal/display never see how a document is stored or synced. The sync 1.5 storage
// is a pageStore; sync 1.0 has none yet, so its documents answer byPage false.
type pageStore interface {
	PageSource(uid, docid string) (storage.PageSource, error)
}

const pageIDParam = "pageid"

// pageListBody is the answer for a document shown page by page; Pages is always there,
// empty for a notebook without a page
type pageListBody struct {
	ByPage bool                `json:"byPage"`
	Pages  []display.PageEntry `json:"pages"`
}

// notByPage is the answer for every other document: the viewer keeps today's flow
var notByPage = gin.H{"byPage": false}

// pages returns the page store of the signed-in user, or nil (sync 1.0)
func (app *ReactAppWrapper) pages(c *gin.Context) pageStore {
	if v, _ := c.Get(backendVersionKey); v != common.Sync15 {
		return nil
	}
	b, ok := app.backends[common.Sync15].(*backend15)
	if !ok {
		return nil
	}
	s, _ := b.blobHandler.(pageStore)
	return s
}

func (app *ReactAppWrapper) getPageList(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	store := app.pages(c)
	if store == nil {
		c.JSON(http.StatusOK, notByPage)
		return
	}
	var list []display.PageEntry
	src, err := store.PageSource(userID(c), c.Param(docIDParam))
	if err == nil {
		list, err = display.PageList(src)
	}
	switch {
	case errors.Is(err, display.ErrNotByPage):
		c.JSON(http.StatusOK, notByPage)
	case errors.Is(err, storage.ErrNotFound):
		c.AbortWithStatusJSON(http.StatusNotFound, gin.H{"error": "document not found"})
	case err != nil:
		log.Error("[ui] page list: ", err)
		c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{"error": "the page list could not be made"})
	default:
		c.JSON(http.StatusOK, pageListBody{ByPage: true, Pages: list})
	}
}

func (app *ReactAppWrapper) getPageCopy(c *gin.Context) {
	fail := func(status int, reason string) {
		c.Header("Cache-Control", "no-store")
		c.AbortWithStatusJSON(status, gin.H{"error": reason})
	}
	version := c.Query("v")
	if version == "" {
		fail(http.StatusBadRequest, "the page's version (v) is missing")
		return
	}
	store := app.pages(c)
	if store == nil {
		fail(http.StatusNotFound, "this document is not shown page by page")
		return
	}
	var pdf []byte
	src, err := store.PageSource(userID(c), c.Param(docIDParam))
	if err == nil {
		pdf, err = display.PageCopy(src, c.Param(pageIDParam), version)
	}
	var unreadable *display.PageUnreadableError
	switch {
	case errors.Is(err, display.ErrPageChanged):
		fail(http.StatusConflict, "the page has changed: ask for the page list again")
	case errors.Is(err, storage.ErrNotFound), errors.Is(err, display.ErrPageNotFound), errors.Is(err, display.ErrNotByPage):
		fail(http.StatusNotFound, "page not found")
	case errors.As(err, &unreadable):
		log.Warn("[ui] page ", c.Param(pageIDParam), ": ", err)
		fail(http.StatusUnprocessableEntity, unreadable.Error())
	case err != nil:
		// the server's fault (the page file could not be loaded, or drawing failed): the
		// cause goes to the log, not to the browser
		log.Error("[ui] page ", c.Param(pageIDParam), ": ", err)
		fail(http.StatusInternalServerError, "the page could not be loaded")
	default:
		// one address, one picture: a browser may keep a successful answer for good
		c.Header("Cache-Control", "private, max-age=31536000, immutable")
		c.Data(http.StatusOK, "application/pdf", pdf)
	}
}
