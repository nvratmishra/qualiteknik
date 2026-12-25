import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { applyTheme } from "./store";
import "./styles.css";

applyTheme();   // light or dark, as set on the Me tab (index.html already did this before the app loaded)

/* Came back from a sign-in email?
   - ?code=… with no sign-in started in this browser: the link opened in another app or browser (an email app's
     own browser, say), so the code can't be used here. Show the sign-in sheet and ask for the code instead.
   - error_description=… : Supabase turned the link down (already used, or expired). */
(() => {
  const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.replace(/^#\/?/, ""));
  const failed = q.get("error_description") || h.get("error_description");
  let started = false;
  try { started = Object.keys(localStorage).some((k) => k.startsWith("newslens-auth") && k.includes("verifier")); } catch { /* blocked */ }
  const why = failed ? "expired" : q.get("code") && !started ? "link" : "";
  if (why) history.replaceState(null, "", `${location.pathname}#/signin/${why}`);
})();

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);

// The service worker keeps the app and the last edition on the phone, and shows push alerts.
if ("serviceWorker" in navigator && location.protocol === "https:") {
  addEventListener("load", () => { navigator.serviceWorker.register("/lens/sw.js", { scope: "/lens" }).catch(() => undefined); });
}
