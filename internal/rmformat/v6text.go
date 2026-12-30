package rmformat

// Layout of typed text (version 6). Port of the layout in Scrybbling-together's
// rmc (https://github.com/scrybbling-together/rmc, src/rmc/exporters/svg/layout.py
// and paragraph_styles.py, MIT), with character widths taken from the fonts.
// All values are in screen units unless the name says pt.

import (
	"fmt"
	"math"
	"strconv"

	"github.com/ddvk/rmfakecloud/internal/rmscene"
)

const (
	maxTextChars      = 1 << 20
	textTopY          = -88.0
	baseLineHeight    = 69.5
	softLineBase      = 60.0
	softLineSmall     = 40.0
	textWrapMargin    = 236.0
	bulletSectionGap  = 30.0
	listItemSpacing   = 30.0
	textTopAnchorID   = 0xfffffffffffe
	textBottomAnchor  = 0xffffffffffff
	defaultAnchorY    = 100.0
	textCharAnchor    = 1 // group anchor type: anchored to a character
	firstSoftLineSkip = 60.0

	checkboxSizePt = 12.0
	checkboxGapPt  = 4.0
	checkbox2Pt    = 12.0
	bulletSizePt   = 4.0
	bulletGapPt    = 6.0
	bulletIndentPt = 12.0
	bullet2Pt      = 24.0
	numberedPt     = 12.0
	numbered2Pt    = 24.0
	numbered2OffPt = 12.0
)

type markerKind int

const (
	markerNone markerKind = iota
	markerBullet
	markerBullet2
	markerCheckbox
	markerCheckbox2
	markerNumbered
	markerNumbered2
)

type styleConfig struct {
	lineHeight  float64
	softLine    float64
	spaceAfter  float64
	itemSpacing float64
	list        bool
	indentPt    float64 // text indent and width reduction, in pt
	marker      markerKind
	checked     bool
	counterKey  string
	face        Face
	sizePt      float64
}

func styleFor(s rmscene.ParagraphStyle) styleConfig {
	plain := styleConfig{lineHeight: baseLineHeight, softLine: softLineBase, face: FaceRegular, sizePt: 7.7}
	list := func(indent float64, m markerKind) styleConfig {
		c := plain
		c.lineHeight = baseLineHeight / 2
		c.softLine = softLineSmall
		c.itemSpacing = listItemSpacing
		c.list = true
		c.indentPt = indent
		c.marker = m
		return c
	}
	switch s {
	case rmscene.StyleHeading:
		return styleConfig{lineHeight: baseLineHeight * 2, softLine: softLineBase, spaceAfter: baseLineHeight * 0.3, face: FaceHeading, sizePt: 15}
	case rmscene.StyleBold:
		return styleConfig{lineHeight: baseLineHeight, softLine: softLineSmall, face: FaceBold, sizePt: 8.3}
	case rmscene.StyleBullet:
		return list(bulletIndentPt, markerBullet)
	case rmscene.StyleBullet2:
		return list(bullet2Pt, markerBullet2)
	case rmscene.StyleCheckbox, rmscene.StyleCheckboxChecked:
		c := list(checkboxSizePt+checkboxGapPt, markerCheckbox)
		c.checked = s == rmscene.StyleCheckboxChecked
		return c
	case rmscene.StyleCheckbox2, rmscene.StyleCheckbox2Checked:
		c := list(checkbox2Pt+checkboxSizePt+checkboxGapPt, markerCheckbox2)
		c.checked = s == rmscene.StyleCheckbox2Checked
		return c
	case rmscene.StyleNumbered:
		c := list(numberedPt, markerNumbered)
		c.counterKey = "numbered"
		return c
	case rmscene.StyleNumbered2:
		c := list(numbered2Pt, markerNumbered2)
		c.counterKey = "numbered2"
		return c
	default:
		return plain
	}
}

type textChar struct {
	id      rmscene.CrdtID
	r       rune
	bold    bool
	italic  bool
	deleted bool
}

type textParagraph struct {
	startID rmscene.CrdtID
	style   rmscene.ParagraphStyle
	chars   []textChar
}

