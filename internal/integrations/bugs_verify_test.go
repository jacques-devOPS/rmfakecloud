package integrations

import (
	"testing"

	"github.com/ddvk/rmfakecloud/internal/model"
)

// #136 item 7: an unreachable FTP server must give an error, not a panic.
func TestBug136_FTPUnreachableNoPanic(t *testing.T) {
	defer func() {
		if r := recover(); r != nil {
			t.Errorf("List panicked: %v", r)
		}
	}()
	p := newFTP(model.IntegrationConfig{Address: "127.0.0.1:1"})
	if _, err := p.List("root", 1); err == nil {
		t.Error("expected an error for an unreachable server")
	}
}

// #136 item 8: Dropbox download must return a file or an error.
func TestBug136_DropboxDownloadReturnsFileOrError(t *testing.T) {
	r, _, err := newDropbox(model.IntegrationConfig{}).Download("x")
	if r == nil && err == nil {
		t.Error("Download returned no file and no error (the handler then panics on Close)")
	}
}
