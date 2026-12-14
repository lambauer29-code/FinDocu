/* ============================================================
   FinDocu – Entsperren mit Face ID / Touch ID / Windows Hello (v1.4.0)
   - iPhone/iPad-App: Face ID / Touch ID über das FinDocu-iOS-Plugin (LocalAuthentication)
   - Browser, PWA, Mac- und Windows-App: WebAuthn mit dem Gerät als Authenticator
     (Face ID in Safari am iPhone, Touch ID am Mac, Windows Hello). Es wird nichts an einen Server
     geschickt – das Gerät bestätigt nur, dass du es bist. Das Passwort bleibt immer als Rückfallebene.
   ============================================================ */
import { isIOSApp, ios } from "./platform.js";

const KEY = "bioCred"; // localStorage: { id: <credential-id base64url>, kind: "Face ID" | "Touch ID" | "Windows Hello" | "Gerät" } – pro Gerät, nicht im Backup
const b64u = (u8) => btoa(String.fromCharCode(...new Uint8Array(u8))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const get = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } };
const set = (v) => { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); };

const UA = typeof navigator !== "undefined" ? navigator.userAgent : "";
const guessKind = () => (/iPhone|iPad/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1) ? "Face ID / Touch ID" : /Macintosh/.test(UA) ? "Touch ID" : /Windows/.test(UA) ? "Windows Hello" : "Gerät");

export const bioEnabled = () => !!get();
export const bioKind = () => get()?.kind || guessKind();

/* Steht auf diesem Gerät ein biometrischer Weg zur Verfügung? */
export async function bioAvailable() {
  if (isIOSApp) { try { const r = await ios("biometric_available"); return r?.available ? { ok: true, kind: r.type || "Face ID" } : { ok: false, why: "Face ID / Touch ID ist am Gerät nicht eingerichtet" }; } catch (e) { return { ok: false, why: e.message }; } }
  if (typeof PublicKeyCredential === "undefined" || !navigator.credentials?.create) return { ok: false, why: "Dieser Browser unterstützt kein Entsperren per Gerät" };
  if (!window.isSecureContext) return { ok: false, why: "Nur über https möglich" };
  try { const ok = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); return ok ? { ok: true, kind: guessKind() } : { ok: false, why: `${guessKind()} ist auf diesem Gerät nicht eingerichtet` }; }
  catch (e) { return { ok: false, why: e.message }; }
}

/* Einrichten (einmal pro Gerät) */
export async function bioSetup() {
  if (isIOSApp) { await ios("authenticate", { reason: "Face ID für FinDocu einschalten" }); const r = await ios("biometric_available").catch(() => null); set({ id: "ios", kind: r?.type || "Face ID" }); return get(); }
  const rpId = location.hostname;
  const user = new Uint8Array(16); crypto.getRandomValues(user);
  const cred = await navigator.credentials.create({ publicKey: {
    challenge: crypto.getRandomValues(new Uint8Array(32)),
    rp: { name: "FinDocu", id: rpId },
    user: { id: user, name: "findocu", displayName: "FinDocu" },
    pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
    timeout: 60000, attestation: "none"
  } });
  if (!cred) throw new Error("Einrichten abgebrochen");
  set({ id: b64u(cred.rawId), kind: guessKind() }); return get();
}

/* Entsperren: true bei Erfolg, wirft bei Abbruch/Fehler */
export async function bioUnlock() {
  const c = get(); if (!c) throw new Error("Nicht eingerichtet");
  if (isIOSApp) { await ios("authenticate", { reason: "FinDocu entsperren" }); return true; }
  const a = await navigator.credentials.get({ publicKey: {
    challenge: crypto.getRandomValues(new Uint8Array(32)), rpId: location.hostname,
    allowCredentials: [{ type: "public-key", id: unb64u(c.id) }], userVerification: "required", timeout: 60000
  } });
  if (!a) throw new Error("Abgebrochen");
  // Prüfung: die Antwort gehört zu unserem Schlüssel und das Gerät hat den Benutzer bestätigt (UV-Flag)
  const flags = new Uint8Array(a.response.authenticatorData)[32];
  if (b64u(a.rawId) !== c.id || !(flags & 0x04)) throw new Error("Bestätigung fehlgeschlagen");
  return true;
}
export const bioDisable = () => set(null);
