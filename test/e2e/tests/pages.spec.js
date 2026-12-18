// Design DC, step DC2 (docs/rebuild-plan.md): for a notebook the viewer asks for the page
// list, then only for the pages it shows, each as its own small PDF (a display copy); it
// never loads the export, the one PDF compiled from all the pages. Every other document
// is loaded as before.
const { test, expect } = require("@playwright/test");

const { login, row, inFolder, uploadPdf, uploadRmdoc, pdfPages, n, perTest, pageArea, pageBox, slot, sideways, selected, view } = require("./helpers");

perTest();

const FAILED = "This page could not be shown";

// six pages of five different sizes (points): 447 x 596, 516 x 688, 475 x 596, 445 x 594
// (a firmware 2.x page), typed text, 447 x 596
const SIX = ["ballpoint_all_colours.rm", "a2252521-4421-41ba-b3cb-e69a8d6f76d9.rm", "Color_and_tool_v3.14.4.rm", "test_v5.rm", "Bold_Heading_Bullet_Normal.rm", "marker_and_brush.rm"];

// what the viewer asks the server about one document: "list" (the page list), "export"
// (the whole document as one PDF), or the number of a page asked for on its own
function watch(page, archive) {
  const asked = [];
  page.on("request", (r) => {
    const m = new RegExp(`/ui/api/documents/${archive.docId}(/pages(/([0-9a-f-]+))?)?(\\?|$)`).exec(r.url());
    if (!m || r.method() !== "GET") return;
    asked.push(m[3] ? archive.pageIds.indexOf(m[3]) + 1 : m[1] ? "list" : "export");
  });
  return asked;
}
const pagesAsked = (asked) => [...new Set(asked.filter((a) => typeof a === "number"))].sort((a, b) => a - b);

// the page list as the server gives it
const pageList = (page, archive) =>
  page.evaluate((id) => fetch(`/ui/api/documents/${id}/pages`).then((r) => r.json()), archive.docId);

async function open(page, name) {
  await row(page, name).getByText(name).click();
  await expect(pageBox(page)).toBeEnabled();
}

test("One page: the page list, the page shown, then the pages next to it; never the export", async ({ page }, info) => {
  await login(page);
  await inFolder(page, n("G1"));
  const name = n("six");
  const archive = await uploadRmdoc(page, name, SIX);
  const asked = watch(page, archive);
  const t0 = Date.now();
  await row(page, name).getByText(name).click();
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  // the time from the click to the first page, kept in the report (design DC2)
  info.annotations.push({ type: "time to first page (ms)", description: String(Date.now() - t0) });
  await expect(pageBox(page)).toHaveValue("1");
  await expect(page.getByText("/ 6")).toBeVisible();
  // page 1 is shown; page 2 is asked for ahead, after page 1 (there is no page before)
  await expect.poll(() => pagesAsked(asked)).toEqual([1, 2]);
  expect(asked).not.toContain("export");
  expect(asked.filter((a) => a === "list")).toHaveLength(1);
  expect(asked.indexOf(1)).toBeLessThan(asked.indexOf(2));
  // a page turn: page 2 is already in the browser; page 3 is asked for ahead
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(slot(page, 2).locator("canvas")).toBeVisible();
  await expect.poll(() => pagesAsked(asked)).toEqual([1, 2, 3]);
});

test("Two pages: the two pages shown, then the pair after; sizes from the page list", async ({ page }) => {
  await login(page);
  await inFolder(page, n("G2"));
  const name = n("six");
  const archive = await uploadRmdoc(page, name, SIX);
  await open(page, name);
  await view(page, "Two pages");
  await expect(slot(page, 2).locator("canvas")).toBeVisible();
  await page.getByRole("button", { name: "Back to the folder" }).click();
  const asked = watch(page, archive);
  await open(page, name);
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await expect(slot(page, 2).locator("canvas")).toBeVisible();
  await expect.poll(() => pagesAsked(asked)).toEqual([1, 2, 3, 4]);
  expect(asked).not.toContain("export");
  // one zoom for both pages: their boxes are in the proportion of the list's sizes
  const list = (await pageList(page, archive)).pages;
  const [a, b] = [await slot(page, 1).boundingBox(), await slot(page, 2).boundingBox()];
  expect(a.width / b.width).toBeCloseTo(list[0].width / list[1].width, 1);
  expect(a.height / b.height).toBeCloseTo(list[0].height / list[1].height, 1);
  expect(b.height / b.width).toBeCloseTo(list[1].height / list[1].width, 1);
});

