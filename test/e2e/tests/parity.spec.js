// The app draws what the lab shows (LAB step 5i, #248): the same layout loaded in the lab
// and in the app, at desktop, tablet and phone widths, Thumbnails closed and open. For
// both, the blocks drawn and their boxes are listed and compared: which blocks; for every
// pair, where one stands to the other; Thumbnails a strip or a column; the widths of the
// folder tree and of Thumbnails beside other blocks. Properties are left out (not in the
// app yet, #155), and the top menu (the app's own on a phone).
const fs = require("fs");
const { test, expect } = require("@playwright/test");
const { login, inFolder, uploadPdf, pdfPages, n, perTest } = require("./helpers");

perTest();

const TOP = { bar: ["brand", "documents", "integrations", "connect", "screenshare", "admin", "account"] };
const BAR = ["thumbs", "prev", "next", "page", "count", "zminus", "zoom", "zplus", "rotate", "export"];
const base = (rest) => ({
  format: "rmfakecloud-ui-lab/3",
  tree: { d: "col", c: [TOP, ...rest] },
  size: { side: 220, thumbs: 92, props: 240 },
  groups: { fit: "zoom", layout: "count", rotate: "button", thumbs: "button", props: "hidden" },
  align: { export: "right", account: "right" },
  theme: {},
});
const LAYOUTS = {
  "the default arrangement: folder tree, then Path, toolbar and a row of Thumbnails and Pages":
    base([{ d: "row", c: [{ p: "side" }, { d: "col", c: [{ p: "crumbs" }, { bar: BAR }, { d: "row", c: [{ p: "thumbs" }, { p: "pages" }] }] }] }]),
  "Thumbnails under the folder tree":
    base([{ d: "row", c: [{ d: "col", c: [{ p: "side" }, { p: "thumbs" }] }, { d: "col", c: [{ p: "crumbs" }, { bar: BAR }, { p: "pages" }] }] }]),
  "Thumbnails above the pages, the Path beside the toolbar":
    base([{ d: "row", c: [{ p: "side" }, { d: "col", c: [{ d: "row", c: [{ p: "crumbs" }, { bar: BAR }] }, { p: "thumbs" }, { p: "pages" }] }] }]),
  "a floating toolbar over the pages, Thumbnails right of them":
    base([{ d: "row", c: [{ p: "side" }, { d: "col", c: [{ p: "crumbs" }, { bar: ["thumbs", "zminus", "zoom", "zplus", "export"] },
      { d: "row", c: [{ d: "col", c: [{ p: "pages" }, { bar: ["prev", "page", "count", "next"], o: "float" }] }, { p: "thumbs" }] }] }] }]),
  "shares from resize lines: Thumbnails, Pages in a row":
    base([{ d: "row", c: [{ p: "side" }, { d: "col", c: [{ p: "crumbs" }, { bar: BAR }, { d: "row", c: [{ p: "thumbs" }, { p: "pages" }], sz: [150, 700] }] }], sz: [260, 900] }]),
};
const SCREENS = { desktop: 1400, tablet: 1024, phone: 396 }; // the lab's own preview widths for tablet and phone

// the blocks drawn in `root`, each { id, x, y, w, h } (px, from the root's corner)
const blocks = (page, rootSel, sel) => page.evaluate(({ rootSel, sel }) => {
  const root = document.querySelector(rootSel).getBoundingClientRect();
  const out = [];
  for (const [id, css] of Object.entries(sel)) {
    for (const el of document.querySelectorAll(css)) {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (r.right <= 1 || r.left >= innerWidth - 1 || r.bottom <= 1 || r.top >= innerHeight - 1) continue; // off the screen (a closed drawer)
      const name = id === "bar" ? `bar:${el.dataset.bar}` : id;
      if (id === "bar" && (!el.dataset.bar || el.dataset.bar.split(" ").includes("brand"))) continue;
      out.push({ id: name, x: Math.round(r.left - root.left), y: Math.round(r.top - root.top), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), winW: innerWidth });
    }
  }
  return out;
}, { rootSel, sel });

