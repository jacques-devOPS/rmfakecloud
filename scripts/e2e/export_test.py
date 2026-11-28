# Browser test of page export (issue 16) and back to the folder (issue 69) against a local rmfakecloud.
# Needs: python3 + playwright + reportlab + pypdf, Chrome. Start the server on :3999 with a user
# tester/testpass (see library_test.py), then run from the repository root: python3 scripts/e2e/export_test.py
import base64, io, json, os, sys, tempfile, zipfile
from playwright.sync_api import sync_playwright
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from pypdf import PdfReader

BASE = "http://localhost:3999"
FIX = tempfile.mkdtemp()
c = canvas.Canvas(os.path.join(FIX, "long.pdf"), pagesize=A4)
for i in range(1, 41):
    c.setFont("Helvetica-Bold", 72); c.drawCentredString(297, 420, f"P{i}"); c.showPage()
c.save()
d = "internal/storage/models/testdata/v6/"
nid = "22222222-2222-3333-4444-555555555555"
with zipfile.ZipFile(os.path.join(FIX, "nb.rmdoc"), "w") as z:
    z.writestr(nid + ".metadata", json.dumps({"visibleName": "Sketches", "type": "DocumentType", "parent": ""}))
    z.write(d + "notebook.content", nid + ".content")
    for p in ["611007e8-5642-4a16-abbc-899d40e8045b", "a2252521-4421-41ba-b3cb-e69a8d6f76d9"]:
        z.write(d + p + ".rm", nid + "/" + p + ".rm")
PDF = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n"
res = []

def check(name, ok):
    res.append(ok); print(("PASS " if ok else "FAIL ") + name, flush=True)

def pdf_of(download):
    r = PdfReader(download.path())
    return len(r.pages), [p.extract_text().strip() for p in r.pages]

def open_doc(pg, name):
    pg.goto(BASE + "/documents")
    try:
        pg.wait_for_selector(f".filelist-item:has-text('{name}')", timeout=8000)
    except Exception:
        pg.screenshot(path="/tmp/fail.png"); raise
    pg.locator(".filelist-item", has_text=name).locator("div").nth(4).click()
    pg.wait_for_selector(".viewer-page canvas", timeout=15000); pg.wait_for_timeout(500)

