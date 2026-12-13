// #165 step 1: the UI lab is served by the server, opened from the account menu, loads
// nothing from outside, saves and loads presets, refuses unsafe values, and changes
// nothing in the app
const { test, expect } = require("@playwright/test");

const { login, perTest } = require("./helpers");

perTest();

async function theme(page) {
  const d = page.locator("details", { has: page.locator("#presets") });
  if (!(await d.evaluate((el) => el.open))) await d.locator("summary").click();
}

test("the account menu opens the lab in a new tab; the lab loads nothing from outside", async ({ page, context, baseURL }) => {
  await login(page);
  const outside = [];
  context.on("request", (r) => { if (!r.url().startsWith(new URL(baseURL).origin) && !r.url().startsWith("blob:") && !r.url().startsWith("data:")) outside.push(r.url()); });
  await page.locator("#userMenu").click();
  const [lab] = await Promise.all([context.waitForEvent("page"), page.getByText("Appearance lab", { exact: true }).click()]);
  await lab.waitForLoadState("load");
  await expect(lab).toHaveURL(/\/ui-lab\.html$/);
  await expect(lab.getByRole("heading", { name: "rmfakecloud UI lab" })).toBeVisible();
  await expect(lab.locator("#app .nav, #app .rail").first()).toBeVisible();
  expect(outside).toEqual([]);
  const csp = (await lab.request.get("/ui-lab.html")).headers()["content-security-policy"];
  expect(csp).toContain("connect-src 'none'");
});

test("a preset saves to a file and loads back; a wrong file is refused", async ({ page }, info) => {
  await page.goto("/ui-lab.html");
  await theme(page);
  await page.locator("#presets").getByRole("button", { name: "E-ink" }).click();
  await page.locator("#pname").fill("eink-test");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save preset" }).click()]);
  expect(dl.suggestedFilename()).toBe("eink-test.json");
  const file = info.outputPath("preset.json");
  await dl.saveAs(file);
  const saved = JSON.parse(require("fs").readFileSync(file, "utf8"));
  expect(saved.format).toBe("rmfakecloud-ui-lab/2");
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

test("a preset with unsafe values is cleaned: nothing runs, defaults stay", async ({ page }) => {
  await page.goto("/ui-lab.html");
  await theme(page);
  const ran = [];
  page.on("dialog", (d) => { ran.push(d.message()); d.dismiss(); });
  const evil = '"><img src=x onerror=alert(1)>';
  const preset = {
    format: "rmfakecloud-ui-lab/2",
    tree: { d: "col", c: [{ p: "pages" }, { p: evil }, { bar: ["next", evil, "next"] }, { d: evil, c: [{ p: "side" }] }] },
    size: { side: evil, props: 300 },
    groups: { fit: evil },
    lib: { view: evil, card: "1px;background:url(http://x)" },
    theme: { b1: "url(http://x)", f1: "#112233", font: evil, rad: 999, h: 40, extra: evil },
  };
  await page.locator("#presetfile").setInputFiles({ name: "evil.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(preset)) });
  await expect(page.locator("#pmsg")).toHaveText("Loaded evil.json");
  await expect(page.locator("#t-b1")).toHaveValue("#212529"); // refused, default kept
  await expect(page.locator("#t-f1")).toHaveValue("#112233"); // allowed
  await expect(page.locator("#t-rad")).toHaveValue("4");
  await expect(page.locator("#t-h")).toHaveValue("40");
  // the layout keeps only known parts and buttons, once each
  const kept0 = JSON.parse(await page.evaluate(() => localStorage.getItem("rmf-ui-lab-3")));
  expect(kept0.tree).toEqual({ d: "col", c: [{ p: "pages" }, { bar: ["next"] }] });
  await expect(page.locator("#s-props")).toHaveValue("300");
  await expect(page.locator("img[src=x]")).toHaveCount(0);
  // the cleaned state is what the browser keeps
  const kept = await page.evaluate(() => localStorage.getItem("rmf-ui-lab-3"));
  expect(kept).not.toContain("onerror");
  expect(kept).not.toContain("url(");
  expect(ran).toEqual([]);
});

test("the lab writes nothing of the app's own in the browser", async ({ page }) => {
  await login(page);
  const keys = () => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => !k.startsWith("rmf-ui-lab-")).map((k) => [k, localStorage.getItem(k)])));
  const before = await keys();
  await page.goto("/ui-lab.html");
  await theme(page);
  await page.locator("#presets").getByRole("button", { name: "Light" }).click();
  await page.getByRole("button", { name: "Reset all" }).click();
  expect(await keys()).toEqual(before);
  await page.goto("/documents");
  await expect(page.locator(".navbar")).toBeVisible();
});

test("any block docks on any edge of another: Properties under the folder tree", async ({ page }) => {
  await page.goto("/ui-lab.html");
  const side = page.locator('#app [data-part="side"]');
  const props = page.locator('#app [data-part="props"]');
  await expect(props).toBeVisible();
  await props.locator(".hd").click();
  await page.locator('#zones .zn[title="Below Folder tree"]').click();
  const [s, p] = [await side.boundingBox(), await props.boundingBox()];
  expect(p.y).toBeGreaterThanOrEqual(s.y + s.height - 1);
  expect(Math.abs(p.x - s.x)).toBeLessThanOrEqual(1);
  await expect(page.locator("#out")).toContainText("column[ Folder tree, Properties ]");

  // a toolbar button becomes a block of its own, left of the pages
  await page.locator('#app .it[data-id="export"]').click();
  await page.locator('#zones .zn[title="Left of Pages"]').click();
  await expect(page.locator("#out")).toContainText("Toolbar(Export), Pages");

  // undo brings the button back; the layout is kept after a reload
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("#out")).not.toContainText("Toolbar(Export), Pages");
  await page.reload();
  await expect(page.locator("#out")).toContainText("column[ Folder tree, Properties ]");
});
