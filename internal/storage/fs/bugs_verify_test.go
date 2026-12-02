package fs

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"io"
	"os"
	"testing"

	"github.com/ddvk/rmfakecloud/internal/messages"
	"github.com/ddvk/rmfakecloud/internal/storage/models"
)

// #130: an .rmdoc uploaded into a folder must carry that folder in the stored
// .metadata blob, which is what the tablet reads.
func TestBug130_RmdocUploadStoresChosenParent(t *testing.T) {
	fs, uid := newLibrary(t)
	folder := mustFolder(t, fs, uid, "Target", "")

	docid := "11111111-2222-3333-4444-555555555555"
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, _ := zw.Create(docid + ".metadata")
	w.Write([]byte(`{"visibleName":"Note","type":"DocumentType","parent":""}`))
	w, _ = zw.Create(docid + ".content")
	w.Write([]byte(`{"fileType":"notebook"}`))
	zw.Close()

	if _, err := fs.CreateBlobDocument(uid, "Note.rmdoc", folder, &buf); err != nil {
		t.Fatal(err)
	}
	tree, err := fs.GetCachedTree(uid)
	if err != nil {
		t.Fatal(err)
	}
	doc, err := tree.FindDoc(docid)
	if err != nil {
		t.Fatal(err)
	}
	for _, f := range doc.Files {
		if f.EntryName != docid+".metadata" {
			continue
		}
		r, err := fs.BlobStorage(uid).GetReader(f.Hash)
		if err != nil {
			t.Fatal(err)
		}
		b, _ := io.ReadAll(r)
		r.Close()
		var m models.MetadataFile
		if err := json.Unmarshal(b, &m); err != nil {
			t.Fatal(err)
		}
		if m.Parent != folder {
			t.Errorf("stored .metadata parent = %q, want the chosen folder %q (cache says %q)", m.Parent, folder, doc.MetadataFile.Parent)
		}
		return
	}
	t.Fatal("no .metadata entry in the document")
}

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