// textParagraphs rebuilds the paragraphs of a text block: items are expanded
// to single characters, ordered by their CRDT links, then split on newlines
func textParagraphs(t *rmscene.Text) []textParagraph {
	if t == nil || t.Items == nil {
		return nil
	}
	var chars []rmscene.CrdtSequenceItem
	total := 0
	for _, it := range t.Items.Items {
		if total += max(int(it.DeletedLength), len(fmt.Sprint(it.Value))); total > maxTextChars {
			return nil // a forged deleted length would expand to billions of items
		}
		switch v := it.Value.(type) {
		case rmscene.FormatCode:
			chars = append(chars, it)
		case string:
			var values []interface{}
			deleted := uint32(0)
			if it.DeletedLength > 0 {
				for i := uint32(0); i < it.DeletedLength; i++ {
					values = append(values, "")
				}
				deleted = 1
			} else {
				for _, r := range v {
					values = append(values, string(r))
				}
			}
			if len(values) == 0 {
				continue
			}
			id, left := it.ItemID, it.LeftID
			for i, val := range values {
				right := it.RightID
				if i < len(values)-1 {
					right = rmscene.CrdtID{Part1: id.Part1, Part2: id.Part2 + 1}
				}
				chars = append(chars, rmscene.CrdtSequenceItem{ItemID: id, LeftID: left, RightID: right, DeletedLength: deleted, Value: val})
				left, id = id, right
			}
		}
	}
	ordered := (&rmscene.CrdtSequence{Items: chars}).Ordered()

	var paras []textParagraph
	bold, italic := false, false
	i := 0
	for i < len(ordered) {
		p := textParagraph{startID: rmscene.EndMarker}
		if s, ok := ordered[i].Value.(string); ok && s == "\n" && ordered[i].DeletedLength == 0 {
			p.startID = ordered[i].ItemID
			i++
		}
		for ; i < len(ordered); i++ {
			it := ordered[i]
			if code, ok := it.Value.(rmscene.FormatCode); ok {
				switch code {
				case 1:
					bold = true
				case 2:
					bold = false
				case 3:
					italic = true
				case 4:
					italic = false
				}
				continue
			}
			s, _ := it.Value.(string)
			if s == "\n" && it.DeletedLength == 0 {
				break
			}
			c := textChar{id: it.ItemID, bold: bold, italic: italic, deleted: it.DeletedLength > 0 || s == ""}
			if !c.deleted {
				c.r = []rune(s)[0]
			}
			p.chars = append(p.chars, c)
		}
		p.style = rmscene.StylePlain
		if st, ok := t.Styles[p.startID]; ok {
			p.style = st.Value
		}
		paras = append(paras, p)
	}
	return paras
}

type placedChar struct {
	textChar
	x float64 // from the start of the line, screen units
}

type textLine struct {
	chars []placedChar
	y     float64 // baseline, screen units
}

type paragraphLayout struct {
	style   styleConfig
	counter int
	x       float64 // text block x
	y       float64 // first baseline
	lines   []textLine
}

// textLayout is the laid out root text and the anchors groups can attach to
type textLayout struct {
	paragraphs     []paragraphLayout
	anchorY        map[rmscene.CrdtID]float64
	anchorX        map[rmscene.CrdtID]float64
	softOffset     map[rmscene.CrdtID]float64
	newlineOffsets map[rmscene.CrdtID]float64
	breakX         map[rmscene.CrdtID]float64 // line breaks: the end of the line before; the bottom of the text: its last character
	textX          float64
	hasText        bool
	maxY           float64
}

func (tl *textLayout) face(style styleConfig, c textChar) Face {
	switch {
	case style.face == FaceHeading:
		return FaceHeading
	case (c.bold || style.face == FaceBold) && c.italic:
		return FaceBoldItalic
	case c.bold || style.face == FaceBold:
		return FaceBold
	case c.italic:
		return FaceItalic
	}
	return FaceRegular
}

