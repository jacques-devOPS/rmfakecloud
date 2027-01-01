import { useEffect, useState } from "react";
import { Button, ButtonGroup, Dropdown, InputGroup } from "react-bootstrap";
import { FaChevronRight, FaChevronLeft, FaMinus, FaPlus } from "react-icons/fa6";
import { AiOutlineDownload } from "react-icons/ai";
import { BsEye, BsArrowClockwise, BsArrowsAngleExpand, BsInfoCircle, BsLayoutSplit, BsLayoutSidebar } from "react-icons/bs";

import { ALLBTN } from "../../layout/blocks";
import { allBars, barGroups, barShows, hidesOn, menuSections, placeOf } from "../../layout/schema";
import useMenuItems from "../../components/MenuItems";
import { percent } from "./zoom";
import { PageBox, Choices } from "./ViewerToolbar";
import viewer from "./Viewer.module.scss";

// The viewer's toolbars drawn from the lab's layout (LAB step 5b), when "Use in the app" is
// on: every toolbar of the layout but the top menu, its buttons in its order and in its
// left, centre and right groups; a floating toolbar over the pages at its place. The
// buttons are the viewer's own (ViewerToolbar's pieces and handlers); which ones show and
// what each menu holds follow the rules shared with the lab (buttonShown, menuSections).
// The menu items and the items made in the lab (#256, step 2) are drawn in them too, by the
// one component that draws them in the top menu (MenuItems.jsx), and so are the library's buttons
// (Upload, New folder, …), which make the library's own toolbar. Not yet: the viewer's own buttons in the top menu or in a menu.

// runs of buttons drawn joined, as in the lab
const JOIN = [["prev", "next", "page", "count"], ["zminus", "zoom", "zplus"], ["list", "grid"]];

// a button that opens a menu
function MenuButton({ id, label, title, sections, v, children, className }) {
  return (
    <Dropdown as={ButtonGroup} className={className}>
      <Dropdown.Toggle size="sm" variant="outline-secondary" aria-label={label} title={title || label} disabled={!v.loaded}>{children}</Dropdown.Toggle>
      <Dropdown.Menu role="menu" aria-label={label}><Choices sections={sections} v={v} idp={`m-${id}`} /></Dropdown.Menu>
    </Dropdown>
  );
}

// one button of the layout, by its id in the block list
function ViewerButton({ id, layout, v }) {
  const g = layout.groups;
  const btn = (label, title, onClick, disabled, icon, extra = {}) => (
    <Button key={id} size="sm" variant="outline-secondary" aria-label={label} title={title} onClick={onClick} disabled={!v.loaded || disabled} {...extra}>{icon}</Button>
  );
  switch (id) {
    case "prev": return btn("Previous page", "Previous page (←)", v.onPrev, !v.canPrev, <FaChevronLeft />);
    case "next": return btn("Next page", "Next page (→)", v.onNext, !v.canNext, <FaChevronRight />);
    case "page": return <PageBox key={id} page={v.page} pages={v.pages} onPage={v.onPage} disabled={!v.loaded} />;
    case "count": {
      const text = `/ ${v.loaded ? v.pages : "–"}`;
      return g.layout === "count"
        ? <MenuButton key={id} id={id} label="Layout" title="Layout" sections={menuSections(g, "count")} v={v} className={viewer.pages}>{text}</MenuButton>
        : <InputGroup.Text key={id} className={viewer.pages}>{text}</InputGroup.Text>;
    }
    case "zminus": return btn("Zoom out", "Zoom out (Ctrl −)", v.onZoomOut, !v.canZoomOut, <FaMinus />);
    case "zplus": return btn("Zoom in", "Zoom in (Ctrl +)", v.onZoomIn, !v.canZoomIn, <FaPlus />);
    case "zoom": {
      const text = v.loaded && v.zoom ? percent(v.zoom) : "–";
      return g.fit === "zoom"
        ? <MenuButton key={id} id={id} label="Fit" title="Fit" sections={menuSections(g, "zoom")} v={v} className={viewer.percent}>{text}</MenuButton>
        : btn(`Zoom ${v.zoom ? percent(v.zoom) : ""}, back to the fit`, "Back to the fit (Ctrl 0)", v.onRefit, false, text, { className: viewer.percent });
    }
    case "rotate": return btn("Rotate", "Rotate", v.onRotate, false, <BsArrowClockwise />);
    case "thumbs": return btn("Thumbnails", "Thumbnails", v.onThumbnails, false, <BsLayoutSidebar />, { "aria-pressed": v.thumbnails, active: v.thumbnails });
    case "props": return btn("Properties", "Properties", v.onProperties, false, <BsInfoCircle />, { "aria-pressed": v.properties, active: v.properties });
    case "fitbtn": return <MenuButton key={id} id={id} label="Fit" sections={menuSections(g, "fitbtn")} v={v}><BsArrowsAngleExpand /></MenuButton>;
    case "layoutbtn": return <MenuButton key={id} id={id} label="Layout" sections={menuSections(g, "layoutbtn")} v={v}><BsLayoutSplit /></MenuButton>;
    case "view": return <MenuButton key={id} id={id} label="View" sections={menuSections(g, "view")} v={v}><BsEye /> <span className={viewer.label}>View</span></MenuButton>;
    case "export":
      return (
        <Dropdown key={id} as={ButtonGroup}>
          <Dropdown.Toggle size="sm" variant="outline-secondary" aria-label="Download" title="Download"><AiOutlineDownload /></Dropdown.Toggle>
          <Dropdown.Menu>
            <Dropdown.Item onClick={v.onDownloadPdf}>Download PDF</Dropdown.Item>
            <Dropdown.Item onClick={v.onDownloadRmdoc}>Download .rmdoc</Dropdown.Item>
          </Dropdown.Menu>
        </Dropdown>
      );
    default: return null;
  }
}

