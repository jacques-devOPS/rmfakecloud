import {useEffect, useLayoutEffect} from "react";
import { BrowserRouter as Router, Route, Switch } from "react-router-dom";
import { ToastContainer } from 'react-toastify';

import apiService from "./services/api.service";
import { AuthProvider, useAuthState } from "./common/useAuthContext";
import Role from "./common/Role";
import { PrivateRoute } from "./components/PrivateRoute";
import Navigationbar from "./components/Navigation";
import PasscodeResets from "./components/PasscodeResets";

import Login from "./pages/Login";
import Home from "./pages/Home";
import Connect from "./pages/Connect";
import Documents from "./pages/Documents";
import Integrations from "./pages/Integrations";
import Profile from "./pages/Profile";
import Admin from "./pages/Admin";
import ScreenShare from "./pages/ScreenShare";
import NoMatch from "./pages/404";

import "react-toastify/dist/ReactToastify.css";

import frame from "./Frame.module.scss";
import useAppLayout from "./layout/useAppLayout";
import { applyTheme, clearTheme } from "./layout/applyTheme";
import useSettingsSync from "./layout/useSettingsSync";
import { installHideStyle } from "./layout/reading";
import { installFieldStyle } from "./layout/fields";

installFieldStyle(); // Properties (#155): the same
installHideStyle(); // hide while reading (#251): the one look, shared with the lab

// the settings follow the signed-in user's account (LAB step 5g)
function SettingsSync() {
  const { state } = useAuthState();
  useSettingsSync(state.user ? state.user.UserID : null);
  return null;
}

import { pdfjs } from "react-pdf";
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString(); 

export default function App() {
  // which layout the app uses (#165 step 3): on <html> for the stylesheets, and the lab's
  // theme put on or taken off (stage 2)
  const { use, layout } = useAppLayout();
  // before the first paint, so a page load never shows the default first
  useLayoutEffect(() => {
    document.documentElement.dataset.layout = use;
    if (use === "lab" && layout) applyTheme(layout.theme);
    else clearTheme();
  }, [use, layout]);

  useEffect(() => {
    apiService.checkLogin()
  }, [])

  return (
    <>
      <AuthProvider>
        <SettingsSync />
        <Router>
          <div className={frame.app}>
            <Navigationbar />
            <PasscodeResets />
            <div className={frame.page} data-testid="page">
              <Switch>
                <PrivateRoute exact path="/" component={Home} />
                <PrivateRoute path="/documents/:itemId?" component={Documents} />
                <PrivateRoute path="/connect" component={Connect} />
                <PrivateRoute path="/pair/app" component={Connect} />
                <PrivateRoute path="/pair" component={Connect} />
                <PrivateRoute path="/integrations" component={Integrations} />
                <PrivateRoute path="/profile" component={Profile} />
                <PrivateRoute path="/screenshare" component={ScreenShare} />
                <PrivateRoute path="/admin" roles={[Role.Admin]} component={Admin} />

                <Route path="/login" component={Login} />
                <Route component={NoMatch} />
              </Switch>
            </div>
          </div>
        </Router>
      </AuthProvider>
      <ToastContainer autoClose={2000} />
    </>
  );
}
