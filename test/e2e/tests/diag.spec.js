// diagnostic for #171 (not to merge): open a 36-page document of mixed page sizes
// straight at a kept page, in Continuous at Width, and time how long the page stays busy
const { test, expect } = require("@playwright/test");
const { login, row, inFolder, uploadPdf, pdfPages, n, perTest } = require("./helpers");
perTest();
const pageBox = (page) => page.getByRole("textbox", { name: "Page" });
async function view(page, name) {
  await page.getByRole("button", { name: "View", exact: true }).click();
  const menu = page.getByRole("menu", { name: "View" });
  await menu.getByRole("menuitemradio", { name }).or(menu.getByRole("menuitemcheckbox", { name })).or(menu.getByRole("menuitem", { name })).first().click();
}
for (const layout of ["Continuous", "One page"]) {
  test(`open at page 31, ${layout}, Width: busy time`, async ({ page }) => {
    test.setTimeout(240000);
    await page.setViewportSize({ width: 1900, height: 900 });
    await login(page);
    await inFolder(page, n("D" + layout.length));
    const name = n("diag-" + layout.length);
    await uploadPdf(page, name, pdfPages(36, (i) => 300 + ((i * 37) % 5) * 40, (i) => 400 + ((i * 53) % 3) * 60));
    await row(page, name).getByText(name).click();
    await expect(pageBox(page)).toBeVisible();
    await view(page, layout);
    await view(page, "Width");
    await pageBox(page).fill("31");
    await pageBox(page).press("Enter");
    await page.waitForTimeout(3000); // the position is saved
    await page.getByRole("button", { name: "Back to the folder" }).click();
    await expect(row(page, name)).toBeVisible();
    // measure: long tasks and renders after opening again
    await page.evaluate(() => { window.__long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ entryTypes: ["longtask"] }); });
    const t0 = Date.now();
    await row(page, name).getByText(name).click();
    await expect(pageBox(page)).toHaveValue("31", { timeout: 120000 });
    const shown = Date.now() - t0;
    // is the main thread free? a round trip through the page's script
    const t1 = Date.now();
    await page.evaluate(() => new Promise((r) => setTimeout(r, 0)));
    const ping = Date.now() - t1;
    await page.waitForTimeout(5000);
    const long = await page.evaluate(() => window.__long);
    const t2 = Date.now();
    await page.evaluate(() => 1);
    const ping2 = Date.now() - t2;
    const canvases = await page.getByTestId("viewer-page").locator("canvas").count();
    console.log(`DIAG ${layout}: page 31 shown after ${shown} ms; ping ${ping} ms; after 5 s ping ${ping2} ms; long tasks ${long.length}, total ${long.reduce((a, b) => a + b, 0)} ms, max ${Math.max(0, ...long)} ms; canvases ${canvases}`);
  });
}
