// The name of a page's template: run with `node --test`
import test from "node:test";
import assert from "node:assert/strict";
import { templateName } from "./templates.js";

const ID = "11111111-2222-3333-4444-555555555555";
const library = [{ id: "root", name: "My Files", children: [{ id: "f", name: "Folder", children: [{ id: ID, name: "Isometric" }] }] }, { id: "trash", name: "Trash", children: null }];

test("a template of the library has its entry's name, in any folder, whatever follows the colon", () => {
  assert.equal(templateName(`${ID}:p`, library), "Isometric");
  assert.equal(templateName(`${ID}:x`, library), "Isometric");
  assert.equal(templateName(ID, library), "Isometric");
});

test("a built-in template and one the library does not have stay as stored", () => {
  const gone = "99999999-2222-3333-4444-555555555555:p";
  assert.equal(templateName("P Dots S", library), "P Dots S");
  assert.equal(templateName(gone, library), gone);
  assert.equal(templateName(gone, null), gone); // the library is not read yet
});
