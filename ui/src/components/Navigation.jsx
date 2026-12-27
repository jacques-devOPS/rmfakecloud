import React from "react";
import { Nav, Navbar, Button, NavDropdown, Container } from "react-bootstrap";
import { logout } from "../common/actions";
import { useAuthState } from "../common/useAuthContext";
import { NavLink } from "react-router-dom";
import useAppLayout from "../layout/useAppLayout";
import { setUse } from "../layout/store";
import { allBars, hidesOn, menuGroups, DEF_LAYOUT, isDropdown, withAllItems } from "../layout/schema";
import { ITEMS } from "../layout/blocks";

import styles from "./Navigation.module.scss";

const NavigationBar = () => {
  const { state:{user}, dispatch } = useAuthState();
  // the layout chosen in the UI lab with "Use in the app" (#165 step 3): shown, and switched
  // here, once the lab has handed one to the user's account
  const { use, layout, kind } = useAppLayout();

  function handleLogout(e) {
    logout(dispatch);
  }

  function isAdmin() {
    return user && user.Roles && user.Roles[0] === "Admin";
  }
  // the menu items in their order and groups, from the lab's layout when it is in use
  // (LAB step 3); the default layout gives the menu as it always was
  // the layout in use: its dropdowns (LAB step 3) and what they hold
  // (withAllItems: a menu item taken out in the lab still shows here until step 2 of #256)
  const shownLayout = use === "lab" && layout ? withAllItems(layout) : DEF_LAYOUT;
  const menus = shownLayout.menus || {};
  // hide while reading (#251): the top menu is a toolbar of the layout, with its own choice
  const top = allBars(shownLayout.tree).find((b) => b.bar.includes("brand"));
  const hide = top && hidesOn(top, kind === "phone") ? "" : undefined;
  const groups = menuGroups(shownLayout);
  // the menu items that open a page: their routes; their names come from the block list
  const PAGES = Object.fromEntries(Object.entries({ documents: "/documents", integrations: "/integrations", connect: "/connect", screenshare: "/screenshare", admin: "/admin", profile: "/profile" }).map(([i, to]) => [i, [to, ITEMS[i]]]));
  const CHOICES = [["lab", "From the lab"], ["default", "Default"]];
  const choice = ([value, label]) => (
    <NavDropdown.Item key={value} as="button" type="button" active={use === value} aria-current={use === value || undefined}
      onClick={() => setUse(value)}>{label}</NavDropdown.Item>
  );
  // one entry of a dropdown: a page, the lab, the layout choice (a header and its two
  // choices, only once a lab layout is kept), log out (a line above it unless first).
  // Admin for admins only. The viewer's buttons put in a dropdown are drawn at LAB step 5.
  const entry = (i, first) => {
    if (PAGES[i]) return (i !== "admin" || isAdmin()) && [<NavDropdown.Item key={i} as={NavLink} to={PAGES[i][0]} eventKey={PAGES[i][0]}>{PAGES[i][1]}</NavDropdown.Item>];
    if (i === "lab") return [<NavDropdown.Item key={i} href="/ui-lab.html" target="_blank" rel="noopener">Appearance lab</NavDropdown.Item>];
    if (i === "layout") return layout && [<NavDropdown.Header key={i}>Layout</NavDropdown.Header>, ...CHOICES.map(choice)];
    if (i === "logout") return [!first && <NavDropdown.Divider key="logout-line" />, <NavDropdown.Item key={i} as={Button} eventKey="logout" onClick={handleLogout}>Log out</NavDropdown.Item>];
    return false;
  };
  const entries = (id) => {
    const out = [];
    for (const i of (menus[id] || {}).items || []) out.push(...(entry(i, out.length === 0) || []));
    return out.filter(Boolean);
  };
  // a dropdown; in the right group it opens towards the left, so it stays in the window
  const dropdown = (id, g) => {
    const list = entries(id);
    if (id === "account") return <NavDropdown key="account" id="userMenu" title={user.UserID} align={g === "right" ? "end" : undefined}>{list}</NavDropdown>;
    return list.length > 0 && <NavDropdown key={id} id={`menu-${id}`} title={menus[id].name} align={g === "right" ? "end" : undefined}>{list}</NavDropdown>;
  };
  const page = (to, label) => (
    <Nav.Item key={to}>
      <Nav.Link as={NavLink} to={to} eventKey={to}>{label}</Nav.Link>
    </Nav.Item>
  );
  const brand = (
    <Navbar.Brand key="brand">
      <Nav.Link as={NavLink} to="/" eventKey="/">
        rmfakecloud
        <small className="text-muted ms-2" data-testid="version">
          {import.meta.env.VITE_APP_VERSION || "dev"}
        </small>
      </Nav.Link>
    </Navbar.Brand>
  );
  // the menu items placed in the top menu itself
  const items = {
    ...Object.fromEntries(Object.entries(PAGES).map(([i, p]) => [i, () => page(...p)])), // Admin only for admins: left out by group()
    brand: () => brand,
    lab: () => <Nav.Item key="lab"><Nav.Link href="/ui-lab.html" target="_blank" rel="noopener">Appearance lab</Nav.Link></Nav.Item>,
    layout: (g) => layout && <NavDropdown key="layout" id="menu-layout" title="Layout" align={g === "right" ? "end" : undefined}>{CHOICES.map(choice)}</NavDropdown>,
    logout: () => <Nav.Item key="logout"><Nav.Link as="button" type="button" onClick={handleLogout}>Log out</Nav.Link></Nav.Item>,
  };
  // the name stays outside the folding menu when it comes first, as it always did
  const brandFirst = groups.left[0] === "brand";
  // what each group draws: Admin only for admins; the name, when first, is drawn before
  const [left, center, right] = ["left", "center", "right"].map((g) =>
    groups[g].filter((i) => !(brandFirst && i === "brand") && (i !== "admin" || isAdmin()) && (!isDropdown(i) || entries(i).length) && (i !== "layout" || layout)));
  // a dropdown with nothing to show (empty, or Admin only for someone who is not) is left out
  const group = (ids, g, className) => ids.length > 0 && <Nav className={className}>{ids.map((i) => (isDropdown(i) || i === "account" ? dropdown(i, g) : items[i](g)))}</Nav>;
  return (
    // below the breakpoint (md, 800 px) the links fold into a menu button; a pick closes it
    <Navbar expand="md" collapseOnSelect className={styles.topbar} data-hide={hide}>
      <Container fluid>
        {(brandFirst || !user) && brand}
        {use === "lab" && <small className="navbar-text me-2" data-testid="layout-badge">lab layout</small>}
        {user && (
          <>
            <Navbar.Toggle aria-controls="topbar-menu" label="Menu" />
            <Navbar.Collapse id="topbar-menu">
              {group(left, "left")}
              {group(center, "center", "mx-auto")}
              {group(right, "right", center.length ? undefined : "ms-auto")}
            </Navbar.Collapse>
          </>
        )}
      </Container>
    </Navbar>
  );
};

export default NavigationBar;
