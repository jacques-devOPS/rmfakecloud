package rmformat

// Versions 3 and 5 (firmware 1.x and 2.x), read with rmapi's parser.

import (
	"encoding/binary"
	"errors"

	"github.com/juruen/rmapi/encoding/rm"
)

// line widths were drawn in pt (BrushSize/10); convert at the screen's dpi (firmware 2.x
// ran on the reMarkable 1 and 2 only)
var v5WidthScale = DeviceRM2.DPI / 72 / 10

type v3v5 struct{}

func init() { Register(v3v5{}) }

func (v3v5) Versions() []int { return []int{3, 5} }

func (v3v5) Decode(data []byte, _ Options) (*Page, error) {
	if err := checkCounts(data); err != nil {
		return nil, err
	}
	r := rm.New()
	if err := r.UnmarshalBinary(data); err != nil {
		return nil, err
	}
	p := FromRm(r)
	return p, nil
}

// FromRm converts a parsed v3/v5 page.
func FromRm(r *rm.Rm) *Page {
	v := 5
	if r.Version == rm.V3 {
		v = 3
	}
	p := &Page{Version: v, Fit: true, Width: DeviceRM2.Width, Height: DeviceRM2.Height}
	for _, layer := range r.Layers {
		for _, line := range layer.Lines {
			if len(line.Points) == 0 || line.BrushType == rm.Eraser || line.BrushType == rm.EraseArea {
				continue
			}
			if line.BrushType == rm.HighlighterV5 {
				// a horizontal band from the first to the last point
				first, last := line.Points[0], line.Points[len(line.Points)-1]
				y := float64(first.Y) + 15
				p.Paths = append(p.Paths, Path{
					Points:  []Point{{float64(first.X) - 1, y}, {float64(last.X), y}},
					Width:   30,
					Color:   Color{1, 1, 0},
					Opacity: 0.5,
				})
				continue
			}
			path := Path{Width: float64(line.BrushSize) * v5WidthScale, Opacity: 1}
			switch line.BrushColor {
			case rm.Grey:
				path.Color = Color{0.5, 0.5, 0.5}
			case rm.White:
				path.Color = Color{1, 1, 1}
			}
			for _, pt := range line.Points {
				path.Points = append(path.Points, Point{float64(pt.X), float64(pt.Y)})
			}
			p.Paths = append(p.Paths, path)
		}
	}
	return p
}

// checkCounts walks the file and rejects counts larger than the bytes left,
// since rmapi's parser allocates whatever count the file states
func checkCounts(data []byte) error {
	errTooBig := errors.New("count exceeds file size")
	lineHeader := 20 // brush, colour, padding, size, number of points
	if v, _ := Detect(data); v == 5 {
		lineHeader = 24 // plus an unknown float
	}
	pos := headerLen
	next := func() (int, error) {
		if pos+4 > len(data) {
			return 0, errors.New("truncated")
		}
		n := int(binary.LittleEndian.Uint32(data[pos:]))
		pos += 4
		return n, nil
	}
	layers, err := next()
	if err != nil || layers > (len(data)-pos)/4 {
		return errTooBig
	}
	for range layers {
		lines, err := next()
		if err != nil || lines > (len(data)-pos)/lineHeader {
			return errTooBig
		}
		for range lines {
			pos += lineHeader - 4
			points, err := next()
			if err != nil || points > (len(data)-pos)/24 {
				return errTooBig
			}
			pos += points * 24
		}
	}
	return nil
}
