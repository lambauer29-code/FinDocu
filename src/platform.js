/* ============================================================
   Plattform: Browser (PWA) oder native App (Tauri 2)
   In der App gibt es keinen eigenen Server – Aufrufe von /api/... gehen an
   die FinDocu-Installation auf Vercel (über das HTTP-Plugin, ohne Browser-CORS).
   ============================================================ */
export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
// v1.1.0: iPhone/iPad-App (iPadOS meldet sich im WebView oft als „Macintosh“ – dann verraten es die Touch-Punkte)
const UA = typeof navigator !== "undefined" ? navigator.userAgent : "";
export const isIOSApp = isTauri && (/iPhone|iPad|iPod/i.test(UA) || (/Macintosh/i.test(UA) && (navigator.maxTouchPoints || 0) > 1));
const isDesktopApp = isTauri && !isIOSApp && !/Android/i.test(UA);
// iOS-Funktionen der App (Swift-Modul src-tauri/plugins/findocu-ios)
export const ios = (cmd, args) => native("plugin:findocu-ios|" + cmd, args);
// Adresse der eigenen Vercel-Installation (für Server-Funktionen und die Anmelde-Rückkehr)
export const API_BASE = import.meta.env.VITE_API_BASE || "https://fido-five.vercel.app";

let httpFetch = null;
export async function installPlatform() {
  if (!isTauri) return;
  document.documentElement.classList.add("tauri");
  // macOS: Fenster ohne Titelleiste (Ampel-Knöpfe liegen über der App) – oben ein Streifen zum Verschieben des Fensters
  if (isIOSApp) document.documentElement.classList.add("tios");
  if (isDesktopApp && /Mac/i.test(navigator.platform || navigator.userAgent)) {
    document.documentElement.classList.add("tmac");
    const strip = document.createElement("div");
    strip.className = "tdrag"; strip.setAttribute("data-tauri-drag-region", "");
    document.body.appendChild(strip);
  }
  const { fetch: tf } = await import("@tauri-apps/plugin-http");
  httpFetch = tf;
  const orig = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = typeof input === "string" ? input : input?.url || "";
    if (url.startsWith("/api/")) return httpFetch(API_BASE + url, init);
    return orig(input, init);
  };
  // Downloads (<a download>): im WebView gibt es keinen Download-Ordner → „Sichern unter …“-Dialog
  const aClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.hasAttribute("download") && /^(blob|data):/.test(this.href)) {
      const name = this.getAttribute("download") || "FinDocu-Datei";
      fetch(this.href).then((r) => r.blob()).then((b) => saveFile(b, name)).catch((e) => dispatchEvent(new CustomEvent("findocu-msg", { detail: "Speichern fehlgeschlagen: " + e.message })));
      return;
    }
    return aClick.call(this);
  };
  // v1.0.0: Links zu Webseiten (target="_blank" oder fremde Adresse) im System-Browser öffnen – nicht im App-Fenster
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.("a[href]"); if (!a || e.defaultPrevented) return;
    const href = a.getAttribute("href") || "";
    if (/^(mailto:|tel:|sms:)/i.test(href) || (/^https?:/i.test(href) && (a.target === "_blank" || new URL(href, location.href).origin !== location.origin))) { e.preventDefault(); openExternal(href); }
  }, true);
  // Neue Fenster: Webseiten im System-Browser, PDFs/Bilder mit dem Standardprogramm (Vorschau …)
  const dummy = { closed: false, close() {}, focus() {}, location: {}, document: null };
  window.open = (url) => {
    if (!url) return null;
    const u = String(url);
    if (/^(https?:|mailto:|tel:)/.test(u)) { openExternal(u); return dummy; }
    if (/^(blob|data):/.test(u)) { fetch(u).then((r) => r.blob()).then(openBlob).catch((e) => dispatchEvent(new CustomEvent("findocu-msg", { detail: "Öffnen fehlgeschlagen: " + e.message }))); return dummy; }
    return null;
  };
}

const EXT = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/heic": "heic", "text/csv": "csv", "application/json": "json", "text/calendar": "ics" };
// Datei speichern: System-Dialog „Sichern unter …“
export async function saveFile(blob, name) {
  // iPhone/iPad: kein „Sichern unter“ – Teilen-Menü mit „In Dateien sichern“
  if (isIOSApp) { const [path] = await tempFiles([new File([blob], name || "FinDocu-Datei", { type: blob.type })]); await ios("share_files", { paths: [path] }); return true; }
  const { save } = await import("@tauri-apps/plugin-dialog");
  const path = await save({ defaultPath: name });
  if (!path) return false;
  const { writeFile } = await import("@tauri-apps/plugin-fs");
  await writeFile(path, new Uint8Array(await blob.arrayBuffer()));
  return true;
}
// Datei mit dem Standardprogramm öffnen (über einen temporären Ordner)
export async function openBlob(blob, name) {
  const { tempDir, join } = await import("@tauri-apps/api/path");
  const { writeFile, mkdir } = await import("@tauri-apps/plugin-fs");
  const { openPath } = await import("@tauri-apps/plugin-opener");
  const dir = await join(await tempDir(), "findocu");
  await mkdir(dir, { recursive: true }).catch(() => {});
  const file = await join(dir, name || `FinDocu-${Date.now()}.${EXT[blob.type] || "bin"}`);
  await writeFile(file, new Uint8Array(await blob.arrayBuffer()));
  if (isIOSApp) return ios("preview_file", { path: file });   // iPhone/iPad: Vorschau (Quick Look)
  await openPath(file);
}

