package exporter

// Rendering of v6 lines (reMarkable firmware 3.x) into a pdf page.
// Pen model and palette are ported from rmc-go's export package
// (https://github.com/joagonca/rmc-go, MIT), itself a port of rmc by Rick Lupton (MIT).
// Coordinates: x is centred on the page, y grows downwards from the top,
// 1 unit = 1/dpi inch (226 dpi for pdf backgrounds and reMarkable 2, 229 for Paper Pro).

import (
	"fmt"
	"math"

	"github.com/ddvk/rmfakecloud/internal/rmscene"
	"github.com/unidoc/unipdf/v3/contentstream"
	"github.com/unidoc/unipdf/v3/core"
	pdf "github.com/unidoc/unipdf/v3/model"
)

type rgb struct{ r, g, b float64 }

var v6Palette = map[rmscene.PenColor]rgb{
	rmscene.ColorBlack:       {0, 0, 0},
	rmscene.ColorGray:        {144, 144, 144},
	rmscene.ColorWhite:       {255, 255, 255},
	rmscene.ColorYellow:      {251, 247, 25},
	rmscene.ColorGreen:       {0, 255, 0},
	rmscene.ColorPink:        {255, 192, 203},
	rmscene.ColorBlue:        {78, 105, 201},
	rmscene.ColorRed:         {179, 62, 57},
	rmscene.ColorGrayOverlap: {125, 125, 125},
	rmscene.ColorHighlight:   {255, 237, 117},
	rmscene.ColorGreen2:      {161, 216, 125},
	rmscene.ColorCyan:        {139, 208, 229},
	rmscene.ColorMagenta:     {183, 130, 205},
	rmscene.ColorYellow2:     {247, 232, 81},
}

// sceneDrawer draws one page
type sceneDrawer struct {
	cc     *contentstream.ContentCreator
	page   *pdf.PdfPage
	width  float64 // page size, pt
	height float64
	scale  float64 // pt per screen unit
	dpi    float64
	text   *textLayout
	fonts  *textFonts
}

func newSceneDrawer(text *textLayout, cc *contentstream.ContentCreator, page *pdf.PdfPage, width, height, dpi float64, fonts *textFonts) *sceneDrawer {
	return &sceneDrawer{
		cc:     cc,
		page:   page,
		width:  width,
		height: height,
		scale:  72 / dpi,
		dpi:    dpi,
		text:   text,
		fonts:  fonts,
	}
}

func (d *sceneDrawer) draw(scene *rmscene.SceneTree) error {
	if err := d.drawText(); err != nil {
		return err
	}
	if scene.Root == nil {
		return nil
	}
	return d.group(scene.Root, 0, 0)
}

func (d *sceneDrawer) point(x, y float64) (float64, float64) {
	return d.width/2 + x*d.scale, d.height - y*d.scale
}

func (d *sceneDrawer) group(g *rmscene.Group, offX, offY float64) error {
	if g == nil || !g.Visible.Value || g.Children == nil {
		return nil
	}
	ax, ay := d.text.groupAnchor(g)
	offX += ax
	offY += ay

	for _, item := range g.Children.Ordered() {
		if item.DeletedLength > 0 || item.Value == nil {
			continue
		}
		var err error
		switch v := item.Value.(type) {
		case *rmscene.Group:
			err = d.group(v, offX, offY)
		case *rmscene.Line:
			err = d.line(v, offX, offY)
		case *rmscene.GlyphRange:
			err = d.glyph(v, offX, offY)
		}
		if err != nil {
			return err
		}
	}
	return nil
}

// alpha selects a graphics state with the given stroke and fill opacity
func (d *sceneDrawer) alpha(a float64) error {
	a = math.Round(clamp01(a)*20) / 20
	if a >= 1 {
		return nil
	}
	name := core.PdfObjectName(fmt.Sprintf("RmfcA%02d", int(a*100)))
	if d.page.Resources == nil {
		d.page.Resources = pdf.NewPdfPageResources()
	}
	if !d.page.Resources.HasExtGState(name) {
		gs := core.MakeDict()
		gs.Set("CA", core.MakeFloat(a))
		gs.Set("ca", core.MakeFloat(a))
		if err := d.page.Resources.AddExtGState(name, gs); err != nil {
			return err
		}
	}
	d.cc.Add_gs(name)
	return nil
}

// lineStyle emits J/j with an integer operand (Add_J/Add_j write a name, which readers reject)
func lineStyle(cc *contentstream.ContentCreator, op string, v int64) {
	cc.AddOperand(contentstream.ContentStreamOperation{Operand: op, Params: []core.PdfObject{core.MakeInteger(v)}})
}

