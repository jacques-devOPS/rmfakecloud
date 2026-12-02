import React from "react";
import { createRoot } from "react-dom/client";
// the base stylesheet first: every component stylesheet comes after it
import "./App.scss";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";
import "./index.css";

const domNode = document.getElementById('root');
const root = createRoot(domNode);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>);
