// #162: the viewer comes back to its page: after a reload (the page is in the
// address) and when a document is opened again, from any browser of the user (the
// server keeps the viewer's last page per document, outside the library)
const { test, expect } = require("@playwright/test");

const { login, row, inFolder, uploadPdf, pdfPages, n, perTest } = require("./helpers");

perTest();

const pageBox = (page) => page.getByRole("textbox", { name: "Page" });
const slot = (page, k) => page.getByTestId("viewer-page").locator(`[data-page="${k}"]`);

async function goPage(page, k) {
  await pageBox(page).fill(String(k));
  await pageBox(page).press("Enter");
  await expect(slot(page, k).locator("canvas")).toBeVisible();
}

// waits for the save the viewer sends 2 s after the last page change
const saveOf = (page, k) =>
  page.waitForResponse((r) => r.request().method() === "PUT" && r.url().endsWith("/position") && r.request().postData() === JSON.stringify({ page: k }));

async function open(page, name) {
  await row(page, name).getByText(name).click();
  await expect(pageBox(page)).toBeVisible();
}

test("a reload keeps the page; the address carries it", async ({ page }) => {
  await login(page);
  await inFolder(page, n("P1"));
  const name = n("p1-doc");
  await uploadPdf(page, name, pdfPages(8));
  await open(page, name);
  await expect(pageBox(page)).toHaveValue("1");
  await goPage(page, 6);
  await expect(page).toHaveURL(/[?&]page=6\b/);

  await page.reload();
  await expect(pageBox(page)).toHaveValue("6");
  await expect(slot(page, 6).locator("canvas")).toBeVisible();
});

test("opening a document again goes back to its page, in another browser too", async ({ page, browser }) => {
  await login(page);
  await inFolder(page, n("P2"));
  const name = n("p2-doc");
  await uploadPdf(page, name, pdfPages(8));
  await open(page, name);
  const saved = saveOf(page, 5);
  await goPage(page, 5);
  await saved;

  // back to the folder, then the same document again: page 5, not in the address
  await page.getByRole("button", { name: "Back to the folder" }).click();
  await expect(row(page, name)).toBeVisible();
  await open(page, name);
  await expect(pageBox(page)).toHaveValue("5");

  // a page left within the 2 s is sent when the viewer closes
  const flushed = saveOf(page, 7);
  await goPage(page, 7);
  await page.getByRole("button", { name: "Back to the folder" }).click();
  await flushed;
  await open(page, name);
  await expect(pageBox(page)).toHaveValue("7");

  // a second browser of the same user starts on page 7 as well
  const other = await browser.newContext();
  const page2 = await other.newPage();
  await login(page2);
  await row(page2, n("P2")).getByText(n("P2")).click(); // the folder made above
  await open(page2, name);
  await expect(pageBox(page2)).toHaveValue("7");
  await other.close();
});

test("a document never opened starts on page 1, and a flick through pages is one save", async ({ page }) => {
  await login(page);
  await inFolder(page, n("P3"));
  const name = n("p3-doc");
  await uploadPdf(page, name, pdfPages(8));
  const puts = [];
  page.on("request", (r) => { if (r.method() === "PUT" && r.url().endsWith("/position")) puts.push(r.postData()); });
  await open(page, name);
  await expect(pageBox(page)).toHaveValue("1");
  const saved = saveOf(page, 4);
  for (const k of [2, 3, 4]) await goPage(page, k);
  await saved;
  await page.waitForTimeout(500);
  expect(puts).toEqual([JSON.stringify({ page: 4 })]);
});
