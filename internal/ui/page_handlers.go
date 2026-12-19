package ui

// The page list of a notebook and the display copy of one page (design DC, step DC1,
// docs/rebuild-plan.md; answers: docs/web-api.md section 3.7).

import (
	"errors"
	"net/http"

	"github.com/ddvk/rmfakecloud/internal/display"
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/gin-gonic/gin"
	log "github.com/sirupsen/logrus"
)

const pageIDParam = "pageid"

// pageListBody is the answer for a document shown page by page; Pages is always there,
// empty for a notebook without a page
type pageListBody struct {
	ByPage bool                `json:"byPage"`
	Pages  []display.PageEntry `json:"pages"`
}

// notByPage is the answer for every other document: the viewer keeps today's flow
var notByPage = gin.H{"byPage": false}

// pages returns the signed-in user's backend if it can open documents for display, or
// nil: the routes do not know which way of syncing that is (backend_pages.go)
func (app *ReactAppWrapper) pages(c *gin.Context) pageStore {
	store, _ := app.getBackend(c).(pageStore)
	return store
}

func (app *ReactAppWrapper) getPageList(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	store := app.pages(c)
	if store == nil {
		c.JSON(http.StatusOK, notByPage)
		return
	}
	var list []display.PageEntry
	uid := userID(c)
	src, err := store.PageSource(uid, c.Param(docIDParam))
	if err == nil {
		list, err = display.PageList(src, store.DisplayCopies(uid))
	}
	switch {
	case errors.Is(err, display.ErrNotByPage):
		c.JSON(http.StatusOK, notByPage)
	case errors.Is(err, storage.ErrNotFound):
		c.AbortWithStatusJSON(http.StatusNotFound, gin.H{"error": "document not found"})
	case err != nil:
		// the cause (which may name a file) goes to the log, not to the browser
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
	uid := userID(c)
	src, err := store.PageSource(uid, c.Param(docIDParam))
	if err == nil {
		pdf, err = display.PageCopy(src, store.DisplayCopies(uid), c.Param(pageIDParam), version)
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
