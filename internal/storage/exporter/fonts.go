package exporter

import (
	"bytes"
	"fmt"

	"github.com/ddvk/rmfakecloud/internal/rmformat"
	"github.com/sirupsen/logrus"
	"github.com/unidoc/unipdf/v3/core"
	pdf "github.com/unidoc/unipdf/v3/model"
)

// textFonts holds the embedded fonts of one export; pages share the font objects
type textFonts struct {
	fonts map[rmformat.Face]*pdf.PdfFont
}

// register adds the font of a face to the page resources and returns its name
func (tf *textFonts) register(page *pdf.PdfPage, f rmformat.Face) (core.PdfObjectName, *pdf.PdfFont, error) {
	if tf.fonts == nil {
		tf.fonts = map[rmformat.Face]*pdf.PdfFont{}
	}
	font := tf.fonts[f]
	if font == nil {
		var err error
		if font, err = pdf.NewCompositePdfFontFromTTF(bytes.NewReader(rmformat.FaceTTF(f))); err != nil {
			return "", nil, fmt.Errorf("load font: %w", err)
		}
		tf.fonts[f] = font
	}
	name := core.PdfObjectName(fmt.Sprintf("RmfcF%d", f))
	if page.Resources == nil {
		page.Resources = pdf.NewPdfPageResources()
	}
	if !page.Resources.HasFontByName(name) {
		if err := page.Resources.SetFontByName(name, font.ToPdfObject()); err != nil {
			return "", nil, err
		}
	}
	return name, font, nil
}

// subset reduces the embedded fonts to the glyphs used
func (tf *textFonts) subset() {
	for _, font := range tf.fonts {
		if err := font.SubsetRegistered(); err != nil {
			logrus.Warn("font subset: ", err)
		}
	}
}
