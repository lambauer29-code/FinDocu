/* ============================================================
   FinDocu ↔ eigener Server auf der NAS (Etappe 2, v1.2.0)
   - Der Server (nas-server/server.mjs) ist die maßgebliche Ablage.
   - IndexedDB + localStorage bleiben als Zwischenspeicher: die App liest wie bisher lokal,
     jede Änderung geht sofort an den Server.
   - Server nicht erreichbar → nur lesen (Änderungen werden abgelehnt, Banner).
   - Dateien (PDFs/Fotos) liegen auf der NAS und werden bei Bedarf geladen und lokal zwischengespeichert.
   ============================================================ */
import { SKIP, snapshot, applyCollection, kvGet, kvSet, defaultDeviceName, lsSig } from "./sync.js";

const KEY = "nasCfg";
export const nasCfg = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null") || {}; } catch { return {}; } };
export const setNasCfg = (p) => { const c = { ...nasCfg(), ...p }; localStorage.setItem(KEY, JSON.stringify(c)); dispatchEvent(new Event("findocu-nas")); return c; };
export const nasOn = () => { const c = nasCfg(); return !!(c.url && c.token); };
export const nasUrl = (u) => String(u || "").trim().replace(/\/+$/, "").replace(/\/nas\/v1$/, "");

/* ---------- Verbindungszustand ---------- */
let online = true, authLost = false;
export const nasOnline = () => online && !authLost;
export const nasReadOnly = () => nasOn() && !nasOnline();
function setOnline(v, why = "") {
  if (online === v && (v || nasCfg().lastError === why)) return;
  online = v; setNasCfg(v ? { lastError: "" } : { lastError: why || "NAS nicht erreichbar" });
  dispatchEvent(new Event("findocu-nas"));
}
// Meldung, wenn im Nur-lesen-Zustand etwas gespeichert werden sollte
let lastWarn = 0;
export function readOnlyBlocked() {
  if (Date.now() - lastWarn > 4000) { lastWarn = Date.now(); dispatchEvent(new CustomEvent("findocu-nas-blocked")); }
  return Object.assign(new Error(authLost ? "Vom NAS abgemeldet – bitte unter Einstellungen → Backup neu anmelden. Nur lesen." : "NAS nicht erreichbar – nur lesen. Änderungen werden nicht gespeichert."), { readOnly: true });
}

/* ---------- HTTP ---------- */
async function call(method, path, { body, raw, headers = {}, timeout = 20000, url, token, blob } = {}) {
  const c = nasCfg(), base = nasUrl(url || c.url), tok = token ?? c.token;
  if (!base) throw new Error("Keine NAS-Adresse eingetragen");
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), timeout);
  let r;
  try {
    r = await fetch(base + "/nas/v1" + path, {
      method, signal: ac.signal, cache: "no-store",
      headers: { ...(tok ? { authorization: "Bearer " + tok } : {}), ...(body !== undefined && !raw ? { "content-type": "application/json" } : {}), ...headers },
      body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined)
    });
  } catch (e) {
    clearTimeout(t); if (!url) setOnline(false, "NAS nicht erreichbar");
    throw Object.assign(new Error(ac.signal.aborted ? "NAS antwortet nicht (Zeitüberschreitung)" : "NAS nicht erreichbar – Tailscale an? Adresse richtig?"), { offline: true });
  }
  clearTimeout(t);
  if (r.status === 401 && tok && !url) { authLost = true; setNasCfg({ needsLogin: true }); dispatchEvent(new Event("findocu-nas")); }
  if (!r.ok) { let j = {}; try { j = await r.json(); } catch {} const e = new Error(j.error || `NAS-Fehler ${r.status}`); e.status = r.status; e.info = j;
    // v1.5.0: nur ein Serverfehler beim Abgleich selbst schaltet auf „nur lesen“ – nicht z. B. ein fehlgeschlagener Export
    if (r.status >= 500 && !url && /^\/(records|status)/.test(path)) setOnline(false, e.message); throw e; }
  if (!url) { if (!online) setOnline(true); }
  return blob ? r : r.status === 204 ? null : r.json();
}

