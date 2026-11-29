package exporter

// Drawing of a decoded page (rmformat.Page) on a pdf page.

import (
	"fmt"
	"math"

	"github.com/ddvk/rmfakecloud/internal/rmformat"
	"github.com/unidoc/unipdf/v3/contentstream"
	"github.com/unidoc/unipdf/v3/core"
	pdf "github.com/unidoc/unipdf/v3/model"
)

type pageDrawer struct {
	cc            *contentstream.ContentCreator
	page          *pdf.PdfPage
	width, height float64 // page size, pt
	scale         float64 // pt per screen unit
	originX       float64 // pt where x = 0
	fonts         *textFonts
}

func (d *pageDrawer) point(p rmformat.Point) (float64, float64) {
	return d.originX + p.X*d.scale, d.height - p.Y*d.scale
}

// draw draws the typed text, then the paths over it
func (d *pageDrawer) draw(rp *rmformat.Page) error {
	for _, t := range rp.Text {
		if err := d.text(t); err != nil {
			return err
		}
	}
	for _, p := range rp.Paths {
		if err := d.path(p); err != nil {
			return err
		}
	}
	return nil
}

func (d *pageDrawer) path(p rmformat.Path) error {
	if len(p.Points) == 0 {
		return nil
	}
	d.cc.Add_q()
	if err := d.alpha(p.Opacity); err != nil {
		return err
	}
	if p.Fill {
		d.cc.Add_rg(p.Color.R, p.Color.G, p.Color.B)
	} else {
		capStyle := int64(1) // round
		if p.SquareCap {
			capStyle = 2
		}
		lineStyle(d.cc, "J", capStyle)
		lineStyle(d.cc, "j", 1)
		d.cc.Add_RG(p.Color.R, p.Color.G, p.Color.B)
		d.cc.Add_w(p.Width * d.scale)
	}
	x, y := d.point(p.Points[0])
	d.cc.Add_m(x, y)
	for _, pt := range p.Points[1:] {
		x, y = d.point(pt)
		d.cc.Add_l(x, y)
	}
	if p.Fill {
		d.cc.Add_h()
		d.cc.Add_f()
	} else {
		d.cc.Add_S()
	}
	d.cc.Add_Q()
	return nil
}

func (d *pageDrawer) text(t rmformat.TextRun) error {
	name, font, err := d.fonts.register(d.page, t.Face)
	if err != nil {
		return err
	}
	x, y := d.point(rmformat.Point{X: t.X, Y: t.Y})
	d.cc.Add_BT()
	d.cc.Add_rg(0, 0, 0)
	d.cc.Add_Tf(name, t.Size*d.scale)
	d.cc.Add_Td(x, y)
	d.cc.Add_Tj(*core.MakeStringFromBytes(font.Encoder().Encode(t.Text)))
	d.cc.Add_ET()
	return nil
}

// alpha selects a graphics state with the given stroke and fill opacity
func (d *pageDrawer) alpha(a float64) error {
	a = math.Round(math.Max(0, math.Min(1, a))*20) / 20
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
