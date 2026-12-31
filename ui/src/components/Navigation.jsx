import { useState } from "react";
import { Nav, Navbar, Container } from "react-bootstrap";
import { useAuthState } from "../common/useAuthContext";
import { NavLink } from "react-router-dom";
import useAppLayout from "../layout/useAppLayout";
import { allBars, hidesOn, menuGroups, DEF_LAYOUT } from "../layout/schema";
import { useActions } from "../layout/actions";
import useMenuItems from "./MenuItems";

import styles from "./Navigation.module.scss";

const NavigationBar = () => {
  const { state:{user} } = useAuthState();
  // the layout chosen in the UI lab with "Use in the app" (#165 step 3): shown, and switched
  // here, once the lab has handed one to the user's account
  const { use, layout, kind } = useAppLayout();

  // the menu items in their order and groups, from the lab's layout when it is in use
  // (LAB step 3); the default layout gives the menu as it always was
  const shownLayout = use === "lab" && layout ? layout : DEF_LAYOUT;
  // hide while reading (#251): the top menu is a toolbar of the layout, with its own choice
  const top = allBars(shownLayout.tree).find((b) => b.bar.includes("brand"));
  const hide = top && hidesOn(top, kind === "phone") ? "" : undefined;
  // on a phone the menu is folded: it opens with its button, and any pick closes it
  const [open, setOpen] = useState(false);
  const menu = useMenuItems({ menus: shownLayout.menus, use, hasLab: !!layout, onPick: () => setOpen(false) });
  // the items of the other toolbars are drawn there, where a page has toolbars; anywhere else the
  // top menu shows them too, so none is out of reach
  const { now } = useActions();
  const groups = menuGroups(shownLayout, !now.bars, { ...menu.on, viewing: !!now.open });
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
  // the name stays outside the folding menu when it comes first, as it always did
  const brandFirst = groups.left[0] === "brand";
  // what each group draws: what has something to show for this user (Admin only for admins);
  // the name, when first, is drawn before
  const [left, center, right] = ["left", "center", "right"].map((g) => groups[g].filter((i) => (i === "brand" ? !brandFirst : menu.has(i))));
  const group = (ids, g, className) => ids.length > 0 && <Nav className={className}>{ids.map((i) => (i === "brand" ? brand : menu.draw(i, g)))}</Nav>;
  return (
    // below the breakpoint (md, 800 px) the links fold into a menu button; a pick closes it
    <Navbar expand="md" expanded={open} onToggle={setOpen} collapseOnSelect className={styles.topbar} data-hide={hide}>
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