func (d *sceneDrawer) line(l *rmscene.Line, offX, offY float64) error {
	if len(l.Points) == 0 {
		return nil
	}
	p := newPen(l.Tool, l.Color, l.ColorOverride, l.ThicknessScale)
	if p.skip {
		return nil
	}

	// a stroke is drawn as consecutive segments, each with its own width,
	// colour and opacity (pressure, speed and tilt of its first point)
	lastWidth := 0.0
	for start := 0; start < len(l.Points); start += p.segmentLength {
		end := start + p.segmentLength
		if end > len(l.Points) {
			end = len(l.Points)
		}
		first := l.Points[start]
		width := p.segmentWidth(first, lastWidth)
		col := p.segmentColor(first)
		opacity := p.segmentOpacity(first)
		lastWidth = width

		d.cc.Add_q()
		if err := d.alpha(opacity); err != nil {
			return err
		}
		lineStyle(d.cc, "J", p.cap)
		lineStyle(d.cc, "j", 1)
		d.cc.Add_RG(col.r/255, col.g/255, col.b/255)
		d.cc.Add_w(math.Max(width, 0.1) * d.scale)

		from := start
		if start > 0 {
			from = start - 1 // join with the previous segment
		}
		x, y := d.point(float64(l.Points[from].X)+offX, float64(l.Points[from].Y)+offY)
		d.cc.Add_m(x, y)
		if end-from == 1 {
			d.cc.Add_l(x, y) // a dot
		}
		for _, pt := range l.Points[from+1 : end] {
			x, y = d.point(float64(pt.X)+offX, float64(pt.Y)+offY)
			d.cc.Add_l(x, y)
		}
		d.cc.Add_S()
		d.cc.Add_Q()
	}
	return nil
}

// glyph draws a text highlight made on a pdf/epub page
func (d *sceneDrawer) glyph(g *rmscene.GlyphRange, offX, offY float64) error {
	if len(g.Rectangles) == 0 {
		return nil
	}
	col, ok := v6Palette[g.Color]
	if g.ColorOverride != nil {
		col = rgb{float64(g.ColorOverride.R), float64(g.ColorOverride.G), float64(g.ColorOverride.B)}
	} else if !ok {
		col = v6Palette[rmscene.ColorHighlight]
	}
	d.cc.Add_q()
	if err := d.alpha(0.45); err != nil {
		return err
	}
	d.cc.Add_rg(col.r/255, col.g/255, col.b/255)
	for _, r := range g.Rectangles {
		x, y := d.point(r.X+offX, r.Y+r.H+offY)
		d.cc.Add_re(x, y, r.W*d.scale, r.H*d.scale)
	}
	d.cc.Add_f()
	d.cc.Add_Q()
	return nil
}

// drawText draws the typed text of the page
func (d *sceneDrawer) drawText() error {
	for _, p := range d.text.paragraphs {
		if err := d.marker(p); err != nil {
			return err
		}
		indent := p.style.indentPt / d.scale
		for _, ln := range p.lines {
			if err := d.textLine(p, ln, indent); err != nil {
				return err
			}
		}
	}
	return nil
}

func (d *sceneDrawer) textLine(p paragraphLayout, ln textLine, indent float64) error {
	var run []rune
	runFace := fontFace(-1)
	runX := 0.0
	lineEnd := 0.0

	flush := func() error {
		if len(run) == 0 {
			return nil
		}
		name, font, err := d.fonts.register(d.page, runFace)
		if err != nil {
			return err
		}
		size := p.style.sizePt
		x, y := d.point(p.x+indent+runX, ln.y)
		d.cc.Add_BT()
		d.cc.Add_rg(0, 0, 0)
		d.cc.Add_Tf(name, size)
		d.cc.Add_Td(x, y)
		d.cc.Add_Tj(*core.MakeStringFromBytes(font.Encoder().Encode(string(run))))
		d.cc.Add_ET()
		run = run[:0]
		return nil
	}

	for _, pc := range ln.chars {
		if pc.deleted {
			continue
		}
		face := d.text.face(p.style, pc.textChar)
		if face != runFace || len(run) == 0 {
			if err := flush(); err != nil {
				return err
			}
			runFace = face
			runX = pc.x
		}
		run = append(run, pc.r)
		lineEnd = pc.x + d.fonts.advance(face, pc.r)*p.style.sizePt*d.dpi/72
	}
	if err := flush(); err != nil {
		return err
	}

	if p.style.checked && lineEnd > 0 { // done checklist items are struck through
		x1, y1 := d.point(p.x+indent, ln.y-p.style.sizePt*d.dpi/72*0.3)
		x2, _ := d.point(p.x+indent+lineEnd, ln.y)
		d.cc.Add_q()
		d.cc.Add_RG(0, 0, 0)
		d.cc.Add_w(0.5)
		d.cc.Add_m(x1, y1)
		d.cc.Add_l(x2, y1)
		d.cc.Add_S()
		d.cc.Add_Q()
	}
	return nil
}

