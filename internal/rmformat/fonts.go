package rmformat

// Typefaces of typed text: the Go fonts (BSD licence, golang.org/x/image),
// covering Latin, Greek and Cyrillic. Layout and the pdf writer use the same files.

import (
	"sync"

	"golang.org/x/image/font"
	"golang.org/x/image/font/gofont/gobold"
	"golang.org/x/image/font/gofont/gobolditalic"
	"golang.org/x/image/font/gofont/goitalic"
	"golang.org/x/image/font/gofont/gomedium"
	"golang.org/x/image/font/gofont/goregular"
	"golang.org/x/image/font/sfnt"
	"golang.org/x/image/math/fixed"
)

var faceTTF = [faceCount][]byte{
	FaceRegular:    goregular.TTF,
	FaceBold:       gobold.TTF,
	FaceItalic:     goitalic.TTF,
	FaceBoldItalic: gobolditalic.TTF,
	FaceHeading:    gomedium.TTF,
}

// FaceTTF returns the TrueType file of a face.
func FaceTTF(f Face) []byte { return faceTTF[f] }

var (
	fontsOnce sync.Once
	fonts     [faceCount]*sfnt.Font
)

const unitsPerEm = 1000

// advance returns the width of r in em (1.0 = font size).
func advance(f Face, r rune) float64 {
	fontsOnce.Do(func() {
		for i, ttf := range faceTTF {
			fonts[i], _ = sfnt.Parse(ttf)
		}
	})
	fnt := fonts[f]
	if fnt == nil {
		return 0.5
	}
	var buf sfnt.Buffer
	idx, err := fnt.GlyphIndex(&buf, r)
	if err != nil || idx == 0 {
		return 0.5
	}
	adv, err := fnt.GlyphAdvance(&buf, idx, fixed.I(unitsPerEm), font.HintingNone)
	if err != nil {
		return 0.5
	}
	return float64(adv) / 64 / unitsPerEm
}
