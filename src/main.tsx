import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
// Keep the store first: it loads CollisionEngine before worldLayout, the order their import cycle needs.
import { useWorldStore } from "./store/useWorldStore";
import { startPresence } from "./orchestrator/presence";
import { startOrchestrator, useGateway } from "./orchestrator/useOrchestrator";

const path = window.location.pathname;

async function boot() {
  const isOffre = path.startsWith("/offre");
  // Ask the gateway first: with a password set and no session, show the sign-in page and start nothing.
  const config = isOffre
    ? null
    : await fetch("/api/config", { credentials: "same-origin" })
        .then((r) =>
          r.ok
            ? (r.json() as Promise<{ auth?: boolean; signedIn?: boolean }>)
            : null,
        )
        .catch(() => null);
  const mustSignIn = !!config?.auth && !config.signedIn;

  // The public landing (/offre) reads no orchestrator: a visitor sees the offer, never the agents.
  if (!isOffre && !mustSignIn)
    void startOrchestrator().then(async () => {
      // Presence (P4) needs the Madinat gateway; on a static host there is nobody to meet.
      if (
        !useGateway.getState().config?.features.includes("presence") ||
        path !== "/"
      )
        return;
      const me = await fetch("/api/me", { credentials: "same-origin" })
        .then((r) => (r.ok ? (r.json() as Promise<{ name: string }>) : null))
        .catch(() => null);
      const name =
        new URLSearchParams(window.location.search).get("name") ??
        me?.name ??
        "visiteur";
      startPresence(name, () => {
        const s = useWorldStore.getState();
        return s.enteredDepartmentId
          ? `pavillon:${s.enteredDepartmentId}`
          : s.activePortalId
            ? `portail:${s.activePortalId}`
            : "city";
      });
    });

  // /lite (2D, phone) and /offre (the landing) never load the 3D engine.
  if (path.startsWith("/lite") || path.startsWith("/offre"))
    document.documentElement.classList.add("page-scroll");
  const Root = mustSignIn
    ? lazy(() => import("./ui/LoginPage"))
    : path.startsWith("/lite")
      ? lazy(() => import("./ui/lite/LiteApp"))
      : path.startsWith("/offre")
        ? lazy(() => import("./ui/offre/OffrePage"))
        : lazy(() => import("./App"));

  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <Suspense fallback={null}>
        <Root />
      </Suspense>
    </React.StrictMode>,
  );
}
void boot();
