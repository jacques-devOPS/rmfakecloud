# Browser test of the viewer properties panel (issue 12) against a local rmfakecloud.
# Needs: python3 + playwright + reportlab, Chrome. Start the server on :3999 with a user
# tester/testpass (see library_test.py), then run from the repository root: python3 scripts/e2e/properties_test.py
import json, os, tempfile, zipfile
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

FIX = tempfile.mkdtemp()
c = canvas.Canvas(os.path.join(FIX, "book.pdf"), pagesize=A4)
c.setTitle("Sample Course"); c.setAuthor("Test Author"); c.setSubject("Kubernetes"); c.setCreator("md2pdf")
for i in range(3):
    c.drawString(100, 750, f"Page {i+1}"); c.showPage()
c.save()
d = "internal/storage/models/testdata/v6/"
nid = "11111111-2222-3333-4444-555555555555"
with zipfile.ZipFile(os.path.join(FIX, "nb.rmdoc"), "w") as z:
    z.writestr(nid + ".metadata", json.dumps({"visibleName": "Meeting notes", "type": "DocumentType", "parent": "", "createdTime": "1762182146585", "lastModified": "1762182191612", "lastOpened": "1762182191612", "lastOpenedPage": 1, "pinned": True}))
    content = json.load(open(d + "notebook.content"))
    content["tags"] = [{"name": "work", "timestamp": "1:1"}]
    content["cPages"]["pages"][0]["template"] = {"timestamp": "1:1", "value": "P Lines small"}
    z.writestr(nid + ".content", json.dumps(content))
    for p in ["611007e8-5642-4a16-abbc-899d40e8045b", "a2252521-4421-41ba-b3cb-e69a8d6f76d9"]:
        z.write(d + p + ".rm", nid + "/" + p + ".rm")

import sys
from playwright.sync_api import sync_playwright
BASE="http://localhost:3999"; ok=[]
def check(n,c): ok.append(c); print(("PASS " if c else "FAIL ")+n, flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(args=["--no-sandbox"]); pg=b.new_page(viewport={"width":1500,"height":900})
    pg.goto(BASE+"/login"); pg.fill("#username","tester"); pg.fill("input[type=password]","testpass"); pg.click("button[type=submit]")
    pg.wait_for_url("**/documents**")
    pg.evaluate("""async (files) => { for (const [n,b64] of files) { const bin=Uint8Array.from(atob(b64), c=>c.charCodeAt(0)); const fd=new FormData(); fd.append('file', new File([bin], n)); await fetch('/ui/api/documents/upload',{method:'POST',body:fd}); } }""",
        [[n, __import__('base64').b64encode(open(os.path.join(FIX, n),'rb').read()).decode()] for n in ['book.pdf','nb.rmdoc']])
    pg.goto(BASE+"/documents"); pg.wait_for_selector("text=Meeting notes")
    for name, expect, shot in [("book", ["PDF","Sample Course","Test Author","md2pdf","A4","Pages\n3"], "pdf"), ("Meeting notes", ["Notebook","reMarkable 1 or 2","P Lines small","work","v6 (firmware 3.x)","Favourite","Folder\nMy Files\n"], "nb")]:
        pg.goto(BASE+"/documents"); pg.wait_for_selector(f"text={name}")
        pg.locator(".filelist-item", has_text=name).locator("div").nth(4).click()
        pg.wait_for_selector("button[title=Properties]")
        if pg.locator(".props-panel").count()==0: pg.click("button[title=Properties]")
        pg.wait_for_selector(".props-row", timeout=10000); pg.wait_for_timeout(1500)
        txt=pg.locator(".props-panel").inner_text()
        for e in expect: check(f"{name}: shows {e}", e in txt)
        pg.screenshot(path=os.path.join(FIX, shot + ".png"))
    # drag resize
    h=pg.locator(".props-handle").bounding_box(); w0=pg.locator(".props-panel").bounding_box()["width"]
    pg.mouse.move(h["x"]+4,h["y"]+100); pg.mouse.down(); pg.mouse.move(h["x"]-150,h["y"]+100,steps=5); pg.mouse.up()
    w1=pg.locator(".props-panel").bounding_box()["width"]; check(f"drag widens panel {w0:.0f}->{w1:.0f}", w1>w0+100)
    pg.reload(); pg.wait_for_selector(".props-panel"); check("panel stays open and keeps width after reload", abs(pg.locator(".props-panel").bounding_box()["width"]-w1)<3)
    pg.click("button[title=Properties]"); check("button closes the panel", pg.locator(".props-panel").count()==0)
    b.close()
sys.exit(0 if all(ok) else 1)
