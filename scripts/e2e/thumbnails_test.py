# Browser test of page-1 thumbnails (issues 23, 91) against a local rmfakecloud.
# Needs: python3 + playwright + reportlab, Chrome. Start the server on :3999 with a user
# tester/testpass (see library_test.py), then run from the repository root: python3 scripts/e2e/thumbnails_test.py
import base64, json, os, sys, tempfile, zipfile
from playwright.sync_api import sync_playwright
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

BASE = "http://localhost:3999"
FIX = tempfile.mkdtemp()
c = canvas.Canvas(os.path.join(FIX, "pages.pdf"), pagesize=A4)
for i in range(1, 31):
    c.setFont("Helvetica-Bold", 120); c.drawCentredString(297, 420, str(i)); c.showPage()
c.save()
d = "internal/storage/models/testdata/v6/"
nid = "33333333-2222-3333-4444-555555555555"
with zipfile.ZipFile(os.path.join(FIX, "nb.rmdoc"), "w") as z:
    z.writestr(nid + ".metadata", json.dumps({"visibleName": "Sketches", "type": "DocumentType", "parent": ""}))
    z.write(d + "notebook.content", nid + ".content")
    for p in ["611007e8-5642-4a16-abbc-899d40e8045b", "a2252521-4421-41ba-b3cb-e69a8d6f76d9"]:
        z.write(d + p + ".rm", nid + "/" + p + ".rm")
res = []

def check(name, ok):
    res.append(ok); print(("PASS " if ok else "FAIL ") + name, flush=True)

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"]); ctx = b.new_context(viewport={"width": 1300, "height": 900}); pg = ctx.new_page()
    pg.goto(BASE + "/login"); pg.fill("#username", "tester"); pg.fill("input[type=password]", "testpass"); pg.click("button[type=submit]")
    pg.wait_for_url("**/documents**")
    files = [[n, base64.b64encode(open(os.path.join(FIX, n), "rb").read()).decode()] for n in ["pages.pdf", "nb.rmdoc"]]
    pg.evaluate("""async (files) => {
      await fetch('/ui/api/folders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'A folder',parentId:''})});
      for (const [n,b64] of files) { const bin=Uint8Array.from(atob(b64), c=>c.charCodeAt(0)); const fd=new FormData(); fd.append('file', new File([bin], n)); await fetch('/ui/api/documents/upload',{method:'POST',body:fd}); }
    }""", files)

    requests = []
    pg.on("request", lambda r: requests.append(r.url) if "/ui/api/documents/" in r.url else None)
    pg.goto(BASE + "/documents"); pg.wait_for_selector("text=Sketches")
    pg.locator("label[for=grid]").click()
    pg.wait_for_function("document.querySelectorAll('.filegrid .thumb-grid img').length >= 2", timeout=20000)
    check("grid: thumbnails for the PDF and the notebook", pg.locator(".filegrid .thumb-grid img").count() == 2)
    check("folder keeps its icon", pg.locator(".filegrid-folder-item img").count() == 0)
    thumbs = [u for u in requests if "pages=1" in u]
    check(f"only page 1 is fetched ({len(thumbs)} requests)", len(thumbs) == 2 and not [u for u in requests if u.endswith("/documents/") ])
    w = pg.locator(".filegrid .thumb-grid img").first.evaluate("i => [i.naturalWidth, i.naturalHeight]")
    check(f"small image ({w[0]}x{w[1]})", w[0] == 240)

    requests.clear()
    pg.reload(); pg.wait_for_selector("text=Sketches")
    pg.locator("label[for=list]").click()
    pg.wait_for_function("document.querySelectorAll('.filelist .thumb-list img').length >= 2", timeout=20000)
    check("list: small thumbnails", pg.locator(".filelist .thumb-list img").count() == 2)
    check(f"second visit served from the browser cache ({len([u for u in requests if 'pages=1' in u])} fetches)", not [u for u in requests if "pages=1" in u])

    # issue 91: another device (empty browser cache) gets the thumbnails from the server
    ctx2 = b.new_context(viewport={"width": 1300, "height": 900}); pg2 = ctx2.new_page()
    pg2.goto(BASE + "/login"); pg2.fill("#username", "tester"); pg2.fill("input[type=password]", "testpass"); pg2.click("button[type=submit]")
    pg2.wait_for_url("**/documents**")
    req2 = []
    pg2.on("request", lambda r: req2.append(r.url) if "/ui/api/documents/" in r.url else None)
    pg2.goto(BASE + "/documents"); pg2.wait_for_selector("text=Sketches"); pg2.locator("label[for=grid]").click()
    pg2.wait_for_function("document.querySelectorAll('.filegrid .thumb-grid img').length >= 2", timeout=20000)
    check(f"second device: thumbnails from the server, none drawn ({len([u for u in req2 if 'pages=1' in u])} page fetches)",
          not [u for u in req2 if "pages=1" in u] and len([u for u in req2 if u.endswith("/thumbnail")]) >= 2)

    # deleted for good: the server drops the thumbnail; in the trash it keeps it
    t = pg2.evaluate("async () => (await (await fetch('/ui/api/documents')).json())")
    sk = [e for e in t["Entries"] if e["name"] == "Sketches"][0]["id"]
    st = lambda: pg2.evaluate("async (id) => (await fetch('/ui/api/documents/' + id + '/thumbnail')).status", sk)
    pg2.evaluate("async (id) => fetch('/ui/api/documents', {method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify({documentId:id, parentId:'trash'})})", sk)
    check("in the trash: thumbnail kept", st() == 200)
    pg2.evaluate("async (id) => fetch('/ui/api/documents/' + id, {method:'DELETE'})", sk)
    check("deleted for good: thumbnail gone", st() == 404)
    b.close()

print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