/* ---------- Anmelden / Einrichten ---------- */
export async function nasProbe(url) { return call("GET", "/status", { url: nasUrl(url), token: "" , timeout: 10000 }); }
export async function nasConnect(url, password, deviceName, { setup = false, keep = false } = {}) {
  const u = nasUrl(url);
  if (!/^https:\/\//i.test(u) && !/^http:\/\/(localhost|127\.0\.0\.1)/i.test(u)) throw new Error("Die Adresse muss mit https:// beginnen (Tailscale-HTTPS)");
  const r = await call("POST", setup ? "/setup" : "/login", { url: u, token: "", body: { password, device: deviceName || defaultDeviceName() } });
  authLost = false; online = true;
  // keep = nur neu anmelden (Token abgelaufen/entfernt): der bekannte Stand bleibt, danach läuft der normale Abgleich mit Versionsprüfung –
  // vorher wurde hier alles vom Gerät hochgeladen und konnte Neueres auf der NAS überschreiben
  if (keep && nasCfg().url === u && (await loadBase())) { setNasCfg({ token: r.token, deviceId: r.id, needsLogin: false, lastError: "", stale: true }); return r; }
  setNasCfg({ url: u, token: r.token, deviceId: r.id, deviceName: deviceName || defaultDeviceName(), seq: 0, needsLogin: false, lastError: "", ready: false });
  await kvSet("nasBase", null);
  return r;
}
export async function nasDisconnect() {
  try { if (nasOn() && nasOnline()) await call("POST", "/logout", { timeout: 6000 }); } catch {}
  const c = nasCfg(); localStorage.setItem(KEY, JSON.stringify({ url: c.url, deviceName: c.deviceName }));
  await kvSet("nasBase", null); authLost = false; online = true;
  dispatchEvent(new Event("findocu-nas"));
}
export const nasDevices = () => call("GET", "/devices");
export const nasRemoveDevice = (id) => call("DELETE", "/devices/" + encodeURIComponent(id));
export const nasStatus = () => call("GET", "/status", { timeout: 8000 });
export const nasChangePassword = (old, password, logoutOthers) => call("POST", "/password", { body: { old, password, logoutOthers } });
export const nasRunExport = () => call("POST", "/export", { timeout: 120000 });
// v1.5.0: Server-Papierkorb und Zähler (ab Server 1.1.0)
export const nasTrash = () => call("GET", "/trash", { timeout: 30000 });
export const nasTrashRestore = (body) => call("POST", "/trash/restore", { body, timeout: 120000 });
/** nächste fortlaufende Nummer vom Server (min = höchste lokal bekannte Nummer). Wirft, wenn die NAS nicht erreichbar ist. */
export async function nasCounter(k, min = 0) {
  try { return (await call("POST", "/counter", { body: { k, min }, timeout: 10000 })).n; }
  catch (e) { if (e.status === 404) return null; throw e; }   // alter Server ohne Zähler → App zählt wie bisher selbst
}
// verschlüsseltes Backup am Server
export const nasBackupStatus = () => call("GET", "/backup", { timeout: 15000 });
export const nasBackupPassword = (password, login) => call("POST", "/backup/password", { body: { password, login }, timeout: 30000 });
export const nasBackupRun = () => call("POST", "/backup/run", { timeout: 30 * 60e3 });
// Fingerabdruck eines Werts – gleich wie am Server (nas-server/server.mjs)
export const fp = (s) => { if (s == null) return ""; let h = 0x811c9dc5; for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36) + "." + s.length; };

/* ---------- Dateien ---------- */
// kleiner Zwischenspeicher im Arbeitsspeicher (zuletzt geöffnete Dateien), max. ca. 80 MB
const MEM = new Map(); let memBytes = 0; const MEM_MAX = 80 * 1024 * 1024;
export function memFile(id, blob) {
  if (blob === undefined) { const b = MEM.get(id); if (b) { MEM.delete(id); MEM.set(id, b); } return b || null; }
  const old = MEM.get(id); if (old) { memBytes -= old.size; MEM.delete(id); }
  if (blob) { MEM.set(id, blob); memBytes += blob.size; for (const [k, v] of MEM) { if (memBytes <= MEM_MAX || k === id) break; MEM.delete(k); memBytes -= v.size; } }
  return blob;
}
const FILE_ID = /^[\w.-]+$/;
export async function nasGetFile(id) {
  if (!nasOn() || !FILE_ID.test(id)) return null;
  try {
    const r = await call("GET", "/files/" + id, { blob: true, timeout: 120000 });
    const b = await r.blob(); return b.size ? b : null;
  } catch (e) { if (e.status === 404) return null; throw e; }
}
async function putFile(id, blob, name) {
  return call("PUT", "/files/" + id, { raw: blob, headers: { "content-type": blob.type || "application/octet-stream", "x-file-name": encodeURIComponent(name || id) }, timeout: 300000 });
}

