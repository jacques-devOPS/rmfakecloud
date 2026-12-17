// Design DC, step DC2 (docs/rebuild-plan.md): for a notebook the viewer asks for the page
// list, then only for the pages it shows, each as its own small PDF (a display copy); it
// never loads the export, the one PDF compiled from all the pages. Every other document
// is loaded as before.
const { test, expect } = require("@playwright/test");

const { login, row, inFolder, uploadPdf, pdfPages, rmdocWithPages, n, perTest } = require("./helpers");

perTest();

const pageArea = (page) => page.getByTestId("viewer-page");
const pageBox = (page) => page.getByRole("textbox", { name: "Page" });
const slot = (page, k) => pageArea(page).locator(`[data-page="${k}"]`);
const FAILED = "This page could not be shown";

// six pages of five different sizes (points): 447 x 596, 516 x 688, 475 x 596, 445 x 594
// (a firmware 2.x page), typed text, 447 x 596
const SIX = ["ballpoint_all_colours.rm", "a2252521-4421-41ba-b3cb-e69a8d6f76d9.rm", "Color_and_tool_v3.14.4.rm", "test_v5.rm", "Bold_Heading_Bullet_Normal.rm", "marker_and_brush.rm"];

async function view(page, name) {
  await page.getByRole("button", { name: "View", exact: true }).click();
  const menu = page.getByRole("menu", { name: "View" });
  await menu.getByRole("menuitemradio", { name }).or(menu.getByRole("menuitemcheckbox", { name })).or(menu.getByRole("menuitem", { name })).first().click();
}

async function uploadNotebook(page, name, rmFiles) {
  const archive = rmdocWithPages(name, rmFiles);
  await page.locator('input[type="file"]').setInputFiles([{ name: `${name}.rmdoc`, mimeType: "application/zip", buffer: archive }]);
  await expect(row(page, name)).toBeVisible();
  return archive;
}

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

// the viewer has stopped asking: nothing new for half a second
async function settled(page, asked) {
  let before = -1;
  await expect(async () => {
    const now = asked.length;
    const same = now === before;
    before = now;
    expect(same).toBe(true);
  }).toPass({ intervals: [500] });
}

test("One page: the page list, the page shown, then the pages next to it; never the export", async ({ page }, info) => {
  await login(page);
  await inFolder(page, n("G1"));
  const name = n("six");
  const archive = await uploadNotebook(page, name, SIX);
  const asked = watch(page, archive);
  const t0 = Date.now();
  await row(page, name).getByText(name).click();
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  // the time from the click to the first page, kept in the report (design DC2)
  info.annotations.push({ type: "time to first page (ms)", description: String(Date.now() - t0) });
  await expect(pageBox(page)).toHaveValue("1");
  await expect(page.getByText("/ 6")).toBeVisible();
  await settled(page, asked);
  expect(asked).not.toContain("export");
  expect(asked.filter((a) => a === "list")).toHaveLength(1);
  // page 1 is shown; page 2 is asked for ahead, after page 1 (there is no page before)
  expect(pagesAsked(asked)).toEqual([1, 2]);
  expect(asked.indexOf(1)).toBeLessThan(asked.indexOf(2));
  // a page turn: page 2 is already in the browser; page 3 is asked for ahead
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(slot(page, 2).locator("canvas")).toBeVisible();
  await settled(page, asked);
  expect(pagesAsked(asked)).toEqual([1, 2, 3]);
});

