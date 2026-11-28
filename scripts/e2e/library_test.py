# Browser test of the library actions (roadmap 3-8) against a local rmfakecloud.
# Needs: python3 + playwright, Chrome. Start the server on :3999 with an empty DATADIR and
# a user tester/testpass (rmfakecloud setuser -u tester -p testpass -a), then: python3 library_test.py
"""End-to-end check of roadmap items 3-8 against a local rmfakecloud."""
import json, sys
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3999"
PDF = b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n"
results = []

def check(name, ok):
    results.append((name, ok))
    print(("PASS " if ok else "FAIL ") + name, flush=True)

def tree(page):
    return page.evaluate("""async () => (await (await fetch('/ui/api/documents')).json())""")

def find(entries, name):
    for e in entries:
        if e["name"] == name:
            return e
        f = find(e.get("children") or [], name)
        if f:
            return f
    return None

def parent_of(entries, name, parent="root"):
    for e in entries:
        if e["name"] == name:
            return parent
        p = parent_of(e.get("children") or [], name, e["id"])
        if p:
            return p
    return None

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    page = b.new_page(viewport={"width": 1400, "height": 900})
    page.on("dialog", lambda d: d.accept())
    page.goto(BASE + "/login")
    page.fill("#username", "tester")
    page.fill("input[type=password]", "testpass")
    page.click("button[type=submit]")
    page.wait_for_url("**/documents**", timeout=10000)

    # data: folders A, B (B inside A), documents d1..d3 in root
    page.evaluate("""async (pdf) => {
      const mk = (name, parentId) => fetch('/ui/api/folders', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({name, parentId})}).then(r => r.json());
      const a = await mk('FolderA', ''); await mk('FolderB', a.ID);
      for (const n of ['d1','d2','d3']) {
        const fd = new FormData(); fd.append('file', new File([pdf], n + '.pdf', {type:'application/pdf'}));
        await fetch('/ui/api/documents/upload', {method:'POST', body: fd});
      }
    }""", PDF.decode("latin1"))
    page.goto(BASE + "/documents")
    page.wait_for_selector("text=d1", timeout=10000)
    t = tree(page)["Entries"]
    check("setup: folders and documents exist", all(find(t, n) for n in ["FolderA", "FolderB", "d1", "d2", "d3"]))

    # item 3: select all
    page.locator(".filelist-header .select-box").click()
    checked = page.locator(".filelist-item input[type=checkbox]:checked").count()
    rows = page.locator(".filelist-item").count()
    check(f"select all ticks every row ({checked}/{rows})", checked == rows and rows >= 4)
    page.locator(".filelist-header .select-box").click()
    check("select all again clears", page.locator(".filelist-item input[type=checkbox]:checked").count() == 0)

    # item 4: click on the checkbox cell (not the box) selects without opening
    row = page.locator(".filelist-item", has_text="d1")
    box = row.locator(".select-box").bounding_box()
    page.mouse.click(box["x"] + 3, box["y"] + 3)
    check("checkbox cell click selects", row.locator("input[type=checkbox]").is_checked())
    check("checkbox cell click does not open the file", "/documents" in page.url and page.locator("text=Page:").count() == 0)

    # item 5: rename with F2
    page.keyboard.press("F2")
    page.locator(".modal input").fill("d1-renamed")
    page.locator(".modal button", has_text="Rename").click()
    page.wait_for_selector("text=d1-renamed", timeout=5000)
    t = tree(page)["Entries"]
    check("rename via F2 keeps the folder", find(t, "d1-renamed") and parent_of(t, "d1-renamed") == "root")

    # item 8 + move dialog: select d2, d3 -> Move to FolderA
    for n in ["d2", "d3"]:
        page.locator(".filelist-item", has_text=n).locator(".select-box").click()
    page.locator("button", has_text="Move to…").click()
    page.locator(".modal [role=option]", has_text="FolderA").click()
    page.locator(".modal button", has_text="Move here").click()
    page.wait_for_timeout(800)
    t = tree(page)["Entries"]
    fa = find(t, "FolderA")["id"]
    check("move dialog moves several items", parent_of(t, "d2") == fa and parent_of(t, "d3") == fa)

    # move dialog does not offer a folder inside the selection
    page.locator(".filelist-item", has_text="FolderA").locator(".select-box").click()
    page.locator("button", has_text="Move to…").click()
    names = page.locator(".modal [role=option]").all_inner_texts()
    check("move dialog hides the folder itself and its subfolders", "FolderA" not in names and "FolderB" not in names)
    page.locator(".modal button", has_text="Cancel").click()
    page.locator(".filelist-item", has_text="FolderA").locator(".select-box").click()

    # item 6: drag d1-renamed onto FolderA row
    page.locator(".filelist-item", has_text="d1-renamed").drag_to(page.locator(".filelist-item", has_text="FolderA"))
    page.wait_for_timeout(800)
    t = tree(page)["Entries"]
    check("drag a row onto a folder row moves it", parent_of(t, "d1-renamed") == fa)

    # drag FolderA onto Trash in the sidebar tree
    page.locator(".filelist-item", has_text="FolderA").drag_to(page.locator("[role=treeitem]", has_text="Trash"))
    page.wait_for_timeout(800)
    t = tree(page)
    check("drag a row onto Trash in the tree", any(e["name"] == "FolderA" for e in t["Trash"]))

    # item 7: restore from trash
    page.locator("[role=treeitem]", has_text="Trash").click()
    page.wait_for_selector(".filelist-item", timeout=5000)
    page.locator(".filelist-item", has_text="FolderA").locator(".select-box").click()
    page.locator("button", has_text="Restore").click()
    page.wait_for_timeout(800)
    t = tree(page)
    check("restore puts the item back in My Files", parent_of(t["Entries"], "FolderA") == "root" and not t["Trash"])

    # trash then delete permanently (folder with contents)
    page.locator("[role=treeitem]", has_text="My Files").click()
    page.wait_for_selector(".filelist-item", timeout=5000)
    page.locator(".filelist-item", has_text="FolderA").locator(".select-box").click()
    page.keyboard.press("Delete")
    page.wait_for_timeout(800)
    check("Delete key moves to the trash", any(e["name"] == "FolderA" for e in tree(page)["Trash"]))
    page.locator("[role=treeitem]", has_text="Trash").click()
    page.wait_for_selector(".filelist-item", timeout=5000)
    page.locator("button", has_text="Empty trash").click()
    page.wait_for_timeout(1500)
    t = tree(page)
    check("empty trash deletes the folder and its contents", not t["Trash"] and not find(t["Entries"], "d2") and not find(t["Entries"], "FolderB"))

    # tree to tree: drag a document onto a folder inside the sidebar
    page.evaluate("""async (pdf) => {
      await fetch('/ui/api/folders', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({name:'TreeTarget', parentId:''})});
      const fd = new FormData(); fd.append('file', new File([pdf], 'treedoc.pdf', {type:'application/pdf'}));
      await fetch('/ui/api/documents/upload', {method:'POST', body: fd});
    }""", PDF.decode("latin1"))
    page.goto(BASE + "/documents")
    page.wait_for_selector("[role=treeitem]:has-text('My Files')", timeout=5000)
    if page.locator("[role=treeitem]", has_text="treedoc").count() == 0:
        page.locator("[role=treeitem]", has_text="My Files").click()
    page.wait_for_selector("[role=treeitem]:has-text('treedoc')", timeout=5000)
    page.locator("[role=treeitem]", has_text="treedoc").drag_to(page.locator("[role=treeitem]", has_text="TreeTarget"))
    page.wait_for_timeout(800)
    t = tree(page)["Entries"]
    check("drag inside the tree moves a document into a folder", parent_of(t, "treedoc") == find(t, "TreeTarget")["id"])

    pass
    b.close()

failed = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(failed)}/{len(results)} passed")
sys.exit(1 if failed else 0)
