import { createContext, useContext, useRef } from "react";
import { createPortal } from "react-dom";

import { THUMB, acrossOf, cellOf, dirOf, drawnIn, hiddenOn, hidesOn, hugSize, linesOf, minOf, moveShare, moveSteps, overOn, weightsOf } from "../../layout/schema";
import { barWidth } from "../../layout/scrollbar";
export { barKey } from "../../layout/schema"; // the place of a toolbar (index.jsx)
import { keepView } from "../../layout/store";
import { viewerIds } from "./LayoutBars";
import viewer from "./Viewer.module.scss";

// The documents page drawn from the lab's layout (LAB step 5c), when "Use in the app" is
// on: the layout's rows and columns, each part where the lab puts it; the toolbars (`bars`
// draws one; none when not given: the library, LAB step 5d, as in the lab); resize lines
// between blocks that resize, by mouse or arrow keys, as in the lab; a line let go keeps
// the new shares in the layout in use. Sizes, what grows and the weights of a resize line
// come from the sizing rule shared with the lab (`cellOf`, `weightsOf`, schema.js, LAB step
// 5f A). `slots` holds each part's element (null: not drawn now). Parts over the pages and
// floating toolbars are drawn by the pages' slot, not here. The top menu is the app's own
// (Navigation.jsx).

const isTop = (n) => n.bar && n.bar.includes("brand");

// what is drawn (drawnIn, schema.js): a part with its element; a toolbar with buttons, in
// the viewer only; a box with something drawn in it
const drawn = (k, slots, layout, bars, ctx) => drawnIn(k, (p) => slots[p], (b) => !!bars && viewerIds(layout, b).length > 0, ctx.over);

// the sizing rule's context in the app: the layout's sizes; over the pages: the block's own
// `o`, and on a phone screen the folder tree (a drawer) and Properties (a cover), as in the
// lab (overOn); a part is shown when it has an element; on a phone screen rows are stacked
// as columns (LAB step 5e). `kind`: the screen's kind, from useAppLayout (one reading)
const ctxOf = (layout, slots, kind) => {
  const narrow = kind === "phone";
  return { size: layout.size, over: (n) => !!overOn(n, narrow), shown: (p) => !!slots[p], narrow, bar: barWidth() };
};

// a resize line of `box`: dragged, or moved 16 px by the arrow keys. `a`, `b`: the two blocks
// whose shares it changes (linesOf, schema.js: not always its neighbours)
function Split({ box, dir, label, ctx, a, b, onMove }) {
  const line = useRef(null);
  // the box's weights as drawn now; the blocks beside the line
  // (not while a block of this row or column is folded away, reading.js: its size as drawn
  // then is not its size, and would be saved as such)
  const measure = () => {
    const el = line.current, axis = dir === "row" ? "width" : "height";
    if (el.closest('[data-viewer-bars="hidden"]') && [...el.parentElement.children].some((c) => c.dataset.hide !== undefined)) return null;
    const seen = box.c.map(() => 0);
    [...el.parentElement.children].forEach((c) => { if (c.dataset.ci !== undefined) seen[+c.dataset.ci] = Math.max(1, Math.round(c.getBoundingClientRect()[axis])); });
    // no block made narrower than its parts' lowest width (schema.js)
    return { el, sz: weightsOf(box, seen, ctx), a, b, mins: [minOf(box, box.c[a], ctx), minOf(box, box.c[b], ctx)] };
  };
  const apply = (el, sz) => [...el.parentElement.children].forEach((c) => { if (c.dataset.ci !== undefined && sz[+c.dataset.ci]) c.style.flex = `${sz[+c.dataset.ci]} 1 0`; });
  const down = (e) => {
    e.preventDefault();
    const m = measure(), start = dir === "row" ? e.clientX : e.clientY;
    if (!m) return;
    m.el.setPointerCapture(e.pointerId);
    let sz = m.sz, moved = false;
    const mv = (ev) => { moved = true; sz = moveShare(m.sz, m.a, m.b, (dir === "row" ? ev.clientX : ev.clientY) - start, m.mins); apply(m.el, sz); };
    const up = () => {
      m.el.removeEventListener("pointermove", mv);
      m.el.removeEventListener("pointerup", up);
      m.el.removeEventListener("pointercancel", up);
      if (moved) onMove(sz);
    };
    m.el.addEventListener("pointermove", mv);
    m.el.addEventListener("pointerup", up);
    m.el.addEventListener("pointercancel", up);
  };
  const key = (e) => {
    const d = { ArrowLeft: -16, ArrowUp: -16, ArrowRight: 16, ArrowDown: 16 }[e.key];
    if (!d || e.altKey || e.ctrlKey || e.metaKey) return; // browser keys keep working
    e.preventDefault();
    const m = measure();
    if (m) onMove(moveShare(m.sz, m.a, m.b, d, m.mins));
  };
  return <div ref={line} className={`${viewer.split} ${viewer["s_" + dir]}`} role="separator" tabIndex={0} data-split=""
    aria-orientation={dir === "row" ? "vertical" : "horizontal"} aria-label={label} onPointerDown={down} onKeyDown={key} />;
}

