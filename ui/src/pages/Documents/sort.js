// Order of the items in a folder, for the list and the grid alike: folders first, then
// by the chosen column. Names compare as people read them: "2" before "10", case and
// accents ignored. The last choice is remembered in this browser.

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const KEY = "rmfakecloud.sort";
const COLUMNS = ["name", "metadata", "lastModified"];
export const DEFAULT_SORT = { id: "name", desc: false };

const byName = (a, b) => collator.compare(a.data.name, b.data.name);
const amount = (f) => (f.isLeaf ? f.data.size || 0 : f.children?.length || 0);
const time = (f) => Date.parse(f.data.lastModified) || 0;

const primary = {
  name: byName,
  metadata: (a, b) => amount(a) - amount(b),
  lastModified: (a, b) => time(a) - time(b),
};

// equal sizes or dates: by name, A to Z, in both directions
export function sortItems(items, { id, desc }) {
  const cmp = primary[id] || byName;
  const dir = desc ? -1 : 1;
  return [...items].sort((a, b) => (a.isLeaf - b.isLeaf) || dir * cmp(a, b) || byName(a, b));
}

// the order after a column is picked, as the list's headings do it: the same column again turns
// the order around; another one starts from A to Z, or with the largest or newest first
export const nextSort = ({ id, desc }, to) => ({ id: to, desc: to === id ? !desc : to !== "name" });

// browser storage can be missing or refuse (private windows): the default then
export function loadSort() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && COLUMNS.includes(s.id)) return { id: s.id, desc: !!s.desc };
  } catch {
    // default below
  }
  return DEFAULT_SORT;
}

export function saveSort(sort) {
  try {
    localStorage.setItem(KEY, JSON.stringify(sort));
  } catch {
    // not remembered; the order still applies
  }
}
