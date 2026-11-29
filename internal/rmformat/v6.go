package rmformat

// Version 6 (firmware 3.x), read with the vendored rmscene parser.
// Pen model and palette ported from rmc-go's export package
// (https://github.com/joagonca/rmc-go, MIT), itself a port of rmc by Rick Lupton (MIT).

import (
	"bytes"
	"errors"
	"math"

	"github.com/ddvk/rmfakecloud/internal/rmscene"
)

type v6 struct{}

func init() { Register(v6{}) }

func (v6) Versions() []int { return []int{6} }

func (v6) Decode(data []byte, o Options) (*Page, error) {
	scene, err := rmscene.ReadSceneTree(bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	if o.DPI == 0 {
		o.DPI = DeviceRM2.DPI
	}
	text := layoutText(scene.RootText, o.DPI)
	b := &v6Builder{page: &Page{Version: 6}, text: text, dpi: o.DPI, seen: map[*rmscene.Group]bool{}}
	b.drawText()
	if scene.Root != nil {
		if err := b.group(scene.Root, 0, 0, 0); err != nil {
			return nil, err
		}
	}
	return b.page, nil
}

type v6Builder struct {
	page *Page
	text *textLayout
	dpi  float64
	seen map[*rmscene.Group]bool // a group is drawn once, even if listed in several or its own parents
	work int                     // items visited; bounded by maxSceneItems
}

const (
	maxGroupDepth = 64
	maxSceneItems = 1 << 20
)

// pt converts a length in pt to screen units
func (b *v6Builder) pt(v float64) float64 { return v * b.dpi / 72 }

func (b *v6Builder) add(p Path) { b.page.Paths = append(b.page.Paths, p) }

func (b *v6Builder) group(g *rmscene.Group, offX, offY float64, depth int) error {
	if g == nil || !g.Visible.Value || g.Children == nil || b.seen[g] {
		return nil
	}
	b.seen[g] = true
	if depth > maxGroupDepth {
		return errors.New("groups nested too deep")
	}
	ax, ay := b.text.groupAnchor(g)
	offX += ax
	offY += ay
	for _, item := range g.Children.Ordered() {
		if b.work++; b.work > maxSceneItems {
			return errors.New("too many items")
		}
		if item.DeletedLength > 0 || item.Value == nil {
			continue
		}
		switch v := item.Value.(type) {
		case *rmscene.Group:
			if err := b.group(v, offX, offY, depth+1); err != nil {
				return err
			}
		case *rmscene.Line:
			b.line(v, offX, offY)
		case *rmscene.GlyphRange:
			b.glyph(v, offX, offY)
		}
	}
	return nil
}

// line adds a stroke as consecutive segments, each with the width, colour and
// opacity given by the pressure, speed and tilt of its first point
func (b *v6Builder) line(l *rmscene.Line, offX, offY float64) {
	if len(l.Points) == 0 {
		return
	}
	p := newPen(l.Tool, l.Color, l.ColorOverride, l.ThicknessScale)
	if p.skip {
		return
	}
	at := func(i int) Point { return Point{float64(l.Points[i].X) + offX, float64(l.Points[i].Y) + offY} }
	lastWidth := 0.0
	for start := 0; start < len(l.Points); start += p.segmentLength {
		end := min(start+p.segmentLength, len(l.Points))
		first := l.Points[start]
		width := p.segmentWidth(first, lastWidth)
		lastWidth = width

		from := start
		if start > 0 {
			from = start - 1 // join with the previous segment
		}
		path := Path{Width: math.Max(width, 0.1), Color: p.segmentColor(first), Opacity: p.segmentOpacity(first), SquareCap: p.square}
		for i := from; i < end; i++ {
			path.Points = append(path.Points, at(i))
		}
		if len(path.Points) == 1 { // a dot
			path.Points = append(path.Points, path.Points[0])
		}
		b.add(path)
	}
}

// glyph adds a text highlight made on a pdf/epub page
func (b *v6Builder) glyph(g *rmscene.GlyphRange, offX, offY float64) {
	col, ok := v6Palette[g.Color]
	if g.ColorOverride != nil {
		col = rgba(g.ColorOverride)
	} else if !ok {
		col = v6Palette[rmscene.ColorHighlight]
	}
	for _, r := range g.Rectangles {
		x, y := r.X+offX, r.Y+offY
		b.add(Path{Points: []Point{{x, y}, {x + r.W, y}, {x + r.W, y + r.H}, {x, y + r.H}}, Color: col, Opacity: 0.45, Fill: true})
	}
}

func rgb255(r, g, b float64) Color { return Color{r / 255, g / 255, b / 255} }

func rgba(c *rmscene.RGBA) Color { return rgb255(float64(c.R), float64(c.G), float64(c.B)) }

var v6Palette = map[rmscene.PenColor]Color{
	rmscene.ColorBlack:       rgb255(0, 0, 0),
	rmscene.ColorGray:        rgb255(144, 144, 144),
	rmscene.ColorWhite:       rgb255(255, 255, 255),
	rmscene.ColorYellow:      rgb255(251, 247, 25),
	rmscene.ColorGreen:       rgb255(0, 255, 0),
	rmscene.ColorPink:        rgb255(255, 192, 203),
	rmscene.ColorBlue:        rgb255(78, 105, 201),
	rmscene.ColorRed:         rgb255(179, 62, 57),
	rmscene.ColorGrayOverlap: rgb255(125, 125, 125),
	rmscene.ColorHighlight:   rgb255(255, 237, 117),
	rmscene.ColorGreen2:      rgb255(161, 216, 125),
	rmscene.ColorCyan:        rgb255(139, 208, 229),
	rmscene.ColorMagenta:     rgb255(183, 130, 205),
	rmscene.ColorYellow2:     rgb255(247, 232, 81),
}

func clamp01(v float64) float64 { return math.Max(0, math.Min(1, v)) }

type penKind int

const (
	penPlain penKind = iota
	penBallpoint
	penMarker
	penPencil
	penBrush
	penCalligraphy
)

// pen reproduces the reMarkable writing tools
type pen struct {
	kind          penKind
	baseWidth     float64
	color         Color
	segmentLength int
	baseOpacity   float64
	square        bool
	skip          bool
}

func newPen(tool rmscene.Pen, color rmscene.PenColor, override *rmscene.RGBA, thickness float64) *pen {
	c := v6Palette[color] // unknown colours are black
	if override != nil {
		c = rgba(override)
	}
	p := &pen{color: c, segmentLength: 1000, baseOpacity: 1, baseWidth: thickness}

	switch tool {
	case rmscene.PenBallpoint1, rmscene.PenBallpoint2:
		p.kind, p.segmentLength = penBallpoint, 5
	case rmscene.PenFineliner1, rmscene.PenFineliner2:
		p.baseWidth = thickness * 1.8
	case rmscene.PenMarker1, rmscene.PenMarker2:
		p.kind, p.segmentLength = penMarker, 3
	case rmscene.PenPencil1, rmscene.PenPencil2:
		p.kind, p.segmentLength = penPencil, 2
	case rmscene.PenMechanicalPencil1, rmscene.PenMechanicalPencil2:
		p.baseWidth, p.baseOpacity = thickness*thickness, 0.7
	case rmscene.PenPaintbrush1, rmscene.PenPaintbrush2:
		p.kind, p.segmentLength = penBrush, 2
	case rmscene.PenHighlighter1, rmscene.PenHighlighter2:
		p.baseWidth, p.square, p.baseOpacity = 15, true, 0.3
	case rmscene.PenCalligraphy:
		p.kind, p.segmentLength = penCalligraphy, 2
	case rmscene.PenShader:
		p.baseWidth, p.baseOpacity = 12, 0.1
	case rmscene.PenEraser, rmscene.PenEraserArea:
		p.skip = true
	}
	return p
}

func tilt(direction uint8) float64 { return float64(direction) * (math.Pi * 2) / 255.0 }

func (p *pen) segmentWidth(pt rmscene.Point, last float64) float64 {
	speed := float64(pt.Speed) / 4.0
	pressure := float64(pt.Pressure) / 255.0
	width := float64(pt.Width) / 4.0
	t := tilt(pt.Direction)

	switch p.kind {
	case penBallpoint:
		return (0.5 + pressure) + width - 0.5*(speed/50.0)
	case penMarker:
		return 0.9*(width-0.4*t) + 0.1*last
	case penPencil:
		w := 0.7 * ((((0.8 * p.baseWidth) + (0.5 * pressure)) * width) - (0.25 * math.Pow(t, 1.8)) - (0.6 * (speed / 50.0)))
		return math.Min(w, p.baseWidth*10)
	case penBrush:
		return 0.7 * (((1 + (1.4 * pressure)) * width) - (0.5 * t) - (speed / 50.0))
	case penCalligraphy:
		return 0.9*(((1+pressure)*width)-(0.3*t)) + 0.1*last
	}
	return p.baseWidth
}

func (p *pen) segmentColor(pt rmscene.Point) Color {
	speed := float64(pt.Speed) / 4.0
	pressure := float64(pt.Pressure) / 255.0
	scale := func(f float64) Color { return Color{p.color.R * f, p.color.G * f, p.color.B * f} }
	switch p.kind {
	case penBallpoint:
		intensity := clamp01((0.1 * -(speed / 35.0)) + (1.2 * pressure) + 0.5)
		return scale(1 - math.Min(math.Abs(intensity-1), 0.235))
	case penBrush:
		return scale(clamp01(math.Pow(pressure, 1.5) - 0.2*(speed/50.0)))
	}
	return p.color
}

func (p *pen) segmentOpacity(pt rmscene.Point) float64 {
	if p.kind == penPencil {
		speed := float64(pt.Speed) / 4.0
		pressure := float64(pt.Pressure) / 255.0
		return clamp01((0.1*-(speed/35.0))+pressure) - 0.1
	}
	return p.baseOpacity
}
