package rmformat

import (
	"bytes"
	"errors"
	"math"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/ddvk/rmfakecloud/internal/rmscene"
)

func read(t testing.TB, name string) []byte {
	t.Helper()
	b, err := os.ReadFile(filepath.Join("testdata", name))
	if err != nil {
		t.Fatal(err)
	}
	return b
}

func TestDetect(t *testing.T) {
	for name, want := range map[string]int{"test_v3.rm": 3, "test_v5.rm": 5, "Normal_AB.rm": 6} {
		if v, err := Detect(read(t, name)); err != nil || v != want {
			t.Errorf("%s: %d, %v; want %d", name, v, err, want)
		}
	}
	for _, bad := range []string{"", "hello", strings.Repeat("x", 60), headerPrefix + "x"} {
		if _, err := Detect([]byte(bad)); err == nil {
			t.Errorf("%q: no error", bad)
		}
	}
}

func TestDecodeEachVersion(t *testing.T) {
	for _, name := range []string{
		"test_v3.rm", "test_v5.rm",
		"Normal_AB.rm", "Bold_Heading_Bullet_Normal.rm", "Color_and_tool_v3.14.4.rm",
		"Wikipedia_highlighted_p1.rm", "pen_with_shapes_and_text_boxes_bullets.rm",
		"highlighter_all_colours.rm", "marker_and_brush.rm", "ballpoint_all_colours.rm",
	} {
		p, err := Decode(read(t, name), Options{})
		if err != nil {
			t.Errorf("%s: %v", name, err)
			continue
		}
		if p.Empty() || !p.Valid() {
			t.Errorf("%s: empty %v, valid %v", name, p.Empty(), p.Valid())
		}
	}
}

func TestTypedText(t *testing.T) {
	p, err := Decode(read(t, "Bold_Heading_Bullet_Normal.rm"), Options{})
	if err != nil {
		t.Fatal(err)
	}
	got := map[string]Face{}
	for _, r := range p.Text {
		got[r.Text] = r.Face
	}
	want := map[string]Face{"A": FaceBold, "new line": FaceHeading, "B is a letter of the alphabet": FaceRegular, "C": FaceRegular}
	for text, face := range want {
		if f, ok := got[text]; !ok || f != face {
			t.Errorf("%q: face %d, found %v; want face %d", text, f, ok, face)
		}
	}
	if len(p.Paths) != 1 { // the bullet before "B"
		t.Errorf("%d paths, want 1 bullet", len(p.Paths))
	}
}

// The tablet can write more than the style into a paragraph's format (#286): seen for a
// second-level bullet, after which every later entry was read from the wrong place and
// the page came out with no text and no error. So this test looks at the text.
func TestTypedTextWithALongParagraphFormat(t *testing.T) {
	p, err := Decode(read(t, "bullet2_tablet_edit.rm"), Options{})
	if err != nil {
		t.Fatal(err)
	}
	var got []string
	for _, r := range p.Text {
		got = append(got, r.Text)
	}
	want := []string{
		"Lines typed on the PC", "A bold line", "A plain line with bold and italic words",
		"First bullet", "Bullet one level down", "Open task", "Finished task",
		"1.", "Numbered line", "2.", "Numbered line", "Accents: é à ç ü ñ",
		"EDIT ME: change this line on the tablet", "Added new line",
	}
	if strings.Join(got, "\n") != strings.Join(want, "\n") {
		t.Errorf("text %q, want %q", got, want)
	}
	// every entry keeps its style: the long one, and those after it in the file
	scene, err := rmscene.ReadSceneTree(bytes.NewReader(read(t, "bullet2_tablet_edit.rm")))
	if err != nil || scene.RootText == nil {
		t.Fatalf("scene: %v, or no text block", err)
	}
	styles := map[uint64]rmscene.ParagraphStyle{}
	for id, s := range scene.RootText.Styles {
		if id.Part1 == 1 { // the author; the first paragraph is (0, 0)
			styles[id.Part2] = s.Value
		} else if s.Value != rmscene.StyleHeading {
			t.Errorf("first paragraph: style %d", s.Value)
		}
	}
	wantStyles := map[uint64]rmscene.ParagraphStyle{
		37: rmscene.StyleBold, 49: rmscene.StylePlain, 93: rmscene.StyleBullet, 106: rmscene.StyleBullet2,
		128: rmscene.StyleCheckbox, 138: rmscene.StyleCheckboxChecked, 152: rmscene.StyleNumbered,
		166: rmscene.StyleNumbered, 180: rmscene.StylePlain, 199: rmscene.StylePlain,
	}
	if len(scene.RootText.Styles) != 11 || !reflect.DeepEqual(styles, wantStyles) {
		t.Errorf("%d styles %v, want 11: %v and the heading", len(scene.RootText.Styles), styles, wantStyles)
	}
}

