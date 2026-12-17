package exporter

import (
	"errors"
	"fmt"
	"io"
	"math"

	"github.com/ddvk/rmfakecloud/internal/rmformat"
	"github.com/sirupsen/logrus"
	"github.com/unidoc/unipdf/v3/contentstream"
	"github.com/unidoc/unipdf/v3/creator"
	pdf "github.com/unidoc/unipdf/v3/model"
)

const (
	DeviceWidth  = 1404
	DeviceHeight = 1872
)

var rmPageSize = creator.PageSize{445, 594}

type PdfGenerator struct {
	options   PdfGeneratorOptions
	pdfReader *pdf.PdfReader
	template  bool
	fonts     textFonts
	workers   *pageWorkers
}

type PdfGeneratorOptions struct {
	AddPageNumbers  bool
	AllPages        bool
	AnnotationsOnly bool //export the annotations without the background/pdf
}

func (p *PdfGenerator) Generate(zip *MyArchive, output io.Writer, options PdfGeneratorOptions) (err error) {

	p.options = options

	if len(zip.Pages) == 0 || zip.PayloadReader != nil && !zip.drawn() {
		// nothing drawn: hand back the original file untouched
		if zip.PayloadReader != nil {
			_, err := io.Copy(output, zip.PayloadReader)
			return err
		}

		return errors.New("the document has no pages")
	}

	if err = p.initBackgroundPages(zip.PayloadReader); err != nil {
		return err
	}

	c := creator.New()
	if p.template {
		// use the standard page size
		c.SetPageSize(rmPageSize)
	}

	if p.pdfReader != nil && p.options.AllPages {
		logrus.Info("generating all pages")
		outlines := p.pdfReader.GetOutlineTree()
		c.SetOutlineTree(outlines)
	}

	dev := zip.Device
	if dev.DPI == 0 {
		dev = rmformat.DeviceRM2
	}
	// each page is prepared here, in order, and finished by the workers (parallel.go)
	p.workers = newPageWorkers()
	defer p.workers.stop() // also when preparing a page panics: no worker is left behind
	err = p.preparePages(c, zip, dev)
	if werr := p.workers.wait(); err == nil {
		err = werr
	}
	if err != nil {
		return err
	}

	p.fonts.subset()
	return c.Write(output)
}

func (p *PdfGenerator) preparePages(c *creator.Creator, zip *MyArchive, dev rmformat.Device) error {
	for i := range zip.Pages {
		rp := zip.page(i)
		hasContent := !rp.Empty()

		// do not add a page when there are no annotations
		if !p.options.AllPages && !hasContent {
			continue
		}

		// notebook pages (no pdf behind) have the size of the device screen,
		// grown to fit content written below or beside it
		dpi := rmformat.DeviceRM2.DPI
		if p.template && (rp == nil || !rp.Fit) {
			dpi = dev.DPI
			w, h := dev.Width, dev.Height
			if hasContent {
				xMin, xMax, yMax := rp.Bounds()
				w = math.Max(w, 2*math.Max(-xMin, xMax))
				h = math.Max(h, yMax)
			}
			c.SetPageSize(creator.PageSize{w * 72 / dpi, h * 72 / dpi})
		} else if p.template {
			c.SetPageSize(rmPageSize)
		}

		page, err := p.addBackgroundPage(c, zip.Pages[i].DocPage+1)
		if err != nil {
			return err
		}
		if page == nil {
			return errors.New("page is null")
		}
		if !hasContent {
			continue
		}

		d := &pageDrawer{cc: contentstream.NewContentCreator(), page: page, width: c.Width(), height: c.Height(), fonts: &p.fonts}
		if rp.Fit {
			// the v3/v5 screen scaled to fit the page, x from the left edge
			d.scale = c.Height() / rp.Height
			if c.Height()/c.Width() < 1.33 {
				d.scale = c.Width() / rp.Width
			}
		} else {
			d.scale = 72 / dpi
			d.originX = c.Width() / 2
		}
		d.cc.Add_q()
		if err := d.draw(rp); err != nil {
			return err
		}
		d.cc.Add_Q()

		pageContentStreams, err := page.GetAllContentStreams()
		if err != nil {
			return err
		}
		p.workers.add(pageJob{page: page, background: pageContentStreams, drawing: d.cc.Operations()})
	}
	return nil
}

func (p *PdfGenerator) initBackgroundPages(r io.ReadSeeker) error {
	if r != nil {
		pdfReader, err := pdf.NewPdfReader(r)
		if err != nil {
			return err
		}

		encrypted, err := pdfReader.IsEncrypted()
		if err != nil {
			return nil
		}
		if encrypted {
			valid, err := pdfReader.Decrypt([]byte(""))
			if err != nil {
				return err
			}
			if !valid {
				return fmt.Errorf("cannot decrypt")
			}

		}

		p.pdfReader = pdfReader
		p.template = false
		return nil
	}

	logrus.Info("template")
	p.template = true
	return nil
}

func (p *PdfGenerator) addBackgroundPage(c *creator.Creator, pageNum int) (*pdf.PdfPage, error) {
	var page *pdf.PdfPage

	// pageNum 0: page inserted on the tablet, no page of the original behind it
	if !p.template && !p.options.AnnotationsOnly && pageNum > 0 {
		tmpPage, err := p.pdfReader.GetPage(pageNum)
		if err != nil {
			return nil, err
		}
		p.workers.settle(tmpPage) // the same page again: read once the first is finished
		mbox, err := tmpPage.GetMediaBox()
		if err != nil {
			return nil, err
		}

		// TODO: adjust the page if cropped
		pageHeight := mbox.Ury - mbox.Lly
		pageWidth := mbox.Urx - mbox.Llx
		// use the pdf's page size
		c.SetPageSize(creator.PageSize{pageWidth, pageHeight})
		c.AddPage(tmpPage)
		page = tmpPage
	} else {
		page = c.NewPage()
	}

	if p.options.AddPageNumbers {
		c.DrawFooter(func(block *creator.Block, args creator.FooterFunctionArgs) {
			p := c.NewParagraph(fmt.Sprintf("%d", args.PageNum))
			p.SetFontSize(8)
			w := block.Width() - 20
			h := block.Height() - 10
			p.SetPos(w, h)
			block.Draw(p)
		})
	}
	return page, nil
}