test("Continuous: every page has its box from the list; only the pages near the window are asked for", async ({ page }) => {
  await login(page);
  await inFolder(page, n("G3"));
  const name = n("six");
  const archive = await uploadRmdoc(page, name, SIX);
  await open(page, name);
  await view(page, "Continuous");
  await view(page, "Width");
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await page.getByRole("button", { name: "Back to the folder" }).click();
  const asked = watch(page, archive);
  await open(page, name);
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await expect(slot(page, 2).locator("canvas")).toBeVisible();
  expect(asked).not.toContain("export");
  // six boxes, in the proportions of the page list, before most pages have been asked for
  const list = (await pageList(page, archive)).pages;
  for (let k = 1; k <= 6; k++) {
    const box = await slot(page, k).boundingBox();
    expect(box.height / box.width, `page ${k}`).toBeCloseTo(list[k - 1].height / list[k - 1].width, 1);
  }
  const first = await slot(page, 1).boundingBox();
  const second = await slot(page, 2).boundingBox();
  expect(first.width / second.width).toBeCloseTo(list[0].width / list[1].width, 1);
  expect(pagesAsked(asked)).not.toContain(6);
  // scrolling to the end asks for the last page
  await pageArea(page).evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(slot(page, 6).locator("canvas")).toBeVisible();
  expect(pagesAsked(asked)).toContain(6);
});

test("each fit keeps the page's own proportions", async ({ page }) => {
  await login(page);
  await inFolder(page, n("G4"));
  const name = n("six");
  const archive = await uploadRmdoc(page, name, SIX);
  await open(page, name);
  await pageBox(page).fill("2");
  await pageBox(page).press("Enter");
  await expect(slot(page, 2).locator("canvas")).toBeVisible();
  const list = (await pageList(page, archive)).pages;
  for (const fit of ["Whole page", "Width", "Height", "Tablet size (100 %)"]) {
    await view(page, fit);
    await expect(async () => {
      const box = await slot(page, 2).boundingBox();
      const canvas = await slot(page, 2).locator("canvas").boundingBox();
      expect(box.height / box.width, fit).toBeCloseTo(list[1].height / list[1].width, 1);
      // the drawn page fills its box
      expect(Math.abs(canvas.width - box.width), fit).toBeLessThanOrEqual(2);
      expect(Math.abs(canvas.height - box.height), fit).toBeLessThanOrEqual(2);
    }).toPass();
  }
});

test("a page number typed in the page box shows that page, with its text", async ({ page }) => {
  await login(page);
  await inFolder(page, n("G5"));
  const name = n("six");
  const archive = await uploadRmdoc(page, name, SIX);
  const asked = watch(page, archive);
  await open(page, name);
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await pageBox(page).fill("5");
  await pageBox(page).press("Enter");
  await expect(slot(page, 5).locator("canvas")).toBeVisible();
  // page 5 holds typed text: it can be selected (#159)
  await expect(slot(page, 5).locator(".textLayer span").first()).toBeAttached();
  await expect.poll(() => pagesAsked(asked)).toEqual([1, 2, 4, 5, 6]);
  expect(asked).not.toContain("export");
});

test("a notebook opens at its last page read, without asking for page 1", async ({ page }) => {
  await login(page);
  await inFolder(page, n("G6"));
  const name = n("six");
  const archive = await uploadRmdoc(page, name, SIX);
  await open(page, name);
  const saved = page.waitForResponse((r) => r.request().method() === "PUT" && r.url().endsWith("/position") && r.request().postData() === JSON.stringify({ page: 4 }));
  await pageBox(page).fill("4");
  await pageBox(page).press("Enter");
  await expect(slot(page, 4).locator("canvas")).toBeVisible();
  await saved;
  await page.getByRole("button", { name: "Back to the folder" }).click();
  const asked = watch(page, archive);
  await open(page, name);
  await expect(slot(page, 4).locator("canvas")).toBeVisible();
  await expect(pageBox(page)).toHaveValue("4");
  // page 4 first, then the page after and the page before
  await expect.poll(() => pagesAsked(asked)).toEqual([3, 4, 5]);
  expect(asked).not.toContain("export");
  expect(asked.filter((a) => typeof a === "number")[0]).toBe(4);
});

test("page thumbnails: one per page, drawn from the same pages", async ({ page }) => {
  await login(page);
  await inFolder(page, n("G7"));
  const name = n("six");
  const archive = await uploadRmdoc(page, name, SIX);
  const asked = watch(page, archive);
  await open(page, name);
  await view(page, "Thumbnails");
  const thumbs = page.getByTestId("viewer-thumbnails");
  await expect(thumbs.getByRole("button")).toHaveCount(6);
  await expect(thumbs.locator('[data-page="1"] canvas')).toBeVisible();
  // a thumbnail has no text layer
  await expect(thumbs.locator(".textLayer")).toHaveCount(0);
  await thumbs.getByRole("button", { name: "Page 3" }).click();
  await expect(slot(page, 3).locator("canvas")).toBeVisible();
  await expect(pageBox(page)).toHaveValue("3");
  expect(asked).not.toContain("export");
});

