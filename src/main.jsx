import "./defaults.js";   // v1.0.16: Standard-Einstellungen vor allem anderen setzen
import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/outfit/index.css";
import App, { db } from "./App.jsx";
import { startupSync, syncOn, completeOAuth, handleDeepLink, isContactsAuth } from "./sync.js";
import { isTauri, installPlatform, onDeepLink } from "./platform.js";
import { nasOn, nasStartup, installNasApi } from "./nas.js";

const root = createRoot(document.getElementById("root"));
const Splash = ({ text }) => (
  <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", font: "500 16px Outfit Variable, system-ui, sans-serif", color: "#64748b" }}>
    <div style={{ textAlign: "center" }}><div style={{ fontSize: 34, marginBottom: 8 }}>☁️</div>{text}</div>
  </div>
);

// v1.5.0: Auffangnetz – ein Darstellungsfehler zeigt eine Meldung statt einer weißen Seite. Die Daten bleiben unberührt.
class ErrorBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err, info) { console.error("FinDocu-Fehler", err, info?.componentStack); }
  render() {
    if (!this.state.err) return this.props.children;
    const msg = String(this.state.err?.message || this.state.err).slice(0, 300);
    const btn = { font: "600 15px Outfit Variable, system-ui, sans-serif", padding: "11px 18px", borderRadius: 12, border: "1px solid #94a3b855", cursor: "pointer" };
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, font: "500 16px Outfit Variable, system-ui, sans-serif", background: "#14161a", color: "#e8eaee" }}>
        <div style={{ maxWidth: 460, textAlign: "center" }}>
          <div style={{ fontSize: 40, marginBottom: 10 }}>🛠️</div>
          <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>Da ist etwas schiefgelaufen</div>
          <p style={{ color: "#a3a9b4", lineHeight: 1.5, margin: "0 0 18px" }}>Die Ansicht konnte nicht dargestellt werden. Deine Daten sind davon nicht betroffen. Nach dem Neuladen geht es normal weiter.</p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
            <button style={{ ...btn, background: "#c8a24a", color: "#1a1a1a", borderColor: "#c8a24a" }} onClick={() => location.reload()}>Neu laden</button>
            <button style={{ ...btn, background: "transparent", color: "#e8eaee" }} onClick={() => this.setState({ err: null })}>Zurück zur App</button>
          </div>
          <details style={{ marginTop: 18, color: "#7d8490", fontSize: 12, textAlign: "left" }}><summary style={{ cursor: "pointer", textAlign: "center" }}>Technische Angabe</summary><pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", margin: "8px 0 0" }}>{msg}</pre></details>
        </div>
      </div>
    );
  }
}

async function boot() {
  await installPlatform(); // native App: /api/… an Vercel weiterleiten
  installNasApi();         // v1.3.0: … bzw. an die NAS, wenn verbunden (läuft vor der Vercel-Umleitung)
  onDeepLink(handleDeepLink);
  // Rückkehr von der Anmeldung (OneDrive / Google / Dropbox) per Umleitung
  const ret = localStorage.getItem("oauthReturn");
  if (ret) {
    root.render(<Splash text="Anmeldung wird abgeschlossen …" />);
    try { const id = await completeOAuth(ret); if (isContactsAuth(id)) localStorage.setItem("ctNext", id); else localStorage.setItem("syncNext", "password"); }
    catch (e) { localStorage.setItem("syncNext", "error:" + e.message); }
  }
  // Änderungen anderer Geräte übernehmen, bevor die App ihre Daten lädt
  if (syncOn()) {
    root.render(<Splash text="Synchronisiere …" />);
    await startupSync(db, (t) => root.render(<Splash text={t} />));
  }
  // v1.2.0: eigener Server auf der NAS – neuesten Stand holen (NAS weg → App startet im Nur-lesen-Zustand)
  if (nasOn()) {
    root.render(<Splash text="Verbinde mit der NAS …" />);
    await nasStartup(db, (t) => root.render(<Splash text={t} />));
  }
  root.render(<ErrorBoundary><App /></ErrorBoundary>);
}
boot();

if ("serviceWorker" in navigator && import.meta.env.PROD && !isTauri) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js"));
}