func layoutText(t *rmscene.Text, dpi float64) *textLayout {
	tl := &textLayout{
		anchorY: map[rmscene.CrdtID]float64{
			{Part1: 0, Part2: textTopAnchorID}:  defaultAnchorY,
			{Part1: 0, Part2: textBottomAnchor}: defaultAnchorY,
		},
		anchorX:        map[rmscene.CrdtID]float64{},
		softOffset:     map[rmscene.CrdtID]float64{},
		newlineOffsets: map[rmscene.CrdtID]float64{},
		breakX:         map[rmscene.CrdtID]float64{},
	}
	if t == nil {
		return tl
	}
	tl.textX = t.PosX
	paras := textParagraphs(t)
	if len(paras) == 0 {
		return tl
	}
	tl.hasText = true
	scale := 72 / dpi // pt per screen unit

	yOffset := textTopY
	firstLineHeight := -1.0
	end, last := t.PosX, t.PosX // of the text so far: where it ends, where its last character stands
	var prev *styleConfig
	counters := map[string]int{}

	for i, p := range paras {
		style := styleFor(p.style)
		prevList := prev != nil && prev.list
		if style.list && !prevList && prev != nil {
			yOffset += bulletSectionGap
		}
		counter := 0
		if style.counterKey != "" {
			if prev == nil || prev.counterKey != style.counterKey {
				counters[style.counterKey] = 0
			}
			counters[style.counterKey]++
			counter = counters[style.counterKey]
		}
		if firstLineHeight < 0 {
			firstLineHeight = style.lineHeight
		}
		yOffset += style.lineHeight
		ypos := t.PosY + yOffset
		tl.anchorY[p.startID] = ypos
		if i > 0 && prev != nil {
			off := style.lineHeight + prev.spaceAfter
			if style.list && !prevList {
				off += bulletSectionGap
			}
			tl.newlineOffsets[p.startID] = off
			tl.breakX[p.startID] = end
			last = end
		}
		end = t.PosX

		available := float64(t.Width) - textWrapMargin - style.indentPt/scale
		sizeScreen := style.sizePt * dpi / 72

		lines := []textLine{{y: ypos}}
		soft := 0.0
		x := 0.0
		wordStart := 0.0 // x where the current word starts
		wordFrom := 0    // index in the current line where the current word starts
		for _, c := range p.chars {
			cur := &lines[len(lines)-1]
			if !c.deleted && c.r == ' ' { // soft line break
				tl.setAnchor(c.id, t.PosX+x, ypos+soft, soft)
				for _, pc := range cur.chars[wordFrom:] {
					tl.anchorY[pc.id] = ypos + soft
				}
				soft += style.softLine
				lines = append(lines, textLine{y: ypos + soft})
				x, wordStart, wordFrom = 0, 0, 0
				continue
			}
			w := 0.0
			if !c.deleted {
				w = advance(tl.face(style, c), c.r) * sizeScreen
			}
			if !c.deleted && c.r == ' ' {
				tl.setAnchor(c.id, t.PosX+x, ypos+soft, soft)
				last, end = t.PosX+x, t.PosX+x+w
				cur.chars = append(cur.chars, placedChar{c, x})
				x += w
				wordStart = x
				wordFrom = len(cur.chars)
				continue
			}
			if x+w > available && wordStart > 0 {
				// wrap: move the current word to a new line
				soft += style.softLine
				word := append([]placedChar(nil), cur.chars[wordFrom:]...)
				cur.chars = cur.chars[:wordFrom]
				nl := textLine{y: ypos + soft}
				nx := 0.0
				for _, pc := range word {
					pc.x = nx
					tl.setAnchor(pc.id, t.PosX+nx, ypos+soft, soft)
					if !pc.deleted {
						nx += advance(tl.face(style, pc.textChar), pc.r) * sizeScreen
					}
					nl.chars = append(nl.chars, pc)
				}
				lines = append(lines, nl)
				cur = &lines[len(lines)-1]
				x, wordStart, wordFrom = nx, 0, 0
			}
			tl.setAnchor(c.id, t.PosX+x, ypos+soft, soft)
			cur.chars = append(cur.chars, placedChar{c, x})
			if !c.deleted {
				last, end = t.PosX+x, t.PosX+x+w
			}
			x += w
		}

		yOffset += float64(len(lines)-1) * style.softLine
		yOffset += style.spaceAfter
		yOffset += style.itemSpacing

		tl.paragraphs = append(tl.paragraphs, paragraphLayout{style: style, counter: counter, x: t.PosX, y: ypos, lines: lines})
		if last := lines[len(lines)-1].y + 20; last > tl.maxY {
			tl.maxY = last
		}
		s := style
		prev = &s
	}

	tl.anchorY[rmscene.CrdtID{Part1: 0, Part2: textTopAnchorID}] = t.PosY + textTopY + firstLineHeight
	tl.anchorY[rmscene.CrdtID{Part1: 0, Part2: textBottomAnchor}] = t.PosY + yOffset
	tl.breakX[rmscene.CrdtID{Part1: 0, Part2: textBottomAnchor}] = last
	return tl
}

func (tl *textLayout) setAnchor(id rmscene.CrdtID, x, y, soft float64) {
	tl.anchorX[id] = x
	tl.anchorY[id] = y
	tl.softOffset[id] = soft
}