// The line beside a part as large as its items (Thumbnails, LAB step 5k). Dragged, or moved
// by the arrow keys, it steps whole items (moveSteps, schema.js): the part follows while the
// line moves; let go, the number across is kept in the layout in use. `i`: that part's place
// in `box`.
function StepLine({ box, i, dir, label, ctx, onAcross }) {
  const line = useRef(null);
  const k = box.c[i], along = dir === "col";
  // the part's cell, the box's room that way, and the side of the part the line is on
  const at = () => {
    const el = line.current, cell = [...el.parentElement.children].find((c) => c.dataset.ci === String(i));
    return { el, cell, room: el.parentElement.getBoundingClientRect()[along ? "height" : "width"], sign: el.previousElementSibling === cell ? 1 : -1 };
  };
  const show = (cell, v) => {
    cell.style[along ? "height" : "width"] = `${hugSize(ctx.size, v, along, ctx.bar)}px`;
    cell.querySelector("[data-run]")?.style.setProperty("--t-n", v);
  };
  const down = (e) => {
    e.preventDefault();
    const s = at(), start = along ? e.clientY : e.clientX;
    s.el.setPointerCapture(e.pointerId);
    let v = acrossOf(k);
    const mv = (ev) => { v = moveSteps(k, s.sign * ((along ? ev.clientY : ev.clientX) - start), ctx.size, along, s.room, ctx.bar); show(s.cell, v); };
    const up = () => {
      s.el.removeEventListener("pointermove", mv);
      s.el.removeEventListener("pointerup", up);
      s.el.removeEventListener("pointercancel", up);
      if (v !== acrossOf(k)) onAcross(v);
    };
    s.el.addEventListener("pointermove", mv);
    s.el.addEventListener("pointerup", up);
    s.el.addEventListener("pointercancel", up);
  };
  const key = (e) => {
    const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!d || e.altKey || e.ctrlKey || e.metaKey) return; // browser keys keep working
    e.preventDefault();
    const s = at(), one = hugSize(ctx.size, 2, along) - hugSize(ctx.size, 1, along);
    const v = moveSteps(k, s.sign * d * one, ctx.size, along, s.room, ctx.bar);
    if (v !== acrossOf(k)) onAcross(v);
  };
  // a separator that takes the keyboard says its value: how many across now, of how many
  return <div ref={line} className={`${viewer.split} ${viewer["s_" + dir]}`} role="separator" tabIndex={0} data-split="" data-step=""
    aria-orientation={dir === "row" ? "vertical" : "horizontal"} aria-label={label} aria-valuenow={acrossOf(k)} aria-valuemin={1} aria-valuemax={THUMB.most}
    aria-valuetext={`${acrossOf(k)} across`} title="Drag to show more or fewer" onPointerDown={down} onKeyDown={key} />;
}

