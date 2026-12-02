// The layout's one breakpoint is set in the stylesheets (styles/settings.scss, Bootstrap's
// md); scripts read it from the page (--layout-wide, App.scss) instead of keeping a copy.
export function isWide() {
  const wide = getComputedStyle(document.documentElement).getPropertyValue("--layout-wide").trim();
  return !wide || window.matchMedia(`(min-width: ${wide})`).matches;
}
