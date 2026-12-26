// Plan step PP (#283): what the viewer draws first, a page's last drawing staying while
// it is drawn again, and thumbnails drawn once. On a made-up document whose pages are
// heavy to draw (heavyPdf, helpers.js), so that the order shows.
//
// Each check reads the page in a way that holds for the code before too (a thumbnail
// drawn: its image, or its canvas shown), so each was seen to fail on it. What a person
// sees while a page is drawn again is read from the screen's own dots (a screenshot): a
// canvas can be in the page and still be covered.
const { test, expect } = require("@playwright/test");
const { login, row, inFolder, uploadPdf, uploadRmdoc, heavyPdf, n, perTest, pageArea, pageBox, slot, drawing, view } = require("./helpers");

perTest();
test.use({ viewport: { width: 1600, height: 900 } });
// the document is heavy on purpose, and WebKit draws it several times slower than Chrome
test.describe.configure({ timeout: 90000 });

const PAGES = 60;
const HEAVY = heavyPdf(PAGES);
// three pages that take long to draw (60,000 pen strokes each): long enough to look at
// the screen while one is drawn
const SLOW = heavyPdf(3, 60000);
// a notebook of six pages, shown page by page (the files of pages.spec.js)
const SIX = ["ballpoint_all_colours.rm", "a2252521-4421-41ba-b3cb-e69a8d6f76d9.rm", "Color_and_tool_v3.14.4.rm", "test_v5.rm", "Bold_Heading_Bullet_Normal.rm", "marker_and_brush.rm"];
const FAILED = "This page could not be shown";

// a layout from the lab with Thumbnails in a row under the pages, small: some fifty
// thumbnails are near the window at once
const ROW = {
  format: "rmfakecloud-ui-lab/3",
  tree: { d: "col", c: [
    { bar: ["brand", "documents", "integrations", "connect", "screenshare", "admin", "account"] },
    { d: "row", c: [{ p: "side" }, { d: "col", c: [{ p: "crumbs" }, { bar: ["thumbs", "prev", "page", "count", "next", "zoom", "rotate"] }, { p: "pages" }, { p: "thumbs" }] }] },
  ] },
  size: { side: 220, thumbs: 60, props: 240 },
  groups: { fit: "zoom", layout: "count", rotate: "button", thumbs: "button", props: "button" },
  align: {},
  theme: {},
};

