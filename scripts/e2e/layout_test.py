# Browser test of the Documents page layout (issues 52, 65, 76, 83) against a local rmfakecloud.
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

    # issue 90: the tree library's hidden top node never reaches the address bar
    pg.goto(BASE + "/documents/__REACT_ARBORIST_INTERNAL_ROOT__"); pg.wait_for_selector("text=lay45")
    check("hidden tree node address shows My Files", "__REACT" not in pg.url and pg.locator(".filelist-item").count() > 40)
    crumbs = [c.strip() for c in pg.locator(".folder-head .navbar").first.locator("button").all_inner_texts()]
    check(f"breadcrumb has no empty entry ({crumbs})", "" not in crumbs)

    # issue 83: grid view — checkboxes in their items, select all
    pg.set_viewport_size({"width": 1300, "height": 700})
    pg.goto(BASE + "/documents"); pg.wait_for_selector("text=lay45")
    pg.locator("label[for=grid]").click(); pg.wait_for_timeout(500)
    def boxes_inside():
        return pg.evaluate("""[...document.querySelectorAll('.filegrid-file-item, .filegrid-folder-item')].every(it => {
            const c = it.querySelector('.filegrid-select').getBoundingClientRect(), b = it.getBoundingClientRect();
            return c.left >= b.left - 1 && c.top >= b.top - 1 && c.right <= b.right + 1 && c.bottom <= b.bottom + 1; })""")
    check("grid: every checkbox inside its item", boxes_inside())
    pg.locator(".docs-main").evaluate("m => m.scrollTo(0, 600)"); pg.wait_for_timeout(300)
    check("grid: still inside after scrolling", boxes_inside())
    hb = pg.locator(".filegrid-head").bounding_box(); mt = pg.locator(".docs-main").bounding_box()["y"]
    check("grid: select-all bar stays pinned while scrolling", mt <= hb["y"] < mt + 200)
    pg.locator(".filegrid-head .select-box").click(); pg.wait_for_timeout(300)
    n_items = pg.locator(".filegrid-file-item, .filegrid-folder-item").count()
    n_checked = pg.locator(".filegrid input[type=checkbox]:checked").count()
    check(f"grid: select all ticks every item ({n_checked}/{n_items})", n_items > 40 and n_checked == n_items)
    pg.locator(".filegrid-head .select-box").click()
    pg.locator("label[for=list]").click(); pg.wait_for_timeout(300)

    # issue 76: phones and foldables
    for w in (380, 620):
        pg.set_viewport_size({"width": w, "height": 860}); pg.evaluate("localStorage.removeItem('rmfc.sidebar.open')")
        pg.goto(BASE + "/documents"); pg.wait_for_selector("text=lay01"); pg.wait_for_timeout(500)
        over = pg.evaluate("Math.max(document.scrollingElement.scrollWidth, document.querySelector('.docs-main').scrollWidth) - innerWidth")
        check(f"{w}px: no sideways scrolling ({over})", over <= 0)
        check(f"{w}px: folder list closed, menu button shown", not pg.locator(".docs-sidebar").is_visible() and pg.locator(".navbar-toggler").is_visible())
        rows = pg.evaluate("[...document.querySelectorAll('.filelist-item')].filter(r => { const b = r.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }).length")
        check(f"{w}px: at least 8 items on screen ({rows})", rows >= 8)
        check(f"{w}px: date column hidden", not pg.locator(".filelist-header-cell.col-lastModified").is_visible())
        pg.get_by_title("Show the folder list").click(); pg.wait_for_timeout(300)
        check(f"{w}px: folder list opens as a drawer over the list", pg.locator(".docs-sidebar").is_visible() and pg.locator(".docs-backdrop").is_visible())
        # issue 79: the tree uses the drawer's height and starts at its top row
        h = pg.evaluate("(() => { const c = document.querySelector('.docs-sidebar div[class*=treeContainer]'); const l = c.querySelector('[role=tree] > div'); const top = c.querySelector('[role=treeitem]'); return [c.getBoundingClientRect().height, l.getBoundingClientRect().height, top.getBoundingClientRect().top - c.getBoundingClientRect().top]; })()")
        check(f"{w}px: tree fills the drawer, top row not cut ({h})", abs(h[0] - h[1]) < 2 and h[2] >= 0)
        pg.mouse.click(w - 10, 500); pg.wait_for_timeout(300)
        check(f"{w}px: tapping beside the drawer closes it", not pg.locator(".docs-sidebar").is_visible())

    # phone follow-ups: home page scrolls, viewer toolbar on one line, export menu not clipped
    pg.set_viewport_size({"width": 380, "height": 700})
    pg.goto(BASE + "/"); pg.wait_for_selector("text=Welcome")
    scrolled = pg.evaluate("(() => { const m = document.querySelector('main').closest('div[style*=overflow]'); m.scrollTop = 400; return m.scrollTop; })()")
    check(f"home page scrolls on a phone ({scrolled})", scrolled > 0)
    pg.goto(BASE + "/documents"); pg.wait_for_selector("text=lay01")
    pg.locator(".filelist-item", has_text="lay01").locator(".filelist-name").click(); pg.wait_for_selector(".viewer-toolbar")
    tb = pg.locator(".viewer-toolbar").bounding_box()
    check(f"viewer toolbar is one line on a phone ({tb['height']:.0f}px)", tb["height"] < 60)
    pg.locator(".viewer-toolbar").evaluate("t => t.scrollLeft = t.scrollWidth")
    pg.locator(".viewer-toolbar .dropdown-toggle").click(); pg.wait_for_selector(".dropdown-menu.show"); pg.wait_for_timeout(600)
    mb = pg.locator(".dropdown-menu.show").bounding_box()
    check(f"export menu fully visible ({mb})", mb and mb["x"] >= 0 and mb["x"] + mb["width"] <= 381 and mb["height"] > 100)
    b.close()

print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
