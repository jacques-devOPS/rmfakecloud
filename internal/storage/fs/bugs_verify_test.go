package fs

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"io"
	"os"
	"path"
	"strings"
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

// #130 helpers: an .rmdoc archive whose .metadata names archiveParent and carries
// an extra key, and the stored .metadata blob of a document with the cache's parent.
const bug130Doc = "11111111-2222-3333-4444-555555555555"

func bug130Rmdoc(archiveParent string) *bytes.Buffer {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, _ := zw.Create(bug130Doc + ".metadata")
	w.Write([]byte(`{"visibleName":"Note","type":"DocumentType","parent":"` + archiveParent + `","extraKey":"x"}`))
	w, _ = zw.Create(bug130Doc + ".content")
	w.Write([]byte(`{"fileType":"notebook"}`))
	zw.Close()
	return &buf
}

func bug130Stored(t *testing.T, fs *FileSystemStorage, uid, docid string) (stored map[string]interface{}, cacheParent string) {
	t.Helper()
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
		if err := json.Unmarshal(b, &stored); err != nil {
			t.Fatal(err)
		}
		return stored, doc.MetadataFile.Parent
	}
	t.Fatal("no .metadata entry in the document")
	return nil, ""
}

// #130: an .rmdoc uploaded to My Files is stored at the root, not under the
// folder named in the archive.
func TestBug130_RmdocUploadToMyFilesStoresRoot(t *testing.T) {
	fs, uid := newLibrary(t)
	absent := "aaaaaaaa-0000-0000-0000-000000000000"
	if _, err := fs.CreateBlobDocument(uid, "Note.rmdoc", "", bug130Rmdoc(absent)); err != nil {
		t.Fatal(err)
	}
	stored, cache := bug130Stored(t, fs, uid, bug130Doc)
	if stored["parent"] != "" || cache != "" {
		t.Errorf("upload to My Files: stored .metadata parent = %q, cache parent = %q, want both \"\" (archive named %q)", stored["parent"], cache, absent)
	}
}

// #130: when the cache is rebuilt from the stored files, the web page shows the
// parent of the stored .metadata, so it must still be the chosen folder.
func TestBug130_RmdocParentSurvivesCacheRebuild(t *testing.T) {
	fs, uid := newLibrary(t)
	folder := mustFolder(t, fs, uid, "Target", "")
	if _, err := fs.CreateBlobDocument(uid, "Note.rmdoc", folder, bug130Rmdoc("")); err != nil {
		t.Fatal(err)
	}
	_, before := bug130Stored(t, fs, uid, bug130Doc)
	if err := os.Remove(path.Join(fs.getUserPath(uid), cachedTreeName)); err != nil {
		t.Fatal(err)
	}
	_, after := bug130Stored(t, fs, uid, bug130Doc)
	if after != folder {
		t.Errorf("cache parent before rebuild = %q, after rebuild = %q, want the chosen folder %q", before, after, folder)
	}
}

// #130: the archive's other .metadata keys are kept in the stored blob.
func TestBug130_RmdocKeepsOtherMetadataKeys(t *testing.T) {
	fs, uid := newLibrary(t)
	folder := mustFolder(t, fs, uid, "Target", "")
	if _, err := fs.CreateBlobDocument(uid, "Note.rmdoc", folder, bug130Rmdoc("")); err != nil {
		t.Fatal(err)
	}
	stored, _ := bug130Stored(t, fs, uid, bug130Doc)
	if stored["extraKey"] != "x" {
		t.Errorf("stored .metadata lost the archive key extraKey: %v", stored)
	}
}

// #130 workaround: a move out of the folder and back writes the folder into the
// stored .metadata.
func TestBug130_MoveOutAndBackWritesParent(t *testing.T) {
	fs, uid := newLibrary(t)
	folder := mustFolder(t, fs, uid, "Target", "")
	other := mustFolder(t, fs, uid, "Other", "")
	if _, err := fs.CreateBlobDocument(uid, "Note.rmdoc", folder, bug130Rmdoc("")); err != nil {
		t.Fatal(err)
	}
	for _, p := range []string{other, folder} {
		p := p
		if err := fs.UpdateBlobDocuments(uid, []string{bug130Doc}, nil, &p); err != nil {
			t.Fatal(err)
		}
	}
	stored, cache := bug130Stored(t, fs, uid, bug130Doc)
	if stored["parent"] != folder || cache != folder {
		t.Errorf("after move out and back: stored parent = %q, cache parent = %q, want %q", stored["parent"], cache, folder)
	}
}

// #130 control: a PDF uploaded into a folder stores that folder.
func TestBug130_PdfUploadStoresChosenParent(t *testing.T) {
	fs, uid := newLibrary(t)
	folder := mustFolder(t, fs, uid, "Target", "")
	d, err := fs.CreateBlobDocument(uid, "P.pdf", folder, strings.NewReader("%PDF-1.4\n%%EOF\n"))
	if err != nil {
		t.Fatal(err)
	}
	stored, cache := bug130Stored(t, fs, uid, d.ID)
	if stored["parent"] != folder || cache != folder {
		t.Errorf("pdf upload: stored parent = %q, cache parent = %q, want %q", stored["parent"], cache, folder)
	}
}
