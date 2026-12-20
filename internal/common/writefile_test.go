package common

import (
	"bytes"
	"os"
	"path/filepath"
	"sync"
	"testing"
)

// a reader never sees part of a file being replaced
func TestWriteFileSafely(t *testing.T) {
	p := filepath.Join(t.TempDir(), "file")
	versions := [][]byte{bytes.Repeat([]byte("a"), 1<<20), bytes.Repeat([]byte("b"), 3<<20)}
	if err := WriteFileSafely(p, versions[0], 0600); err != nil {
		t.Fatal(err)
	}
	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		for i := 0; i < 50; i++ {
			if err := WriteFileSafely(p, versions[i%2], 0600); err != nil {
				t.Error(err)
				return
			}
		}
	}()
	for i := 0; i < 200; i++ {
		b, err := os.ReadFile(p)
		if err != nil {
			t.Fatal(err)
		}
		if !bytes.Equal(b, versions[0]) && !bytes.Equal(b, versions[1]) {
			t.Fatalf("read %d bytes: part of a file", len(b))
		}
	}
	wg.Wait()
	if fi, _ := os.Stat(p); fi.Mode().Perm() != 0600 {
		t.Errorf("mode %v", fi.Mode().Perm())
	}
	if left, _ := filepath.Glob(p + ".*"); len(left) > 0 {
		t.Errorf("temporary files left: %v", left)
	}
}
