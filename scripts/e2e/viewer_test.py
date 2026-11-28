# Browser test of the document viewer (issues 9, 10, 11, 46, 47) against a local rmfakecloud.
# Needs: python3 + playwright + reportlab + Pillow, Chrome. Start the server on :3999 with a user
# tester/testpass (see library_test.py), then: python3 scripts/e2e/viewer_test.py
import os, sys, tempfile
from reportlab.lib.pagesizes import A4, landscape
from reportlab.pdfgen import canvas
from PIL import Image, ImageDraw

FIXDIR = tempfile.mkdtemp()
c = canvas.Canvas(os.path.join(FIXDIR, "long.pdf"), pagesize=A4)
for i in range(1, 41):
    # page 7 landscape, page 15 taller (like a notebook page written past the screen)
    c.setPageSize(landscape(A4) if i == 7 else (A4[0], A4[1] * 1.5) if i == 15 else A4)
    w, h = c._pagesize
    c.setFont("Helvetica-Bold", 72); c.drawCentredString(w / 2, h / 2, str(i)); c.rect(20, 20, w - 40, h - 40); c.showPage()
c.save()
im = Image.new("RGB", (1500, 2250), "white"); d = ImageDraw.Draw(im)
d.rectangle([0, 0, 1499, 2249], outline="black", width=20); d.ellipse([300, 600, 1200, 1500], fill="black")
im.save(os.path.join(FIXDIR, "img.png"))
c = canvas.Canvas(os.path.join(FIXDIR, "image.pdf"), pagesize=(720, 1080))
c.drawImage(os.path.join(FIXDIR, "img.png"), 0, 0, 720, 1080); c.save()
sys.argv = [sys.argv[0], FIXDIR]

import base64
from playwright.sync_api import sync_playwright
BASE = "http://localhost:3999"; FIX = sys.argv[1] if len(sys.argv) > 1 else "/tmp/vw"
res = []
def check(n, c):
    res.append(c); print(("PASS " if c else "FAIL ") + n, flush=True)