// a group's ids drawn, runs of joined buttons together
function Runs({ ids, layout, v, menu, group }) {
  const out = [], draw = (id) => (ALLBTN.includes(id) ? <ViewerButton key={id} id={id} layout={layout} v={v} /> : menu.draw(id, group));
  for (let i = 0; i < ids.length;) {
    const set = JOIN.find((j) => j.includes(ids[i]));
    let n = 1;
    while (set && i + n < ids.length && set.includes(ids[i + n])) n++;
    const run = ids.slice(i, i + n).map(draw);
    if (n > 1 && set === JOIN[0]) out.push(<InputGroup key={ids[i]} size="sm" className={viewer.pagesgroup} role="group" aria-label="Pages">{run}</InputGroup>);
    else if (n > 1) out.push(<ButtonGroup key={ids[i]} aria-label={set === JOIN[1] ? "Zoom" : "List or grid"}>{run}</ButtonGroup>);
    else out.push(...run);
    i += n;
  }
  return out;
}

// what a toolbar shows: the rule shared with the lab (barShows, schema.js), for what is on the
// screen now and what this user has (`menu`: useMenuItems)
export const barIds = (layout, bar, viewing, menu) => barShows(layout, bar, { ...menu.on, viewing }).filter((i) => ALLBTN.includes(i) || menu.has(i));
export const useBarItems = (layout) => useMenuItems({ menus: layout?.menus, use: "lab", hasLab: true });

// one toolbar of the layout; `v`: the viewer's values and handlers (none: the library)
export function Bar({ layout, bar, v, floating, narrow }) {
  const menu = useBarItems(layout);
  const g = barGroups(layout, barIds(layout, bar, !!v, menu));
  return (
    <div className={`${viewer.toolbar} ${viewer.lbar} ${floating ? viewer.lfloat : ""}`} data-bar="" data-testid={floating ? "layout-float" : "layout-toolbar"} data-hide={floating && hidesOn(bar, narrow) ? "" : undefined}>
      {["left", "center", "right"].map((k) => g[k].length > 0 && (
        <div key={k} className={`${viewer.lgroup} ${viewer["l" + k]}`} data-group={k}><Runs ids={g[k]} layout={layout} v={v} menu={menu} group={k} /></div>
      ))}
    </div>
  );
}

// the floating toolbars: one stack per place over the pages (as in the lab); not the one holding
// the name, the top menu, which the app draws itself (Navigation.jsx)
export function FloatingBars({ layout, v, narrow }) {
  const menu = useBarItems(layout), stacks = {};
  allBars(layout.tree)
    .filter((b) => b.o === "float" && !b.bar.includes("brand") && barIds(layout, b, !!v, menu).length)
    .forEach((b) => (stacks[placeOf(b)] = stacks[placeOf(b)] || []).push(b));
  return Object.entries(stacks).map(([at, bars]) => {
    const [vt, h] = at.split("-");
    return (
      <div key={at} className={`${viewer.fl} ${viewer["v_" + vt]} ${viewer["h_" + h]}`} data-at={at}>
        {bars.map((b, i) => <Bar key={i} layout={layout} bar={b} v={v} floating narrow={narrow} />)}
      </div>
    );
  });
}

// The room the floating toolbars take at the bottom of the place they float over (px, 0: none),
// for a list whose last items must scroll above them: [ref of that place, room]
export function useFloatRoom() {
  const [box, setBox] = useState(null), [room, setRoom] = useState(0);
  useEffect(() => {
    if (!box) { setRoom(0); return undefined; }
    const bars = () => [...box.querySelectorAll('[data-at^="bottom"]')];
    const measure = () => {
      const end = box.getBoundingClientRect().bottom;
      setRoom(Math.max(0, ...bars().map((b) => Math.ceil(end - b.getBoundingClientRect().top) + 8)));
    };
    const size = new ResizeObserver(measure);
    const watch = () => { size.disconnect(); [box, ...bars()].forEach((b) => size.observe(b)); measure(); };
    const list = new MutationObserver(watch); // a floating toolbar comes or goes
    list.observe(box, { childList: true });
    watch();
    return () => { size.disconnect(); list.disconnect(); };
  }, [box]);
  return [setBox, room];
}
