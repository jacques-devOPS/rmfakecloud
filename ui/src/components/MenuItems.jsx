// The items of the menus and toolbars that are not the viewer's own buttons, drawn the same
// wherever the layout puts them (#256, step 2): the original entries (Documents, Admin, the
// account menu, …), the library's buttons (Upload, New folder, …) and the menus and buttons made
// in the lab. A button of the library and a made item that call the same function run the same
// code: the one in the register (actions.js).
import { Fragment } from "react";
import { Button, Dropdown, Nav, NavDropdown, Spinner } from "react-bootstrap";
import { NavLink, useHistory } from "react-router-dom";
import { FaCheck } from "react-icons/fa6";
import {
  BsArrowClockwise, BsArrowLeft, BsArrowsAngleExpand, BsBoxArrowUp, BsChevronLeft, BsChevronRight, BsDash, BsDisplay, BsDownload, BsEye, BsFileEarmark,
  BsFileText, BsFolder, BsFolderPlus, BsFolderSymlink, BsGear, BsGrid, BsInfoCircle, BsLayoutSidebar, BsLayoutSidebarInset, BsLayoutSplit, BsLink45Deg, BsListUl, BsPencil, BsPlug, BsPlus, BsTrash,
} from "react-icons/bs";

import { logout } from "../common/actions";
import { useAuthState } from "../common/useAuthContext";
import { useActions } from "../layout/actions";
import { ITEMS, LIBBTN } from "../layout/blocks";
import { callOf, canRun, fnOf, runsAlone } from "../layout/functions";
import { isDropdown } from "../layout/schema";
import { setUse } from "../layout/store";
import SelectAll from "./SelectAll";
import styles from "./MenuItems.module.scss";

// the app's icon for each name a made item can have (ICONS, functions.js)
const ICON = {
  grid: BsGrid, list: BsListUl, eye: BsEye, info: BsInfoCircle, cog: BsGear, plus: BsPlus, minus: BsDash, prev: BsChevronLeft, next: BsChevronRight, up: BsBoxArrowUp, dl: BsDownload,
  back: BsArrowLeft, rotate: BsArrowClockwise, fit: BsArrowsAngleExpand, lay: BsLayoutSplit, thumbs: BsLayoutSidebar, side: BsLayoutSidebarInset, folder: BsFolder, file: BsFileEarmark,
  docs: BsFileText, move: BsFolderSymlink, edit: BsPencil, trash: BsTrash, plug: BsPlug, link: BsLink45Deg, screen: BsDisplay,
};
// the library's buttons: the icon, and in the Trash the function that takes the place of theirs
const LIBRARY = { upload: BsBoxArrowUp, newfolder: BsFolderPlus, rename: BsPencil, move: BsFolderSymlink, trash: BsTrash, list: BsListUl, grid: BsGrid, emptytrash: BsTrash };
const IN_TRASH = { move: "restore", trash: "delete" };
const TRASH_NAMES = { restore: "Restore", delete: "Delete permanently", emptytrash: "Empty Trash" };
const PAGES = { documents: "/documents", integrations: "/integrations", connect: "/connect", screenshare: "/screenshare", admin: "/admin", profile: "/profile" };
const LAB = "/ui-lab.html";