// groupAnchor returns the offset of a group anchored to the text
func (tl *textLayout) groupAnchor(g *rmscene.Group) (float64, float64) {
	if g.AnchorID == nil || g.AnchorOriginX == nil {
		return 0, 0
	}
	id := g.AnchorID.Value
	charAnchor := g.AnchorType != nil && g.AnchorType.Value == textCharAnchor

	// Tied to a character: its place gives x, not the origin x in the file. Seen on the
	// tablet (docs/protocol.md, 7.3.6).
	x := float64(g.AnchorOriginX.Value)
	if charAnchor {
		if ax, ok := tl.anchorX[id]; ok {
			x = ax
		} else if ax, ok := tl.breakX[id]; ok {
			x = ax
		} else if x == 0 {
			x = tl.textX
		}
	}

	y, ok := tl.anchorY[id]
	if !ok {
		return x, 0
	}
	if charAnchor {
		if soft := tl.softOffset[id]; soft > firstSoftLineSkip {
			y -= soft - firstSoftLineSkip
		}
	}
	if off, ok := tl.newlineOffsets[id]; ok {
		apply := true
		if charAnchor {
			apply = false
			for i := uint64(1); i < 15; i++ {
				if _, ok := tl.anchorX[rmscene.CrdtID{Part1: id.Part1, Part2: id.Part2 + i}]; ok {
					apply = true
					break
				}
			}
		}
		if apply {
			y -= off
		}
	}
	return x, y
}

// drawText adds the laid out text: markers, runs of one face, strike-through
func (b *v6Builder) drawText() {
	for _, p := range b.text.paragraphs {
		b.marker(p)
		indent := b.pt(p.style.indentPt)
		size := b.pt(p.style.sizePt)
		for _, ln := range p.lines {
			var run []rune
			runFace, runX, lineEnd := Face(-1), 0.0, 0.0
			flush := func() {
				if len(run) > 0 {
					b.page.Text = append(b.page.Text, TextRun{X: p.x + indent + runX, Y: ln.y, Size: size, Face: runFace, Text: string(run)})
					run = run[:0]
				}
			}
			for _, pc := range ln.chars {
				if pc.deleted {
					continue
				}
				face := b.text.face(p.style, pc.textChar)
				if face != runFace || len(run) == 0 {
					flush()
					runFace, runX = face, pc.x
				}
				run = append(run, pc.r)
				lineEnd = pc.x + advance(face, pc.r)*size
			}
			flush()
			if p.style.checked && lineEnd > 0 { // done checklist items are struck through
				y := ln.y - size*0.3
				b.add(Path{Points: []Point{{p.x + indent, y}, {p.x + indent + lineEnd, y}}, Width: b.pt(0.5), Opacity: 1})
			}
		}
	}
}

// marker adds the bullet, checkbox or number of a list paragraph
func (b *v6Builder) marker(p paragraphLayout) {
	x, y := p.x, p.y // baseline of the first line
	black := func(pts []Point, width float64, fill bool) {
		b.add(Path{Points: pts, Width: width, Opacity: 1, Fill: fill})
	}
	switch p.style.marker {
	case markerBullet, markerBullet2:
		indent := bulletIndentPt
		if p.style.marker == markerBullet2 {
			indent = bullet2Pt
		}
		cx, cy, r := x+b.pt(indent-bulletSizePt/2-bulletGapPt), y-b.pt(1), b.pt(bulletSizePt*0.4)
		if p.style.marker == markerBullet {
			var pts []Point
			for i := 0; i < 16; i++ {
				a := float64(i) * math.Pi / 8
				pts = append(pts, Point{cx + r*math.Cos(a), cy + r*math.Sin(a)})
			}
			black(pts, 0, true)
		} else {
			black([]Point{{cx - r, cy}, {cx + r, cy}}, b.pt(bulletSizePt*0.2), false)
		}
	case markerCheckbox, markerCheckbox2:
		bx := x
		if p.style.marker == markerCheckbox2 {
			bx += b.pt(checkbox2Pt)
		}
		s := b.pt(checkboxSizePt * 0.8)
		left, bottom := bx+b.pt(checkboxSizePt*0.1), y+b.pt(2)
		black([]Point{{left, bottom}, {left + s, bottom}, {left + s, bottom - s}, {left, bottom - s}, {left, bottom}}, b.pt(checkboxSizePt*0.08), false)
		if p.style.checked {
			black([]Point{{bx + s*0.35, bottom - s*0.5}, {bx + s*0.6, bottom - s*0.25}, {bx + s*1.05, bottom - s*0.85}}, b.pt(checkboxSizePt*0.1), false)
		}
	case markerNumbered, markerNumbered2:
		if p.style.marker == markerNumbered2 {
			x += b.pt(numbered2OffPt)
		}
		b.page.Text = append(b.page.Text, TextRun{X: x, Y: y, Size: b.pt(p.style.sizePt), Face: FaceRegular, Text: strconv.Itoa(p.counter) + "."})
	}
}
