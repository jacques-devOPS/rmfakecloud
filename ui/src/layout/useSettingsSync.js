// The user's settings follow their account (LAB step 5g, store.js syncSettings): at the
// start of a signed-in session, and when the app comes back to the front or online, the
// account's settings are taken, unless this browser has a change not sent yet; every later
// change made here (the lab's "Use in the app", the account menu's Layout, a resize line)
// is sent.
import { useEffect } from "react";
import constants from "../common/constants";
import { subscribe, syncSettings } from "./store.js";

async function api(method, body) {
  try {
    const r = await fetch(`${constants.ROOT_URL}/ui-settings`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: r.status, json: r.status === 200 && method === "GET" ? await r.json() : null };
  } catch {
    return { status: 0, json: null }; // offline: tried again at the next change or start
  }
}

export default function useSettingsSync(user) {
  useEffect(() => {
    if (!user) return undefined;
    syncSettings(api, { start: true });
    // back to the front, or back online: what is pending is sent, else the account's
    // settings are taken (another device may have changed them)
    const fresh = () => { if (document.visibilityState !== "hidden") syncSettings(api, { start: true }); };
    window.addEventListener("focus", fresh);
    window.addEventListener("online", fresh);
    document.addEventListener("visibilitychange", fresh);
    const off = subscribe(() => { syncSettings(api); });
    return () => {
      off();
      window.removeEventListener("focus", fresh);
      window.removeEventListener("online", fresh);
      document.removeEventListener("visibilitychange", fresh);
    };
  }, [user]);
}
