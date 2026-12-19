package crash

import (
	"strings"
	"testing"
)

func TestError(t *testing.T) {
	var err error
	func() {
		defer func() {
			if r := recover(); r != nil {
				err = Error("reading page a", r)
			}
		}()
		panic("index out of range")
	}()
	if err == nil || !strings.Contains(err.Error(), "reading page a") || !strings.Contains(err.Error(), "index out of range") {
		t.Fatalf("got %v", err)
	}
}