/* ---------- Abgleich ----------
   base = Stand, der zuletzt mit dem Server übereinstimmte ({ c: { i: v } }), files = hochgeladene Dateien { id: Größe } */
const loadBase = async () => (await kvGet("nasBase")) || null;
const saveBase = (b) => kvSet("nasBase", b);
const dataKey = (c) => c === "docs" || c === "tx" || (c.startsWith("ls:") && !SKIP.test(c.slice(3)));

// Server-Datensätze auf den lokalen Stand anwenden (L wird verändert)
async function applyRemote(db, L, base, records, { replace = false } = {}) {
  const touched = new Set();
  if (replace) {
    const R = {}; for (const r of records) if (!r.d) (R[r.c] ||= {})[r.i] = r.v;
    for (const c of new Set([...Object.keys(L), ...Object.keys(R)])) {
      if (!dataKey(c)) continue;
      const a = L[c] || {}, b = R[c] || {};
      if (Object.keys(a).length !== Object.keys(b).length || Object.keys(b).some((i) => a[i] !== b[i])) touched.add(c);
      L[c] = { ...b };
    }
    for (const k of Object.keys(base.data)) delete base.data[k];
    for (const [c, items] of Object.entries(R)) if (dataKey(c)) base.data[c] = { ...items };
  } else {
    for (const r of records) {
      if (!dataKey(r.c)) continue;
      const cur = (L[r.c] ||= {});
      if (r.d) { if (cur[r.i] !== undefined) { delete cur[r.i]; touched.add(r.c); } if (base.data[r.c]) delete base.data[r.c][r.i]; }
      else { if (cur[r.i] !== r.v) { cur[r.i] = r.v; touched.add(r.c); } (base.data[r.c] ||= {})[r.i] = r.v; }
    }
  }
  for (const c of touched) {
    if (c === "docs" || c === "tx") {
      const cur = c === "docs" ? await db.allDocs() : await db.allTx(), want = L[c] || {};
      const put = Object.entries(want).filter(([i, v]) => { const x = cur.find((y) => y.id === i); return !x || JSON.stringify(x) !== v; }).map(([, v]) => JSON.parse(v));
      const del = cur.map((x) => x.id).filter((id) => want[id] === undefined);
      if (c === "docs") { for (const d of put) await db.putDoc(d); for (const id of del) { await db.delDoc(id); await db.delFile(id).catch(() => {}); delete base.files[id]; } }
      else { if (put.length) await db.putTxs(put); if (del.length) await db.delTxs(del); }
    } else await applyCollection(db, c, L[c] || {});
  }
  return touched.size;
}

// v1.5.0: Holen und Senden laufen nacheinander (vorher teilten sie eine Sperre – ein Holen während des Sendens wurde übersprungen).
// Gleichartige Aufrufe, die schon warten, werden zusammengelegt.
let chain = Promise.resolve();
const once = (fn) => { let waiting = null; return (...a) => { if (waiting) return waiting; const p = chain.then(() => { waiting = null; return fn(...a); }); waiting = p; chain = p.catch(() => {}); return p; }; };
/** wartet, bis ein laufender Abgleich fertig ist (z. B. vor „Alles löschen“) */
export const nasIdle = () => chain;

/* Ziehen: Änderungen vom Server übernehmen (nur beim Start bzw. vor einem Neuladen – sonst überschreibt die laufende App sie) */
export const nasPull = once(async (db, { onStep = () => {}, replace = false, cancelled = () => false } = {}) => {
  const c = nasCfg(); let base = await loadBase();
  const full = replace || !base || !c.seq;
  onStep(full ? "Lade Daten von der NAS …" : "Prüfe Änderungen auf der NAS …");
  const r = await call("GET", "/records" + (full ? "" : "?since=" + c.seq), { timeout: 60000 });
  if (!base) base = { data: {}, files: {} };
  if (cancelled()) return { applied: 0, cancelled: true };   // Start-Zeitlimit abgelaufen: die App läuft schon – jetzt nichts mehr unter ihr ändern
  const L = await snapshot(db);
  const n = await applyRemote(db, L, base, r.records, { replace: full });
  if (full) { const fl = await call("GET", "/files", { timeout: 60000 }); base.files = Object.fromEntries(fl.files.map((f) => [f.id, f.size])); }
  await saveBase(base);
  setNasCfg({ seq: r.seq, lastSync: new Date().toISOString(), pending: 0, ready: true, stale: false });
  return { applied: n };
});

