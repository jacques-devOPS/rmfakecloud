package ui

// The page list of a notebook and the display copy of one page (design DC, step DC1,
// docs/rebuild-plan.md; answers: docs/web-api.md section 3.7).

import (
	"errors"
	"net/http"

	"github.com/ddvk/rmfakecloud/internal/common"
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/storage/models"
	"github.com/gin-gonic/gin"
	log "github.com/sirupsen/logrus"
)

// pageSource gives pages one at a time. The sync 1.5 storage is one; sync 1.0, which
// keeps one packed file per document, is not.
type pageSource interface {
	PageList(uid, docid string) ([]models.PageEntry, error)
	PageCopy(uid, docid, pageID, version string) ([]byte, error)
}

const pageIDParam = "pageid"

type pageListBody struct {
	// ByPage: the viewer may ask for this document's pages one at a time
	ByPage bool               `json:"byPage"`
	Pages  []models.PageEntry `json:"pages,omitempty"`
}

// pages returns the page source of the signed-in user, or nil (sync 1.0)
func (app *ReactAppWrapper) pages(c *gin.Context) pageSource {
	if v, _ := c.Get(backendVersionKey); v != common.Sync15 {
		return nil
	}
	b, ok := app.backends[common.Sync15].(*backend15)
	if !ok {
		return nil
	}
	s, _ := b.blobHandler.(pageSource)
	return s
}

func (app *ReactAppWrapper) getPageList(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	src := app.pages(c)
	if src == nil {
		c.JSON(http.StatusOK, pageListBody{})
		return
	}
	list, err := src.PageList(userID(c), c.Param(docIDParam))
	switch {
	case errors.Is(err, models.ErrNotByPage):
		c.JSON(http.StatusOK, pageListBody{})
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
	src := app.pages(c)
	if src == nil {
		fail(http.StatusNotFound, "this document is not shown page by page")
		return
	}
	pdf, err := src.PageCopy(userID(c), c.Param(docIDParam), c.Param(pageIDParam), version)
	var unreadable *models.PageUnreadableError
	switch {
	case errors.Is(err, models.ErrPageChanged):
		fail(http.StatusConflict, "the page has changed: ask for the page list again")
	case errors.Is(err, storage.ErrNotFound), errors.Is(err, models.ErrPageNotFound), errors.Is(err, models.ErrNotByPage):
		fail(http.StatusNotFound, "page not found")
	case errors.As(err, &unreadable):
		log.Warn("[ui] page ", c.Param(pageIDParam), ": ", err)
		fail(http.StatusUnprocessableEntity, unreadable.Error())
	case err != nil:
		log.Error("[ui] page: ", err)
		fail(http.StatusInternalServerError, "the page could not be made")
	default:
		// one address, one picture: a browser may keep a successful answer for good
		c.Header("Cache-Control", "private, max-age=31536000, immutable")
		c.Data(http.StatusOK, "application/pdf", pdf)
	}
}
