// A layout's theme as the app's CSS variables (#165 step 3, stage 2). Pure: the values come
// from cleanLayout (schema.js), already checked (colours #rrggbb, numbers in range, choices
// from the lists), so they can be written into the page's style as they are.
import { FONTS } from "./schema.js";

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

// relative luminance (WCAG), 0 black to 1 white
export function luminance(hex) {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// contrast of two colours (WCAG), 1 to 21
export const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => p - q);
  return (y + 0.05) / (x + 0.05);
};

// Bootstrap's own colours (menus, fields, the close button) follow a light or dark scheme
// (0.179: where black and white text have the same contrast on the background)
export const schemeOf = (theme) => (luminance(theme.b1) > 0.179 ? "light" : "dark");

// the CSS variables the app's stylesheets read (App.scss and the components'); the app's
// own values stay in the stylesheets as the default
export function themeVars(t) {
  return {
    "--app-b1": t.b1,
    "--app-b1-rgb": rgb(t.b1).join(", "),
    "--app-b2": t.b2,
    "--app-f1": t.f1,
    "--app-f1-rgb": rgb(t.f1).join(", "),
    "--app-f2": t.f2,
    "--app-f2-rgb": rgb(t.f2).join(", "),
    "--app-accent": t.ac,
    "--app-accent-rgb": rgb(t.ac).join(", "),
    "--app-canvas": t.cv,
    "--app-nav": t.nav,
    "--app-hover-fill": `color-mix(in srgb, ${t.f1} ${t.hov}%, transparent)`,
    "--app-row-hover": `color-mix(in srgb, ${t.f1} ${t.hov}%, transparent)`,
    "--app-focus-ring-width": `${t.ring}px`,
    "--app-radius": `${t.rad}px`,
    "--app-control-height": `${t.h}px`,
    "--app-font-size": `${t.fs}px`,
    "--app-font": FONTS[t.font],
    "--app-line": t.lines ? "1px" : "0px",
    "--app-page-shadow": t.shadow ? "0 2px 10px rgba(0, 0, 0, .35)" : "none",
  };
}
