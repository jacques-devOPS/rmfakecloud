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

func TestPrepareChange(t *testing.T) {
	name, root := "New", WebRootID
	ids, parent, err := PrepareChange([]string{"a", "b", "a"}, nil, &root)
	if err != nil || len(ids) != 2 || ids[0] != "a" || ids[1] != "b" || parent == nil || *parent != "" {
		t.Errorf("move to My Files: %v %v %v", ids, parent, err)
	}
	if _, _, err := PrepareChange([]string{"a", "b"}, &name, nil); !errors.Is(err, ErrInvalidMove) {
		t.Errorf("one name for two items: %v", err)
	}
	if ids, _, err := PrepareChange([]string{"a", "a"}, &name, nil); err != nil || len(ids) != 1 {
		t.Errorf("rename of one item named twice: %v %v", ids, err)
	}
	if ids, parent, err := PrepareChange(nil, nil, nil); err != nil || len(ids) != 0 || parent != nil {
		t.Errorf("nothing: %v %v %v", ids, parent, err)
	}
	// no ids, with a name: nothing to do, not refused (as sync 1.5 did before #207)
	if ids, _, err := PrepareChange(nil, &name, nil); err != nil || len(ids) != 0 {
		t.Errorf("nothing, with a name: %v %v", ids, err)
	}
}

// every item is checked before any change: one refused item refuses all
func TestCheckChangeAndDelete(t *testing.T) {
	items := Items{
		"a":   {ID: "a", IsFolder: true},
		"sub": {ID: "sub", Parent: "a", IsFolder: true},
		"doc": {ID: "doc", Parent: "a"},
		"t":   {ID: "t", Parent: TrashID, IsFolder: true},
		"tin": {ID: "tin", Parent: "t"},
	}
	to := func(p string) *string { return &p }
	changes := []struct {
		ids    []string
		parent *string
		want   error
	}{
		{[]string{"doc", "t"}, to("a"), nil},
		{[]string{"doc", "a"}, to("a"), ErrInvalidMove},   // a folder into itself
		{[]string{"doc", "a"}, to("sub"), ErrInvalidMove}, // a folder into its own subfolder
		{[]string{"doc", "a"}, to(TrashID), nil},          // into the trash
		{[]string{"doc", "gone"}, to(""), ErrNotFound},
		{[]string{"doc"}, nil, nil}, // rename
		{[]string{"gone"}, nil, ErrNotFound},
	}
	for _, c := range changes {
		if err := items.CheckChange(c.ids, c.parent); !errors.Is(err, c.want) {
			t.Errorf("change %v: want %v, got %v", c.ids, c.want, err)
		}
	}
	deletes := []struct {
		ids  []string
		want error
	}{
		{[]string{"t", "tin"}, nil},
		{[]string{"tin", "doc"}, ErrInvalidMove},
		{[]string{"tin", "gone"}, ErrNotFound},
	}
	for _, d := range deletes {
		if err := items.CheckDelete(d.ids); !errors.Is(err, d.want) {
			t.Errorf("delete %v: want %v, got %v", d.ids, d.want, err)
		}
	}
}
