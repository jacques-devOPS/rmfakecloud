package integrations

import (
	"errors"
	"io"

	"github.com/ddvk/rmfakecloud/internal/messages"
	"github.com/ddvk/rmfakecloud/internal/model"
)

// ErrNextcloudNotImplemented is returned by every Nextcloud method until the
// integration is written.
var ErrNextcloudNotImplemented = errors.New("nextcloud integration not implemented")

// Nextcloud is a placeholder storage integration for a Nextcloud server.
// Not registered in getIntegrationProvider and not offered in the web
// interface, so nothing reaches it yet.
type Nextcloud struct {
	config model.IntegrationConfig
}

// make sure the stub keeps matching the interface
var _ StorageIntegrationProvider = (*Nextcloud)(nil)

func newNextcloud(i model.IntegrationConfig) *Nextcloud {
	return &Nextcloud{config: i}
}

// GetMetadata not implemented
func (n *Nextcloud) GetMetadata(fileID string) (*messages.IntegrationMetadata, error) {
	return nil, ErrNextcloudNotImplemented
}

// List not implemented
func (n *Nextcloud) List(folderID string, depth int) (*messages.IntegrationFolder, error) {
	return nil, ErrNextcloudNotImplemented
}

// Download not implemented
func (n *Nextcloud) Download(fileID string) (io.ReadCloser, int64, error) {
	return nil, 0, ErrNextcloudNotImplemented
}

// Upload not implemented
func (n *Nextcloud) Upload(folderID, name, fileType string, reader io.ReadCloser) (string, error) {
	return "", ErrNextcloudNotImplemented
}