// where block a stands to block b
function rel(a, b) {
  const t = 6;
  if (a.x + a.w <= b.x + t) return "left of";
  if (b.x + b.w <= a.x + t) return "right of";
  if (a.y + a.h <= b.y + t) return "above";
  if (b.y + b.h <= a.y + t) return "below";
  return "over";
}
// what is compared: the blocks, every pair's relation, Thumbnails' shape, the sized widths
function shape(list) {
  const by = Object.fromEntries(list.map((b) => [b.id, b]));
  const ids = Object.keys(by).sort();
  const out = { blocks: ids.join(", ") };
  for (const a of ids) for (const b of ids) if (a < b) out[`${a} / ${b}`] = rel(by[a], by[b]);
  if (by.thumbs) out["Thumbnails"] = by.thumbs.w > by.thumbs.h ? "a strip" : "a column";
  return { out, by };
}

async function labShape(page, info, preset, screen, thumbs) {
  await page.setViewportSize({ width: 1800, height: 1000 });
  await page.goto("/ui-lab.html");
  await page.evaluate(() => localStorage.removeItem("rmfakecloud.ui-lab"));
  await page.reload();
  const file = info.outputPath("preset.json");
  fs.writeFileSync(file, JSON.stringify(preset));
  await page.locator("#presetfile").setInputFiles(file);
  await page.locator(`#vp button[data-v="${screen}"]`).click();
  await page.locator("#mode button[data-m='try']").click();
  const on = await page.locator('#app [data-part="thumbs"]').count() > 0;
  if (on !== thumbs) await page.locator('#app .bar button[data-a="thumbs"]').first().click();
  await expect(page.locator('#app [data-part="thumbs"]')).toHaveCount(thumbs ? await page.locator('#app [data-part="thumbs"]').count() : 0);
  return shape(await blocks(page, "#app", { side: '#app [data-part="side"]', crumbs: '#app [data-part="crumbs"]', pages: '#app [data-part="pages"]', thumbs: '#app [data-part="thumbs"]', bar: "#app .bar[data-bar]" }));
}

async function appShape(page, preset, width, thumbs, doc) {
  await page.setViewportSize({ width, height: 900 });
  await page.evaluate((p) => localStorage.setItem("rmfakecloud.layout", JSON.stringify({ use: "lab", preset: p, pending: true })), preset);
  await page.goto(doc);
  await expect(page.locator('[data-slot="pages"] canvas').first()).toBeVisible();
  const btn = page.locator('[data-bar] button[aria-label="Thumbnails"]').first();
  const on = (await btn.getAttribute("aria-pressed")) === "true";
  if (on !== thumbs) await btn.click();
  if (thumbs) await page.waitForTimeout(300);
  const list = await blocks(page, "body", { side: "#folders", crumbs: '[data-slot="crumbs"]', pages: '[data-slot="pages"]', thumbs: '[data-testid="viewer-thumbnails"]', bar: "[data-bar]" });
  // in the app: no toolbar reaches past the window
  for (const b of list) if (b.id.startsWith("bar:")) expect(b.right, `${b.id} inside the window`).toBeLessThanOrEqual(b.winW + 1);
  return shape(list);
}

for (const [name, preset] of Object.entries(LAYOUTS)) {
  test(`the app draws what the lab shows: ${name}`, async ({ page }, info) => {
    test.skip(info.project.name.startsWith("phone"), "sets its own widths");
    test.setTimeout(180000);
    await login(page);
    await inFolder(page, n("parity"));
    const doc = n("parity-doc");
    await uploadPdf(page, doc, pdfPages(40));
    await page.getByText(doc).first().click();
    await expect(page.locator("canvas").first()).toBeVisible();
    const url = page.url();
    for (const [screen, width] of Object.entries(SCREENS)) {
      for (const thumbs of [false, true]) {
        const lab = await labShape(page, info, preset, screen, thumbs);
        const app = await appShape(page, preset, width, thumbs, url);
        const where = `${screen}, Thumbnails ${thumbs ? "open" : "closed"}`;
        expect(app.out, where).toEqual(lab.out);
        // sized parts beside other blocks: the same width (the lab's sizes)
        for (const id of ["side", "thumbs"]) {
          if (lab.by[id] && lab.out.Thumbnails !== "a strip" && lab.by[id].w < 600) expect(Math.abs(app.by[id].w - lab.by[id].w), `${where}: width of ${id}`).toBeLessThan(14);
        }
      }
    }
  });
}