/* Schieben: eigene Änderungen sofort an den Server. Fremde Änderungen werden nur gemeldet (pending). */
/* v1.5.0 (Abgleich nur für Geändertes):
   light = seit dem letzten Senden wurde hier nichts geändert → nur am Server nach fremden Änderungen fragen, den eigenen Bestand nicht durchgehen
   only  = { docs, tx }: nur diese großen Tabellen wurden geändert – die anderen werden weder gelesen noch verglichen (Einstellungen immer) */
let lastSig = "";
export const nasPush = once(async (db, { onStep = () => {}, all = false, confirmDeletes = false, light = false, only = null } = {}) => {
  if (!nasOn() || paused) return { up: 0 };
  const c = nasCfg();
  if (c.massDelete && !confirmDeletes) return { up: 0, massDelete: c.massDelete };   // wartet auf die Antwort des Nutzers
  const sig = lsSig();
  if (light && !all && !confirmDeletes && c.seq && sig === lastSig) {
    const base = (await loadBase()) || { data: {}, files: {} };
    const remote = await call("GET", "/records?since=" + c.seq, { timeout: 30000 });
    const foreign = remote.records.filter((r) => dataKey(r.c) && (r.d ? base.data[r.c]?.[r.i] !== undefined : base.data[r.c]?.[r.i] !== r.v)).length;
    setNasCfg({ ...(foreign ? {} : { seq: remote.seq || c.seq }), lastSync: new Date().toISOString(), pending: foreign });
    return { up: 0, sent: 0, pending: foreign, light: true };
  }
  const base = (await loadBase()) || { data: {}, files: {} };
  const skip = all || confirmDeletes || !only ? {} : { docs: !only.docs, tx: !only.tx };
  const L = await snapshot(db, skip), changes = [], changedDocs = new Set();
  for (const [col, items] of Object.entries(L)) {
    if (!dataKey(col)) continue; const b = base.data[col] || {};
    // p = Fingerabdruck des Stands, den dieses Gerät zuletzt vom Server kannte → der Server lehnt veraltete Schreibzugriffe ab
    for (const [i, v] of Object.entries(items)) if (all || b[i] !== v) { changes.push(all ? { c: col, i, v } : { c: col, i, v, p: fp(b[i]) }); if (col === "docs") changedDocs.add(i); }
  }
  let delDocs = [], conflicts = 0;
  // was nicht (mehr) abgeglichen wird (geräte-eigene Einstellungen), wird am Server nicht gelöscht – nur nicht mehr angefasst
  for (const col of Object.keys(base.data)) if (!dataKey(col)) delete base.data[col];
  for (const [col, items] of Object.entries(base.data)) { if (skip[col]) continue; for (const i of Object.keys(items)) if (!L[col] || L[col][i] === undefined) { changes.push({ c: col, i, v: null, p: fp(items[i]) }); if (col === "docs") delDocs.push(i); } }
  // v1.5.0: Schutz am Gerät – ist hier plötzlich fast alles weg (geleertes Gerät, Browserdaten gelöscht), wird NICHT gelöscht, sondern nachgefragt
  const nDel = changes.filter((ch) => ch.v == null).length, nBase = Object.values(base.data).reduce((n, o) => n + Object.keys(o).length, 0);
  if (!confirmDeletes && nDel > 25 && nDel > nBase * 0.2) { setNasCfg({ massDelete: { n: nDel, live: nBase } }); dispatchEvent(new Event("findocu-nas")); return { up: 0, massDelete: { n: nDel, live: nBase } }; }
  // 1) fremde Änderungen seit dem letzten Stand?
  const remote = c.seq ? await call("GET", "/records?since=" + c.seq, { timeout: 30000 }) : { records: [], seq: 0 };
  const foreign = remote.records.filter((r) => (r.d ? base.data[r.c]?.[r.i] !== undefined : base.data[r.c]?.[r.i] !== r.v)).length;
  // 2) Dateien zuerst (damit der Server sie gleich richtig einsortieren kann, sobald das Dokument kommt)
  let up = 0;
  const docIds = Object.keys(L.docs || {});
  for (const id of docIds) {
    if (base.files[id] !== undefined && !changedDocs.has(id) && !all) continue;
    const blob = await db.getFileLocal(id); if (!blob) { if (base.files[id] === undefined) base.files[id] = 0; continue; }
    if (base.files[id] === blob.size && !all) continue;
    let name = ""; try { name = JSON.parse(L.docs[id]).fileName || ""; } catch {}
    onStep(`Lade Datei auf die NAS (${++up}) …`);
    await putFile(id, blob, name); base.files[id] = blob.size; await saveBase(base);
    memFile(id, blob); await db.delFileLocal(id).catch(() => {});   // reiner Client: lokal nur bis zum Hochladen
  }
  // Aufräumen: Dateien, die schon auf der NAS sind, aber noch lokal liegen (z. B. nach dem Umstieg)
  if (!all && !skip.docs && !nasCfg().leaving) for (const id of await db.allFileIds().catch(() => [])) if (base.files[id] > 0 && !changedDocs.has(id) && L.docs?.[id]) await db.delFileLocal(id).catch(() => {});
  // 3) Datensätze in Paketen
  let seq = foreign ? c.seq : remote.seq || c.seq;
  for (let k = 0; k < changes.length; k += 500) {
    const part = changes.slice(k, k + 500);
    onStep(changes.length > 500 ? `Speichere auf der NAS (${Math.min(k + 500, changes.length)}/${changes.length}) …` : "Speichere auf der NAS …");
    let r;
    try { r = await call("POST", "/records", { body: { changes: part, ...(confirmDeletes ? { confirm: true } : {}) }, timeout: 60000 }); }
    catch (e) { if (e.status === 409 && e.info?.massDelete) { setNasCfg({ massDelete: { n: e.info.massDelete, live: e.info.live } }); dispatchEvent(new Event("findocu-nas")); return { up, massDelete: e.info }; } throw e; }
    const lost = new Set((r.conflicts || []).map((x) => x.c + "\u0001" + x.i));
    for (const ch of part) { if (lost.has(ch.c + "\u0001" + ch.i)) continue; if (ch.v == null) { if (base.data[ch.c]) delete base.data[ch.c][ch.i]; } else (base.data[ch.c] ||= {})[ch.i] = ch.v; }
    if (r.conflicts?.length) {   // der Server hatte Neueres: seinen Stand übernehmen – die laufende App muss danach neu laden
      conflicts += r.conflicts.length; delDocs = delDocs.filter((id) => !lost.has("docs\u0001" + id));
      await applyRemote(db, L, base, r.conflicts.map((x) => ({ ...x, u: r.seq })));
    }
    if (!foreign) seq = r.seq;
    await saveBase(base);
  }
  for (const id of delDocs) { await call("DELETE", "/files/" + id).catch(() => {}); delete base.files[id]; }
  await saveBase(base);
  lastSig = lsSig();
  setNasCfg({ seq, lastSync: new Date().toISOString(), pending: foreign + conflicts, massDelete: null, ...(conflicts ? { conflictAt: new Date().toISOString() } : {}) });
  if (conflicts) dispatchEvent(new CustomEvent("findocu-nas-conflict", { detail: { n: conflicts } }));
  return { up, sent: changes.length, pending: foreign + conflicts, conflicts };
});