// marker draws bullets, checkboxes and list numbers; sizes in pt
func (d *sceneDrawer) marker(p paragraphLayout) error {
	x, y := d.point(p.x, p.y) // pt, baseline of the first line
	switch p.style.marker {
	case markerBullet, markerBullet2:
		indent := bulletIndentPt
		if p.style.marker == markerBullet2 {
			indent = bullet2Pt
		}
		cx := x + indent - bulletSizePt/2 - bulletGapPt
		cy := y + bulletSizePt/2 + 1 - bulletSizePt/2
		d.cc.Add_q()
		if p.style.marker == markerBullet {
			d.cc.Add_rg(0, 0, 0)
			circle(d.cc, cx, cy, bulletSizePt*0.4)
			d.cc.Add_f()
		} else {
			d.cc.Add_RG(0, 0, 0)
			d.cc.Add_w(bulletSizePt * 0.2)
			d.cc.Add_m(cx-bulletSizePt*0.4, cy)
			d.cc.Add_l(cx+bulletSizePt*0.4, cy)
			d.cc.Add_S()
		}
		d.cc.Add_Q()
	case markerCheckbox, markerCheckbox2:
		bx := x
		if p.style.marker == markerCheckbox2 {
			bx += checkbox2Pt
		}
		s := checkboxSizePt * 0.8
		by := y - 2
		d.cc.Add_q()
		d.cc.Add_RG(0, 0, 0)
		d.cc.Add_w(checkboxSizePt * 0.08)
		d.cc.Add_re(bx+checkboxSizePt*0.1, by, s, s)
		d.cc.Add_S()
		if p.style.checked {
			d.cc.Add_w(checkboxSizePt * 0.1)
			d.cc.Add_m(bx+s*0.35, by+s*0.5)
			d.cc.Add_l(bx+s*0.6, by+s*0.25)
			d.cc.Add_l(bx+s*1.05, by+s*0.85)
			d.cc.Add_S()
		}
		d.cc.Add_Q()
	case markerNumbered, markerNumbered2:
		nx := p.x
		if p.style.marker == markerNumbered2 {
			nx += numbered2OffPt / d.scale
		}
		name, font, err := d.fonts.register(d.page, faceRegular)
		if err != nil {
			return err
		}
		px, py := d.point(nx, p.y)
		d.cc.Add_BT()
		d.cc.Add_rg(0, 0, 0)
		d.cc.Add_Tf(name, p.style.sizePt)
		d.cc.Add_Td(px, py)
		d.cc.Add_Tj(*core.MakeStringFromBytes(font.Encoder().Encode(fmt.Sprintf("%d.", p.counter))))
		d.cc.Add_ET()
	}
	return nil
}

func circle(cc *contentstream.ContentCreator, cx, cy, r float64) {
	const k = 0.5523
	cc.Add_m(cx+r, cy)
	cc.Add_c(cx+r, cy+k*r, cx+k*r, cy+r, cx, cy+r)
	cc.Add_c(cx-k*r, cy+r, cx-r, cy+k*r, cx-r, cy)
	cc.Add_c(cx-r, cy-k*r, cx-k*r, cy-r, cx, cy-r)
	cc.Add_c(cx+k*r, cy-r, cx+r, cy-k*r, cx+r, cy)
	cc.Add_h()
}

// sceneBounds returns the extent of the page content in screen units
func sceneBounds(scene *rmscene.SceneTree, tl *textLayout) (xMin, xMax, yMax float64) {
	var walk func(g *rmscene.Group, ox, oy float64)
	walk = func(g *rmscene.Group, ox, oy float64) {
		if g == nil || g.Children == nil {
			return
		}
		ax, ay := tl.groupAnchor(g)
		ox += ax
		oy += ay
		for _, it := range g.Children.Items {
			if it.DeletedLength > 0 {
				continue
			}
			switch v := it.Value.(type) {
			case *rmscene.Group:
				walk(v, ox, oy)
			case *rmscene.Line:
				for _, p := range v.Points {
					xMin = math.Min(xMin, float64(p.X)+ox)
					xMax = math.Max(xMax, float64(p.X)+ox)
					yMax = math.Max(yMax, float64(p.Y)+oy)
				}
			case *rmscene.GlyphRange:
				for _, r := range v.Rectangles {
					xMin = math.Min(xMin, r.X+ox)
					xMax = math.Max(xMax, r.X+r.W+ox)
					yMax = math.Max(yMax, r.Y+r.H+oy)
				}
			}
		}
	}
	if scene != nil {
		walk(scene.Root, 0, 0)
	}
	if tl != nil && tl.hasText {
		yMax = math.Max(yMax, tl.maxY)
	}
	return
}

