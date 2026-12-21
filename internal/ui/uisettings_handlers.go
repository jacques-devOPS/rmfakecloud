package ui

// The web app's look and layout per user (LAB step 5g): one theme and a layout per kind
// of screen, saved by the UI lab ("Use in the app") and read by the app in every browser
// and device of the user. The server keeps a JSON object as given; the web app checks
// every value when it reads it (schema.js, cleanSettings).

import (
	"encoding/json"
	"io"
	"net/http"

	"github.com/ddvk/rmfakecloud/internal/storage/fs"
	"github.com/gin-gonic/gin"
	log "github.com/sirupsen/logrus"
)

type uiSettingsStore interface {
	GetUISettings(uid string) (data []byte, ok bool, err error)
	SetUISettings(uid string, data []byte) error
}

// getUISettings answers the user's settings as kept, or 204 No Content when none are
func (app *ReactAppWrapper) getUISettings(c *gin.Context) {
	if app.uiSettings == nil {
		c.Status(http.StatusNoContent)
		return
	}
	data, ok, err := app.uiSettings.GetUISettings(userID(c))
	if err != nil {
		log.Error("[ui] ui settings: ", err)
		c.AbortWithStatus(http.StatusInternalServerError)
		return
	}
	if !ok {
		c.Status(http.StatusNoContent)
		return
	}
	c.Data(http.StatusOK, "application/json; charset=utf-8", data)
}

// setUISettings keeps a JSON object of at most fs.MaxUISettings bytes
func (app *ReactAppWrapper) setUISettings(c *gin.Context) {
	data, err := io.ReadAll(io.LimitReader(c.Request.Body, fs.MaxUISettings+1))
	if err != nil {
		badReq(c, err.Error())
		return
	}
	if len(data) > fs.MaxUISettings {
		c.AbortWithStatusJSON(http.StatusRequestEntityTooLarge, gin.H{"error": "settings too large"})
		return
	}
	var obj map[string]json.RawMessage
	if err := json.Unmarshal(data, &obj); err != nil {
		badReq(c, "a JSON object is needed")
		return
	}
	if app.uiSettings == nil {
		c.AbortWithStatus(http.StatusInternalServerError)
		return
	}
	if err := app.uiSettings.SetUISettings(userID(c), data); err != nil {
		log.Error("[ui] ui settings: ", err)
		c.AbortWithStatus(http.StatusInternalServerError)
		return
	}
	c.Status(http.StatusOK)
}
