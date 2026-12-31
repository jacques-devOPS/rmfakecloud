package fs

import (
	"sync"

	"github.com/danjacques/gofslock/fslock"
	log "github.com/sirupsen/logrus"
)

// rootLocks: one lock per root history file, for the requests of this server.
var rootLocks sync.Map // history file path -> *sync.Mutex

// lockRoot is held while the root is read or moved (#199). Requests of this server wait
// for each other here. The file lock behind it never waits: it keeps out another
// program using the same data folder, which then fails as before.
func lockRoot(historyPath string) (unlock func(), err error) {
	m, _ := rootLocks.LoadOrStore(historyPath, &sync.Mutex{})
	mu := m.(*sync.Mutex)
	mu.Lock()
	h, err := fslock.Lock(historyPath)
	if err != nil {
		mu.Unlock()
		log.Error("cannot obtain lock")
		return nil, err
	}
	return func() {
		h.Unlock()
		mu.Unlock()
	}, nil
}
