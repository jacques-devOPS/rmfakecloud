package exporter

import (
	"bytes"
	"fmt"

	"github.com/sirupsen/logrus"
	"github.com/unidoc/unipdf/v3/core"
	pdf "github.com/unidoc/unipdf/v3/model"
	"golang.org/x/image/font/gofont/gobold"
	"golang.org/x/image/font/gofont/gobolditalic"
	"golang.org/x/image/font/gofont/goitalic"
	"golang.org/x/image/font/gofont/gomedium"
	"golang.org/x/image/font/gofont/goregular"
)

// fontFace is one of the embedded faces used for typed text.
// The Go fonts (BSD licence, shipped with golang.org/x/image) cover Latin,
// Greek and Cyrillic.
type fontFace int

const (
	faceRegular fontFace = iota
	faceBold
	faceItalic
	faceBoldItalic
	faceHeading
	faceCount
)

var faceTTF = [faceCount][]byte{
	faceRegular:    goregular.TTF,
	faceBold:       gobold.TTF,
	faceItalic:     goitalic.TTF,
	faceBoldItalic: gobolditalic.TTF,
	faceHeading:    gomedium.TTF,
}

// textFonts holds the fonts of one export; pages share the font objects
type textFonts struct {
	fonts [faceCount]*pdf.PdfFont
	used  [faceCount]bool
}

func (tf *textFonts) get(f fontFace) (*pdf.PdfFont, error) {
	if tf.fonts[f] == nil {
		font, err := pdf.NewCompositePdfFontFromTTF(bytes.NewReader(faceTTF[f]))
		if err != nil {
			return nil, fmt.Errorf("load font: %w", err)
		}
		tf.fonts[f] = font
	}
	return tf.fonts[f], nil
}

func (tf *textFonts) resourceName(f fontFace) core.PdfObjectName {
	return core.PdfObjectName(fmt.Sprintf("RmfcF%d", f))
}

// register adds the font to the page resources and returns its name
func (tf *textFonts) register(page *pdf.PdfPage, f fontFace) (core.PdfObjectName, *pdf.PdfFont, error) {
	font, err := tf.get(f)
	if err != nil {
		return "", nil, err
	}
	tf.used[f] = true
	name := tf.resourceName(f)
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

// advance returns the width of r in em (1.0 = font size)
func (tf *textFonts) advance(f fontFace, r rune) float64 {
	font, err := tf.get(f)
	if err != nil {
		return 0.5
	}
	if m, ok := font.GetRuneMetrics(r); ok {
		return m.Wx / 1000
	}
	return 0.5
}

// subset reduces the embedded fonts to the glyphs used
func (tf *textFonts) subset() {
	for f, font := range tf.fonts {
		if font == nil || !tf.used[f] {
			continue
		}
		if err := font.SubsetRegistered(); err != nil {
			logrus.Warn("font subset: ", err)
		}
	}
}
