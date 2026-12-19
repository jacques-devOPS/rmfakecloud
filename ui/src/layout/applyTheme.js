// Puts a layout's theme on the page, or takes it off (#165 step 3, stage 2): the variables
// on <html> (theme.js), Bootstrap's scheme (data-bs-theme) and the button style
// (data-btn-style); App.scss reads them under html[data-layout="lab"].
import { schemeOf, themeVars } from "./theme.js";

const APP_SCHEME = "dark"; // index.html
let applied = [];

export function clearTheme(root = document.documentElement) {
  applied.forEach((k) => root.style.removeProperty(k));
  applied = [];
  root.dataset.bsTheme = APP_SCHEME;
  delete root.dataset.btnStyle;
}

export function applyTheme(theme, root = document.documentElement) {
  clearTheme(root);
  const vars = themeVars(theme);
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  applied = Object.keys(vars);
  root.dataset.bsTheme = schemeOf(theme);
  root.dataset.btnStyle = theme.style;
}
