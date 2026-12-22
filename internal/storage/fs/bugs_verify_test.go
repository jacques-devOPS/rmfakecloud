package fs

import (
	"os"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/messages"
)

// #136 item 4: a sync 1.0 delete that fails must not leave the metadata moved.
func TestBug136_RemoveDocumentKeepsMetadataOnFailure(t *testing.T) {
	fs, uid := newLibrary(t)
	if err := fs.UpdateMetadata(uid, &messages.RawMetadata{ID: "d1", VissibleName: "x"}); err != nil {
		t.Fatal(err)
	}
	// no d1.zip: the delete cannot complete
	err := fs.RemoveDocument(uid, "d1")
	if err == nil {
		t.Fatal("expected an error, there is no archive")
	}
	if _, statErr := os.Stat(fs.getPathFromUser(uid, "d1.metadata")); statErr != nil {
		t.Errorf("delete failed (%v) but the metadata is no longer in the library: %v", err, statErr)
	}
}
