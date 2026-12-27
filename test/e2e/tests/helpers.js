// Shared by the library browser tests: one user per browser and file, names unique per run.
const { test, expect } = require("@playwright/test");

const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n" +
    "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n" +
    "trailer<</Root 1 0 R>>\n%%EOF\n"
);

// a PDF of `count` pages, each `width` x `height` units, with a dark band whose width
// grows with the page number (so pages can be told apart in the canvas)
// `width` and `height` may be functions of the page number (pages of different sizes)
function pdfPages(count, width = 300, height = 400) {
  const widthOf = typeof width === "function" ? width : () => width;
  const heightOf = typeof height === "function" ? height : () => height;
  const objs = ["<</Type/Catalog/Pages 2 0 R>>", ""];
  const kids = [];
  for (let i = 1; i <= count; i++) {
    const w = widthOf(i);
    const draw = `0.2 g 20 20 ${Math.min(w - 40, 20 * i)} 40 re f`;
    objs.push(`<</Length ${draw.length}>>stream\n${draw}\nendstream`);
    const content = objs.length;
    objs.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${heightOf(i)}]/Contents ${content} 0 R>>`);
    kids.push(`${objs.length} 0 R`);
  }
  objs[1] = `<</Type/Pages/Kids[${kids.join(" ")}]/Count ${count}>>`;
  let out = "%PDF-1.4\n";
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, "0")} 00000 n \n`;
  out += `trailer<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out);
}

// a PDF of `count` pages (600 x 800 units), each one large picture of its own (2400 x 3200
// dots, a dark band whose width grows with the page number) under `strokes` short pen
// strokes: heavy to draw, as a scanned page with handwriting is, so that what the viewer
// draws first and what it holds can be told (plan step PP, #283). The PDF engine draws
// such a page in several slices, and that is what made the page shown come last. Pictures
// and strokes are packed, so the file stays small.
function heavyPdf(count, strokes = 4000, dotsWide = 2400, dotsHigh = 3200) {
  const zlib = require("zlib");
  const parts = [];
  let length = 0;
  const offsets = [];
  const add = (...chunks) => {
    for (const c of chunks) {
      const b = Buffer.isBuffer(c) ? c : Buffer.from(c, "latin1");
      parts.push(b);
      length += b.length;
    }
  };
  const obj = (id, ...chunks) => {
    offsets[id] = length;
    add(`${id} 0 obj`, ...chunks, "\nendobj\n");
  };
  add("%PDF-1.4\n");
  // ids: 1 catalog, 2 pages, then three per page: picture, content, page
  const kids = [];
  for (let i = 1; i <= count; i++) {
    const dots = Buffer.alloc(dotsWide * dotsHigh, 235);
    const band = Math.min(dotsWide - 160, 80 * i);
    for (let y = 300; y < 700; y++) dots.fill(50, y * dotsWide + 80, y * dotsWide + 80 + band);
    const packed = zlib.deflateSync(dots, { level: 1 });
    const picture = 3 * i, content = 3 * i + 1, page = 3 * i + 2;
    obj(picture, `<</Type/XObject/Subtype/Image/Width ${dotsWide}/Height ${dotsHigh}/ColorSpace/DeviceGray/BitsPerComponent 8/Filter/FlateDecode/Length ${packed.length}>>stream\n`, packed, "\nendstream");
    const lines = ["q 600 0 0 800 0 0 cm /Im Do Q", "0.4 w 0.1 0.1 0.5 RG"];
    for (let k = 0; k < strokes; k++) {
      const x = 20 + ((k * 7 + i * 3) % 560), y = 60 + ((k * 13 + i * 5) % 700);
      lines.push(`${x} ${y} m ${x + 6} ${y + 4} l S`);
    }
    const draw = zlib.deflateSync(Buffer.from(lines.join("\n"), "latin1"));
    obj(content, `<</Filter/FlateDecode/Length ${draw.length}>>stream\n`, draw, "\nendstream");
    obj(page, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Resources<</XObject<</Im ${picture} 0 R>>>>/Contents ${content} 0 R>>`);
    kids.push(`${page} 0 R`);
  }
  obj(1, "<</Type/Catalog/Pages 2 0 R>>");
  obj(2, `<</Type/Pages/Kids[${kids.join(" ")}]/Count ${count}>>`);
  const size = 3 * count + 3;
  const xref = length;
  add(`xref\n0 ${size}\n0000000000 65535 f \n`);
  for (let id = 1; id < size; id++) add(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  add(`trailer<</Size ${size}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`);
  return Buffer.concat(parts);
}

