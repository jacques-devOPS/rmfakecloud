package storage

import (
	"errors"
	"testing"
)

func TestItemRules(t *testing.T) {
	items := Items{
		"a":   {ID: "a", IsFolder: true},
		"b":   {ID: "b", Parent: "a", IsFolder: true},
		"doc": {ID: "doc", Parent: "b"},
		"t":   {ID: "t", Parent: TrashID, IsFolder: true},
		"tin": {ID: "tin", Parent: "t"},
		"old": {ID: "old", Parent: WebRootID, IsFolder: true},
	}
	moves := []struct {
		id, parent string
		want       error
	}{
		{"doc", "a", nil},
		{"doc", "", nil},
		{"doc", TrashID, nil},
		{"doc", "old", nil},
		{"a", "a", ErrInvalidMove},
		{"a", "b", ErrInvalidMove},
		{"a", "doc", ErrInvalidMove},
		{"a", "nowhere", ErrInvalidMove},
		{"nothing", "", ErrNotFound},
	}
	for _, m := range moves {
		if err := items.CheckDestination(m.id, m.parent); !errors.Is(err, m.want) {
			t.Errorf("%s -> %q: want %v, got %v", m.id, m.parent, m.want, err)
		}
	}
	for id, want := range map[string]error{"t": nil, "tin": nil, "doc": ErrInvalidMove, "zzz": ErrNotFound} {
		if err := items.CheckInTrash(id); !errors.Is(err, want) {
			t.Errorf("in trash %s: want %v, got %v", id, want, err)
		}
	}
	if got := items.WithDescendants([]string{"a", "b"}); len(got) != 3 {
		t.Errorf("descendants of a: %v", got)
	}
	if got := items.InTrash(); len(got) != 1 || got[0] != "t" {
		t.Errorf("in trash: %v", got)
	}
	// a stored loop ends instead of hanging
	loop := Items{"x": {ID: "x", Parent: "y", IsFolder: true}, "y": {ID: "y", Parent: "x", IsFolder: true}, "z": {ID: "z"}}
	if err := loop.CheckDestination("z", "x"); !errors.Is(err, ErrInvalidMove) {
		t.Errorf("loop: %v", err)
	}
	if err := loop.CheckInTrash("x"); !errors.Is(err, ErrInvalidMove) {
		t.Errorf("loop in trash: %v", err)
	}
}
