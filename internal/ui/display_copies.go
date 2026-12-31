package ui

// Removing display copies no page uses any more (design DC, step DC3): at start-up and
// every 24 hours, for every user on sync 1.5 (the only way of syncing shown page by
// page). It removes display copies only, never a synced file (doorway.CopyStore).

import (
	"time"

	"github.com/ddvk/rmfakecloud/internal/common"
	"github.com/ddvk/rmfakecloud/internal/display"
	log "github.com/sirupsen/logrus"
)

const removeUnusedEvery = 24 * time.Hour

func (app *ReactAppWrapper) removeUnusedCopies() {
	for {
		app.removeUnusedCopiesOnce()
		time.Sleep(removeUnusedEvery)
	}
}

func (app *ReactAppWrapper) removeUnusedCopiesOnce() {
	store, ok := app.backends[common.Sync15].(pageStore)
	if !ok {
		return
	}
	users, err := app.userStorer.GetUsers()
	if err != nil {
		log.Warn("[display copies] users: ", err)
		return
	}
	for _, u := range users {
		if !u.Sync15 {
			continue
		}
		library, err := store.PageSources(u.ID)
		if err == nil {
			err = display.RemoveUnused(store.DisplayCopies(u.ID), library)
		}
		if err != nil {
			log.Warn("[display copies] removing unused copies of a user: ", err)
		}
	}
}