def export(pg, item):
    pg.locator(".viewer-toolbar .dropdown-toggle").click()
    with pg.expect_download() as dl:
        pg.get_by_role("button", name=item).click() if pg.get_by_role("button", name=item).count() else pg.get_by_text(item).click()
    return dl.value

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"]); pg = b.new_page(viewport={"width": 1500, "height": 900}, accept_downloads=True)
    pg.goto(BASE + "/login"); pg.fill("#username", "tester"); pg.fill("input[type=password]", "testpass"); pg.click("button[type=submit]")
    pg.wait_for_url("**/documents**")
    files = [[n, base64.b64encode(open(os.path.join(FIX, n), "rb").read()).decode()] for n in ["long.pdf", "nb.rmdoc"]]
    pg.evaluate("""async ([files, pdf]) => {
      for (const [n,b64] of files) { const bin=Uint8Array.from(atob(b64), c=>c.charCodeAt(0)); const fd=new FormData(); fd.append('file', new File([bin], n)); await fetch('/ui/api/documents/upload',{method:'POST',body:fd}); }
      for (let i = 1; i <= 45; i++) { const fd=new FormData(); fd.append('file', new File([pdf], 'zz' + String(i).padStart(2,'0') + '.pdf')); await fetch('/ui/api/documents/upload',{method:'POST',body:fd}); }
    }""", [files, PDF])
    pg.evaluate("Object.keys(localStorage).filter(k => k.startsWith('rmfc.')).forEach(k => localStorage.removeItem(k))")

    def menu(item):
        pg.locator(".viewer-toolbar .dropdown-toggle").click()
        pg.get_by_text(item, exact=True).click()

    def pages_dialog(kind, spec):
        menu("Copy pages to a new document…" if kind == "copy" else "Download pages…")
        pg.locator("#pages-spec").fill(spec)

    def new_doc(name):
        t = pg.evaluate("async () => (await (await fetch('/ui/api/documents')).json())")
        found = [e for e in t["Entries"] if e["name"] == name]
        if not found:
            return None
        return pg.evaluate("async (id) => (await (await fetch('/ui/api/documents/' + id + '/metadata')).json())", found[0]["id"])

    open_doc(pg, "long")
    # whole document
    pg.locator(".viewer-toolbar .dropdown-toggle").click()
    check("menu is grouped: whole document, pages", pg.locator(".dropdown-header").all_inner_texts() == ["Whole document", "Pages"])
    with pg.expect_download() as dl:
        pg.get_by_text("Download for reading anywhere (PDF)").click()
    n, _ = pdf_of(dl.value)
    check(f"whole document as PDF ({n} pages)", n == 40)

    # one page, PDF
    pg.locator(".tb-page").fill("5"); pg.keyboard.press("Enter"); pg.wait_for_timeout(400)
    menu("Download pages…")
    check("pages dialog starts with the current page", pg.locator("#pages-spec").input_value() == "5")
    with pg.expect_download() as dl:
        pg.get_by_role("button", name="For reading anywhere (PDF)").click()
    n, text = pdf_of(dl.value)
    check(f"download page 5 as PDF ({n}, {text})", n == 1 and "P5" in text[0])

    # several pages, PDF
    pages_dialog("download", "2-4, 9")
    with pg.expect_download() as dl:
        pg.get_by_role("button", name="For reading anywhere (PDF)").click()
    n, text = pdf_of(dl.value)
    check(f"pages 2-4, 9 in that order ({text})", n == 4 and [t[:3].strip() for t in text] == ["P2", "P3", "P4", "P9"])
    check("file name says the pages", "p2-4,9" in dl.value.suggested_filename)

    # wrong selection
    pages_dialog("download", "50")
    pg.get_by_role("button", name="For reading anywhere (PDF)").click(); pg.wait_for_timeout(800)
    check("page outside the document: error shown, dialog stays", pg.locator(".Toastify").inner_text().find("outside pages 1-40") >= 0 and pg.locator("#pages-spec").count() == 1)
    pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
    check("Esc closes the dialog and stays in the document", pg.locator(".modal.show").count() == 0 and pg.locator(".viewer-toolbar").count() == 1)

    # copy pages of a PDF to a new document
    pages_dialog("copy", "10-12")
    check("copy dialog has one action", pg.locator(".modal-footer button").all_inner_texts() == ["Cancel", "Create"])
    pg.get_by_role("button", name="Create").click(); pg.wait_for_timeout(1500)
    info = new_doc("long - p10-12")
    check("copy pages of a PDF: new PDF document with 3 pages", bool(info) and info.get("fileType") == "pdf" and info.get("pages") == 3 and info.get("pdf", {}).get("pages") == 3)

    # notebook
    open_doc(pg, "Sketches")
    pages_dialog("download", "2")
    with pg.expect_download() as dl:
        pg.get_by_role("button", name="For a reMarkable (.rmdoc)").click()
    z = zipfile.ZipFile(dl.value.path()); names = z.namelist()
    content = json.loads(z.read([n for n in names if n.endswith(".content")][0]))
    check(f"notebook page as .rmdoc: 1 page with its strokes ({dl.value.suggested_filename})",
          dl.value.suggested_filename.endswith(".rmdoc") and content["pageCount"] == 1 and any(n.endswith("a2252521-4421-41ba-b3cb-e69a8d6f76d9.rm") for n in names))
    pages_dialog("download", "1")
    with pg.expect_download() as dl:
        pg.get_by_role("button", name="For reading anywhere (PDF)").click()
    n, _ = pdf_of(dl.value)
    check("notebook page as PDF: 1 page", n == 1)
    pages_dialog("copy", "2"); pg.keyboard.press("Enter"); pg.wait_for_timeout(1500)
    info = new_doc("Sketches - p2")
    check("copy notebook page (Enter): new notebook, 1 page, strokes kept",
          bool(info) and info.get("fileType") == "notebook" and info.get("pages") == 1 and info.get("pagesWithInk") == 1)
    if info:
        open_doc(pg, "Sketches - p2")
        check("new notebook opens in the viewer", pg.locator(".tb-total").inner_text().strip() == "/ 1")

    # back to the folder
    open_doc(pg, "zz44")
    pg.get_by_label("Back to the folder").click(); pg.wait_for_selector(".filelist-item")
    pg.wait_for_timeout(300)
    row = pg.locator(".filelist-item[data-id]", has_text="zz44")
    main = pg.locator(".docs-main").bounding_box(); rb = row.bounding_box()
    check("back button: folder shown, closed document in view", rb and main["y"] <= rb["y"] <= main["y"] + main["height"])
    check("closed document highlighted", "just-closed" in (row.get_attribute("class") or ""))
    open_doc(pg, "zz40")
    pg.locator(".viewer-pages").click(position={"x": 5, "y": 5}); pg.keyboard.press("Escape"); pg.wait_for_selector(".filelist-item")
    check("Esc goes back to the folder", pg.locator(".viewer-toolbar").count() == 0)
    open_doc(pg, "zz30")
    pg.go_back(); pg.wait_for_timeout(800)
    check("browser Back goes back to the folder", pg.locator(".viewer-toolbar").count() == 0 and pg.locator(".filelist-item").count() > 10)
    pg.go_forward(); pg.wait_for_timeout(1200)
    check("browser Forward reopens the document", pg.locator(".crumb-name").count() == 1 and "zz30" in pg.locator(".crumb-name").inner_text())
    b.close()

print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