// one user per browser and spec file (see serve.sh): tests running at the same time
// never share a library
// admin: false signs in as the file's user who is not an admin (serve.sh)
async function login(page, { admin = true } = {}) {
  const info = test.info();
  const file = require("path").basename(info.file).replace(/\.spec\.js$/, "");
  const user = `e2e_${info.project.name}_${file}` + (admin ? "" : "_user");
  await page.goto("/");
  await page.getByPlaceholder("Username").fill(user);
  await page.getByPlaceholder("Password").fill("e2e-password");
  await page.getByRole("button", { name: "Login" }).click();
  await expect(page.locator("#userMenu")).toHaveText(user);
  await page.goto("/documents");
  await expect(page.getByTestId("action-bar")).toBeVisible();
}

const row = (page, name) => page.locator(".filelist-item", { hasText: name });
const treeItem = (page, name) =>
  page.locator(".documents-tree .treeitem-nodename", { hasText: new RegExp(`^${name}$`) });

async function openTree(page, name) {
  await treeItem(page, name).click();
}

async function createFolder(page, name) {
  await page.getByRole("button", { name: "Create Folder" }).click();
  await page.locator(".modal input").fill(name);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(row(page, name)).toBeVisible();
}

async function upload(page, ...names) {
  await page.locator('input[type="file"]').setInputFiles(
    names.map((n) => ({ name: `${n}.pdf`, mimeType: "application/pdf", buffer: PDF }))
  );
  for (const n of names) await expect(row(page, n)).toBeVisible();
}

// one document from a file in memory, by the upload button
async function uploadBuffer(page, name, extension, mimeType, buffer) {
  await page.locator('input[type="file"]').setInputFiles([{ name: `${name}.${extension}`, mimeType, buffer }]);
  await expect(row(page, name)).toBeVisible();
}

// one document from a PDF buffer (pdfPages)
const uploadPdf = (page, name, buffer) => uploadBuffer(page, name, "pdf", "application/pdf", buffer);

// a notebook whose pages are .rm files (rmdocWithPages); gives the archive, with its ids
async function uploadRmdoc(page, name, rmFiles) {
  const archive = rmdocWithPages(name, rmFiles);
  await uploadBuffer(page, name, "rmdoc", "application/zip", archive);
  return archive;
}

// the viewer
const pageArea = (page) => page.getByTestId("viewer-page");
const pageBox = (page) => page.getByRole("textbox", { name: "Page" });
const slot = (page, k) => pageArea(page).locator(`[data-page="${k}"]`);
// page k's drawing: its newest canvas. While a page is drawn again its last drawing stays
// under the new one (plan step PP1), so a page's box can hold two.
const drawing = (page, k) => slot(page, k).locator("canvas").last();
// how far the pages reach past the page area's width (0: no sideways scroll)
const sideways = (page) => pageArea(page).evaluate((el) => el.scrollWidth - el.clientWidth);
// the text selected in the page, spaces made single
const selected = (page) => page.evaluate(() => window.getSelection().toString().replace(/\s+/g, " ").trim());

// a choice of the toolbar's View menu (a layout, a fit, Rotate, Thumbnails)
async function view(page, name) {
  await page.getByRole("button", { name: "View", exact: true }).click();
  const menu = page.getByRole("menu", { name: "View" });
  await menu.getByRole("menuitemradio", { name }).or(menu.getByRole("menuitemcheckbox", { name })).or(menu.getByRole("menuitem", { name })).first().click();
}