test("Two pages: the two pages shown, then the pair after; sizes from the page list", async ({ page }) => {
  await login(page);
  await inFolder(page, n("G2"));
  const name = n("six");
  const archive = await uploadNotebook(page, name, SIX);
  await open(page, name);
  await view(page, "Two pages");
  await expect(slot(page, 2).locator("canvas")).toBeVisible();
  await page.getByRole("button", { name: "Back to the folder" }).click();
  const asked = watch(page, archive);
  await open(page, name);
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await expect(slot(page, 2).locator("canvas")).toBeVisible();
  await settled(page, asked);
  expect(asked).not.toContain("export");
  expect(pagesAsked(asked)).toEqual([1, 2, 3, 4]);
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
  const archive = await uploadNotebook(page, name, SIX);
  await open(page, name);
  await view(page, "Continuous");
  await view(page, "Width");
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await page.getByRole("button", { name: "Back to the folder" }).click();
  const asked = watch(page, archive);
  await open(page, name);
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await settled(page, asked);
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
  const archive = await uploadNotebook(page, name, SIX);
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
  const archive = await uploadNotebook(page, name, SIX);
  const asked = watch(page, archive);
  await open(page, name);
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await pageBox(page).fill("5");
  await pageBox(page).press("Enter");
  await expect(slot(page, 5).locator("canvas")).toBeVisible();
  // page 5 holds typed text: it can be selected (#159)
  await expect(slot(page, 5).locator(".textLayer span").first()).toBeAttached();
  await settled(page, asked);
  expect(asked).not.toContain("export");
  expect(pagesAsked(asked)).toEqual([1, 2, 4, 5, 6]);
});

test("a notebook opens at its last page read, without asking for page 1", async ({ page }) => {
  await login(page);
  await inFolder(page, n("G6"));
  const name = n("six");
  const archive = await uploadNotebook(page, name, SIX);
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
  await settled(page, asked);
  expect(asked).not.toContain("export");
  // page 4 first, then the page after and the page before
  expect(pagesAsked(asked)).toEqual([3, 4, 5]);
  expect(asked.filter((a) => typeof a === "number")[0]).toBe(4);
});

test("page thumbnails: one per page, drawn from the same pages", async ({ page }) => {
  await login(page);
  await inFolder(page, n("G7"));
  const name = n("six");
  const archive = await uploadNotebook(page, name, SIX);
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
  const archive = await uploadNotebook(page, name, ["ballpoint_all_colours.rm", bad, "marker_and_brush.rm"]);
  const asked = watch(page, archive);
  await open(page, name);
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  const list = (await pageList(page, archive)).pages;
  expect(list[1].unreadable).toBe(true);
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(slot(page, 2).getByRole("alert")).toHaveText(FAILED);
  await expect(slot(page, 2).locator("canvas")).toHaveCount(0);
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(slot(page, 3).locator("canvas")).toBeVisible();
  // side by side: the readable page beside the line
  await view(page, "Two pages");
  await pageBox(page).fill("1");
  await pageBox(page).press("Enter");
  await expect(slot(page, 1).locator("canvas")).toBeVisible();
  await expect(slot(page, 2).getByRole("alert")).toHaveText(FAILED);
  await settled(page, asked);
  // a page the list marks as unreadable is not asked for
  expect(pagesAsked(asked)).not.toContain(2);
  expect(asked).not.toContain("export");
});

test("a page the server cannot give shows the line; the next page is still shown", async ({ page }) => {
  await login(page);
  await inFolder(page, n("G9"));
  const name = n("six");
  const archive = await uploadNotebook(page, name, SIX);
  await page.route(`**/documents/${archive.docId}/pages/${archive.pageIds[0]}?*`, (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "the page could not be loaded" }) }));
  await open(page, name);
  await expect(slot(page, 1).getByRole("alert")).toHaveText(FAILED);
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(slot(page, 2).locator("canvas")).toBeVisible();
});

test("a page that changed since the list was sent: the list is asked for again and the page shown", async ({ page }) => {
  await login(page);
  await inFolder(page, n("G10"));
  const name = n("six");
  const archive = await uploadNotebook(page, name, SIX);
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
  const archive = await uploadNotebook(page, name, ["ballpoint_all_colours.rm", null, "marker_and_brush.rm"]);
  const asked = watch(page, archive);
  await open(page, name);
  await expect(page.getByText("/ 3")).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(slot(page, 2).locator("canvas")).toBeVisible();
  await expect(slot(page, 2).getByRole("alert")).toHaveCount(0);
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
