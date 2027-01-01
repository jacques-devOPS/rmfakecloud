// How the fields of Properties are laid out (#155): name and value side by side, in as many
// columns as the block's width allows. Letters and spacing never change; only the number of
// columns does. Shared by the lab and the app.
//
// The rule, for groups of fields (Document, PDF file):
// - the columns of a group are filled from the top down and are equally long, or the last
//   one is a field shorter, so that no field stands alone in a column;
// - the groups stand one above the other, their names and their values lined up with each
//   other, or next to each other;
// - of what fits the width, the lowest block wins; of equally low ones the groups one above
//   the other, then the one with the fewest columns.

// spacing and the longest value, in em of the block's text
export const FIELD = { gap: 0.5, cols: 1.2, groups: 2, value: 8.5 };

export const rowsOf = (n, c) => Math.ceil(n / c);
// may n fields stand in c columns
export const evenIn = (n, c) => {
  if (c === 1) return true;
  const rows = rowsOf(n, c), last = n - rows * (c - 1);
  return rows > 1 && last >= Math.max(2, rows - 1);
};
// the most columns a group may have, up to c
const upTo = (n, c) => {
  while (!evenIn(n, c)) c--;
  return c;
};

// The width of groups that share their columns (one group, or groups one above the other),
// each in its own number of columns. A field is [width of its name, width of its value]; in
// a group with more than one column a value longer than the limit is counted as cut, unless
// `whole`.
export function sharedWidth(groups, cols, em, whole = false) {
  const names = [], values = [];
  groups.forEach((fields, g) => {
    const rows = rowsOf(fields.length, cols[g]), cap = cols[g] > 1 && !whole ? FIELD.value * em : Infinity;
    fields.forEach(([name, value], i) => {
      const c = Math.floor(i / rows);
      names[c] = Math.max(names[c] || 0, name);
      values[c] = Math.max(values[c] || 0, Math.min(cap, value));
    });
  });
  return names.reduce((w, n, c) => w + n + FIELD.gap * em + values[c], (names.length - 1) * FIELD.cols * em);
}

// { beside: the groups next to each other, cols: the columns of each group, cut: there is no
// room for the long values }
export function fieldColumns(groups, room, em) {
  const most = Math.max(1, ...groups.map((g) => g.length));
  const space = (groups.length - 1) * FIELD.groups * em, sum = (l) => l.reduce((a, b) => a + b, 0);
  const above = [], beside = [];
  for (let c = 1; c <= most; c++) {
    const cols = groups.map((g) => upTo(g.length, c));
    if (Math.max(...cols) !== c) continue; // no group can stand in c columns
    const widths = groups.map((g, i) => sharedWidth([g], [cols[i]], em)), rows = groups.map((g, i) => rowsOf(g.length, cols[i]) + 1);
    above.push({ beside: false, cols, w: sharedWidth(groups, cols, em), h: sum(rows) });
    if (groups.length > 1) beside.push({ beside: true, cols, w: sum(widths) + space, h: Math.max(...rows) });
  }
  let best = null;
  for (const o of [...above, ...beside]) if (o.w <= room && (!best || o.h < best.h)) best = o;
  // narrower than one column: one column, its values cut
  const { beside: next, cols } = best || { beside: false, cols: groups.map(() => 1) };
  const whole = next ? sum(groups.map((g, i) => sharedWidth([g], [cols[i]], em, true))) + space : sharedWidth(groups, cols, em, true);
  return { beside: next, cols, cut: whole > room };
}

// Lays out a drawn block: `box` holds a <section> per group, each with a <dl> of
// <div><dt><dd></div>. Not pure: it measures the text as drawn.
export function layFields(box) {
  const lists = [...box.querySelectorAll("dl")];
  if (!lists.length || !box.clientWidth) return;
  const range = document.createRange();
  const wide = (el) => { range.selectNodeContents(el); return Math.ceil(range.getBoundingClientRect().width); };
  const groups = lists.map((dl) => [...dl.children].map((f) => [wide(f.children[0]), wide(f.children[1])]));
  const em = parseFloat(getComputedStyle(box).fontSize);
  const lay = (room) => {
    const { beside, cols, cut } = fieldColumns(groups, room, em);
    box.toggleAttribute("data-beside", beside);
    box.style.setProperty("--most", Math.max(...cols));
    lists.forEach((dl, i) => {
      dl.style.setProperty("--cols", cols[i]);
      dl.style.setProperty("--rows", rowsOf(groups[i].length, cols[i]));
      dl.toggleAttribute("data-cut", cut && cols[i] > 1);
      // every column but the first keeps its distance from the one before
      [...dl.children].forEach((f, j) => f.classList.toggle("next", j >= rowsOf(groups[i].length, cols[i])));
    });
  };
  // first as if there were no scroll bar; again when one is needed and takes room
  const scroller = box.parentElement, line = getComputedStyle(scroller);
  const bar = () => scroller.offsetWidth - scroller.clientWidth - parseFloat(line.borderLeftWidth) - parseFloat(line.borderRightWidth);
  lay(box.clientWidth + Math.max(0, bar()));
  if (bar() > 1) lay(box.clientWidth);
}

// The look, once, for the lab and the app: name and value side by side, filled from the top
// down, each field two cells. Groups one above the other share their columns, so their values
// line up; next to each other each has its own. The columns fill the width. The colour of the
// names: `--fields-name`; letters: those around it.
export const FIELDS_CSS = `
.fields,.fields section,.fields dl{display:grid;align-content:start;column-gap:.5em}
.fields{grid-template-columns:repeat(var(--most,1),max-content minmax(0,auto));padding-bottom:6px}
.fields section,.fields dl,.fields h4{grid-column:1/-1}
.fields section,.fields dl,.fields dl>div{grid-template-columns:subgrid;min-width:0}
.fields h4{font-size:.75em;font-weight:700;line-height:inherit;margin:12px 0 2px;text-transform:uppercase}
.fields h4,.fields dt{color:var(--fields-name,inherit);opacity:.8}
.fields dl{margin:0;grid-auto-flow:column;grid-template-rows:repeat(var(--rows,1),auto)}
.fields[data-beside]{grid-auto-flow:column;grid-template-columns:none;column-gap:2em}
.fields[data-beside]>section{grid-column:auto;grid-template-columns:none}
.fields[data-beside] dl{grid-template-columns:repeat(var(--cols),max-content minmax(0,auto))}
.fields dl>div{display:grid;grid-column:span 2;align-items:baseline}
.fields dt{font-size:.9em;font-weight:400}
.fields dd{margin:0;overflow:hidden;text-overflow:ellipsis;text-align:right}
.fields dt,.fields dd{white-space:nowrap}
.fields dl[data-cut] dd{max-width:8.5em}
.fields dl>.next dt{margin-left:.78em} /* .7em of the text around, as dt is .9em: with the gap, 1.2em between columns */
`;

export function installFieldStyle(doc = document) {
  if (doc.getElementById("fields-look")) return;
  const el = doc.createElement("style");
  el.id = "fields-look";
  el.textContent = FIELDS_CSS;
  doc.head.appendChild(el);
}