// `menus`: the layout's (what each menu holds); `use`: the layout in use; `hasLab`: a lab layout
// is kept, so there is a choice; `onPick`: called when a function is picked. Gives { has(id),
// draw(id, group), on }: is there anything to show for this user, the item itself, and what is on
// the screen now (shownOn, schema.js)
export default function useMenuItems({ menus = {}, use, hasLab, onPick }) {
  const { state: { user }, dispatch } = useAuthState();
  const history = useHistory();
  const actions = useActions();
  const isAdmin = !!(user && user.Roles && user.Roles[0] === "Admin");

  // the functions the app does on every page; the others come from the register (actions.js)
  const run = {
    ...Object.fromEntries(Object.entries(PAGES).map(([id, to]) => [id, () => history.push(to)])),
    lab: () => window.open(LAB, "_blank", "noopener"),
    "use-lab": () => setUse("lab"),
    "use-default": () => setUse("default"),
    logout: () => logout(dispatch),
    ...actions.run,
  };
  const can = (f) => !!run[f.id] && !actions.off.has(f.id) && canRun(f, actions.now);
  const isOn = (f) => actions.on.has(f.id) || f.id === `use-${use}`;
  const pick = (id) => () => { onPick?.(); run[id](); };
  const mine = (f) => !f.admin || isAdmin; // Admin for admins only

  // a function in a list: a choice or a part that is on is ticked
  const row = (f, name = f.name) => {
    const tick = f.choice ? "menuitemradio" : f.part ? "menuitemcheckbox" : null;
    return (
      <Dropdown.Item key={callOf(f.id)} as="button" type="button" role={tick || "menuitem"} aria-checked={tick ? isOn(f) : undefined} className={styles.row} disabled={!can(f)} onClick={pick(f.id)}>
        <span>{name}</span>{isOn(f) && <FaCheck aria-hidden="true" />}
      </Dropdown.Item>
    );
  };
  const call = (f) => (f.set
    ? [<Dropdown.Header key={callOf(f.id)}>{f.heading}</Dropdown.Header>, ...f.set.map((id) => fnOf(callOf(id))).map((c) => row(c, c.choice))]
    : mine(f) ? [row(f)] : []);

  // a button of the library: the function it calls now, and its name (in the Trash, others)
  const calls = (id) => fnOf(callOf((actions.now.inTrash && IN_TRASH[id]) || id));
  const nameNow = (id) => TRASH_NAMES[calls(id).id] || ITEMS[id];
  // an original entry inside a menu: a page, the lab, the layout choice (a header and its two
  // choices, only once a lab layout is kept), log out (a line above it unless first)
  const entry = (i, first) => {
    if (LIBBTN.includes(i)) return [<Fragment key={i}>{row(calls(i), nameNow(i))}</Fragment>];
    if (PAGES[i]) return i === "admin" && !isAdmin ? [] : [<NavDropdown.Item key={i} as={NavLink} to={PAGES[i]} eventKey={PAGES[i]}>{ITEMS[i]}</NavDropdown.Item>];
    if (i === "lab") return [<NavDropdown.Item key={i} href={LAB} target="_blank" rel="noopener">{ITEMS.lab}</NavDropdown.Item>];
    if (i === "layout") return hasLab ? [<NavDropdown.Header key={i}>Layout</NavDropdown.Header>, ...choices()] : [];
    if (i === "logout") return [...(first ? [] : [<NavDropdown.Divider key="logout-line" />]), <NavDropdown.Item key={i} as={Button} eventKey="logout" onClick={pick("logout")}>Log out</NavDropdown.Item>];
    return [];
  };
  const choices = () => [["lab", "From the lab"], ["default", "Default"]].map(([value, label]) => (
    <NavDropdown.Item key={value} as="button" type="button" active={use === value} aria-current={use === value || undefined} onClick={pick(`use-${value}`)}>{label}</NavDropdown.Item>
  ));
  // a made item inside a list: a line with its name that runs its function, or its name as a
  // heading and what it holds below
  const line = (id) => {
    const f = menus[id] && runsAlone(menus[id].items), below = f ? [] : listOf(id);
    if (f) return mine(f) ? [<Fragment key={id}>{row(f, menus[id].name)}</Fragment>] : [];
    return below.length ? [<Fragment key={id}><Dropdown.Header>{menus[id].name}</Dropdown.Header>{below}</Fragment>] : [];
  };
  const listOf = (id) => {
    const out = [];
    for (const i of menus[id]?.items || []) out.push(...(fnOf(i) ? call(fnOf(i)) : isDropdown(i) ? line(i) : entry(i, out.length === 0)));
    return out;
  };

  // a menu or button made in the lab: text, drawn as the original entries are, or a button with
  // its icon, drawn as the theme's buttons are; one function runs, anything else opens as a list
  const made = (id, end) => {
    const m = menus[id], f = runsAlone(m.items), Icon = ICON[m.icon] || ICON.grid, text = !m.look || m.look === "text" || m.look === "value"; // (values: #305, the next step)
    const face = text ? m.name : <><Icon />{m.look === "both" && <span>{m.name}</span>}</>;
    const look = text ? {} : { size: "sm", variant: "outline-secondary", className: styles.made, "aria-label": m.name, title: m.name };
    if (f) {
      const press = { ...look, disabled: !can(f), "aria-pressed": f.part ? isOn(f) : undefined, active: !!f.part && isOn(f), onClick: pick(f.id) };
      return text ? <Nav.Item key={id}><Nav.Link as="button" type="button" {...press}>{face}</Nav.Link></Nav.Item> : <Button key={id} {...press}>{face}</Button>;
    }
    return (
      <Dropdown key={id} as={text ? Nav.Item : undefined} align={end ? "end" : undefined} className={text ? undefined : styles.holder}>
        <Dropdown.Toggle id={`menu-${id}`} as={text ? Nav.Link : undefined} {...look}>{face}</Dropdown.Toggle>
        <Dropdown.Menu role="menu" aria-label={m.name} className={styles.list}>{listOf(id)}</Dropdown.Menu>
      </Dropdown>
    );
  };

  // a button of the library: its icon and its name (the icon alone on a phone); list and grid
  // are the icon alone; Select all is a box that says how many are selected
  const library = (id) => {
    const { selected = 0, total = 0, uploading } = actions.now;
    const f = calls(id), choice = id === "list" || id === "grid";
    if (id === "selectall") return <SelectAll key={id} selected={selected} total={total} disabled={!can(f)} onToggle={pick(id)} className={styles.selectall} />;
    const name = f.id === "upload" && uploading ? "Uploading…" : nameNow(id);
    const Icon = LIBRARY[id], danger = f.id === "delete" || f.id === "emptytrash";
    return (
      <Button key={id} size="sm" variant={danger ? "outline-danger" : "outline-secondary"} className={styles.made} aria-label={name} title={name}
        aria-pressed={choice ? isOn(f) : undefined} active={choice && isOn(f)} disabled={!can(f)} onClick={pick(f.id)}>
        {f.id === "upload" && uploading ? <Spinner animation="border" size="sm" /> : <Icon />}{!choice && <span className={styles.name}>{name}</span>}
      </Button>
    );
  };

  const has = (id) => {
    if (id === "admin") return isAdmin;
    if (id === "layout") return hasLab;
    if (!isDropdown(id)) return true;
    const f = menus[id] && runsAlone(menus[id].items);
    return !!menus[id] && (f ? mine(f) : listOf(id).length > 0);
  };
  const draw = (id, group) => {
    const end = group === "right" ? "end" : undefined;
    if (isDropdown(id)) return made(id, end);
    if (LIBRARY[id] || id === "selectall") return library(id);
    if (id === "account") return <NavDropdown key={id} id="userMenu" title={user.UserID} align={end}>{listOf(id)}</NavDropdown>;
    if (id === "layout") return <NavDropdown key={id} id="menu-layout" title="Layout" align={end}>{choices()}</NavDropdown>;
    if (id === "lab") return <Nav.Item key={id}><Nav.Link href={LAB} target="_blank" rel="noopener">{ITEMS.lab}</Nav.Link></Nav.Item>;
    if (id === "logout") return <Nav.Item key={id}><Nav.Link as="button" type="button" onClick={pick("logout")}>Log out</Nav.Link></Nav.Item>;
    return <Nav.Item key={id}><Nav.Link as={NavLink} to={PAGES[id]} eventKey={PAGES[id]}>{ITEMS[id]}</Nav.Link></Nav.Item>;
  };
  return { has, draw, on: { selected: actions.now.selected, trash: actions.now.inTrash, emptying: actions.now.emptying } };
}
