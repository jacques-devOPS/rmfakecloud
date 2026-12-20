import { useRef } from "react";

import { moveShare, sizable } from "../../layout/schema";
import { useInApp } from "../../layout/store";
import { Bar, viewerIds } from "./LayoutBars";
import viewer from "./Viewer.module.scss";

// The documents page drawn from the lab's layout (LAB step 5c), when "Use in the app" is
// on: the layout's rows and columns, each part where the lab puts it, with its size; the
// toolbars (Bar; none when `v` is not given: the library, LAB step 5d, as in the lab); resize
// lines between blocks that resize, with the arithmetic shared with the lab (moveShare); a
// line let go keeps the new shares in the layout in use. `slots` holds each part's element
// (null: not drawn now). Parts over the pages and floating toolbars are
// drawn by the pages' slot, not here. The top menu is the app's own (Navigation.jsx).

const isTop = (n) => n.bar && n.bar.includes("brand");

// a part with its element; a toolbar with buttons, in the viewer only
const drawn = (k, slots, layout, v) =>
  k.p ? !!slots[k.p] : k.bar ? !!v && viewerIds(layout, k).length > 0 : true;

// the parts' widths in a row, as in the lab (the thumbnail column has room for its padding)
const widthOf = (layout, p) => (p === "thumbs" ? layout.size.thumbs + 18 : layout.size[p] || 0);

function Split({ dir, label, onMove }) {
  const line = useRef(null);
  const down = (e) => {
    e.preventDefault();
    const el = line.current, axis = dir === "row" ? "width" : "height";
    el.setPointerCapture(e.pointerId);
    const kids = [...el.parentElement.children].filter((c) => c.dataset.ci !== undefined);
    const start = dir === "row" ? e.clientX : e.clientY;
    const sizes = kids.map((c) => Math.max(1, Math.round(c.getBoundingClientRect()[axis])));
    const a = kids.indexOf(el.previousElementSibling), b = kids.indexOf(el.nextElementSibling);
    let sz = sizes;
    const apply = () => kids.forEach((c, i) => { if (c.dataset.rs) c.style.flex = `${sz[i]} 1 0`; });
    const mv = (ev) => { sz = moveShare(sizes, a, b, (dir === "row" ? ev.clientX : ev.clientY) - start); apply(); };
    const up = () => {
      el.removeEventListener("pointermove", mv);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      onMove(kids.map((c, i) => [+c.dataset.ci, sz[i]]));
    };
    el.addEventListener("pointermove", mv);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };
  return <div ref={line} className={`${viewer.split} ${viewer["s_" + dir]}`} role="separator" aria-orientation={dir === "row" ? "vertical" : "horizontal"} aria-label={label} onPointerDown={down} />;
}

function Node({ n, path, layout, slots, v, onSizes }) {
  if (isTop(n) || n.o) return null; // the app's top menu; drawn over the pages
  if (n.bar) return drawn(n, slots, layout, v) ? <Bar layout={layout} bar={n} v={v} /> : null;
  if (n.p) return slots[n.p] ?? null;
  const dir = n.d === "row" ? "row" : "col";
  const strip = dir === "row" && !sizable(n); // a row of strips: the Path, toolbars
  const kids = n.c
    .map((k, i) => ({ k, i, el: <Node n={k} path={[...path, i]} layout={layout} slots={slots} v={v} onSizes={onSizes} /> }))
    .filter((o) => drawn(o.k, slots, layout, v) && !(o.k.o) && !isTop(o.k));
  if (!kids.length) return null;
  const useSz = Array.isArray(n.sz) && n.sz.length === n.c.length;
  const resizes = (k) => !k.o && (sizable(k) || strip);
  const name = (k) => (k.p ? { side: "Folder tree", crumbs: "Path", pages: "Pages", thumbs: "Thumbnails", props: "Properties" }[k.p] : k.bar ? "Toolbar" : "blocks");
  const out = [];
  kids.forEach((o, j) => {
    const prev = kids[j - 1];
    if (prev && resizes(prev.k) && resizes(o.k)) {
      out.push(<Split key={`s${o.i}`} dir={dir} label={`Resize ${name(prev.k)} and ${name(o.k)}`}
        onMove={(pairs) => onSizes(path, n.c.map((_, i) => (pairs.find(([ci]) => ci === i) || [i, (n.sz && n.sz[i]) || 0])[1]))} />);
    }
    const mine = useSz && resizes(o.k);
    const w = dir === "row" && !strip && !mine && o.k.p ? widthOf(layout, o.k.p) : 0;
    // what takes the room left: the pages, a row or column holding a block that resizes, the
    // Path in a row of strips; a row of strips (the Path, toolbars) keeps its own height
    const grows = mine || o.k.p === "pages" || (o.k.c && !w && sizable(o.k)) || (strip && o.k.p);
    const style = mine ? { flex: `${Math.max(1, n.sz[o.i])} 1 0` } : w ? { width: w, flex: "none" } : grows ? { flex: "1 1 0" } : { flex: "none" };
    if (strip) style.minWidth = o.k.p ? 120 : "max-content";
    out.push(<div key={o.i} className={`${viewer.lcell} ${viewer["lc_" + dir]}`} style={style} data-ci={o.i} data-rs={resizes(o.k) ? 1 : undefined}>{o.el}</div>);
  });
  return <div className={`${viewer.lbox} ${viewer["lb_" + (strip ? "strip" : dir)]}`}>{out}</div>;
}

// the whole tree but the top menu
export default function LayoutTree({ layout, slots, v }) {
  // a resize line let go: the box's new shares kept in the layout in use
  const onSizes = (path, sz) => {
    const next = JSON.parse(JSON.stringify(layout));
    path.reduce((n, i) => n.c[i], next.tree).sz = sz;
    useInApp(next);
  };
  return <div className={viewer.ltree} data-testid="layout-tree"><Node n={layout.tree} path={[]} layout={layout} slots={slots} v={v} onSizes={onSizes} /></div>;
}