func clamp01(v float64) float64 {
	return math.Max(0, math.Min(1, v))
}

// pen reproduces the reMarkable pens (rmc's writing tools)
type pen struct {
	name          string
	baseWidth     float64
	color         rgb
	segmentLength int
	baseOpacity   float64
	cap           int64 // 1 round, 2 square
	skip          bool
}

func newPen(tool rmscene.Pen, color rmscene.PenColor, override *rmscene.RGBA, thickness float64) *pen {
	c, ok := v6Palette[color]
	if override != nil {
		c = rgb{float64(override.R), float64(override.G), float64(override.B)}
	} else if !ok {
		c = rgb{}
	}
	p := &pen{color: c, segmentLength: 1000, baseOpacity: 1, cap: 1, baseWidth: thickness}

	switch tool {
	case rmscene.PenBallpoint1, rmscene.PenBallpoint2:
		p.name = "Ballpoint"
		p.segmentLength = 5
	case rmscene.PenFineliner1, rmscene.PenFineliner2:
		p.name = "Fineliner"
		p.baseWidth = thickness * 1.8
	case rmscene.PenMarker1, rmscene.PenMarker2:
		p.name = "Marker"
		p.segmentLength = 3
	case rmscene.PenPencil1, rmscene.PenPencil2:
		p.name = "Pencil"
		p.segmentLength = 2
	case rmscene.PenMechanicalPencil1, rmscene.PenMechanicalPencil2:
		p.name = "MechanicalPencil"
		p.baseWidth = thickness * thickness
		p.baseOpacity = 0.7
	case rmscene.PenPaintbrush1, rmscene.PenPaintbrush2:
		p.name = "Brush"
		p.segmentLength = 2
	case rmscene.PenHighlighter1, rmscene.PenHighlighter2:
		p.name = "Highlighter"
		p.baseWidth = 15
		p.cap = 2
		p.baseOpacity = 0.3
	case rmscene.PenCalligraphy:
		p.name = "Calligraphy"
		p.segmentLength = 2
	case rmscene.PenShader:
		p.name = "Shader"
		p.baseWidth = 12
		p.baseOpacity = 0.1
	case rmscene.PenEraser, rmscene.PenEraserArea:
		p.skip = true
	default:
		p.name = "Unknown"
	}
	return p
}

func tilt(direction uint8) float64 {
	return float64(direction) * (math.Pi * 2) / 255.0
}

func (p *pen) segmentWidth(pt rmscene.Point, last float64) float64 {
	speed := float64(pt.Speed) / 4.0
	pressure := float64(pt.Pressure) / 255.0
	width := float64(pt.Width) / 4.0
	t := tilt(pt.Direction)

	switch p.name {
	case "Ballpoint":
		return (0.5 + pressure) + width - 0.5*(speed/50.0)
	case "Marker":
		return 0.9*(width-0.4*t) + 0.1*last
	case "Pencil":
		w := 0.7 * ((((0.8 * p.baseWidth) + (0.5 * pressure)) * width) - (0.25 * math.Pow(t, 1.8)) - (0.6 * (speed / 50.0)))
		return math.Min(w, p.baseWidth*10)
	case "Brush":
		return 0.7 * (((1 + (1.4 * pressure)) * width) - (0.5 * t) - (speed / 50.0))
	case "Calligraphy":
		return 0.9*(((1+pressure)*width)-(0.3*t)) + 0.1*last
	default:
		return p.baseWidth
	}
}

func (p *pen) segmentColor(pt rmscene.Point) rgb {
	speed := float64(pt.Speed) / 4.0
	pressure := float64(pt.Pressure) / 255.0
	switch p.name {
	case "Ballpoint":
		intensity := clamp01((0.1 * -(speed / 35.0)) + (1.2 * pressure) + 0.5)
		f := math.Min(math.Abs(intensity-1), 0.235)
		return rgb{p.color.r * (1 - f), p.color.g * (1 - f), p.color.b * (1 - f)}
	case "Brush":
		intensity := clamp01(math.Pow(pressure, 1.5) - 0.2*(speed/50.0))
		return rgb{p.color.r * intensity, p.color.g * intensity, p.color.b * intensity}
	default:
		return p.color
	}
}

func (p *pen) segmentOpacity(pt rmscene.Point) float64 {
	if p.name == "Pencil" {
		speed := float64(pt.Speed) / 4.0
		pressure := float64(pt.Pressure) / 255.0
		return clamp01((0.1*-(speed/35.0))+pressure) - 0.1
	}
	return p.baseOpacity
}
