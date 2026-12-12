// #165 step 1: the UI lab is served by the server, opened from the account menu, loads
// nothing from outside, saves and loads presets, and changes nothing in the app
const { test, expect } = require("@playwright/test");

const { login, perTest } = require("./helpers");

perTest();

test("the account menu opens the lab in a new tab; the lab loads nothing from outside", async ({ page, context, baseURL }) => {
  await login(page);
  const outside = [];
  context.on("request", (r) => { if (!r.url().startsWith(new URL(baseURL).origin)) outside.push(r.url()); });
  await page.locator("#userMenu").click();
  const [lab] = await Promise.all([context.waitForEvent("page"), page.getByRole("button", { name: "Appearance lab" }).or(page.getByRole("link", { name: "Appearance lab" })).click()]);
  await lab.waitForLoadState("load");
  await expect(lab).toHaveURL(/\/ui-lab\.html$/);
  await expect(lab.getByRole("heading", { name: "rmfakecloud UI lab" })).toBeVisible();
  await expect(lab.locator("#app .nav, #app .rail").first()).toBeVisible();
  expect(outside).toEqual([]);
});

test("a preset saves to a file and loads back; a wrong file is refused", async ({ page }, info) => {
  await page.goto("/ui-lab.html");
  await page.getByRole("button", { name: "E-ink" }).click();
  await page.locator("#pname").fill("e-ink test");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save preset" }).click()]);
  expect(dl.suggestedFilename()).toBe("e-ink test.json");
  const file = info.outputPath("preset.json");
  await dl.saveAs(file);
  const saved = JSON.parse(require("fs").readFileSync(file, "utf8"));
  expect(saved.format).toBe("rmfakecloud-ui-lab/1");
  expect(saved.theme.b1).toBe("#ecebe6");

  await page.getByRole("button", { name: "Reset all" }).click();
  await expect(page.locator("#t-b1")).toHaveValue("#212529");
  await page.locator("#presetfile").setInputFiles(file);
  await expect(page.locator("#t-b1")).toHaveValue("#ecebe6");
  await expect(page.locator("#pmsg")).toHaveText("Loaded preset.json");

  await page.locator("#presetfile").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from('{"theme":{}}') });
  await expect(page.locator("#pmsg")).toContainText("Not a preset");
  await expect(page.locator("#t-b1")).toHaveValue("#ecebe6");
});

test("the lab changes nothing in the app", async ({ page }) => {
  await login(page);
  const before = await page.evaluate(() => getComputedStyle(document.querySelector(".navbar")).backgroundColor);
  await page.goto("/ui-lab.html");
  await page.getByRole("button", { name: "Light" }).click();
  await page.goto("/documents");
  const after = await page.evaluate(() => getComputedStyle(document.querySelector(".navbar")).backgroundColor);
  expect(after).toBe(before);
});
