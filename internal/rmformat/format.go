// Package rmformat decodes reMarkable page files (.rm) of any version into one
// page model, so that renderers do not depend on the file version.
//
// Each version is handled by a Decoder registered in init(). Decode reads the
// version from the file header and picks the decoder. A version without a
// decoder is tried with the existing decoders, nearest version first; the
// first plausible result wins and a warning is logged.
package rmformat

import (
	"errors"
	"fmt"
	"math"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/ddvk/rmfakecloud/internal/crash"
	log "github.com/sirupsen/logrus"
)

const (
	headerPrefix = "reMarkable .lines file, version="
	headerLen    = 43

	// MaxPageSize is the largest page file accepted.
	MaxPageSize = 50 << 20
	// coordLimit is the largest coordinate a plausible page has, in screen units.
	coordLimit = 1e5
)

// Color is an RGB colour, components 0..1.
type Color struct{ R, G, B float64 }

// Point is a position in screen units.
type Point struct{ X, Y float64 }

// Path is a polyline drawn with one width, colour and opacity, or a filled polygon.
type Path struct {
	Points    []Point
	Width     float64 // stroke width, screen units; unused when Fill
	Color     Color
	Opacity   float64 // 0..1
	Fill      bool
	SquareCap bool
}

// Face is a typeface of typed text.
type Face int

const (
	FaceRegular Face = iota
	FaceBold
	FaceItalic
	FaceBoldItalic
	FaceHeading
	faceCount
)

// TextRun is text in one face, starting at a baseline point.
type TextRun struct {
	X, Y float64
	Size float64 // font size, screen units
	Face Face
	Text string
}

// Page is one decoded page. Coordinates are screen units, y grows downwards from
// the top of the page. When Fit is false, x is centred on the page and one unit
// is 1/DPI inch. When Fit is true, x starts at the left edge and the screen of
// Width×Height units is scaled to fit the page (v3/v5 files).
type Page struct {
	Version       int
	Paths         []Path
	Text          []TextRun
	Fit           bool
	Width, Height float64
}

// Empty reports whether the page has nothing to draw.
func (p *Page) Empty() bool { return p == nil || len(p.Paths) == 0 && len(p.Text) == 0 }

// Bounds returns the extent of the content: smallest and largest x, largest y.
func (p *Page) Bounds() (xMin, xMax, yMax float64) {
	for _, path := range p.Paths {
		for _, pt := range path.Points {
			xMin, xMax, yMax = math.Min(xMin, pt.X), math.Max(xMax, pt.X), math.Max(yMax, pt.Y)
		}
	}
	for _, t := range p.Text {
		xMin, yMax = math.Min(xMin, t.X), math.Max(yMax, t.Y+t.Size)
	}
	return
}

func inRange(v float64) bool { return math.Abs(v) <= coordLimit } // false for NaN and Inf

func (path Path) valid() bool {
	if !inRange(path.Width) || !inRange(path.Opacity) {
		return false
	}
	for _, pt := range path.Points {
		if !inRange(pt.X) || !inRange(pt.Y) {
			return false
		}
	}
	return true
}

func (t TextRun) valid() bool { return inRange(t.X) && inRange(t.Y) && inRange(t.Size) }

// Valid reports whether every coordinate and size is finite and within range.
func (p *Page) Valid() bool {
	for _, path := range p.Paths {
		if !path.valid() {
			return false
		}
	}
	for _, t := range p.Text {
		if !t.valid() {
			return false
		}
	}
	return true
}

// dropInvalid removes paths and text runs out of range; returns how many
func (p *Page) dropInvalid() int {
	n := len(p.Paths) + len(p.Text)
	paths, text := p.Paths[:0], p.Text[:0]
	for _, path := range p.Paths {
		if path.valid() {
			paths = append(paths, path)
		}
	}
	for _, t := range p.Text {
		if t.valid() {
			text = append(text, t)
		}
	}
	p.Paths, p.Text = paths, text
	return n - len(paths) - len(text)
}

// Options carries what a decoder needs besides the file.
type Options struct {
	DPI float64 // resolution of the page, used to size typed text; 0 = 226
}

// Decoder decodes the page files of some versions.
type Decoder interface {
	Versions() []int
	Decode(data []byte, o Options) (*Page, error)
}

