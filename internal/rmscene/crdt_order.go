package rmscene

// rmfakecloud addition: order CRDT sequence items by their left/right links,
// port of rmscene's toposort_items (Kahn's algorithm, deterministic ties:
// higher author id first, then lower sequence number).

import (
	"container/heap"
)

// EndMarker marks the start/end of a sequence
var EndMarker = CrdtID{}

type orderNode struct {
	id   CrdtID
	kind int // 0 start, 1 item, 2 end
}

func (n orderNode) less(o orderNode) bool {
	if n.kind != o.kind {
		return n.kind < o.kind
	}
	if n.id.Part1 != o.id.Part1 {
		return n.id.Part1 > o.id.Part1
	}
	return n.id.Part2 < o.id.Part2
}

type orderHeap []orderNode

func (h orderHeap) Len() int            { return len(h) }
func (h orderHeap) Less(i, j int) bool  { return h[i].less(h[j]) }
func (h orderHeap) Swap(i, j int)       { h[i], h[j] = h[j], h[i] }
func (h *orderHeap) Push(x interface{}) { *h = append(*h, x.(orderNode)) }
func (h *orderHeap) Pop() interface{} {
	old := *h
	n := old[len(old)-1]
	*h = old[:len(old)-1]
	return n
}

// Ordered returns the items in document order. When the links are
// inconsistent the file order is returned unchanged.
func (cs *CrdtSequence) Ordered() []CrdtSequenceItem {
	if cs == nil || len(cs.Items) == 0 {
		return nil
	}
	items := make(map[CrdtID]int, len(cs.Items))
	for i, it := range cs.Items {
		items[it.ItemID] = i
	}
	start := orderNode{kind: 0}
	end := orderNode{kind: 2}
	side := func(id CrdtID, isLeft bool) orderNode {
		if _, ok := items[id]; !ok || id == EndMarker {
			if isLeft {
				return start
			}
			return end
		}
		return orderNode{id: id, kind: 1}
	}

	inDegree := map[orderNode]int{start: 0, end: 0}
	dependents := map[orderNode][]orderNode{}
	for _, it := range cs.Items {
		n := orderNode{id: it.ItemID, kind: 1}
		l := side(it.LeftID, true)
		r := side(it.RightID, false)
		for _, x := range []orderNode{n, l, r} {
			if _, ok := inDegree[x]; !ok {
				inDegree[x] = 0
			}
		}
		inDegree[n]++
		dependents[l] = append(dependents[l], n)
		inDegree[r]++
		dependents[n] = append(dependents[n], r)
	}

	ready := &orderHeap{}
	for n, d := range inDegree {
		if d == 0 {
			heap.Push(ready, n)
		}
	}
	out := make([]CrdtSequenceItem, 0, len(cs.Items))
	for ready.Len() > 0 {
		n := heap.Pop(ready).(orderNode)
		if n.kind == 1 {
			out = append(out, cs.Items[items[n.id]])
		}
		if n.kind == 2 {
			break
		}
		for _, d := range dependents[n] {
			inDegree[d]--
			if inDegree[d] == 0 {
				heap.Push(ready, d)
			}
		}
	}
	if len(out) != len(cs.Items) {
		return cs.Items
	}
	return out
}
