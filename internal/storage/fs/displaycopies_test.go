package fs

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

const (
	vUsed   = "00000000000000aa"
	vUnused = "00000000000000bb"
	vRecent = "00000000000000cc"
)

func TestDisplayCopiesKeepAndGive(t *testing.T) {
	fs, uid := newLibrary(t)
	d := fs.DisplayCopies(uid)
	if err := d.KeepCopy(vUsed, []byte("%PDF")); err != nil {
		t.Fatal(err)
	}
	if b, ok := d.Copy(vUsed); !ok || string(b) != "%PDF" {
		t.Errorf("copy: %q %v", b, ok)
	}
	if err := d.KeepSize(vUsed, 447.5, 596); err != nil {
		t.Fatal(err)
	}
	if w, h, ok := d.Size(vUsed); !ok || w != 447.5 || h != 596 {
		t.Errorf("size: %v %v %v", w, h, ok)
	}
	if err := d.KeepFailed(vUnused, "damaged"); err != nil {
		t.Fatal(err)
	}
	if r, ok := d.Failed(vUnused); !ok || r != "damaged" {
		t.Errorf("failed: %q %v", r, ok)
	}
	// a name that is not a version is refused, so nothing can reach outside the folder
	if err := d.KeepCopy("../../escape", []byte("x")); err == nil {
		t.Error("a name outside the folder was accepted")
	}
	if _, ok := d.Copy("../sync/root"); ok {
		t.Error("a name outside the folder was read")
	}
}

// below 10 % free, no new display copy is kept; sizes still are
func TestDiskGuard(t *testing.T) {
	fs, uid := newLibrary(t)
	d := fs.DisplayCopies(uid)
	diskFree = func(string) (float64, bool) { return 0.05, true }
	defer func() { diskFree = diskFreeShare }()
	if err := d.KeepCopy(vUsed, []byte("%PDF")); err != nil {
		t.Fatal(err)
	}
	if _, ok := d.Copy(vUsed); ok {
		t.Error("a copy was kept below 10 % free")
	}
	if err := d.KeepSize(vUsed, 1, 2); err != nil {
		t.Fatal(err)
	}
	if _, _, ok := d.Size(vUsed); !ok {
		t.Error("a size was not kept below 10 % free")
	}
	diskFree = func(string) (float64, bool) { return 0.5, true }
	d.KeepCopy(vUsed, []byte("%PDF"))
	if _, ok := d.Copy(vUsed); !ok {
		t.Error("no copy kept with half the disk free")
	}
}

// removal deletes unused copies and sizes older than the minimum age, and nothing else
func TestRemoveUnusedDisplayCopies(t *testing.T) {
	fs, uid := newLibrary(t)
	mustDoc(t, fs, uid, "Paper", "")
	d := fs.DisplayCopies(uid)
	for _, v := range []string{vUsed, vUnused, vRecent} {
		d.KeepCopy(v, []byte("%PDF"))
		d.KeepSize(v, 1, 2)
	}
	d.KeepFailed(vUsed, "damaged")
	d.KeepFailed(vUnused, "damaged")
	dir := filepath.Join(fs.getUserPath(uid), displayCopiesFolder)
	other := filepath.Join(dir, "notes.txt")
	os.WriteFile(other, []byte("not a copy"), 0600)
	old := time.Now().Add(-2 * time.Hour)
	for _, name := range []string{vUsed + copyExt, vUsed + sizeExt, vUnused + copyExt, vUnused + sizeExt, "notes.txt"} {
		os.Chtimes(filepath.Join(dir, name), old, old)
	}
	synced := map[string][]byte{}
	filepath.Walk(fs.getUserBlobPath(uid), func(p string, info os.FileInfo, err error) error {
		if err == nil && !info.IsDir() {
			synced[p], _ = os.ReadFile(p)
		}
		return nil
	})
	if len(synced) == 0 {
		t.Fatal("no synced file to check")
	}
	if err := d.RemoveUnused(map[string]bool{vUsed: true}, time.Hour); err != nil {
		t.Fatal(err)
	}
	if _, ok := d.Copy(vUsed); !ok {
		t.Error("a used copy was removed")
	}
	if _, ok := d.Copy(vUnused); ok {
		t.Error("an unused old copy was kept")
	}
	if _, _, ok := d.Size(vUnused); ok {
		t.Error("an unused old size was kept")
	}
	if _, ok := d.Copy(vRecent); !ok {
		t.Error("a copy kept less than an hour ago was removed")
	}
	if _, err := os.Stat(other); err != nil {
		t.Error("a file that is not a copy was removed")
	}
	if _, ok := d.Failed(vUnused); ok {
		t.Error("an unused version stayed on the failed list")
	}
	if _, ok := d.Failed(vUsed); !ok {
		t.Error("a used version left the failed list")
	}
	for p, b := range synced {
		now, err := os.ReadFile(p)
		if err != nil || string(now) != string(b) {
			t.Errorf("synced file changed or removed: %s", p)
		}
	}
	// a user with no folder yet: nothing to do
	if err := fs.DisplayCopies("nobody").RemoveUnused(nil, time.Hour); err != nil {
		t.Error(err)
	}
}