function Node({ n, path, layout, slots, bars, kind, onSizes, onAcross }) {
  const ctx = ctxOf(layout, slots, kind);
  if (isTop(n) || ctx.over(n)) return null; // the app's top menu; drawn over the pages
  if (n.bar) return drawn(n, slots, layout, bars, ctx) ? bars(n, path) : null;
  if (n.p) return slots[n.p] ?? null;
  const dir = dirOf(n, ctx) === "row" ? "row" : "col"; // a row is a column on a phone screen
  const kids = n.c.map((k, i) => ({ k, i })).filter((o) => drawn(o.k, slots, layout, bars, ctx) && !hiddenOn(n, o.k, ctx)); // phone: no Thumbnails beside the pages
  if (!kids.length) return null;
  // which line stands in each gap: a share line, a stepping line beside Thumbnails, or none
  // (one rule for the lab and the app: linesOf, schema.js)
  const lines = linesOf(n, kids.map((o) => o.i), ctx);
  const strip = cellOf(n, kids[0].k, kids[0].i, ctx).strip; // a row of strips: the Path, toolbars
  const name = (k) => (k.p ? { side: "Folder tree", crumbs: "Path", pages: "Pages", thumbs: "Thumbnails", props: "Properties" }[k.p] : k.bar ? "Toolbar" : "blocks");
  const out = [];
  kids.forEach((o, j) => {
    const ln = j ? lines[j - 1] : null;
    if (ln && ln.step !== undefined) {
      out.push(<StepLine key={`t${o.i}`} box={n} i={ln.step} dir={dir} ctx={ctx} label={`${name(n.c[ln.step])}: more or fewer across`} onAcross={(v) => onAcross([...path, ln.step], v)} />);
    } else if (ln) {
      out.push(<Split key={`s${o.i}`} box={n} dir={dir} ctx={ctx} a={ln.a} b={ln.b} label={`Resize ${name(n.c[ln.a])} and ${name(n.c[ln.b])}`} onMove={(sz) => onSizes(path, sz)} />);
    }
    const c = cellOf(n, o.k, o.i, ctx);
    // the rule's order, as the lab: a share, grows, a width, a height, or the content's size
    const style = { share: { flex: `${c.share} 1 0` }, grow: { flex: "1 1 0" }, width: { width: c.width, flex: "none" }, height: { height: c.height, flex: "none" }, content: { flex: "none" } }[c.mode];
    // a part as large as its items (Thumbnails) never takes more than half of its box
    if (c.hug) style[dir === "row" ? "maxWidth" : "maxHeight"] = "50%";
    // in a row of strips: a toolbar never narrower than its buttons, the Path not under 120 px
    // (`--hmin`: the lowest width gives way while the block is folded, reading.js)
    if (strip && !ctx.narrow) style.minWidth = `var(--hmin, ${o.k.p ? "120px" : "max-content"})`;
    // a share in a row: never under its parts' lowest width, however narrow the window
    else if (c.share && dir === "row") style.minWidth = `var(--hmin, ${minOf(n, o.k, ctx)}px)`;
    // hide while reading (schema.js hidesOn; the look: reading.js)
    const hide = hidesOn(o.k, ctx.narrow) ? "" : undefined;
    out.push(<div key={o.i} className={`${viewer.lcell} ${viewer["lc_" + dir]}`} style={style} data-ci={o.i} data-hide={hide}>
      {c.mode === "grow" && o.k.p && c.width
        // a part that grows keeps its own width inside, as the lab draws it
        ? <div className={viewer.lpart} style={{ width: c.width }}><Node n={o.k} path={[...path, o.i]} layout={layout} slots={slots} bars={bars} kind={kind} onSizes={onSizes} onAcross={onAcross} /></div>
        : <Node n={o.k} path={[...path, o.i]} layout={layout} slots={slots} bars={bars} kind={kind} onSizes={onSizes} onAcross={onAcross} />}
    </div>);
  });
  return <div className={`${viewer.lbox} ${viewer["lb_" + (strip ? "strip" : dir)]}`}>{out}</div>;
}

// the whole tree but the top menu; `bars(node, path)` draws a toolbar (none: no toolbars)
export default function LayoutTree({ layout, slots, bars, kind = "desktop" }) {
  // a resize line let go: the box's new shares kept in the layout in use
  const onSizes = (path, sz) => {
    const next = JSON.parse(JSON.stringify(layout));
    path.reduce((n, i) => n.c[i], next.tree).sz = sz;
    keepView(kind, next); // in the layout of the kind of screen drawn
  };
  // a stepping line let go: the number across kept on its block (one: not kept)
  const onAcross = (path, v) => {
    const next = JSON.parse(JSON.stringify(layout));
    const k = path.reduce((n, i) => n.c[i], next.tree);
    if (v > 1) k.across = v; else delete k.across;
    keepView(kind, next);
  };
  return <div className={viewer.ltree} data-testid="layout-tree"><Node n={layout.tree} path={[]} layout={layout} slots={slots} bars={bars} kind={kind} onSizes={onSizes} onAcross={onAcross} /></div>;
}

// One page, one tree (LAB step 5f B). The documents page (index.jsx) draws the tree once,
// with an empty place (`Slot`) for each part the folder or the viewer fills and for each
// toolbar; the folder (Folder.jsx) and the viewer (File.jsx) put their parts there
// (`Fill`, a React portal). The tree, the folder tree and every part the page owns are not
// rebuilt when a document finishes loading or a folder or a document opens. `host`:
// `targets` (the places, by name), `refFor(name)`, `setShown` (what the content shows now:
// Thumbnails, Properties).
export const LayoutHost = createContext(null);
export const useLayoutHost = () => useContext(LayoutHost);
// an empty place of the tree, filled by the folder or the viewer
export function Slot({ name, className }) {
  const host = useLayoutHost();
  return <div ref={host.refFor(name)} className={`${viewer.slot} ${className || ""}`} data-slot={name} />;
}
// what the folder or the viewer puts in a place (nothing until the place exists)
export function Fill({ name, children }) {
  const host = useLayoutHost();
  const el = host && host.targets[name];
  return el ? createPortal(children, el) : null;
}
