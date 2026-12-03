package integrations

import (
	"errors"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/model"
)

// The stub must answer errors, never nil results without an error (see #136, Dropbox).
func TestNextcloudStubReturnsErrors(t *testing.T) {
	n := newNextcloud(model.IntegrationConfig{})
	if _, err := n.List("root", 1); !errors.Is(err, ErrNextcloudNotImplemented) {
		t.Errorf("List: %v", err)
	}
	if _, err := n.GetMetadata("x"); !errors.Is(err, ErrNextcloudNotImplemented) {
		t.Errorf("GetMetadata: %v", err)
	}
	if r, _, err := n.Download("x"); r != nil || !errors.Is(err, ErrNextcloudNotImplemented) {
		t.Errorf("Download: %v", err)
	}
	if _, err := n.Upload("root", "a", "pdf", nil); !errors.Is(err, ErrNextcloudNotImplemented) {
		t.Errorf("Upload: %v", err)
	}
}