// externe Seite im System-Browser öffnen (Anmeldung bei Cloud-Anbietern)
export async function openExternal(url) {
  if (!isTauri) { window.open(url, "_blank", "noopener"); return; }
  const { openUrl } = await import("@tauri-apps/plugin-opener");
  await openUrl(url);
}

// Deep-Links findocu://oauth?... (Rückkehr nach der Anmeldung)
export async function onDeepLink(handler) {
  if (!isTauri) return;
  const { onOpenUrl, getCurrent } = await import("@tauri-apps/plugin-deep-link");
  try { const cur = await getCurrent(); if (cur?.length) cur.forEach(handler); } catch {}
  await onOpenUrl((urls) => urls.forEach(handler));
}

/* ---------- Selbst-Update (nur Mac/Windows-App) ----------
   Neue Versionen kommen aus den GitHub-Releases (gebaut von .github/workflows/app-build.yml). */
export const canUpdate = isDesktopApp;
export async function appVersion() {
  if (!isTauri) return null;
  const { getVersion } = await import("@tauri-apps/api/app");
  return getVersion();
}
export async function checkUpdate() {
  if (!canUpdate) return null;
  const { check } = await import("@tauri-apps/plugin-updater");
  return check(); // null = aktuell, sonst { version, body, date, downloadAndInstall }
}
export async function installUpdate(update, onProgress) {
  let total = 0, got = 0;
  await update.downloadAndInstall((e) => {
    if (e.event === "Started") total = e.data.contentLength || 0;
    else if (e.event === "Progress") { got += e.data.chunkLength; onProgress?.(total ? Math.round((got / total) * 100) : null); }
    else if (e.event === "Finished") onProgress?.(100);
  });
  const { relaunch } = await import("@tauri-apps/plugin-process");
  await relaunch();
}

// v0.99.94: eigene Befehle der App (Backups auf der Festplatte, Speicherverbrauch) – nur Mac/Windows
export const hasDisk = isDesktopApp;
export async function native(cmd, args) {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke(cmd, args);
}

// v1.0.0: Plattform der App
export const isMacApp = hasDisk && /Mac/i.test(navigator.platform || navigator.userAgent);
export const isWinApp = hasDisk && /Win/i.test(navigator.platform || navigator.userAgent);
// Dateien in einen Zwischenordner schreiben (ohne Nachfrage) → Pfade
export async function tempFiles(files) {
  const { tempDir, join } = await import("@tauri-apps/api/path");
  const { writeFile, mkdir } = await import("@tauri-apps/plugin-fs");
  const dir = await join(await tempDir(), "findocu", "teilen", String(Date.now()));
  await mkdir(dir, { recursive: true });
  const out = [];
  for (const f of files) { const p = await join(dir, (f.name || "Datei").replace(/[\\/:*?"<>|]/g, "_")); await writeFile(p, new Uint8Array(await f.arrayBuffer())); out.push(p); }
  return out;
}
// Mehrere Dateien: einmal einen Ordner wählen, alle dort speichern → Anzahl (0 = abgebrochen)
export async function saveFilesToFolder(files) {
  const { open } = await import("@tauri-apps/plugin-dialog");
  const dir = await open({ directory: true, recursive: true, title: `${files.length} Dateien speichern in …` });
  if (!dir || Array.isArray(dir)) return 0;
  const { join } = await import("@tauri-apps/api/path");
  const { writeFile, exists } = await import("@tauri-apps/plugin-fs");
  for (const f of files) {
    const base = (f.name || "Datei").replace(/[\\/:*?"<>|]/g, "_"), dot = base.lastIndexOf(".");
    let p = await join(dir, base), i = 2;
    while (await exists(p).catch(() => false)) p = await join(dir, dot > 0 ? `${base.slice(0, dot)} (${i++})${base.slice(dot)}` : `${base} (${i++})`);
    await writeFile(p, new Uint8Array(await f.arrayBuffer()));
  }
  native("reveal_file", { path: await join(dir, (files[0].name || "Datei").replace(/[\\/:*?"<>|]/g, "_")) }).catch(() => {});
  return files.length;
}

/* ---------- v1.4.0: iPhone/iPad – Schnellaktionen am App-Symbol, Face ID, Dokumentscanner ---------- */
// cb(type) mit type = "scan" | "expense" | "doc"; auch die beim kalten Start angekommene Aktion
export async function onShortcut(cb) {
  if (!isIOSApp) return;
  try {
    const { addPluginListener } = await import("@tauri-apps/api/core");
    await addPluginListener("findocu-ios", "shortcut", (e) => e?.type && cb(e.type));
    const p = await ios("get_pending_shortcut"); if (p?.type) cb(p.type);
  } catch (e) { console.warn("Schnellaktionen:", e); }
}
// nativer Dokumentscanner (VisionKit): liefert JPEG-Dateien, eine pro Seite – [] wenn abgebrochen
export async function nativeScan({ quality = 0.8 } = {}) {
  const r = await ios("scan_document", { quality });
  return (r?.pages || []).map((b64, i) => { const s = atob(b64), u = new Uint8Array(s.length); for (let k = 0; k < s.length; k++) u[k] = s.charCodeAt(k); return new File([u], `Scan_${i + 1}.jpg`, { type: "image/jpeg" }); });
}
export const hasNativeScan = isIOSApp;
