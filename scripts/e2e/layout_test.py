# Browser test of the Documents page layout (issues 52, 65) against a local rmfakecloud.
# Needs: python3 + playwright, Chrome. Start the server on :3999 with a user tester/testpass
# (see library_test.py), then: python3 scripts/e2e/layout_test.py
import sys
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3999"
PDF = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n"
res = []

def check(name, ok):
    res.append(ok); print(("PASS " if ok else "FAIL ") + name, flush=True)

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"]); pg = b.new_page(viewport={"width": 1900, "height": 900})
    pg.goto(BASE + "/login"); pg.fill("#username", "tester"); pg.fill("input[type=password]", "testpass"); pg.click("button[type=submit]")
    pg.wait_for_url("**/documents**")
    pg.evaluate("""async (pdf) => { for (let i = 1; i <= 45; i++) { const fd=new FormData(); fd.append('file', new File([pdf], 'lay' + String(i).padStart(2,'0') + '.pdf')); await fetch('/ui/api/documents/upload',{method:'POST',body:fd}); } }""", PDF)
    pg.evaluate("['rmfc.sidebar.width','rmfc.sidebar.open','rmfc.files.sort'].forEach(k => localStorage.removeItem(k))")
    pg.goto(BASE + "/documents"); pg.wait_for_selector("text=lay45")

    # sidebar width and resize
    w0 = pg.locator(".docs-sidebar").bounding_box()["width"]
    check(f"sidebar default is narrow ({w0:.0f} px of 1900)", w0 < 400)
    sp = pg.locator(".docs-splitter").bounding_box()
    pg.mouse.move(sp["x"] + 4, sp["y"] + 200); pg.mouse.down(); pg.mouse.move(sp["x"] + 124, sp["y"] + 200, steps=5); pg.mouse.up()
    w1 = pg.locator(".docs-sidebar").bounding_box()["width"]
    check(f"dragging the edge widens the sidebar ({w0:.0f} -> {w1:.0f})", abs(w1 - w0 - 120) < 6)
    pg.reload(); pg.wait_for_selector("text=lay45")
    check("sidebar width remembered", abs(pg.locator(".docs-sidebar").bounding_box()["width"] - w1) < 3)

    # columns: the name takes the free width
    name = pg.locator(".filelist-header-cell", has_text="Name").bounding_box()["width"]
    main = pg.locator(".docs-main").bounding_box()["width"]
    check(f"name column takes most of the width ({name:.0f}/{main:.0f})", name > main * 0.5)

    # pinned action bar and header
    pg.locator(".filelist-item", has_text="lay44").locator(".select-box").click()
    pg.locator(".docs-main").evaluate("m => m.scrollTo(0, m.scrollHeight)"); pg.wait_for_timeout(400)
    mtop = pg.locator(".docs-main").bounding_box()["y"]
    bar = pg.get_by_role("button", name="Move to trash").bounding_box()
    hdr = pg.locator(".filelist-header").bounding_box()
    check("scrolled down: actions still visible at the top", bar is not None and mtop - 2 <= bar["y"] < mtop + 140)
    check("scrolled down: column headers visible under the actions", mtop <= hdr["y"] < mtop + 200 and hdr["y"] > bar["y"])
    pg.get_by_role("button", name="Rename").click()
    check("rename reachable without scrolling up", pg.locator(".modal input[aria-label='New name']").count() == 1)
    pg.keyboard.press("Escape")

    # collapse
    pg.get_by_title("Hide the folder list").click(); pg.wait_for_timeout(300)
    check("collapse hides the sidebar", not pg.locator(".docs-sidebar").is_visible() and pg.get_by_title("Show the folder list").is_visible())
    check("content takes the freed width", pg.locator(".docs-main").bounding_box()["width"] > 1700)
    pg.reload(); pg.wait_for_selector("text=lay45")
    check("collapsed state remembered; folder still shown", not pg.locator(".docs-sidebar").is_visible())
    pg.get_by_title("Show the folder list").click(); pg.wait_for_timeout(300)
    check("expand shows the sidebar and its tree", pg.locator(".docs-sidebar").is_visible() and pg.locator("[role=treeitem]", has_text="My Files").count() == 1)
    b.close()

print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
