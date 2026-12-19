package display

import (
	"bytes"
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/ddvk/rmfakecloud/internal/doorway"
	"github.com/ddvk/rmfakecloud/internal/rmformat"
)

// memStore keeps in memory what display would keep on disk (doorway.CopyStore)
type memStore struct {
	mu      sync.Mutex
	copies  map[string][]byte
	sizes   map[string][2]float64
	failed  map[string]string
	decline bool // like the disk guard: keeps no copy
	removed map[string]bool
	minAge  time.Duration
}

func newStore() *memStore {
	return &memStore{copies: map[string][]byte{}, sizes: map[string][2]float64{}, failed: map[string]string{}}
}
func (s *memStore) Copy(v string) ([]byte, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	b, ok := s.copies[v]
	return b, ok
}
func (s *memStore) KeepCopy(v string, pdf []byte) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.decline {
		s.copies[v] = pdf
	}
	return nil
}
func (s *memStore) Size(v string) (float64, float64, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	wh, ok := s.sizes[v]
	return wh[0], wh[1], ok
}
func (s *memStore) KeepSize(v string, w, h float64) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.sizes[v] = [2]float64{w, h}
	return nil
}
func (s *memStore) Failed(v string) (string, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	r, ok := s.failed[v]
	return r, ok
}
func (s *memStore) KeepFailed(v, r string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.failed[v] = r
	return nil
}
func (s *memStore) RemoveUnused(used map[string]bool, minAge time.Duration) error {
	s.removed, s.minAge = map[string]bool{}, minAge
	for v := range s.copies {
		if !used[v] {
			s.removed[v] = true
		}
	}
	return nil
}

// a copy is kept, and given again without reading the page file
func TestCopyKeptAndGivenAgain(t *testing.T) {
	src, store := twoPages(t), newStore()
	list, err := PageList(src, store)
	if err != nil {
		t.Fatal(err)
	}
	first, err := PageCopy(src, store, "a", list[0].Version)
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := store.copies[list[0].Version]; !ok {
		t.Fatal("the copy was not kept")
	}
	reads := src.reads["a"]
	again, err := PageCopy(src, store, "a", list[0].Version)
	if err != nil || !bytes.Equal(first, again) || src.reads["a"] != reads {
		t.Errorf("second copy: err %v, same %v, page file read again %v", err, bytes.Equal(first, again), src.reads["a"] != reads)
	}
	// a page with nothing written is not kept
	if _, err := PageCopy(src, store, "b", list[1].Version); err != nil {
		t.Fatal(err)
	}
	if _, ok := store.copies[list[1].Version]; ok {
		t.Error("a page with nothing written was kept")
	}
}

// sizes are kept and used: a second page list reads no page file
func TestSizesKeptAndUsed(t *testing.T) {
	src, store := twoPages(t), newStore()
	first, _ := PageList(src, store)
	before := src.reads["a"] + src.reads["c"]
	second, err := PageList(src, store)
	if err != nil || src.reads["a"]+src.reads["c"] != before {
		t.Fatalf("err %v; page files read again: %d", err, src.reads["a"]+src.reads["c"]-before)
	}
	for i := range first {
		if first[i] != second[i] {
			t.Errorf("page %d: %+v, then %+v", i+1, first[i], second[i])
		}
	}
	if len(store.sizes) != 2 { // page b has nothing written: not kept
		t.Errorf("%d sizes kept, want 2", len(store.sizes))
	}
}

// a changed page file is a new version: the kept copy of the old one is not given
func TestChangedPageIsBuiltAgain(t *testing.T) {
	src, store := twoPages(t), newStore()
	list, _ := PageList(src, store)
	old, _ := PageCopy(src, store, "a", list[0].Version)
	src.files["a"], src.prints["a"] = pageFile(t, "highlighter_all_colours.rm"), "print-a2"
	list2, _ := PageList(src, store)
	if list2[0].Version == list[0].Version {
		t.Fatal("same version after the page file changed")
	}
	if _, err := PageCopy(src, store, "a", list[0].Version); !errors.Is(err, ErrPageChanged) {
		t.Errorf("old version: %v, want ErrPageChanged", err)
	}
	now, err := PageCopy(src, store, "a", list2[0].Version)
	if err != nil || bytes.Equal(old, now) {
		t.Errorf("new version: err %v, same as the old copy %v", err, bytes.Equal(old, now))
	}
}

// a damaged page is listed and not built again; a new version is tried afresh
func TestFailedPageListedNotBuiltAgain(t *testing.T) {
	src, store := twoPages(t), newStore()
	src.files["a"] = []byte("not a page file")
	list, _ := PageList(src, store)
	if _, err := PageCopy(src, store, "a", list[0].Version); err == nil {
		t.Fatal("a damaged page was built")
	}
	if _, ok := store.failed[list[0].Version]; !ok {
		t.Fatal("the damaged page was not listed")
	}
	if len(store.copies) != 0 {
		t.Error("a failed page was kept")
	}
	reads := src.reads["a"]
	var unreadable *PageUnreadableError
	if _, err := PageCopy(src, store, "a", list[0].Version); !errors.As(err, &unreadable) || src.reads["a"] != reads {
		t.Errorf("second ask: %v; page file read again %v", err, src.reads["a"] != reads)
	}
	if again, _ := PageList(src, store); !again[0].Unreadable || src.reads["a"] != reads {
		t.Error("page list: not marked from the list, or the page file was read")
	}
	src.files["a"], src.prints["a"] = pageFile(t, "ballpoint_all_colours.rm"), "print-a2"
	list2, _ := PageList(src, store)
	if _, err := PageCopy(src, store, "a", list2[0].Version); err != nil {
		t.Errorf("the new version was not tried afresh: %v", err)
	}
}

