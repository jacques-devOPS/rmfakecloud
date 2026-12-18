// Package crash turns a crash caught by recover (a Go panic) into an error, and writes it
// to the server's log with where it happened. One damaged file or one failing request then
// ends with an answer, and the server keeps running. It imports nothing of this
// repository, so storing, display and the page reader can all use it.
package crash

import (
	"fmt"
	"runtime/debug"

	log "github.com/sirupsen/logrus"
)

// Error logs the crash `r` with the stack and gives it back as an error; `what` names
// what was being done. Call it from the deferred function that called recover: recover
// only works there.
func Error(what string, r interface{}) error {
	log.Errorf("%s: panic: %v\n%s", what, r, debug.Stack())
	return fmt.Errorf("%s: panic: %v", what, r)
}
