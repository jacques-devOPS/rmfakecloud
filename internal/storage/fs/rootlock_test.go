package fs

import (
	"errors"
	"io"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
)

// at the same moment: requests of this server wait for each other at the root; none
// fails because another holds it (#199)
func TestRootReadsWaitForEachOther(t *testing.T) {
	fs, uid := newLibrary(t)
	mustDoc(t, fs, uid, "Paper", "")
	tabletRead := func() error {
		r, _, _, _, err := fs.LoadBlob(uid, rootBlob)
		if err == nil {
			r.Close()
		}
		return err
	}
	webRead := func() error { _, err := fs.GetCachedTree(uid); return err }
	var failed int64
	var first atomic.Value
	for round := 0; round < 500; round++ {
		var wg sync.WaitGroup
		start := make(chan struct{})
		for _, read := range []func() error{tabletRead, tabletRead, webRead, webRead, webRead, webRead} {
			wg.Add(1)
			go func(read func() error) {
				defer wg.Done()
				<-start
				if err := read(); err != nil {
					atomic.AddInt64(&failed, 1)
					first.CompareAndSwap(nil, err)
				}
			}(read)
		}
		close(start)
		wg.Wait()
	}
	if failed > 0 {
		t.Fatalf("%d reads failed; first: %v", failed, first.Load())
	}
}

// two root moves from the same generation at the same moment: one is stored, the other
// gets "wrong generation" (412 to the tablet), never a lock error
func TestRootMovesFromTheSameGeneration(t *testing.T) {
	fs, uid := newLibrary(t)
	mustDoc(t, fs, uid, "Paper", "")
	for round := 0; round < 200; round++ {
		r, gen, _, _, err := fs.LoadBlob(uid, rootBlob)
		if err != nil {
			t.Fatal(err)
		}
		hash, _ := io.ReadAll(r)
		r.Close()
		var wg sync.WaitGroup
		start := make(chan struct{})
		errs := make([]error, 2)
		for i := range errs {
			wg.Add(1)
			go func(i int) {
				defer wg.Done()
				<-start
				_, errs[i] = fs.StoreBlob(uid, rootBlob, strings.NewReader(string(hash)), gen)
			}(i)
		}
		close(start)
		wg.Wait()
		stored, stale := 0, 0
		for _, err := range errs {
			switch {
			case err == nil:
				stored++
			case errors.Is(err, ErrorWrongGeneration):
				stale++
			default:
				t.Fatalf("round %d: %v", round, err)
			}
		}
		if stored != 1 || stale != 1 {
			t.Fatalf("round %d: %d stored, %d stale", round, stored, stale)
		}
	}
}
