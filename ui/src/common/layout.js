// The layout's one breakpoint is set in the stylesheets (styles/settings.scss, Bootstrap's
// md); scripts read it from the page (--layout-wide, App.scss) instead of keeping a copy.
export function wideQuery() {
  const wide = getComputedStyle(document.documentElement).getPropertyValue("--layout-wide").trim();
  return window.matchMedia(`(min-width: ${wide || "0px"})`);
}

export function isWide() {
  return wideQuery().matches;
}
