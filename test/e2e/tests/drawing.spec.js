// Plan step PP (#283): what the viewer draws first, a page's last picture staying while
// it is drawn again, and thumbnails drawn once. On a made-up document whose pages are
// heavy to draw (heavyPdf, helpers.js), so that the order shows.
//
// Each check reads what is on screen in a way that holds for the code before too (a
// thumbnail drawn: its image, or its canvas shown), so each was seen to fail on it.
const { test, expect } = require("@playwright/test");
const { login, row, inFolder, uploadPdf, heavyPdf, n, perTest, pageArea, pageBox, slot, drawing, view } = require("./helpers");

perTest();
test.use({ viewport: { width: 1600, height: 900 } });
// the document is heavy on purpose, and WebKit draws it several times slower than Chrome
test.describe.configure({ timeout: 90000 });

const PAGES = 60;
const HEAVY = heavyPdf(PAGES);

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

// the heavy document open at the fit Width, with `preset` in use (none: the default layout)
async function openHeavy(page, preset) {
  await login(page);
  // always said: the account keeps the layout last used, and the tests share an account
  await page.evaluate((p) => localStorage.setItem("rmfakecloud.layout", JSON.stringify(p ? { use: "lab", preset: p, pending: true } : { use: "default", pending: true })), preset || null);
  await page.reload();
  await inFolder(page, n("PP"));
  const name = n("pp-heavy");
  await uploadPdf(page, name, HEAVY);
  await row(page, name).getByText(name).click();
  await expect(pageBox(page)).toBeEnabled();
  if (preset) {
    await page.getByTestId("layout-toolbar").locator(".dropdown-toggle", { hasText: "%" }).first().click();
    await page.locator(".dropdown-menu.show").getByText("Width", { exact: true }).first().click();
  } else {
    await view(page, "Width");
  }
  await expect(drawing(page, 1)).toBeVisible();
  await page.evaluate(() => {
    const area = () => document.querySelector('[data-testid="viewer-page"]');
    const shownCanvas = (c) => c.width > 0 && getComputedStyle(c).visibility !== "hidden";
    // thumbnails: how many are wanted (near the window) and how many are drawn
    window.thumbs = () => {
      const t = document.querySelector('[data-testid="viewer-thumbnails"]');
      if (!t) return { wanted: 0, drawn: 0 };
      const boxes = [...t.querySelectorAll('[data-testid="thumb-box"]')];
      const drawn = boxes.filter((b) => [...b.querySelectorAll("img")].some((i) => i.complete && i.naturalWidth > 0) || [...b.querySelectorAll("canvas")].some(shownCanvas)).length;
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
    // blank: frames in which the page area showed no drawing at all;
    // most: the most drawings a page's box held at once;
    // off: how far (px) a page's last picture, while it stayed under the new drawing, was
    // from filling the page's box;
    // before, after: thumbnails drawn when the page's new drawing began and when it was done.
    window.watchPage = (limit = 20000) => new Promise((done) => {
      const start = performance.now();
      const first = new Set(area().querySelectorAll("canvas"));
      let began = null, blank = 0, most = 0, frames = 0, off = 0;
      const tick = () => {
        const all = [...area().querySelectorAll("canvas")];
        frames++;
        if (!all.some(shownCanvas)) blank++;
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
          return done({ ok: true, blank, most, off, frames, before: began, after: window.thumbs().drawn, wanted: window.thumbs().wanted });
        }
        if (performance.now() - start > limit) return done({ ok: false, blank, most, off, frames });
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
// every thumbnail near the window is drawn
const allDrawn = async (page) => {
  await expect.poll(async () => {
    const t = await thumbs(page);
    return t.wanted > 0 && t.drawn === t.wanted;
  }, { timeout: 60000 }).toBe(true);
};

test("the page shown is drawn again before the thumbnails, and is never empty meanwhile", async ({ page }) => {
  await openHeavy(page, ROW);
  // Thumbnails are being drawn (the first is done) when the folder tree is folded: the page
  // is to be drawn at a new zoom while some fifty thumbnails wait
  await page.getByTestId("layout-toolbar").getByRole("button", { name: "Thumbnails" }).click();
  await expect.poll(async () => (await thumbs(page)).drawn).toBeGreaterThanOrEqual(1);
  expect((await thumbs(page)).wanted).toBeGreaterThanOrEqual(30);
  const watched = page.evaluate(() => window.watchPage());
  await folders(page).click();
  const seen = await watched;
  expect(seen.ok, "the page was drawn again").toBe(true);
  // a thumbnail already being drawn when the page began is not stopped (two at most);
  // none starts while the page is drawn
  expect(seen.after - seen.before, "thumbnails drawn while the page was").toBeLessThanOrEqual(2);
  // thumbnails were still waiting when the page was done: it did not come last
  expect(seen.wanted - seen.after, "thumbnails still to draw when the page was done").toBeGreaterThanOrEqual(10);
  expect(seen.blank, "frames in which the page area showed nothing").toBe(0);
  // the thumbnails go on after the page (some more, not all fifty: they are heavy)
  await expect.poll(async () => (await thumbs(page)).drawn, { timeout: 60000 }).toBeGreaterThanOrEqual(seen.after + 6);
  const most = await page.evaluate(() => window.mostAtOnce);
  expect(most, "thumbnail pictures being drawn at once").toBeLessThanOrEqual(2);
  expect(most).toBeGreaterThanOrEqual(1);
});

test("a page drawn again keeps its last picture until the new one is ready: another zoom, a rotation, two changes in a row", async ({ page }) => {
  await openHeavy(page);
  // another zoom
  let watched = page.evaluate(() => window.watchPage());
  await folders(page).click();
  let seen = await watched;
  expect(seen.ok).toBe(true);
  expect(seen.blank, "another zoom").toBe(0);
  expect(seen.most, "the last picture stayed under the new drawing").toBe(2);
  expect(seen.off, "the last picture fills the page's box").toBeLessThanOrEqual(2);
  // turned: the last picture stays, turned with the page
  watched = page.evaluate(() => window.watchPage());
  await view(page, "Rotate");
  seen = await watched;
  expect(seen.ok).toBe(true);
  expect(seen.blank, "a rotation").toBe(0);
  expect(seen.most).toBe(2);
  expect(seen.off, "the last picture, turned, fills the page's box").toBeLessThanOrEqual(2);
  // two changes in a row: the last finished picture stays through both, and a page's box
  // never holds more than the last picture and the newest drawing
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

test("a page turned to never shows the page left under it", async ({ page }) => {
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
  await expect.poll(async () => (await thumbs(page)).drawn).toBeGreaterThanOrEqual(1);
  expect((await thumbs(page)).wanted).toBeGreaterThanOrEqual(30);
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
