package storage

// Rules shared by both sync backends for library changes made from the web:
// where an item may move to, what counts as being in the trash, and which items a
// permanent delete reaches.

import (
	"errors"
	"fmt"

	"github.com/ddvk/rmfakecloud/internal/common"
)

// WebRootID is the web interface's id for My Files. In the sync data My Files is the
// empty parent. Folders created from the web before this was handled were stored
// with "root" as parent; they are read as top-level folders.
const WebRootID = "root"

// TrashID is the parent of items in the trash, on the tablet and in the sync data.
const TrashID = "trash"

var (
	// ErrInvalidMove is a refused change; the message says why
	ErrInvalidMove = errors.New("refused")
	// ErrNotFound is an item that no longer exists, e.g. removed on the tablet
	ErrNotFound = errors.New("not found")
)

// NormalizeParent maps the web interface's id for My Files to the empty parent.
func NormalizeParent(parent string) string {
	if parent == WebRootID {
		return ""
	}
	return parent
}

// PrepareChange readies a move or rename from the web, before the library is read:
// repeated ids are dropped, a new name is allowed on one item only, and My Files is
// translated (NormalizeParent). With no ids it gives no ids and no error, and the caller
// has nothing to do.
func PrepareChange(ids []string, name, parent *string) ([]string, *string, error) {
	ids = Unique(ids)
	if len(ids) == 0 {
		return nil, parent, nil
	}
	if name != nil && len(ids) != 1 {
		return nil, nil, fmt.Errorf("%w: a name can only be set on one item", ErrInvalidMove)
	}
	if parent != nil {
		p := NormalizeParent(*parent)
		parent = &p
	}
	return ids, parent, nil
}

// Item is what the rules need to know about a document or folder.
type Item struct {
	ID       string
	Parent   string
	IsFolder bool
}

// ItemOf is one library item as these rules see it, from what both ways of syncing
// store for it: its id, its parent and its type (common.CollectionType for a folder).
func ItemOf(id, parent string, kind common.EntryType) Item {
	return Item{ID: id, Parent: parent, IsFolder: kind == common.CollectionType}
}

// Items indexes a library by id.
type Items map[string]Item

// CheckDestination refuses a parent that is missing or not a folder, and moving a
// folder into itself or one of its own subfolders.
func (items Items) CheckDestination(id, parent string) error {
	if _, ok := items[id]; !ok {
		return fmt.Errorf("%w: %s", ErrNotFound, id)
	}
	if parent == "" || parent == TrashID {
		return nil
	}
	for p, hops := parent, 0; p != "" && p != TrashID && p != WebRootID; hops++ {
		if p == id {
			return fmt.Errorf("%w: a folder cannot go inside itself", ErrInvalidMove)
		}
		if hops > len(items) {
			return fmt.Errorf("%w: folder loop", ErrInvalidMove)
		}
		it, ok := items[p]
		if !ok {
			return fmt.Errorf("%w: destination not found", ErrInvalidMove)
		}
		if hops == 0 && !it.IsFolder {
			return fmt.Errorf("%w: destination is not a folder", ErrInvalidMove)
		}
		p = it.Parent
	}
	return nil
}

// CheckChange refuses a move or rename before anything is written: every item must
// still exist, and for a move (parent given) the destination must be allowed
// (CheckDestination).
func (items Items) CheckChange(ids []string, parent *string) error {
	for _, id := range ids {
		if parent != nil {
			if err := items.CheckDestination(id, *parent); err != nil {
				return err
			}
		} else if _, ok := items[id]; !ok {
			return fmt.Errorf("%w: %s", ErrNotFound, id)
		}
	}
	return nil
}

// CheckDelete refuses a permanent delete unless every item is in the trash
// (CheckInTrash).
func (items Items) CheckDelete(ids []string) error {
	for _, id := range ids {
		if err := items.CheckInTrash(id); err != nil {
			return err
		}
	}
	return nil
}

// CheckInTrash refuses an item that is not in the trash (directly or inside a
// trashed folder): only those can be deleted for good.
func (items Items) CheckInTrash(id string) error {
	it, ok := items[id]
	if !ok {
		return fmt.Errorf("%w: %s", ErrNotFound, id)
	}
	for hops := 0; hops <= len(items); hops++ {
		if it.Parent == TrashID {
			return nil
		}
		if it, ok = items[it.Parent]; !ok {
			break
		}
	}
	return fmt.Errorf("%w: only items in the trash can be deleted permanently", ErrInvalidMove)
}

// InTrash lists the items directly in the trash.
func (items Items) InTrash() []string {
	var ids []string
	for id, it := range items {
		if it.Parent == TrashID {
			ids = append(ids, id)
		}
	}
	return ids
}

// WithDescendants returns ids followed by everything inside them, each once,
// innermost items last.
func (items Items) WithDescendants(ids []string) []string {
	children := map[string][]string{}
	for id, it := range items {
		children[it.Parent] = append(children[it.Parent], id)
	}
	seen := map[string]bool{}
	var out []string
	var walk func(id string)
	walk = func(id string) {
		if seen[id] {
			return
		}
		seen[id] = true
		out = append(out, id)
		for _, c := range children[id] {
			walk(c)
		}
	}
	for _, id := range ids {
		walk(id)
	}
	return out
}

// Unique drops repeated ids, keeping the first.
func Unique(ids []string) []string {
	seen := map[string]bool{}
	out := ids[:0:0]
	for _, id := range ids {
		if !seen[id] {
			seen[id] = true
			out = append(out, id)
		}
	}
	return out
}
