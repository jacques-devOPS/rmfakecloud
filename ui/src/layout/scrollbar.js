// The thickness of a scroll bar that takes room, in px: 0 where scroll bars are drawn over
// the content (a phone, some desktops). Measured once, where the page is drawn; the sizing
// rule (schema.js, `ctx.bar`) adds it to a part that is as large as its items, so that the
// items never lose room to the bar. Not pure: it needs the document. Shared by the lab and
// the app.
let kept = null;

export function barWidth() {
  if (kept !== null) return kept;
  if (typeof document === "undefined" || !document.body) return 0;
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;top:-999px;left:-999px;width:100px;height:100px;overflow:scroll";
  document.body.appendChild(probe);
  kept = probe.offsetWidth - probe.clientWidth;
  probe.remove();
  return kept;
}