// a heavy document open at the fit Width, with `preset` in use (none: the default layout)
async function openHeavy(page, preset, pdf = HEAVY) {
  await login(page);
  // always said: the account keeps the layout last used, and the tests share an account
  await page.evaluate((p) => localStorage.setItem("rmfakecloud.layout", JSON.stringify(p ? { use: "lab", preset: p, pending: true } : { use: "default", pending: true })), preset || null);
  await page.reload();
  await inFolder(page, n("PP"));
  const name = n("pp-heavy");
  await uploadPdf(page, name, pdf);
  await row(page, name).getByText(name).click();
  await expect(pageBox(page)).toBeEnabled();
  if (preset) {
    await page.getByTestId("layout-toolbar").locator(".dropdown-toggle", { hasText: "%" }).first().click();
    await page.locator(".dropdown-menu.show").getByText("Width", { exact: true }).first().click();
  } else {
    await view(page, "Width");
  }
  await expect(drawing(page, 1)).toBeVisible();
  await readers(page);
}
// what the checks read in the page
async function readers(page) {
  await page.evaluate(() => {
    const area = () => document.querySelector('[data-testid="viewer-page"]');
    const shownCanvas = (c) => c.width > 0 && getComputedStyle(c).visibility !== "hidden";
    // thumbnails: how many are wanted (near the window) and how many are drawn
    window.thumbs = () => {
      const t = document.querySelector('[data-testid="viewer-thumbnails"]');
      if (!t) return { wanted: 0, drawn: 0 };
      const boxes = [...t.querySelectorAll('[data-testid="thumb-box"]')];
      // drawn: its picture is held (the box says so at once; its image is on screen a
      // moment later), or, in the code before, its canvas is shown
      const drawn = boxes.filter((b) => b.querySelector('[data-picture="drawn"]') || [...b.querySelectorAll("canvas")].some(shownCanvas)).length;
      const wanted = boxes.filter((b) => b.querySelector("img, canvas, [data-picture]")).length;
      return { wanted, drawn };
    };
    // is page k's thumbnail drawn
    window.thumbDrawn = (k) => {
      const b = document.querySelector(`[data-testid="viewer-thumbnails"] [data-page="${k}"]`);
      return !!b && ([...b.querySelectorAll("img")].some((i) => i.complete && i.naturalWidth > 0) || [...b.querySelectorAll("canvas")].some(shownCanvas));
    };
    // every drawing, of a page or of a thumbnail's picture, starts by taking a canvas to
    // draw on: `window.canvases` counts them from the last time it was set to 0
    window.canvases = 0;
    const take = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(...args) {
      window.canvases++;
      return take.apply(this, args);
    };
    // Watches the page area from now until the page shown has been drawn again (a new
    // canvas, hidden while it is drawn, then shown), frame by frame. Answers with:
    // blank: frames in which the page area held no drawing at all (what is painted is
    // read from a screenshot, `whiteWhileDrawn`);
    // unheld: frames in which a page was being drawn (a hidden canvas) with no turn held;
    // most: the most drawings a page's box held at once;
    // off: how far (px) a page's last drawing, while it stayed over the new one, was
    // from filling the page's box;
    // before, after: thumbnails drawn when the page's new drawing began and when it was done.
    window.watchPage = (limit = 20000) => new Promise((done) => {
      const start = performance.now();
      const first = new Set(area().querySelectorAll("canvas"));
      let began = null, blank = 0, most = 0, frames = 0, off = 0, unheld = 0;
      const tick = () => {
        const all = [...area().querySelectorAll("canvas")];
        frames++;
        if (!all.some(shownCanvas)) blank++;
        if (all.some((c) => getComputedStyle(c).visibility === "hidden") && !area().querySelector("[data-drawing]")) unheld++;
        for (const box of area().querySelectorAll("[data-page]")) {
          const inBox = box.querySelectorAll("canvas");
          most = Math.max(most, inBox.length);
          if (inBox.length > 1) {
            const a = inBox[0].getBoundingClientRect(), b = box.getBoundingClientRect();
            off = Math.max(off, Math.abs(a.left - b.left), Math.abs(a.top - b.top), Math.abs(a.right - b.right), Math.abs(a.bottom - b.bottom));
          }
        }
        const fresh = all.filter((c) => !first.has(c));
        if (fresh.length && began === null) began = window.thumbs().drawn;
        if (fresh.length && fresh.every(shownCanvas) && !area().querySelector("[data-drawing]")) {
          return done({ ok: true, blank, unheld, most, off, frames, before: began, after: window.thumbs().drawn, wanted: window.thumbs().wanted });
        }
        if (performance.now() - start > limit) return done({ ok: false, blank, unheld, most, off, frames });
        return requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    // the most thumbnail pictures being drawn at once, from now on
    window.mostAtOnce = 0;
    const count = () => {
      window.mostAtOnce = Math.max(window.mostAtOnce, document.querySelectorAll('[data-picture="drawing"]').length);
      requestAnimationFrame(count);
    };
    requestAnimationFrame(count);
  });
}
const folders = (page) => page.getByRole("button", { name: "Folders", exact: true });
const thumbsPart = (page) => page.getByTestId("viewer-thumbnails");
const thumbs = (page) => page.evaluate(() => window.thumbs());
// Thumbnails are being drawn: the first is done. If none is after 20 s, the failure says
// what the page was doing (seen once on GitHub, in Chrome, and not explained: no thumbnail
// within 5 s of opening Thumbnails).
const firstThumbnail = async (page) => {
  try {
    await expect.poll(async () => (await thumbs(page)).drawn, { timeout: 20000 }).toBeGreaterThanOrEqual(1);
  } catch (error) {
    const state = await page.evaluate(() => {
      const area = document.querySelector('[data-testid="viewer-page"]'), part = document.querySelector('[data-testid="viewer-thumbnails"]');
      const count = (what) => (part ? part.querySelectorAll(what).length : null);
      return {
        pageBeingDrawn: !!area.querySelector("[data-drawing]"),
        pageCanvases: [...area.querySelectorAll("canvas")].map((c) => `${c.width}x${c.height} ${getComputedStyle(c).visibility}`),
        thumbnailsOpen: !!part, thumbnails: count("button"), waiting: count('[data-picture="waiting"]'), drawing: count('[data-picture="drawing"]'),
        drawn: count('[data-picture="drawn"]'), failed: count('[data-picture="failed"]'), mostAtOnce: window.mostAtOnce,
      };
    });
    throw new Error(`no thumbnail was drawn within 20 s of opening Thumbnails. The page: ${JSON.stringify(state)}`);
  }
};
// every thumbnail near the window is drawn
const allDrawn = async (page) => {
  await expect.poll(async () => {
    const t = await thumbs(page);
    return t.wanted > 0 && t.drawn === t.wanted;
  }, { timeout: 60000 }).toBe(true);
};

// Does `act` (it makes the page shown be drawn again), takes a screenshot of the page's
// box while the new drawing is under way, and answers with the share of that box that is
// plain white. The made-up pages are grey with dark strokes: a page that shows its
// picture has next to no plain white, an empty page is all white. The drawing is known to
// be under way when a canvas of the page area is hidden before and after the screenshot;
// if it ended meanwhile, `act` is done again.
async function whiteWhileDrawn(page, act) {
  const drawingNow = () => page.evaluate(() => [...document.querySelectorAll('[data-testid="viewer-page"] canvas')].some((c) => getComputedStyle(c).visibility === "hidden"));
  for (let tries = 0; tries < 5; tries++) {
    await act();
    await expect.poll(drawingNow, { intervals: [10], timeout: 20000 }).toBe(true);
    // the part of the page's box that is on screen
    const clip = await page.evaluate(() => {
      const a = document.querySelector('[data-testid="viewer-page"]').getBoundingClientRect();
      const b = document.querySelector('[data-testid="viewer-page"] [data-page]').getBoundingClientRect();
      const x = Math.max(a.left, b.left, 0), y = Math.max(a.top, b.top, 0);
      return { x: x + 4, y: y + 4, width: Math.min(a.right, b.right, innerWidth) - x - 8, height: Math.min(a.bottom, b.bottom, innerHeight) - y - 8 };
    });
    const shot = await page.screenshot({ clip });
    if (!(await drawingNow())) {
      // the drawing ended before the screenshot: wait for it, then once more
      await expect(page.locator("[data-drawing]")).toHaveCount(0);
      continue;
    }
    return page.evaluate(async (png) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const c = document.createElement("canvas");
      c.width = image.naturalWidth;
      c.height = image.naturalHeight;
      const ctx = c.getContext("2d");
      ctx.drawImage(image, 0, 0);
      const dots = ctx.getImageData(0, 0, c.width, c.height).data;
      let white = 0;
      for (let i = 0; i < dots.length; i += 4) if (dots[i] > 250 && dots[i + 1] > 250 && dots[i + 2] > 250) white++;
      return white / (dots.length / 4);
    }, shot.toString("base64"));
  }
  throw new Error("the drawing ended before a screenshot could be taken, five times");
}

test("while a page is drawn again the screen shows its last drawing, not a white page: another zoom, a rotation", async ({ page }) => {
  await openHeavy(page, null, SLOW);
  // drawn, the page shows next to no plain white
  const clipWhite = await whiteWhileDrawn(page, () => folders(page).click());
  expect(clipWhite, "plain white in the page's box while it is drawn at another zoom").toBeLessThan(0.1);
  await expect(page.locator("[data-drawing]")).toHaveCount(0);
  const turned = await whiteWhileDrawn(page, () => view(page, "Rotate"));
  expect(turned, "plain white in the page's box while it is drawn turned").toBeLessThan(0.1);
});

test("the page shown is drawn again before the thumbnails, and is never empty meanwhile", async ({ page }) => {
  await openHeavy(page, ROW);
  // Thumbnails are being drawn (the first is done) when the folder tree is folded: the page
  // is to be drawn at a new zoom while some fifty thumbnails wait
  await page.getByTestId("layout-toolbar").getByRole("button", { name: "Thumbnails" }).click();
  await firstThumbnail(page);
  await expect.poll(async () => (await thumbs(page)).wanted).toBeGreaterThanOrEqual(30);
  const watched = page.evaluate(() => window.watchPage());
  await folders(page).click();
  const seen = await watched;
  expect(seen.ok, "the page was drawn again").toBe(true);
  // A thumbnail already being drawn when the page began is not stopped (two at most);
  // none starts while the page is drawn. Four here: what the page says of a thumbnail
  // follows its drawing by a moment, so two more can be counted on either side. (The
  // exact rule is in the unit tests of the turns; the code before gave some forty.)
  expect(seen.after - seen.before, "thumbnails drawn while the page was").toBeLessThanOrEqual(4);
  // thumbnails were still waiting when the page was done: it did not come last
  expect(seen.wanted - seen.after, "thumbnails still to draw when the page was done").toBeGreaterThanOrEqual(10);
  expect(seen.blank, "frames in which the page area held no drawing").toBe(0);
  expect(seen.unheld, "frames in which the page was drawn with no turn held").toBe(0);
  // the thumbnails go on after the page (some more, not all fifty: they are heavy)
  await expect.poll(async () => (await thumbs(page)).drawn, { timeout: 60000 }).toBeGreaterThanOrEqual(seen.after + 6);
  const most = await page.evaluate(() => window.mostAtOnce);
  expect(most, "thumbnail pictures being drawn at once").toBeLessThanOrEqual(2);
  expect(most).toBeGreaterThanOrEqual(1);
});

test("a page drawn again keeps its last drawing in its box until the new one is ready: another zoom, a rotation, two changes in a row", async ({ page }) => {
  await openHeavy(page);
  // another zoom
  let watched = page.evaluate(() => window.watchPage());
  await folders(page).click();
  let seen = await watched;
  expect(seen.ok).toBe(true);
  expect(seen.blank, "another zoom").toBe(0);
  expect(seen.unheld).toBe(0);
  expect(seen.most, "the last drawing stayed while the new one was made").toBe(2);
  expect(seen.off, "the last drawing fills the page's box").toBeLessThanOrEqual(2);
  // turned: the last drawing stays, turned with the page
  watched = page.evaluate(() => window.watchPage());
  await view(page, "Rotate");
  seen = await watched;
  expect(seen.ok).toBe(true);
  expect(seen.blank, "a rotation").toBe(0);
  expect(seen.most).toBe(2);
  expect(seen.off, "the last drawing, turned, fills the page's box").toBeLessThanOrEqual(2);
  // two changes in a row: the last finished drawing stays through both, and a page's box
  // never holds more than the last drawing and the newest one
  watched = page.evaluate(() => window.watchPage());
  await folders(page).click();
  await page.getByRole("button", { name: "Zoom in" }).first().click();
  seen = await watched;
  expect(seen.ok).toBe(true);
  expect(seen.blank, "two changes in a row").toBe(0);
  expect(seen.most).toBeLessThanOrEqual(2);
  // once drawn, only the new drawing is left
  await expect(slot(page, 1).locator("canvas")).toHaveCount(1);
});

test("a page turned to never shows the page left over it", async ({ page }) => {
  await openHeavy(page);
  const watched = page.evaluate(() => window.watchPage());
  await page.getByRole("button", { name: "Next page" }).click();
  const seen = await watched;
  expect(seen.ok).toBe(true);
  expect(seen.most, "drawings in the page's box").toBe(1);
  await expect(pageBox(page)).toHaveValue("2");
});

test("thumbnails closed and opened again show at once, and nothing is drawn for them", async ({ page }) => {
  await openHeavy(page);
  // a zoom of the reader's own: the page is not drawn again when the room for it changes
  await page.getByRole("button", { name: "Zoom in" }).first().click();
  await view(page, "Thumbnails");
  await allDrawn(page);
  const had = (await thumbs(page)).drawn;
  expect(had).toBeGreaterThanOrEqual(8);
  await view(page, "Thumbnails");
  await expect(thumbsPart(page)).toHaveCount(0);
  await expect(drawing(page, 1)).toBeVisible();
  await page.evaluate(() => { window.canvases = 0; });
  await view(page, "Thumbnails");
  await expect.poll(async () => (await thumbs(page)).drawn).toBeGreaterThanOrEqual(had);
  expect(await page.evaluate(() => window.canvases), "drawings started").toBe(0);
});

test("a thumbnail scrolled away and back shows its picture at once; thumbnails far away get theirs when scrolled to", async ({ page }) => {
  await openHeavy(page);
  await page.getByRole("button", { name: "Zoom in" }).first().click();
  await view(page, "Thumbnails");
  await allDrawn(page);
  expect(await page.evaluate(() => window.thumbDrawn(1))).toBe(true);
  // the last page's thumbnail is not drawn yet: it is far from the window
  expect(await page.evaluate((k) => window.thumbDrawn(k), PAGES)).toBe(false);
  await thumbsPart(page).evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect.poll(() => page.evaluate((k) => window.thumbDrawn(k), PAGES), { timeout: 30000 }).toBe(true);
  await allDrawn(page);
  await page.evaluate(() => { window.canvases = 0; });
  await thumbsPart(page).evaluate((el) => el.scrollTo(0, 0));
  await expect.poll(() => page.evaluate(() => window.thumbDrawn(1) && window.thumbDrawn(2) && window.thumbDrawn(3))).toBe(true);
  expect(await page.evaluate(() => window.canvases), "drawings started").toBe(0);
});

test("Continuous draws the pages near the window before the thumbnails; a click on a thumbnail shows its page", async ({ page }) => {
  await openHeavy(page, ROW);
  // Thumbnails are being drawn (the first is done, some fifty wait) when Continuous is chosen
  await page.getByTestId("layout-toolbar").getByRole("button", { name: "Thumbnails" }).click();
  await firstThumbnail(page);
  await expect.poll(async () => (await thumbs(page)).wanted).toBeGreaterThanOrEqual(30);
  const watched = page.evaluate(() => window.watchPage());
  await page.getByTestId("layout-toolbar").getByRole("button", { name: "Layout" }).click();
  await page.getByRole("menuitemradio", { name: "Continuous" }).click();
  const seen = await watched;
  expect(seen.ok, "the pages near the window were drawn").toBe(true);
  await expect(pageArea(page)).toHaveAttribute("data-layout", "continuous");
  // thumbnails were still waiting when the pages were done: the pages did not come last
  expect(seen.wanted - seen.after, "thumbnails still to draw when the pages were done").toBeGreaterThanOrEqual(10);
  await thumbsPart(page).getByRole("button", { name: "Page 4", exact: true }).click();
  await expect(pageBox(page)).toHaveValue("4");
  await expect(drawing(page, 4)).toBeVisible();
});

test("a page turned back to before the next one is drawn is drawn first too: it holds its turn, no thumbnail starts", async ({ page }) => {
  await openHeavy(page, ROW);
  await page.getByTestId("layout-toolbar").getByRole("button", { name: "Thumbnails" }).click();
  await firstThumbnail(page);
  await expect.poll(async () => (await thumbs(page)).wanted).toBeGreaterThanOrEqual(30);
  const watched = page.evaluate(() => window.watchPage());
  // Next, and Previous one frame later: page 2 has begun and is not drawn
  await page.evaluate(async () => {
    document.querySelector('button[aria-label="Next page"]').click();
    await new Promise((frame) => requestAnimationFrame(frame));
    document.querySelector('button[aria-label="Previous page"]').click();
  });
  const seen = await watched;
  expect(seen.ok, "page 1 was drawn again").toBe(true);
  await expect(pageBox(page)).toHaveValue("1");
  expect(seen.unheld, "frames in which the page was drawn with no turn held").toBe(0);
  expect(seen.after - seen.before, "thumbnails drawn while the page was").toBeLessThanOrEqual(4);
});

test("page by page: a page that cannot be loaded gives its turn back, the thumbnails are drawn; its own thumbnail shows the line", async ({ page }) => {
  await login(page);
  await page.evaluate(() => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "default", pending: true })));
  await page.reload();
  await inFolder(page, n("PP nb"));
  const name = n("pp-six");
  const archive = await uploadRmdoc(page, name, SIX);
  await page.route(`**/documents/${archive.docId}/pages/${archive.pageIds[0]}?*`, (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "the page could not be loaded" }) }));
  await row(page, name).getByText(name).click();
  await expect(pageBox(page)).toBeEnabled();
  await expect(slot(page, 1).getByText(FAILED)).toBeVisible();
  await view(page, "Thumbnails");
  for (const k of [2, 3, 4, 5, 6]) await expect(thumbsPart(page).locator(`[data-page="${k}"] img`)).toBeVisible();
  await expect(thumbsPart(page).locator('[data-page="1"]').getByText(FAILED)).toBeVisible();
  await expect(page.locator("[data-drawing]")).toHaveCount(0);
});

