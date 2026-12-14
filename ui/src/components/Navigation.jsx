import React from "react";
import { Nav, Navbar, Button, NavDropdown, Container } from "react-bootstrap";
import { logout } from "../common/actions";
import { useAuthState } from "../common/useAuthContext";
import { NavLink } from "react-router-dom";
import useAppLayout from "../layout/useAppLayout";
import { setUse } from "../layout/store";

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
  return (
    // below the breakpoint (md, 800 px) the links fold into a menu button; a pick closes it
    <Navbar expand="md" collapseOnSelect className={styles.topbar}>
      <Container fluid>
        <Navbar.Brand>
          <Nav.Link as={NavLink} to="/" eventKey="/">
            rmfakecloud
            <small className="text-muted ms-2" data-testid="version">
              {import.meta.env.VITE_APP_VERSION || "dev"}
            </small>
            {use === "lab" && <small className="ms-2" data-testid="layout-badge" title="The layout from the appearance lab is on (Account menu → Layout)">lab layout</small>}
          </Nav.Link>
        </Navbar.Brand>
        {user && (
          <>
            <Navbar.Toggle aria-controls="topbar-menu" label="Menu" />
            <Navbar.Collapse id="topbar-menu">
              <Nav>
                {" "}
                <Nav.Item>
                  <Nav.Link as={NavLink} to="/documents" eventKey="/documents">
                    Documents
                  </Nav.Link>
                </Nav.Item>
                <Nav.Item>
                  <Nav.Link as={NavLink} to="/integrations" eventKey="/integrations">
                    Integrations
                  </Nav.Link>
                </Nav.Item>
                <Nav.Item>
                  <Nav.Link as={NavLink} to="/connect" eventKey="/connect">
                    Connect
                  </Nav.Link>
                </Nav.Item>
                <Nav.Item>
                  <Nav.Link as={NavLink} to="/screenshare" eventKey="/screenshare">
                    Screen Share
                  </Nav.Link>
                </Nav.Item>
				{ isAdmin() &&

					<Nav.Item>
					  <Nav.Link as={NavLink} to="/admin" eventKey="/admin">
						Admin	
					  </Nav.Link>
					</Nav.Item>
				}
              </Nav>
              <Nav className="ms-auto">
                <NavDropdown id="userMenu" title={user.UserID} align="end">
                  <NavDropdown.Item as={NavLink} to="/profile" eventKey="/profile">Profile</NavDropdown.Item>
                  <NavDropdown.Item href="/ui-lab.html" target="_blank" rel="noopener">Appearance lab</NavDropdown.Item>
                  {layout && (
                    <div role="group" aria-labelledby="layout-choice">
                      <NavDropdown.Header id="layout-choice">Layout</NavDropdown.Header>
                      <NavDropdown.Item as="button" role="menuitemradio" aria-checked={use === "lab"} active={use === "lab"} onClick={() => setUse("lab")}>From the lab</NavDropdown.Item>
                      <NavDropdown.Item as="button" role="menuitemradio" aria-checked={use === "default"} active={use === "default"} onClick={() => setUse("default")}>Default</NavDropdown.Item>
                    </div>
                  )}
                  <NavDropdown.Divider />
                  <NavDropdown.Item as={Button} eventKey="logout" onClick={handleLogout}>Log out</NavDropdown.Item>
                </NavDropdown>
              </Nav>
            </Navbar.Collapse>
          </>
        )}
      </Container>
    </Navbar>
  );
};

export default NavigationBar;