func TestUnknownVersionFallsBack(t *testing.T) {
	v7 := withVersion(read(t, "Normal_AB.rm"), 7)
	p, err := Decode(v7, Options{})
	if err != nil {
		t.Fatal(err)
	}
	if p.Version != 7 || p.Empty() {
		t.Errorf("version %d, empty %v", p.Version, p.Empty())
	}
}

func TestUnsupported(t *testing.T) {
	data := withVersion(bytes.Repeat([]byte{0xff}, 200), 9)
	_, err := Decode(data, Options{})
	var u ErrUnsupported
	if !errors.As(err, &u) || u.Version != 9 {
		t.Errorf("err %v, want ErrUnsupported{9}", err)
	}
}

func TestNearest(t *testing.T) {
	got := nearest(7)
	if len(got) != 2 || got[0] != 6 || got[1] != 5 {
		t.Errorf("nearest(7) = %v, want [6 5]", got)
	}
	if got := nearest(4); got[0] != 5 { // tie between 3 and 5: newer first
		t.Errorf("nearest(4) = %v, want 5 first", got)
	}
}

type panicky struct{}

func (panicky) Versions() []int                       { return nil }
func (panicky) Decode([]byte, Options) (*Page, error) { panic("boom") }

type slow struct{}

func (slow) Versions() []int { return nil }
func (slow) Decode([]byte, Options) (*Page, error) {
	time.Sleep(time.Hour)
	return nil, nil
}

func TestAttemptProtections(t *testing.T) {
	if _, err := attempt(panicky{}, nil, Options{}); err == nil {
		t.Error("panic not reported")
	}
	shortTimeout(t)
	start := time.Now()
	if _, err := attempt(slow{}, nil, Options{}); !errors.Is(err, ErrTimeout) || time.Since(start) > decodeTimeout+time.Second {
		t.Errorf("timeout not applied: %v", err)
	}
}

// shortTimeout makes a reader run out of time after 50 ms for the length of one test
func shortTimeout(t *testing.T) {
	t.Helper()
	was := decodeTimeout
	decodeTimeout = 50 * time.Millisecond
	t.Cleanup(func() { decodeTimeout = was })
}

// slow77 is a reader for version 77 that never finishes
type slow77 struct{ slow }

func (slow77) Versions() []int { return []int{77} }

// A page whose reading ran out of time is reported as ErrTimeout by Decode, so that the
// caller can tell "try again later" from "this file will never be read": for a format
// with its own reader, and for a format without one, where the nearest readers are tried.
func TestDecodeReportsATimeout(t *testing.T) {
	shortTimeout(t)
	Register(slow77{})
	t.Cleanup(func() { delete(registry, 77) })
	if _, err := Decode(withVersion(make([]byte, 64), 77), Options{}); !errors.Is(err, ErrTimeout) {
		t.Errorf("a format with its own reader: %v, want ErrTimeout", err)
	}
	// version 78 has no reader; among the nearest readers tried, the one for 77 runs out
	// of time
	_, err := Decode(withVersion(make([]byte, 64), 78), Options{})
	if !errors.Is(err, ErrTimeout) {
		t.Errorf("a format without a reader, one nearest reader out of time: %v, want ErrTimeout", err)
	}
	var unsupported ErrUnsupported
	if errors.As(err, &unsupported) {
		t.Errorf("a timeout reported as an unsupported format: %v", err)
	}
}

// without a timeout, an unknown format stays "unsupported"
func TestDecodeUnknownFormatIsUnsupported(t *testing.T) {
	_, err := Decode(withVersion(make([]byte, 64), 78), Options{})
	var unsupported ErrUnsupported
	if !errors.As(err, &unsupported) || errors.Is(err, ErrTimeout) {
		t.Errorf("got %v, want ErrUnsupported", err)
	}
}

func TestSizeLimit(t *testing.T) {
	data := make([]byte, MaxPageSize+1)
	copy(data, withVersion(nil, 6))
	if _, err := Decode(data, Options{}); err == nil {
		t.Error("oversized page accepted")
	}
}