test("page by page: a thumbnail whose request failed once is tried again when Thumbnails are opened again", async ({ page }) => {
  await login(page);
  await page.evaluate(() => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "default", pending: true })));
  await page.reload();
  await inFolder(page, n("PP nb2"));
  const name = n("pp-six");
  const archive = await uploadRmdoc(page, name, SIX);
  // the first request for page 4 fails; the next ones are answered
  let asked = 0;
  await page.route(`**/documents/${archive.docId}/pages/${archive.pageIds[3]}?*`, (route) =>
    (asked++ === 0 ? route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "the page could not be loaded" }) }) : route.continue()));
  await row(page, name).getByText(name).click();
  await expect(pageBox(page)).toBeEnabled();
  await expect(drawing(page, 1)).toBeVisible();
  await view(page, "Thumbnails");
  const fourth = thumbsPart(page).locator('[data-page="4"]');
  await expect(fourth.getByText(FAILED)).toBeVisible();
  await expect(thumbsPart(page).locator('[data-page="5"] img')).toBeVisible();
  await view(page, "Thumbnails");
  await expect(thumbsPart(page)).toHaveCount(0);
  await view(page, "Thumbnails");
  await expect(fourth.locator("img")).toBeVisible();
  await expect(fourth.getByText(FAILED)).toHaveCount(0);
});
