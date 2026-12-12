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
)

// #130: the folder chosen on upload must be in the stored .metadata blob, which is
// what the tablet reads, and not only in the server's cache.

const importDoc = "11111111-2222-3333-4444-555555555555"

// importRmdoc builds an .rmdoc whose .metadata names archiveParent and carries an
// extra key that the server does not know.
func importRmdoc(archiveParent string) *bytes.Buffer {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, _ := zw.Create(importDoc + ".metadata")
	w.Write([]byte(`{"visibleName":"Note","type":"DocumentType","parent":"` + archiveParent + `","extraKey":"x"}`))
	w, _ = zw.Create(importDoc + ".content")
	w.Write([]byte(`{"fileType":"notebook"}`))
	zw.Close()
	return &buf
}

// storedMetadata returns a document's stored .metadata blob as JSON keys, and the
// parent the server's cache holds.
func storedMetadata(t *testing.T, fs *FileSystemStorage, uid, docid string) (map[string]interface{}, string) {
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
		var stored map[string]interface{}
		if err := json.Unmarshal(b, &stored); err != nil {
			t.Fatal(err)
		}
		return stored, doc.MetadataFile.Parent
	}
	t.Fatal("no .metadata entry in the document")
	return nil, ""
}

func TestRmdocImportStoresChosenFolder(t *testing.T) {
	fs, uid := newLibrary(t)
	folder := mustFolder(t, fs, uid, "Target", "")
	if _, err := fs.CreateBlobDocument(uid, "Note.rmdoc", folder, importRmdoc("")); err != nil {
		t.Fatal(err)
	}
	stored, cache := storedMetadata(t, fs, uid, importDoc)
	if stored["parent"] != folder || cache != folder {
		t.Errorf("stored parent = %q, cache parent = %q, want %q", stored["parent"], cache, folder)
	}
	if stored["synced"] != true || stored["metadatamodified"] != true {
		t.Errorf("stored synced = %v, metadatamodified = %v, want true", stored["synced"], stored["metadatamodified"])
	}
}

func TestRmdocImportToMyFilesStoresRoot(t *testing.T) {
	fs, uid := newLibrary(t)
	absent := "aaaaaaaa-0000-0000-0000-000000000000"
	if _, err := fs.CreateBlobDocument(uid, "Note.rmdoc", "", importRmdoc(absent)); err != nil {
		t.Fatal(err)
	}
	stored, cache := storedMetadata(t, fs, uid, importDoc)
	if stored["parent"] != "" || cache != "" {
		t.Errorf("stored parent = %q, cache parent = %q, want both \"\" (archive named %q)", stored["parent"], cache, absent)
	}
}

func TestRmdocImportFolderSurvivesCacheRebuild(t *testing.T) {
	fs, uid := newLibrary(t)
	folder := mustFolder(t, fs, uid, "Target", "")
	if _, err := fs.CreateBlobDocument(uid, "Note.rmdoc", folder, importRmdoc("")); err != nil {
		t.Fatal(err)
	}
	if err := os.Remove(path.Join(fs.getUserPath(uid), cachedTreeName)); err != nil {
		t.Fatal(err)
	}
	_, cache := storedMetadata(t, fs, uid, importDoc)
	if cache != folder {
		t.Errorf("cache parent after rebuild from the stored files = %q, want %q", cache, folder)
	}
}

func TestRmdocImportKeepsOtherKeys(t *testing.T) {
	fs, uid := newLibrary(t)
	folder := mustFolder(t, fs, uid, "Target", "")
	if _, err := fs.CreateBlobDocument(uid, "Note.rmdoc", folder, importRmdoc("")); err != nil {
		t.Fatal(err)
	}
	stored, _ := storedMetadata(t, fs, uid, importDoc)
	if stored["extraKey"] != "x" || stored["visibleName"] != "Note" {
		t.Errorf("stored .metadata lost archive keys: %v", stored)
	}
}

func TestRmdocMoveOutAndBackStoresFolder(t *testing.T) {
	fs, uid := newLibrary(t)
	folder := mustFolder(t, fs, uid, "Target", "")
	other := mustFolder(t, fs, uid, "Other", "")
	if _, err := fs.CreateBlobDocument(uid, "Note.rmdoc", folder, importRmdoc("")); err != nil {
		t.Fatal(err)
	}
	for _, p := range []string{other, folder} {
		p := p
		if err := fs.UpdateBlobDocuments(uid, []string{importDoc}, nil, &p); err != nil {
			t.Fatal(err)
		}
	}
	stored, cache := storedMetadata(t, fs, uid, importDoc)
	if stored["parent"] != folder || cache != folder {
		t.Errorf("after move out and back: stored parent = %q, cache parent = %q, want %q", stored["parent"], cache, folder)
	}
	// a move rewrites .metadata from the known keys only (docs/protocol.md 7.1)
	if _, ok := stored["extraKey"]; ok {
		t.Errorf("after a move the unknown key is still stored; update docs/protocol.md 7.1 and 7.5: %v", stored)
	}
}

func TestRmdocImportRefusesNonObjectMetadata(t *testing.T) {
	fs, uid := newLibrary(t)
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, _ := zw.Create(importDoc + ".metadata")
	w.Write([]byte(`null`))
	zw.Close()
	if _, err := fs.CreateBlobDocument(uid, "Note.rmdoc", "", &buf); err == nil {
		t.Error("an .rmdoc whose .metadata is null was accepted, want an error")
	}
}

func TestPdfUploadStoresChosenFolder(t *testing.T) {
	fs, uid := newLibrary(t)
	folder := mustFolder(t, fs, uid, "Target", "")
	d, err := fs.CreateBlobDocument(uid, "P.pdf", folder, strings.NewReader("%PDF-1.4\n%%EOF\n"))
	if err != nil {
		t.Fatal(err)
	}
	stored, cache := storedMetadata(t, fs, uid, d.ID)
	if stored["parent"] != folder || cache != folder {
		t.Errorf("stored parent = %q, cache parent = %q, want %q", stored["parent"], cache, folder)
	}
}