var registry = map[int]Decoder{}

// Register adds a decoder for its versions.
func Register(d Decoder) {
	for _, v := range d.Versions() {
		registry[v] = d
	}
}

// ErrUnsupported is returned when no decoder reads the file.
type ErrUnsupported struct{ Version int }

func (e ErrUnsupported) Error() string {
	return fmt.Sprintf("unsupported .rm version %d", e.Version)
}

// Detect returns the version written in the file header.
func Detect(data []byte) (int, error) {
	if len(data) < headerLen || !strings.HasPrefix(string(data[:headerLen]), headerPrefix) {
		return 0, errors.New("not a reMarkable page file")
	}
	v, err := strconv.Atoi(strings.TrimRight(string(data[len(headerPrefix):headerLen]), " "))
	if err != nil || v < 0 {
		return 0, fmt.Errorf("bad version in header %q", data[:headerLen])
	}
	return v, nil
}

// Decode decodes a page file of any version.
func Decode(data []byte, o Options) (*Page, error) {
	if len(data) > MaxPageSize {
		return nil, fmt.Errorf("page file of %d bytes exceeds %d", len(data), MaxPageSize)
	}
	v, err := Detect(data)
	if err != nil {
		return nil, err
	}
	if d, ok := registry[v]; ok {
		p, err := attempt(d, data, o)
		if err == nil {
			if n := p.dropInvalid(); n > 0 {
				log.Warnf("rm version %d: %d items with coordinates out of range left out", v, n)
			}
		}
		if err != nil {
			return nil, fmt.Errorf("version %d: %w", v, err)
		}
		return p, nil
	}
	timedOut := false
	for _, nv := range nearest(v) {
		p, err := attempt(registry[nv], withVersion(data, nv), o)
		if err == nil && !p.Empty() && p.Valid() {
			log.Warnf("rm version %d: decoded with the version %d decoder", v, nv)
			p.Version = v
			return p, nil
		}
		timedOut = timedOut || errors.Is(err, ErrTimeout)
	}
	if timedOut {
		// a reader ran out of time: the file may be read on a quieter server, so this is
		// not the same as "no reader understands it"
		return nil, fmt.Errorf("version %d: %w", v, ErrTimeout)
	}
	return nil, ErrUnsupported{Version: v}
}

// nearest returns one version per registered decoder, nearest to v first;
// on a tie the newer version comes first.
func nearest(v int) []int {
	best := map[Decoder]int{}
	dist := func(a int) int { return int(math.Abs(float64(a - v))) }
	for ver, d := range registry {
		if b, ok := best[d]; !ok || dist(ver) < dist(b) || dist(ver) == dist(b) && ver > b {
			best[d] = ver
		}
	}
	var out []int
	for _, ver := range best {
		out = append(out, ver)
	}
	sort.Slice(out, func(i, j int) bool {
		if dist(out[i]) != dist(out[j]) {
			return dist(out[i]) < dist(out[j])
		}
		return out[i] > out[j]
	})
	return out
}

// withVersion returns a copy of data with the header rewritten to version v.
func withVersion(data []byte, v int) []byte {
	out := append([]byte(nil), data...)
	copy(out, fmt.Sprintf("%-*s", headerLen, headerPrefix+strconv.Itoa(v)))
	return out
}

// decodeTimeout bounds one decode attempt. A variable so that tests need not wait for it.
var decodeTimeout = 10 * time.Second

// ErrTimeout: reading a page file took longer than decodeTimeout. Unlike a damaged file,
// the same file may be read in time on a quieter server.
var ErrTimeout = errors.New("decode timed out")

// attempt runs one decoder; a panic or a timeout is an error.
func attempt(d Decoder, data []byte, o Options) (*Page, error) {
	type result struct {
		p   *Page
		err error
	}
	ch := make(chan result, 1)
	go func() {
		defer func() {
			if r := recover(); r != nil {
				ch <- result{err: crash.Error("page reader", r)}
			}
		}()
		p, err := d.Decode(data, o)
		ch <- result{p, err}
	}()
	select {
	case r := <-ch:
		return r.p, r.err
	case <-time.After(decodeTimeout):
		return nil, ErrTimeout
	}
}