// Senden anhalten (z. B. während „Alles löschen“ am Gerät läuft)
let paused = false;
export const nasPause = (v = true) => { paused = !!v; };
/** Massenlöschung: der Nutzer hat bestätigt → wirklich löschen; oder abgelehnt → Stand der NAS zurückholen */
export const nasConfirmDeletes = (db) => nasPush(db, { confirmDeletes: true });
export async function nasRejectDeletes(db) { setNasCfg({ massDelete: null }); return nasPull(db, { replace: true }); }

/* Erstes Verbinden: entweder Stand der NAS übernehmen oder eigene Daten hochladen (+ danach alles von der NAS holen) */
export async function nasFirstSync(db, how, onStep = () => {}) {
  if (how === "upload") { setNasCfg({ seq: 0 }); await kvSet("nasBase", { data: {}, files: {} }); await nasPush(db, { onStep, all: true }); }
  const r = await nasPull(db, { onStep, replace: true });
  return r;
}

/* v1.6.0: Von „Mit NAS“ auf „Nur App“ wechseln. Vorher lagen die Dateien (PDFs, Fotos) nur auf der NAS – sie werden jetzt alle auf dieses Gerät
   geholt und einzeln nachgezählt. Abgemeldet wird erst, wenn alles vollständig da ist; bei Fehler oder Abbruch bleibt das Gerät mit der NAS verbunden.
   „leaving“ in nasCfg merkt eine unterbrochene Umstellung (bereits geholte Dateien bleiben dann liegen und werden nicht noch einmal geladen). */
