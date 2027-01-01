// The template of a page as the document stores it: a built-in one by its name ("P Dots S"),
// one of the library as "<entry id>:<more>" (docs/protocol.md, 7.2; what follows the colon is
// not known, so it is not read). Answers the name of that entry, as the library has it now;
// with no such entry, the text as it is stored (#331).
export function templateName(stored, entries) {
  const id = stored.split(":")[0];
  const find = (list) => {
    for (const e of list || []) {
      if (e.id === id) return e;
      const inside = find(e.children);
      if (inside) return inside;
    }
    return null;
  };
  return find(entries)?.name || stored;
}