def box(pg, sel): return pg.locator(sel).first.bounding_box()
def shown_pages(pg): return pg.evaluate("[...document.querySelectorAll('.viewer-pages .viewer-page:not(.placeholder)')].map(e=>+e.dataset.page)")
def zoom(pg): return int(pg.locator(".tb-zoom").input_value().rstrip("%"))
def open_doc(pg, name):
    pg.goto(BASE + "/documents"); pg.wait_for_selector(f".filelist-item:has-text('{name}')")
    pg.locator(".filelist-item", has_text=name).locator("div").nth(4).click()
    pg.wait_for_selector(".viewer-page canvas", timeout=15000); pg.wait_for_timeout(800)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"]); pg = b.new_page(viewport={"width": 1500, "height": 950})
    pg.goto(BASE + "/login"); pg.fill("#username", "tester"); pg.fill("input[type=password]", "testpass"); pg.click("button[type=submit]")
    pg.wait_for_url("**/documents**")
    pg.evaluate("""async (files) => { for (const [n,b64] of files) { const bin=Uint8Array.from(atob(b64), c=>c.charCodeAt(0)); const fd=new FormData(); fd.append('file', new File([bin], n)); await fetch('/ui/api/documents/upload',{method:'POST',body:fd}); } }""",
        [[n, base64.b64encode(open(os.path.join(FIX, n), "rb").read()).decode()] for n in ["long.pdf", "image.pdf"]])
    pg.evaluate("localStorage.removeItem('rmfc.viewer')")
    open_doc(pg, "long")
    check("page box shows 1 / 40", pg.locator(".tb-page").input_value() == "1" and "40" in pg.locator(".tb-total").inner_text())
    v, pbox = box(pg, ".viewer-pages"), box(pg, ".viewer-page")
    check("fit to page: whole page visible", pbox["height"] <= v["height"] and pbox["width"] <= v["width"])
    c = box(pg, ".viewer-page canvas")
    check("canvas fills the page box (no white margin)", abs(c["width"] - pbox["width"]) < 2 and abs(c["height"] - pbox["height"]) < 2)
    pg.screenshot(path=f"{FIX}/single.png")
    pg.get_by_label("Fit to width").click(); pg.wait_for_timeout(500)
    check("fit to width: page as wide as the view", abs(box(pg, ".viewer-page")["width"] - (v["width"] - 32)) < 20)
    pg.locator(".tb-zoom").fill("100%"); pg.keyboard.press("Enter"); pg.wait_for_timeout(500)
    w100 = box(pg, ".viewer-page")["width"]
    check(f"100 % is the printed size (A4 ≈ 794 px, got {w100:.0f})", abs(w100 - 794) < 3)
    pg.locator(".tb-zoom").fill("200"); pg.keyboard.press("Enter"); pg.wait_for_timeout(500)
    check("typed 200 % doubles the page", abs(box(pg, ".viewer-page")["width"] - 2 * w100) < 4)
    pg.locator("button[title^='Zoom out']").click(); pg.wait_for_timeout(300)
    check("zoom out steps to 175 %", zoom(pg) == 175)
    pg.mouse.move(v["x"] + 200, v["y"] + 200); pg.keyboard.down("Control"); pg.mouse.wheel(0, -100); pg.keyboard.up("Control"); pg.wait_for_timeout(400)
    check("Ctrl + wheel zooms in", zoom(pg) == 200)
    pg.locator(".viewer-pages").click(position={"x": 5, "y": 5})
    pg.keyboard.press("Control+0"); pg.wait_for_timeout(400)
    check("Ctrl 0 fits the page", box(pg, ".viewer-page")["height"] <= v["height"])
    pg.locator(".tb-page").fill("10"); pg.keyboard.press("Enter"); pg.wait_for_timeout(600)
    check("typed page 10 shows page 10", shown_pages(pg) == [10])
    pg.locator(".viewer-pages").click(position={"x": 5, "y": 5})
    pg.keyboard.press("ArrowRight"); pg.wait_for_timeout(400)
    check("→ goes to page 11", shown_pages(pg) == [11] and pg.locator(".tb-page").input_value() == "11")
    pg.locator("button[title='Rotate clockwise']").click(); pg.wait_for_timeout(600)
    r = box(pg, ".viewer-page"); check("rotate turns the page landscape", r["width"] > r["height"])
    pg.locator("button[title='Rotate clockwise']").click(); pg.locator("button[title='Rotate clockwise']").click(); pg.locator("button[title='Rotate clockwise']").click(); pg.wait_for_timeout(500)
    # two pages
    pg.locator("label[for=layout-two]").click(); pg.wait_for_timeout(700)
    check("two pages: spread 11-12", shown_pages(pg) == [11, 12])
    pg.locator("button[title^='Next page']").click(); pg.wait_for_timeout(500)
    check("next spread 13-14", shown_pages(pg) == [13, 14])
    pg.screenshot(path=f"{FIX}/two.png")
    # continuous
    pg.locator("label[for=layout-continuous]").click(); pg.wait_for_timeout(800)
    sp = shown_pages(pg)
    check(f"continuous keeps page 13 and renders few pages ({len(sp)})", 13 in sp and len(sp) < 15)
    # issue 64: the fit zoom stays the same across pages of different sizes
    z0 = zoom(pg)
    for target in ["7", "15", "1", "25"]:
        pg.locator(".tb-page").fill(target); pg.keyboard.press("Enter"); pg.wait_for_timeout(500)
    check(f"continuous: zoom stable across page sizes ({z0} -> {zoom(pg)})", zoom(pg) == z0)
    check("continuous: all 40 page boxes present", pg.locator(".viewer-pages .viewer-page").count() == 40)
    pg.locator(".tb-page").fill("30"); pg.keyboard.press("Enter"); pg.wait_for_timeout(800)
    top30 = pg.evaluate("(() => { const s=document.querySelector('.viewer-pages'); const e=document.querySelector('.viewer-pages [data-page=\"30\"]'); return e.getBoundingClientRect().top - s.getBoundingClientRect().top })()")
    check(f"go to 30 scrolls page 30 to the top ({top30:.0f})", 0 <= top30 < 40 and 30 in shown_pages(pg))
    pg.locator(".viewer-pages").evaluate("s => s.scrollBy(0, -3 * s.clientHeight)"); pg.wait_for_timeout(600)
    n = int(pg.locator(".tb-page").input_value()); check(f"scrolling up updates the page box ({n})", n < 30)
    # thumbnails
    pg.locator("button[title='Page thumbnails']").click(); pg.wait_for_timeout(1200)
    thumbs = pg.locator(".viewer-thumb").count(); drawn = pg.locator(".viewer-thumb canvas").count()
    check(f"thumbnails: 40 entries, drawn lazily ({drawn})", thumbs == 40 and 0 < drawn < 40)
    pg.locator(".viewer-thumb[data-thumb='5']").click(); pg.wait_for_timeout(800)
    check("click thumbnail 5 goes to page 5", pg.locator(".tb-page").input_value() == "5" and pg.locator(".viewer-thumb.current").get_attribute("data-thumb") == "5")
    pg.screenshot(path=f"{FIX}/continuous.png")
    pg.reload(); pg.wait_for_selector(".viewer-thumbs", timeout=15000)
    check("layout and thumbnails remembered after reload", pg.locator("#layout-continuous").is_checked())
    pg.locator("label[for=layout-single]").click(); pg.locator("button[title='Page thumbnails']").click()
    # image pdf (#47)
    open_doc(pg, "image")
    pb, cb = box(pg, ".viewer-page"), box(pg, ".viewer-page canvas")
    check("image PDF: canvas fills the page", abs(cb["width"] - pb["width"]) < 2 and abs(cb["height"] - pb["height"]) < 2)
    pg.screenshot(path=f"{FIX}/image.png")
    b.close()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