func TestParseContent(t *testing.T) {
	refs, dev, err := ParseContent(read(t, "multi2.content"))
	if err != nil {
		t.Fatal(err)
	}
	if len(refs) != 2 || refs[0].ID != "611007e8-5642-4a16-abbc-899d40e8045b" {
		t.Errorf("refs %+v", refs)
	}
	if dev.DPI == 0 {
		t.Error("no device")
	}
	legacy := `{"pages":["a","b","c"],"redirectionPageMap":[0,-1,1],"customZoomPageWidth":1620}`
	refs, dev, _ = ParseContent([]byte(legacy))
	if len(refs) != 3 || refs[1].DocPage != 0 || refs[2].DocPage != 2 || dev != DeviceRMPP {
		t.Errorf("legacy refs %+v dev %+v", refs, dev)
	}
}

func FuzzDecode(f *testing.F) {
	for _, name := range []string{"test_v5.rm", "Normal_AB.rm", "Bold_Heading_Bullet_Normal.rm"} {
		f.Add(read(f, name))
	}
	f.Fuzz(func(t *testing.T, data []byte) {
		p, err := Decode(data, Options{})
		if err == nil && p == nil {
			t.Fatal("nil page without error")
		}
	})
}

// crafted files from the review of #95: each must return quickly
func TestCraftedFiles(t *testing.T) {
	for name, wantPaths := range map[string]int{"selfparent.rm": 0, "fanout.rm": 1, "alloc.rm": 0, "nan.rm": 0} {
		start := time.Now()
		p, err := Decode(read(t, name), Options{})
		if err != nil {
			t.Errorf("%s: %v", name, err)
			continue
		}
		if len(p.Paths) != wantPaths || !p.Valid() {
			t.Errorf("%s: %d paths, valid %v; want %d", name, len(p.Paths), p.Valid(), wantPaths)
		}
		if d := time.Since(start); d > 2*time.Second {
			t.Errorf("%s: took %v", name, d)
		}
	}
}

// A page as the tablet writes it: the blue stroke is on layer 2 and crosses the black one
// of layer 1; one group is anchored to the letter F, one to the bottom of the text, both
// with an origin x that is somewhere else; a stroke with a move id has a colour of its own.
func TestLayersAndHandwritingOnLetters(t *testing.T) {
	p, err := Decode(read(t, "layers_and_letters.rm"), Options{})
	if err != nil {
		t.Fatal(err)
	}
	// the order of drawing: what comes later lies on top
	at := map[string]int{}
	var brush []Path
	var letter, bottom Point
	for i, path := range p.Paths {
		first := path.Points[0]
		switch {
		case first.X == -200 && first.Y == 900:
			at["layer 1"] = i
		case first.X == 0 && first.Y == 700:
			at["layer 2"] = i
		case first.X == 100:
			brush = append(brush, path)
		case first.X == 300:
			if want := (Color{10. / 255, 200. / 255, 30. / 255}); !near(path.Color.R, want.R) || !near(path.Color.G, want.G) || !near(path.Color.B, want.B) {
				t.Errorf("the moved stroke is drawn in %v, want its own colour %v", path.Color, want)
			}
		case letter == (Point{}):
			letter = first
		default:
			bottom = first
		}
	}
	if len(at) != 2 || at["layer 2"] < at["layer 1"] {
		t.Errorf("layer 2 must lie on top of layer 1: drawn at %v", at)
	}

	// "mmmmFm": the F stands behind four m, the last m behind the F
	var m, f float64
	for _, run := range p.Text {
		if strings.Contains(run.Text, "mmmmFm") {
			m = advance(run.Face, 'm') * run.Size
			f = advance(run.Face, 'F') * run.Size
		}
	}
	if m == 0 {
		t.Fatal("the typed line was not found")
	}
	if want := -468 + 4*m; math.Abs(letter.X-want) > 0.5 {
		t.Errorf("handwriting on the F starts at %.1f, the F at %.1f", letter.X, want)
	}
	if want := -468 + 4*m + f; math.Abs(bottom.X-want) > 0.5 {
		t.Errorf("handwriting at the end of the text starts at %.1f, the last letter at %.1f", bottom.X, want)
	}

	// pressed lightly, then hard: one colour, as wide as the file says
	if len(brush) < 2 {
		t.Fatalf("%d brush segments", len(brush))
	}
	for _, s := range brush {
		if s.Color != v6Palette[rmscene.ColorRed] || !near(s.Width, 8) {
			t.Errorf("brush segment %v, width %.1f; want %v, 8", s.Color, s.Width, v6Palette[rmscene.ColorRed])
		}
	}
}

func near(a, b float64) bool { return math.Abs(a-b) < 0.003 }
