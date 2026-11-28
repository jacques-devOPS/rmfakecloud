# Browser test of rename in place (issue 39) against a local rmfakecloud.
# Needs: python3 + playwright, Chrome. Start the server on :3999 with a user tester/testpass
# (see library_test.py), then: python3 scripts/e2e/rename_test.py
import sys
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3999"
PDF = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n"
res = []

def check(name, ok):
    res.append(ok); print(("PASS " if ok else "FAIL ") + name, flush=True)

def names(pg):
    t = pg.evaluate("async () => (await (await fetch('/ui/api/documents')).json())")
    out = []
    def walk(es):
        for e in es or []:
            out.append(e["name"]); walk(e.get("children"))
    walk(t["Entries"]); return out

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"]); pg = b.new_page(viewport={"width": 1400, "height": 900})
    pg.goto(BASE + "/login"); pg.fill("#username", "tester"); pg.fill("input[type=password]", "testpass"); pg.click("button[type=submit]")
    pg.wait_for_url("**/documents**")
    pg.evaluate("""async (pdf) => { for (const n of ['rn-list','rn-esc','rn-grid','rn-view']) { const fd=new FormData(); fd.append('file', new File([pdf], n + '.pdf')); await fetch('/ui/api/documents/upload',{method:'POST',body:fd}); } }""", PDF)
    pg.evaluate("localStorage.removeItem('rmfc.files.sort')")
    pg.goto(BASE + "/documents"); pg.wait_for_selector("text=rn-list")

    # list: right-click on the name
    pg.locator(".filelist-item", has_text="rn-list").locator(".is-folder, div:text-is('rn-list')").first.click(button="right")
    field = pg.locator("input.inline-name")
    check("right-click on a name opens the rename field", field.count() == 1 and field.input_value() == "rn-list")
    field.click()
    check("clicking in the field does not open the document", "Page" not in pg.locator(".viewer-toolbar").all_inner_texts().__str__() and pg.locator(".viewer-toolbar").count() == 0)
    field.fill("renamed in list"); field.press("Enter"); pg.wait_for_timeout(1200)
    check("Enter saves the new name", "renamed in list" in names(pg) and pg.locator(".filelist-item", has_text="renamed in list").count() == 1)

    pg.locator("div:text-is('rn-esc')").click(button="right")
    pg.locator("input.inline-name").fill("should not be saved"); pg.locator("input.inline-name").press("Escape"); pg.wait_for_timeout(800)
    check("Esc keeps the old name", "rn-esc" in names(pg) and "should not be saved" not in names(pg))

    # grid
    pg.locator("label[for=grid]").click(); pg.wait_for_timeout(500)
    pg.locator(".filegrid-file-item .filename", has_text="rn-grid").click(button="right")
    pg.locator("input.inline-name").fill("renamed in grid"); pg.locator("input.inline-name").press("Enter"); pg.wait_for_timeout(1200)
    check("grid: right-click renames", "renamed in grid" in names(pg))
    pg.locator("label[for=list]").click(); pg.wait_for_timeout(500)

    # viewer: click the name in the breadcrumb
    pg.locator(".filelist-item", has_text="rn-view").locator("div").nth(4).click()
    pg.wait_for_selector(".crumb-name")
    pg.locator(".crumb-name").click()
    f = pg.locator("input.crumb-edit")
    check("viewer: clicking the name opens the rename field", f.count() == 1)
    f.fill("renamed in viewer"); f.press("Enter"); pg.wait_for_timeout(1500)
    check("viewer: new name saved and shown", "renamed in viewer" in names(pg) and pg.locator(".crumb-name").inner_text() == "renamed in viewer")
    pg.locator(".viewer-pages").click(position={"x": 5, "y": 5})
    pg.keyboard.press("F2")
    check("viewer: F2 opens the rename field", pg.locator("input.crumb-edit").count() == 1)
    pg.locator("input.crumb-edit").press("Escape")
    b.close()

print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