// a fresh folder for one test, opened: few items, so every row is on screen
async function inFolder(page, name) {
  await createFolder(page, name);
  await row(page, name).getByText(name).click();
  await expect(page.getByRole("button", { name })).toBeVisible();
}

// the list/grid switch: the visible part is the radio's label
async function showGrid(page) {
  await page.locator('label[for="grid"]').click();
  await expect(page.locator("#grid")).toBeChecked();
}

async function select(page, ...names) {
  for (const n of names) await row(page, n).locator(".filelist-select").click();
}

// names are unique per run, so tests can repeat against the same server
let id = "";
const n = (name) => `${name} ${id}`;
const runId = () => id;

// call once at the top of each spec file: a fresh id per test, confirm dialogs accepted
// (a hook here would be registered only by the first file that loads this module)
function perTest() {
  test.beforeEach(({ page }, info) => {
    id = `${info.repeatEachIndex}${Date.now().toString(36)}`;
    page.on("dialog", (d) => d.accept());
  });
}

// a one-page PDF (300 x 400 units) with each of `lines` as real text, Helvetica; Latin-1 text only
function textPdf(lines) {
  const draw = "BT /F1 14 Tf 20 360 Td 18 TL " + lines.map((l) => `(${l.replace(/[()\\]/g, "\\$&")}) Tj T*`).join(" ") + " ET";
  const objs = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 400]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${draw.length}>>stream\n${draw}\nendstream`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>",
  ];
  let out = "%PDF-1.4\n";
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, "0")} 00000 n \n`;
  out += `trailer<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

// a zip archive, files stored without compression: [[name, Buffer]]
function zipStored(files) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc32 = (b) => {
    let c = 0xffffffff;
    for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const local = [];
  const central = [];
  let offset = 0;
  for (const [name, data] of files) {
    const nb = Buffer.from(name, "utf8");
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6);
    h.writeUInt32LE(crc32(data), 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22);
    h.writeUInt16LE(nb.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8);
    c.writeUInt32LE(crc32(data), 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(nb.length, 28); c.writeUInt32LE(offset, 42);
    local.push(h, nb, data);
    central.push(c, nb);
    offset += h.length + nb.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, cd, end]);
}

// an .rmdoc: a notebook with one page per entry of `rmFiles`, in that order. An entry is
// the name of a page file in internal/rmformat/testdata, a Buffer (the bytes of a page
// file), or null: a page with nothing written, which has no page file. Returns the
// archive; its `pageIds` are the pages' ids in order.
function rmdocWithPages(name, rmFiles) {
  const uuid = () => require("crypto").randomUUID();
  const doc = uuid();
  const pageIds = rmFiles.map(uuid);
  const metadata = { visibleName: name, type: "DocumentType", parent: "", lastModified: String(Date.now()) };
  const content = { fileType: "notebook", formatVersion: 2, cPages: { pages: pageIds.map((id, i) => ({ id, idx: { timestamp: "1:2", value: "b" + String.fromCharCode(97 + i) } })) } };
  const files = [
    [`${doc}.metadata`, Buffer.from(JSON.stringify(metadata))],
    [`${doc}.content`, Buffer.from(JSON.stringify(content))],
  ];
  rmFiles.forEach((rm, i) => {
    if (rm === null) return;
    const bytes = Buffer.isBuffer(rm) ? rm : require("fs").readFileSync(require("path").join(__dirname, "..", "..", "..", "internal", "rmformat", "testdata", rm));
    files.push([`${doc}/${pageIds[i]}.rm`, bytes]);
  });
  const archive = zipStored(files);
  archive.pageIds = pageIds;
  archive.docId = doc;
  return archive;
}

module.exports = { PDF, pdfPages, heavyPdf, textPdf, rmdocWithPages, uploadPdf, uploadRmdoc, pageArea, pageBox, slot, drawing, sideways, selected, view, login, row, treeItem, openTree, createFolder, upload, select, showGrid, inFolder, n, runId, perTest };