test("a page that cannot be read shows a line in its place; the other pages are shown", async ({ page }) => {
  await login(page);
  await inFolder(page, n("G8"));
  const name = n("damaged");
  // the second page's file is in a format no reader knows
  const bad = Buffer.concat([Buffer.from("reMarkable .lines file, version=9          "), Buffer.alloc(64)]);
  const archive = await uploadRmdoc(page, name, ["ballpoint_all_colours.rm", bad, "marker_and_brush.rm"]);
  const asked = watch(page, archive);
  await open(page, name);
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  const list = (await pageList(page, archive)).pages;
  expect(list[1].unreadable).toBe(true);
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(slot(page, 2).getByText(FAILED)).toBeVisible();
  await expect(slot(page, 2).locator("canvas")).toHaveCount(0);
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(slot(page, 3).locator("canvas")).toBeVisible();
  // side by side: the readable page beside the line
  await view(page, "Two pages");
  await pageBox(page).fill("1");
  await pageBox(page).press("Enter");
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await expect(slot(page, 2).getByText(FAILED)).toBeVisible();
  // a page the list marks as unreadable is not asked for
  expect(pagesAsked(asked)).not.toContain(2);
  expect(asked).not.toContain("export");
});

test("a page the server cannot give shows the line; the next page is still shown", async ({ page }) => {
  await login(page);
  await inFolder(page, n("G9"));
  const name = n("six");
  const archive = await uploadRmdoc(page, name, SIX);
  await page.route(`**/documents/${archive.docId}/pages/${archive.pageIds[0]}?*`, (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "the page could not be loaded" }) }));
  await open(page, name);
  await expect(slot(page, 1).getByText(FAILED)).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(slot(page, 2).locator("canvas")).toBeVisible();
});

test("a page that changed since the list was sent: the list is asked for again and the page shown", async ({ page }) => {
  await login(page);
  await inFolder(page, n("G10"));
  const name = n("six");
  const archive = await uploadRmdoc(page, name, SIX);
  // the first page list the viewer gets is out of date for page 1, as when the tablet
  // wrote on that page just after the list was sent: the server then answers "changed"
  // (409) for the page, and the viewer must ask for the list again
  let lists = 0;
  await page.route(`**/documents/${archive.docId}/pages`, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    if (lists++ === 0) body.pages[0].version = "0000000000000000";
    await route.fulfill({ response, json: body });
  });
  const refused = page.waitForResponse((r) => r.url().includes(`/pages/${archive.pageIds[0]}?v=0000000000000000`) && r.status() === 409);
  const asked = watch(page, archive);
  await open(page, name);
  await refused;
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  expect(asked.filter((a) => a === "list")).toHaveLength(2);
  expect(asked).not.toContain("export");
});

test("a notebook with a page that has nothing written on it", async ({ page }) => {
  await login(page);
  await inFolder(page, n("G11"));
  const name = n("empty page");
  const archive = await uploadRmdoc(page, name, ["ballpoint_all_colours.rm", null, "marker_and_brush.rm"]);
  const asked = watch(page, archive);
  await open(page, name);
  await expect(page.getByText("/ 3")).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(slot(page, 2).locator("canvas")).toBeVisible();
  await expect(slot(page, 2).getByText(FAILED)).toHaveCount(0);
  expect(asked).not.toContain("export");
});

