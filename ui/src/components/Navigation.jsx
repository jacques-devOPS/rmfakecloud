import React from "react";
import { Nav, Navbar, Button, NavDropdown, Container } from "react-bootstrap";
import { logout } from "../common/actions";
import { useAuthState } from "../common/useAuthContext";
import { NavLink } from "react-router-dom";
import useAppLayout from "../layout/useAppLayout";
import { setUse } from "../layout/store";
import { menuGroups, DEF_LAYOUT, isDropdown } from "../layout/schema";

import styles from "./Navigation.module.scss";

const NavigationBar = () => {
  const { state:{user}, dispatch } = useAuthState();
  // the layout chosen in the UI lab with "Use in the app" (#165 step 3): shown, and switched
  // here, once the lab has handed one to this browser
  const { use, layout } = useAppLayout();

  function handleLogout(e) {
    logout(dispatch);
  }

  function isAdmin() {
    return user && user.Roles && user.Roles[0] === "Admin";
  }
  // the menu items in their order and groups, from the lab's layout when it is in use
  // (LAB step 3); the default layout gives the menu as it always was
  // the layout in use: its dropdowns (LAB step 3) and what they hold
  const shownLayout = use === "lab" && layout ? layout : DEF_LAYOUT;
  const menus = shownLayout.menus || {};
  const groups = menuGroups(shownLayout);
  const PAGES = { documents: ["/documents", "Documents"], integrations: ["/integrations", "Integrations"], connect: ["/connect", "Connect"], screenshare: ["/screenshare", "Screen Share"], admin: ["/admin", "Admin"] };
  // a dropdown's entries: the pages put in it (Admin for admins only); the viewer's buttons
  // put in one are drawn with the viewer, at LAB step 5
  const entries = (id) => ((menus[id] || {}).items || [])
    .filter((i) => PAGES[i] && (i !== "admin" || isAdmin()))
    .map((i) => <NavDropdown.Item key={i} as={NavLink} to={PAGES[i][0]} eventKey={PAGES[i][0]}>{PAGES[i][1]}</NavDropdown.Item>);
  const dropdown = (id) => {
    const list = entries(id);
    return list.length > 0 && <NavDropdown key={id} id={`menu-${id}`} title={menus[id].name}>{list}</NavDropdown>;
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
  const items = {
    documents: () => page("/documents", "Documents"),
    integrations: () => page("/integrations", "Integrations"),
    connect: () => page("/connect", "Connect"),
    screenshare: () => page("/screenshare", "Screen Share"),
    admin: () => page("/admin", "Admin"), // only for admins: left out by group()
    brand: () => brand,
    account: () => (
      <NavDropdown key="account" id="userMenu" title={user.UserID} align="end">
        {entries("account").length > 0 && <>{entries("account")}<NavDropdown.Divider /></>}
        <NavDropdown.Item as={NavLink} to="/profile" eventKey="/profile">Profile</NavDropdown.Item>
        <NavDropdown.Item href="/ui-lab.html" target="_blank" rel="noopener">Appearance lab</NavDropdown.Item>
        {layout && (
          <>
            <NavDropdown.Header>Layout</NavDropdown.Header>
            {[["lab", "From the lab"], ["default", "Default"]].map(([value, label]) => (
              <NavDropdown.Item key={value} as="button" type="button" active={use === value} aria-current={use === value || undefined}
                onClick={() => setUse(value)}>{label}</NavDropdown.Item>
            ))}
          </>
        )}
        <NavDropdown.Divider />
        <NavDropdown.Item as={Button} eventKey="logout" onClick={handleLogout}>Log out</NavDropdown.Item>
      </NavDropdown>
    ),
  };
  // the name stays outside the folding menu when it comes first, as it always did
  const brandFirst = groups.left[0] === "brand";
  // what each group draws: Admin only for admins; the name, when first, is drawn before
  const [left, center, right] = ["left", "center", "right"].map((g) =>
    groups[g].filter((i) => !(brandFirst && i === "brand") && (i !== "admin" || isAdmin()) && (!isDropdown(i) || entries(i).length)));
  // a dropdown with nothing to show (empty, or Admin only for someone who is not) is left out
  const group = (ids, className) => ids.length > 0 && <Nav className={className}>{ids.map((i) => (isDropdown(i) ? dropdown(i) : items[i]()))}</Nav>;
  return (
    // below the breakpoint (md, 800 px) the links fold into a menu button; a pick closes it
    <Navbar expand="md" collapseOnSelect className={styles.topbar}>
      <Container fluid>
        {(brandFirst || !user) && brand}
        {use === "lab" && <small className="navbar-text me-2" data-testid="layout-badge">lab layout</small>}
        {user && (
          <>
            <Navbar.Toggle aria-controls="topbar-menu" label="Menu" />
            <Navbar.Collapse id="topbar-menu">
              {group(left)}
              {group(center, "mx-auto")}
              {group(right, center.length ? undefined : "ms-auto")}
            </Navbar.Collapse>
          </>
        )}
      </Container>
    </Navbar>
  );
};

export default NavigationBar;