export async function nasLeave(db, { onStep = () => {}, cancelled = () => false } = {}) {
  if (!nasOn()) return { files: 0, missing: [] };
  const stop = () => { if (cancelled()) throw Object.assign(new Error("Abgebrochen – das Gerät bleibt mit der NAS verbunden."), { cancelled: true }); };
  if (!(await nasCheck()) || nasReadOnly()) throw new Error("Die NAS ist gerade nicht erreichbar. Der Wechsel braucht die Verbindung, weil die Dateien von dort geholt werden.");
  setNasCfg({ leaving: new Date().toISOString() });
  try {
    onStep("Sende letzte Änderungen an die NAS …");
    const p = await nasPush(db, {});
    if (p.massDelete) throw new Error("Auf diesem Gerät fehlen viele Einträge. Bitte zuerst die Meldung dazu beantworten und danach noch einmal umstellen.");
    nasPause(true);   // ab hier schickt der Hintergrund-Abgleich nichts mehr
    let docs, want;
    const fetchAll = async () => {
      stop(); await nasPull(db, { onStep });
      const list = (await call("GET", "/files", { timeout: 60000 })).files;
      docs = await db.allDocs(); const ids = new Set(docs.map((d) => d.id));
      want = list.filter((f) => ids.has(f.id) && f.size > 0);
      const todo = []; let bytes = 0;
      for (const f of want) { const b = await db.getFileLocal(f.id); if (!b || b.size !== f.size) { todo.push(f); bytes += f.size; } }
      if (bytes) { const e = await navigator.storage?.estimate?.().catch(() => null);
        if (e?.quota && e.quota - (e.usage || 0) < bytes * 1.1) throw new Error(`Zu wenig Speicher auf diesem Gerät: Die Dateien brauchen ${mb(bytes)}, frei sind für die App noch etwa ${mb(Math.max(0, e.quota - (e.usage || 0)))}.`); }
      let n = 0, got = 0;
      for (const f of todo) {
        stop(); onStep(`Hole Dateien auf dieses Gerät (${++n}/${todo.length} · ${mb(got)} von ${mb(bytes)}) …`);
        let b = null, err = null;
        for (let k = 0; k < 3 && !b; k++) { try { b = await nasGetFile(f.id); if (b && b.size !== f.size) b = null; err = null; } catch (e) { err = e; } if (!b && k < 2) await new Promise((r) => setTimeout(r, 800)); }
        if (!b) throw new Error(`Die Datei zu „${docs.find((d) => d.id === f.id)?.title || f.id}“ konnte nicht vollständig geholt werden${err ? ": " + err.message : ""}.`);
        await db.putFileLocal(f.id, b); got += f.size;
      }
      return todo.length;
    };
    try { await navigator.storage?.persist?.(); } catch {}
    await fetchAll();
    if (await fetchAll()) await fetchAll();   // was andere Geräte in der Zwischenzeit abgelegt haben
    onStep("Prüfe, ob alles da ist …");
    for (const f of want) { const b = await db.getFileLocal(f.id); if (!b || b.size !== f.size) throw new Error("Bei der Kontrolle fehlte eine Datei auf diesem Gerät. Bitte noch einmal versuchen."); }
    const have = new Set(want.map((f) => f.id)), missing = [];
    for (const d of docs) if (d.size > 0 && !have.has(d.id) && !(await db.getFileLocal(d.id))) missing.push(d.title || d.fileName || d.id);
    stop(); onStep("Melde dieses Gerät von der NAS ab …");
    await nasDisconnect();
    return { files: want.length, missing };
  } finally { nasPause(false); }
}
/** unterbrochene Umstellung verwerfen – die schon geholten Kopien räumt der nächste Abgleich wieder weg */
export const nasLeaveAbort = () => setNasCfg({ leaving: null });
const mb = (n) => (n < 1048576 ? Math.max(1, Math.round(n / 1024)) + " KB" : n < 1073741824 ? (n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace(".", ",") + " MB" : (n / 1073741824).toFixed(1).replace(".", ",") + " GB");

/* Vor dem App-Start: Änderungen holen (mit Zeitlimit – sonst startet die App im Nur-lesen-Zustand) */
export async function nasStartup(db, onStep) {
  if (!nasOn()) return null;
  try {
    let late = false;
    return await Promise.race([nasPull(db, { onStep, cancelled: () => late }), new Promise((_, rej) => setTimeout(() => { late = true; rej(Object.assign(new Error("NAS antwortet nicht"), { offline: true })); }, 15000))]);
  } catch (e) { setNasCfg({ stale: true }); if (e.offline) setOnline(false, e.message); else setNasCfg({ lastError: e.message }); return { error: e.message }; }
}

/* Im Nur-lesen-Zustand regelmäßig prüfen, ob die NAS wieder da ist */
export async function nasCheck() {
  if (!nasOn()) return false;
  try { await call("GET", "/status", { timeout: 8000 }); if (authLost) return false; setOnline(true);
    // der Start-Abgleich hat nicht geklappt → dieser Stand ist evtl. alt: erst neu laden, dann wieder schreiben
    if (nasCfg().stale) setNasCfg({ pending: Math.max(1, nasCfg().pending || 0) });
    return true; } catch { return false; }
}

/* ---------- KI-Funktionen (/api/…) über die NAS statt Vercel ----------
   Sobald die NAS verbunden ist, gehen alle /api/-Aufrufe (KI-Auswertung, Kurse, Kalender-Abo …) an den NAS-Server.
   Der Claude-Schlüssel liegt dann nur noch dort. Fällt die NAS aus, bleibt die KI aus (nur lesen). */
export const nasApiOn = () => nasOn() && nasCfg().api !== false;
export function installNasApi() {
  if (typeof window === "undefined" || window.__fdNasApi) return;
  window.__fdNasApi = true;
  const orig = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = typeof input === "string" ? input : input?.url || "";
    if (url.startsWith("/api/") && nasApiOn()) {
      const c = nasCfg(), h = new Headers(init?.headers || (typeof input !== "string" ? input.headers : undefined));
      h.set("authorization", "Bearer " + c.token); h.delete("x-app-token");
      return orig(nasUrl(c.url) + url, { ...init, headers: h, cache: "no-store" }).then((r) => { if (r.status === 401) { authLost = true; setNasCfg({ needsLogin: true }); } return r; });
    }
    return orig(input, init);
  };
}
// Adresse für Kalender-Abos (webcal) – über die NAS, wenn verbunden
export const apiHost = () => (nasApiOn() ? nasUrl(nasCfg().url).replace(/^https?:\/\//, "") : location.host);

/* ---------- Eingangsordner: Dateien aus <NAS>/Eingang abholen und wie beim Hineinziehen importieren ---------- */
let inboxBusy = false;
export async function nasInboxRun(importer, notify) {
  if (inboxBusy || !nasOn() || !nasOnline() || typeof importer !== "function") return 0;
  inboxBusy = true;
  try {
    const { files } = await call("GET", "/inbox", { timeout: 15000 });
    if (!files.length) return 0;
    const { taken } = await call("POST", "/inbox/take", { body: { names: files.map((f) => f.name) } });
    if (!taken.length) return 0;
    const list = [], failed = [];
    for (const name of taken) {
      try {
        const r = await call("GET", "/inbox/file?name=" + encodeURIComponent(name), { blob: true, timeout: 120000 });
        const b = await r.blob(); list.push(new File([b], name, { type: r.headers.get("content-type") || b.type || "application/octet-stream" }));
      } catch (e) { failed.push([name, e.message]); }
    }
    for (const [name, why] of failed) await call("POST", "/inbox/done", { body: { name, ok: false, why } }).catch(() => {});
    if (list.length) {
      notify?.(`📥 ${list.length} Datei${list.length === 1 ? "" : "en"} aus dem NAS-Eingang`);
      try { await importer(list); for (const f of list) await call("POST", "/inbox/done", { body: { name: f.name, ok: true } }).catch(() => {}); }
      catch (e) { for (const f of list) await call("POST", "/inbox/done", { body: { name: f.name, ok: false, why: e.message } }).catch(() => {}); throw e; }
    }
    return list.length;
  } finally { inboxBusy = false; }
}