test("a PDF is loaded as before: the export, no page asked for on its own", async ({ page }) => {
  await login(page);
  await inFolder(page, n("G12"));
  const name = n("paper");
  await uploadPdf(page, name, pdfPages(3, () => 300, () => 400));
  const urls = [];
  page.on("request", (r) => urls.push(r.url()));
  await open(page, name);
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await expect(page.getByText("/ 3")).toBeVisible();
  expect(urls.filter((u) => /\/documents\/[^/]+\/pages\//.test(u))).toHaveLength(0);
  expect(urls.filter((u) => /\/ui\/api\/documents\/[0-9a-f-]{36}$/.test(u)).length).toBeGreaterThan(0);
});

test("a page asked ahead is taken from the browser on the page turn", async ({ page, browserName }) => {
  // what the browser takes from its own cache is seen only through Chromium's tools
  test.skip(browserName !== "chromium", "read through Chromium's tools");
  await login(page);
  await inFolder(page, n("G13"));
  const name = n("six");
  const archive = await uploadRmdoc(page, name, SIX);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  const second = new Set(); // requests for page 2
  const fromServer = new Set();
  const fromBrowser = new Set();
  cdp.on("Network.requestWillBeSent", (e) => { if (e.request.url.includes(`/pages/${archive.pageIds[1]}?`)) second.add(e.requestId); });
  cdp.on("Network.requestServedFromCache", (e) => { if (second.has(e.requestId)) fromBrowser.add(e.requestId); });
  cdp.on("Network.responseReceived", (e) => {
    if (!second.has(e.requestId)) return;
    (e.response.fromDiskCache ? fromBrowser : fromServer).add(e.requestId);
  });
  await open(page, name);
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await expect.poll(() => fromServer.size).toBe(1); // page 2, asked ahead
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(slot(page, 2).locator("canvas")).toBeVisible();
  await expect.poll(() => fromBrowser.size).toBeGreaterThanOrEqual(1);
  expect(fromServer.size).toBe(1);
});

for (const layout of ["Two pages", "Continuous"]) {
  test(`${layout}: Width fits the widest page from the page list, no sideways scroll (#169)`, async ({ page }) => {
    await login(page);
    await inFolder(page, n(`G14 ${layout}`));
    const name = n("six");
    // page 2 is wider than page 1 (SIX): a fit worked out from page 1 alone would overflow
    await uploadRmdoc(page, name, SIX);
    await open(page, name);
    await view(page, layout);
    await view(page, "Width");
    await expect(slot(page, 2).locator("canvas")).toBeVisible();
    await expect.poll(() => sideways(page)).toBeLessThanOrEqual(1);
  });
}

test("a turned page keeps the list's proportions, turned, and fills its box", async ({ page }) => {
  await login(page);
  await inFolder(page, n("G15"));
  const name = n("six");
  const archive = await uploadRmdoc(page, name, SIX);
  await open(page, name);
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  const list = (await pageList(page, archive)).pages;
  await view(page, "Rotate");
  await expect(async () => {
    const box = await slot(page, 1).boundingBox();
    const canvas = await slot(page, 1).locator("canvas").boundingBox();
    expect(box.width / box.height).toBeCloseTo(list[0].height / list[0].width, 1);
    expect(Math.abs(canvas.width - box.width)).toBeLessThanOrEqual(2);
    expect(Math.abs(canvas.height - box.height)).toBeLessThanOrEqual(2);
  }).toPass();
});

test("Continuous: Select all takes the text of every page drawn, across pages", async ({ page }) => {
  await login(page);
  await inFolder(page, n("G16"));
  const name = n("typed");
  // typed text on pages 1 and 3, a drawing between them
  await uploadRmdoc(page, name, ["Accents_plain.rm", "ballpoint_all_colours.rm", "Bold_Heading_Bullet_Normal.rm"]);
  await open(page, name);
  await view(page, "Continuous");
  await view(page, "Whole page");
  // page 2 at the top: pages 1 and 3 are near enough to be drawn
  await pageArea(page).evaluate((el) => el.scrollTo(0, el.querySelector('[data-page="2"]').offsetTop));
  const texts = [];
  for (const k of [1, 3]) {
    const layer = slot(page, k).locator(".textLayer");
    await expect(layer.locator("span").first()).toBeAttached();
    texts.push((await layer.innerText()).replace(/\s+/g, " ").trim().slice(0, 20));
  }
  await pageArea(page).click();
  await page.keyboard.press("ControlOrMeta+A");
  const all = await selected(page);
  for (const t of texts) expect(all).toContain(t);
});

test("a page still changed after the list was asked for again shows the line; the list is asked for once more only", async ({ page }) => {
  await login(page);
  await inFolder(page, n("G17"));
  const name = n("six");
  const archive = await uploadRmdoc(page, name, SIX);
  // every page list is out of date for page 1, each time with another version, as when
  // the tablet keeps writing on that page: the server always answers "changed"
  let lists = 0;
  await page.route(`**/documents/${archive.docId}/pages`, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.pages[0].version = String(lists++).padStart(16, "0");
    await route.fulfill({ response, json: body });
  });
  // the page is refused twice: on the first list, then on the list asked for again
  let refusals = 0;
  page.on("response", (r) => { if (r.url().includes(`/pages/${archive.pageIds[0]}?`) && r.status() === 409) refusals++; });
  const asked = watch(page, archive);
  await open(page, name);
  await expect.poll(() => refusals).toBe(2);
  await expect(slot(page, 1).getByText(FAILED)).toBeVisible();
  // the other pages are not affected; by the time page 2 is drawn (its own request), a
  // third list asked for after the second refusal would have been seen
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(slot(page, 2).locator("canvas")).toBeVisible();
  // (page 1 is now asked ahead, as the page before, and refused again: a plain request
  // that asks for no list)
  expect(asked.filter((a) => a === "list")).toHaveLength(2);
});
