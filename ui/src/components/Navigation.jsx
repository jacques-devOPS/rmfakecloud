import React from "react";
import { Nav, Navbar, Button, NavDropdown, Container } from "react-bootstrap";
import { logout } from "../common/actions";
import { useAuthState } from "../common/useAuthContext";
import { NavLink } from "react-router-dom";
import useAppLayout from "../layout/useAppLayout";
import { setUse } from "../layout/store";
import { menuGroups, DEF_LAYOUT } from "../layout/schema";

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
  const groups = menuGroups(use === "lab" && layout ? layout : DEF_LAYOUT);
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
    admin: () => isAdmin() && page("/admin", "Admin"),
    brand: () => brand,
    account: () => (
      <NavDropdown key="account" id="userMenu" title={user.UserID} align="end">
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
  const group = (ids, className) => {
    ids = ids.filter((i) => !(brandFirst && i === "brand"));
    return ids.length > 0 && <Nav className={className}>{ids.map((i) => items[i]())}</Nav>;
  };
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
              {group(groups.left)}
              {group(groups.center, "mx-auto")}
              {group(groups.right, groups.center.length ? undefined : "ms-auto")}
            </Navbar.Collapse>
          </>
        )}
      </Container>
    </Navbar>
  );
};

export default NavigationBar;