// a page that only ran out of time is not listed: it is tried again
func TestTimedOutPageNotListed(t *testing.T) {
	src, store := twoPages(t), newStore()
	list, _ := PageList(src, nil)
	decodePage = func([]byte, rmformat.Options) (*rmformat.Page, error) {
		return nil, fmt.Errorf("version 6: %w", rmformat.ErrTimeout)
	}
	defer func() { decodePage = rmformat.Decode }()
	var unreadable *PageUnreadableError
	if _, err := PageCopy(src, store, "a", list[0].Version); !errors.As(err, &unreadable) || !unreadable.Retry {
		t.Fatalf("got %v, want a PageUnreadableError with Retry", err)
	}
	if _, listed := store.failed[list[0].Version]; listed {
		t.Error("a page that ran out of time was listed")
	}
}

// two requests for one page at the same moment: one build
func TestOneBuildAtATime(t *testing.T) {
	src, store := twoPages(t), newStore()
	list, _ := PageList(src, store)
	before := src.reads["a"]
	var wg sync.WaitGroup
	start := make(chan struct{})
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start
			if _, err := PageCopy(src, store, "a", list[0].Version); err != nil {
				t.Error(err)
			}
		}()
	}
	close(start)
	wg.Wait()
	if got := src.reads["a"] - before; got != 1 {
		t.Errorf("page file read %d times for 8 requests at once, want 1", got)
	}
}

// RemoveUnused gives the store every version of the library, and the hour of safety
func TestRemoveUnusedKeepsWhatIsUsed(t *testing.T) {
	src, store := twoPages(t), newStore()
	list, _ := PageList(src, store)
	PageCopy(src, store, "a", list[0].Version)
	store.copies["0123456789abcdef"] = []byte("old")
	if err := RemoveUnused(store, nil); err != nil {
		t.Fatal(err)
	}
	if !store.removed[list[0].Version] {
		t.Error("with an empty library, the copy should be unused")
	}
	if err := RemoveUnused(store, []doorway.PageSource{src}); err != nil {
		t.Fatal(err)
	}
	if store.removed[list[0].Version] || !store.removed["0123456789abcdef"] || store.minAge != KeepAtLeast {
		t.Errorf("removed %v, min age %v", store.removed, store.minAge)
	}
	// a document whose page order cannot be read is skipped; one the storing side could
	// not give stops the removal
	broken := twoPages(t)
	broken.details = "not json"
	if err := RemoveUnused(store, []doorway.PageSource{src, broken}); err != nil || store.removed[list[0].Version] {
		t.Errorf("unreadable page order: %v; removed %v", err, store.removed)
	}
	away := twoPages(t)
	away.failContent = true
	if err := RemoveUnused(store, []doorway.PageSource{src, away}); !errors.Is(err, ErrPageNotLoaded) {
		t.Errorf("content not given: %v, want the removal stopped", err)
	}
}

// a crash in a build: a request waiting on it gets an error, not an empty answer
func TestCrashInBuildReachesTheWaiting(t *testing.T) {
	started, joined := make(chan struct{}), make(chan struct{})
	waiting = func() { close(joined) }
	defer func() { waiting = nil }()
	go func() {
		defer func() { recover() }()
		once("crash", func() ([]byte, error) { close(started); <-joined; panic("broken reader") })
	}()
	<-started
	pdf, err := once("crash", func() ([]byte, error) { t.Error("built again instead of waiting"); return nil, nil })
	if err == nil || pdf != nil {
		t.Errorf("waiting request: %d bytes, %v; want an error", len(pdf), err)
	}
}

// a crash in a build: the request and every one waiting on it get an error, not an
// empty answer
func TestCrashInBuildIsAnError(t *testing.T) {
	src, store := twoPages(t), newStore()
	list, _ := PageList(src, nil)
	decodePage = func([]byte, rmformat.Options) (*rmformat.Page, error) { panic("broken reader") }
	defer func() { decodePage = rmformat.Decode }()
	var wg sync.WaitGroup
	for i := 0; i < 4; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if pdf, err := PageCopy(src, store, "a", list[0].Version); err == nil || pdf != nil {
				t.Errorf("got %d bytes, %v; want an error", len(pdf), err)
			}
		}()
	}
	wg.Wait()
}

// another screen is another version: the copy kept for the first is not given
func TestOtherScreenIsAnotherVersion(t *testing.T) {
	src, store := twoPages(t), newStore()
	list, _ := PageList(src, store)
	if _, err := PageCopy(src, store, "a", list[0].Version); err != nil {
		t.Fatal(err)
	}
	src.details = `{"customZoomPageWidth":1620,"customZoomPageHeight":2160,"cPages":{"pages":[{"id":"a"},{"id":"b"},{"id":"c"}]}}`
	pro, _ := PageList(src, store)
	if pro[0].Version == list[0].Version || pro[0].Width == list[0].Width {
		t.Fatalf("Paper Pro screen: version %s (was %s), width %v (was %v)", pro[0].Version, list[0].Version, pro[0].Width, list[0].Width)
	}
	if _, ok := store.copies[pro[0].Version]; ok {
		t.Error("a copy for the new screen exists before it was built")
	}
}
