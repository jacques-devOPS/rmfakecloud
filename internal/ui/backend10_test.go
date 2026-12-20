package ui

import (
	"errors"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/config"
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/storage/fs"
)

// sync 1.0: an unknown document is not found (answered 404), not a server failure
func TestDocumentInfoSync10NotFound(t *testing.T) {
	b := &backend10{documentHandler: fs.NewStorage(&config.Config{DataDir: t.TempDir()})}
	if _, err := b.DocumentInfo("user", "missing"); !errors.Is(err, storage.ErrNotFound) {
		t.Errorf("got %v", err)
	}
}
