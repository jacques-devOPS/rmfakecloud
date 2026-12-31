package fs

import (
	"fmt"
	"os"
	"path/filepath"
	"testing"
)

// #162: the web viewer's last page per document, outside the library

func TestViewerPositionSetGet(t *testing.T) {
	fs, uid := newLibrary(t)
	if _, ok, err := fs.GetViewerPosition(uid, "doc"); err != nil || ok {
		t.Fatalf("empty: ok=%v err=%v, want none", ok, err)
	}
	if err := fs.SetViewerPosition(uid, "doc", 31); err != nil {
		t.Fatal(err)
	}
	if p, ok, err := fs.GetViewerPosition(uid, "doc"); err != nil || !ok || p != 31 {
		t.Fatalf("got %d %v %v, want 31", p, ok, err)
	}
	if err := fs.SetViewerPosition(uid, "doc", 0); err == nil {
		t.Error("page 0 accepted")
	}
	if err := fs.SetViewerPosition(uid, "", 3); err == nil {
		t.Error("empty document id accepted")
	}
	// the file sits next to the profile, not in the library's blobs
	if _, err := os.Stat(filepath.Join(fs.getUserPath(uid), ".viewer.json")); err != nil {
		t.Fatal(err)
	}
	entries, _ := os.ReadDir(fs.getUserBlobPath(uid))
	if len(entries) != 0 {
		t.Errorf("the library's blob folder changed: %d entries", len(entries))
	}
}

func TestViewerPositionDoesNotChangeTheLibrary(t *testing.T) {
	fs, uid := newLibrary(t)
	mustFolder(t, fs, uid, "A", "")
	tree, err := fs.GetCachedTree(uid)
	if err != nil {
		t.Fatal(err)
	}
	before := tree.Hash
	if err := fs.SetViewerPosition(uid, "doc", 4); err != nil {
		t.Fatal(err)
	}
	tree, err = fs.GetCachedTree(uid)
	if err != nil {
		t.Fatal(err)
	}
	if after := tree.Hash; before != after {
		t.Errorf("root changed: %q -> %q", before, tree.Hash)
	}
}

func TestViewerPositionCap(t *testing.T) {
	fs, uid := newLibrary(t)
	clock := int64(0)
	old := viewerNow
	viewerNow = func() int64 { clock++; return clock }
	defer func() { viewerNow = old }()
	for i := 0; i <= maxViewerPositions; i++ {
		if err := fs.SetViewerPosition(uid, fmt.Sprintf("d%03d", i), 2); err != nil {
			t.Fatal(err)
		}
	}
	if _, ok, _ := fs.GetViewerPosition(uid, "d000"); ok {
		t.Error("the oldest position is still kept past the cap")
	}
	if _, ok, _ := fs.GetViewerPosition(uid, fmt.Sprintf("d%03d", maxViewerPositions)); !ok {
		t.Error("the newest position was dropped")
	}
	d, _ := fs.readViewerPositions(uid)
	if len(d.Positions) != maxViewerPositions {
		t.Errorf("%d positions kept, want %d", len(d.Positions), maxViewerPositions)
	}
}

func TestKeepViewerPositions(t *testing.T) {
	fs, uid := newLibrary(t)
	for _, id := range []string{"a", "b", "c"} {
		if err := fs.SetViewerPosition(uid, id, 2); err != nil {
			t.Fatal(err)
		}
	}
	if err := fs.KeepViewerPositions(uid, func(id string) bool { return id != "b" }); err != nil {
		t.Fatal(err)
	}
	for id, want := range map[string]bool{"a": true, "b": false, "c": true} {
		if _, ok, _ := fs.GetViewerPosition(uid, id); ok != want {
			t.Errorf("%s kept = %v, want %v", id, ok, want)
		}
	}
}

func TestViewerPositionsBrokenFileIsReplaced(t *testing.T) {
	fs, uid := newLibrary(t)
	if err := os.WriteFile(filepath.Join(fs.getUserPath(uid), ".viewer.json"), []byte(`{"positions":{"a":`), 0600); err != nil {
		t.Fatal(err)
	}
	if _, ok, err := fs.GetViewerPosition(uid, "a"); err != nil || ok {
		t.Fatalf("broken file: ok=%v err=%v, want none and no error", ok, err)
	}
	if err := fs.SetViewerPosition(uid, "b", 7); err != nil {
		t.Fatal(err)
	}
	if p, ok, err := fs.GetViewerPosition(uid, "b"); err != nil || !ok || p != 7 {
		t.Fatalf("after a save: %d %v %v, want 7", p, ok, err)
	}
}
