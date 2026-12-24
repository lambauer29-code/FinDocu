/* ============================================================
   FinDocu-Server für die NAS (Etappe 1)
   - Node.js ohne Zusatzpakete (node:sqlite, node:http, node:crypto)
   - Daten: SQLite in <Ablage>/_System/findocu.db
   - Dokumente: lesbare PDFs unter <Ablage>/Dokumente/<Jahr>/<Kategorie>/
   - Login: Passwort + Token pro Gerät
   - Nachts: Export (CSV + JSON) nach <Ablage>/Export und Datenbank-Sicherung
   Die Ablage ist der verschlüsselte freigegebene Ordner „FinDocu“ der Synology.
   ============================================================ */
import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { pipeline } from "node:stream/promises";
import { DatabaseSync } from "node:sqlite";

export const VERSION = "1.1.0";
const env = process.env;
const ROOT = path.resolve(env.FD_ABLAGE || "/findocu");
const PORT = +(env.FD_PORT || 8770);
const HOST = env.FD_HOST || "0.0.0.0";
const WEB = env.FD_WEB || "/app/web";
const API_DIR = env.FD_API || "/app/api";
// Die Vercel-Funktionen prüfen x-app-token gegen APP_TOKEN. Ohne eigenen Wert gilt ein Zufallswert → nur angemeldete Geräte kommen durch.
if (!env.APP_TOKEN) env.APP_TOKEN = env.FD_APP_TOKEN || crypto.randomBytes(24).toString("hex");
const API_MAX = +(env.FD_API_MAX_MB || 60) * 1024 * 1024;
const ORIGINS = (env.FD_ORIGINS || "https://fido-five.vercel.app,tauri://localhost,http://tauri.localhost,https://tauri.localhost,http://localhost:5173,http://localhost:4173").split(",").map((s) => s.trim()).filter(Boolean);
const MAX_FILE = +(env.FD_MAX_MB || 200) * 1024 * 1024;
const EXPORT_HOUR = +(env.FD_EXPORT_HOUR ?? 3);
const KEEP_DAYS = +(env.FD_KEEP_DAYS || 30);
const TRASH_DAYS = +(env.FD_TRASH_DAYS || 30);
// v1.1.0: verschlüsseltes Backup. Zielordner am besten ein eigener freigegebener Ordner (anderes Volume/Laufwerk) – den lädt z. B. „Cloud Sync“ der Synology zu einem Cloud-Anbieter hoch.
const BACKUP_DIR = path.resolve(env.FD_BACKUP || path.join(ROOT, "Backup-verschluesselt"));
const BACKUP_KEEP = +(env.FD_BACKUP_KEEP_DAYS || 90);   // so lange bleiben Tagesstände und nicht mehr gebrauchte Dateien im Backup   // Server-Papierkorb: so lange bleiben gelöschte Einträge und Dateien wiederherstellbar

const DIR = { sys: path.join(ROOT, "_System"), docs: path.join(ROOT, "Dokumente"), exp: path.join(ROOT, "Export"), bak: path.join(ROOT, "_System", "Sicherung"), cal: path.join(ROOT, "_System", "Kalender"), inbox: path.join(ROOT, "Eingang"), inboxWork: path.join(ROOT, "Eingang", ".wird-importiert"), inboxErr: path.join(ROOT, "Eingang", "Fehler") };
DIR.trash = path.join(ROOT, "_Papierkorb");
for (const d of Object.values(DIR)) fs.mkdirSync(d, { recursive: true });
fs.mkdirSync(path.join(ROOT, "Eingang"), { recursive: true });

/* ---------- Datenbank ---------- */
export const db = new DatabaseSync(path.join(DIR.sys, "findocu.db"));
db.exec(`
PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS records (c TEXT NOT NULL, i TEXT NOT NULL, v TEXT, u INTEGER NOT NULL, d INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (c, i));
CREATE INDEX IF NOT EXISTS records_u ON records(u);
CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, rel TEXT NOT NULL, mime TEXT, size INTEGER, sha TEXT, u INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, name TEXT, token TEXT UNIQUE NOT NULL, created TEXT, seen TEXT, ip TEXT);
`);
// v1.1.0: Server-Papierkorb (gelöschte Werte bleiben TRASH_DAYS erhalten), vorheriger Wert je Datensatz, Zähler (Rechnungsnummern)
for (const sql of ["ALTER TABLE records ADD COLUMN pv TEXT", "ALTER TABLE records ADD COLUMN dt TEXT"]) { try { db.exec(sql); } catch {} }
db.exec(`
CREATE TABLE IF NOT EXISTS trashfiles (id TEXT PRIMARY KEY, rel TEXT NOT NULL, trel TEXT NOT NULL, mime TEXT, size INTEGER, sha TEXT, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS counters (k TEXT PRIMARY KEY, n INTEGER NOT NULL);
`);
// Fingerabdruck eines Werts (gleich wie in der App, src/nas.js) – damit erkennt der Server veraltete Schreibzugriffe
export const fp = (s) => { if (s == null) return ""; let h = 0x811c9dc5; for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36) + "." + s.length; };
const metaGet = (k) => db.prepare("SELECT v FROM meta WHERE k=?").get(k)?.v ?? null;
const metaSet = (k, v) => db.prepare("INSERT INTO meta(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run(k, String(v));
// fortlaufende Änderungsnummer statt Uhrzeit – unabhängig von falsch gehenden Uhren
const nextSeq = () => { const n = (+metaGet("seq") || 0) + 1; metaSet("seq", n); return n; };
const tx = (fn) => { db.exec("BEGIN"); try { const r = fn(); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; } };

/* ---------- Passwort & Geräte ---------- */
const hashPw = (pw, salt = crypto.randomBytes(16).toString("hex")) => `scrypt:${salt}:${crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 }).toString("hex")}`;
const checkPw = (pw, stored) => { if (!stored) return false; const [, salt, h] = stored.split(":"); const a = Buffer.from(hashPw(pw, salt).split(":")[2], "hex"), b = Buffer.from(h, "hex"); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const tokHash = (t) => crypto.createHash("sha256").update(t).digest("hex");
function newDevice(name, ip) {
  const id = crypto.randomBytes(6).toString("hex"), token = crypto.randomBytes(32).toString("base64url"), now = new Date().toISOString();
  db.prepare("INSERT INTO devices(id,name,token,created,seen,ip) VALUES(?,?,?,?,?,?)").run(id, String(name || "Gerät").slice(0, 80), tokHash(token), now, now, ip || "");
  return { id, token };
}
const FAILS = new Map(); // ip → {n, until}
const ALLF = { n: 0, since: 0, until: 0 }; // zusätzlich insgesamt: 30 Fehlversuche in 15 Minuten → 5 Minuten Pause für alle (die IP allein lässt sich fälschen)
function loginBlocked(ip) { const f = FAILS.get(ip); return (f && f.until > Date.now()) || ALLF.until > Date.now(); }
function loginFailed(ip) {
  const f = FAILS.get(ip) || { n: 0, until: 0 }; f.n++; if (f.n >= 10) { f.until = Date.now() + 15 * 60e3; f.n = 0; } FAILS.set(ip, f);
  if (Date.now() - ALLF.since > 15 * 60e3) { ALLF.since = Date.now(); ALLF.n = 0; } if (++ALLF.n >= 30) { ALLF.until = Date.now() + 5 * 60e3; ALLF.n = 0; }
}

/* ---------- Lesbare Dateiablage ---------- */
const KAT = [
  [/rechnung|faktura|invoice/i, "Rechnungen"], [/kontoauszug|auszug/i, "Kontoauszüge"], [/vertrag|polizze|versicherung/i, "Verträge"],
  [/beleg|bon|quittung|kassen/i, "Belege"], [/lohn|gehalt|bezug/i, "Lohn & Gehalt"], [/steuer|bescheid|finanzamt|svs/i, "Steuer & Behörden"],
  [/angebot/i, "Angebote"], [/mahnung/i, "Mahnungen"], [/garantie|kaufbeleg/i, "Garantien"]
];
const safe = (s, max = 90) => String(s || "").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+/, "").slice(0, max).trim();
const EXT = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/heic": "heic", "image/webp": "webp", "text/xml": "xml", "application/xml": "xml" };
export function relPathFor(doc, mime, fallbackName) {
  const date = String(doc?.documentDate || doc?.createdAt || new Date().toISOString()).slice(0, 10);
  const year = /^\d{4}/.test(date) ? date.slice(0, 4) : "Ohne Datum";
  const type = `${doc?.docType || ""} ${doc?.category || ""}`;
  const kat = doc ? (KAT.find(([re]) => re.test(type))?.[1] || safe(doc.docType, 40) || "Sonstiges") : "Unsortiert";
  const ext = EXT[mime] || path.extname(fallbackName || doc?.fileName || "").slice(1).toLowerCase() || "bin";
  const title = safe(doc?.title || doc?.sender || path.parse(fallbackName || doc?.fileName || "").name || "Dokument", 70);
  return path.join(year, safe(kat, 40), `${date} ${title}.${ext}`);
}
function freeRel(rel, id) {
  const p = path.parse(rel); let cand = rel, n = 2;
  while (true) { const other = db.prepare("SELECT id FROM files WHERE rel=? AND id<>?").get(cand, id); if (!other && (!fs.existsSync(path.join(DIR.docs, cand)) || db.prepare("SELECT id FROM files WHERE rel=? AND id=?").get(cand, id))) return cand; cand = path.join(p.dir, `${p.name} (${n++})${p.ext}`); }
}
const docOf = (id) => { const r = db.prepare("SELECT v FROM records WHERE c='docs' AND i=? AND d=0").get(id); try { return r ? JSON.parse(r.v) : null; } catch { return null; } };
async function removeEmptyDirs(dir) { while (dir.startsWith(DIR.docs) && dir !== DIR.docs) { try { await fsp.rmdir(dir); } catch { return; } dir = path.dirname(dir); } }
// verschiebt die Datei, wenn sich Titel/Datum/Typ des Dokuments geändert haben
async function placeFile(id) {
  const f = db.prepare("SELECT * FROM files WHERE id=?").get(id); if (!f) return;
  const want = relPathFor(docOf(id), f.mime, path.basename(f.rel)); if (want === f.rel) return;
  const rel = freeRel(want, id), from = path.join(DIR.docs, f.rel), to = path.join(DIR.docs, rel);
  await fsp.mkdir(path.dirname(to), { recursive: true });
  try { await fsp.rename(from, to); } catch (e) { if (e.code !== "ENOENT") throw e; return; }
  db.prepare("UPDATE files SET rel=? WHERE id=?").run(rel, id);
  await removeEmptyDirs(path.dirname(from));
}

/* ---------- Export & Sicherung ---------- */
const csvCell = (v) => { if (v == null) return ""; const s = typeof v === "object" ? JSON.stringify(v) : String(v); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function toCsv(rows) {
  const cols = []; for (const r of rows) for (const k of Object.keys(r)) if (!cols.includes(k)) cols.push(k);
  return "\ufeff" + [cols.join(";"), ...rows.map((r) => cols.map((k) => csvCell(r[k])).join(";"))].join("\r\n") + "\r\n";
}
// v1.5.0: verschachtelte Felder lesbar machen – Unterfelder werden eigene Spalten („kunde.name“), Listen einfacher Werte
// stehen mit Komma in einer Zelle, Listen von Einträgen (z. B. Rechnungspositionen) kommen in eine eigene Tabelle
// „<name>-<feld>.csv“ mit der Spalte „zu“ (id des Haupteintrags). sub = { feld: [zeilen] } wird dabei gefüllt.
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
function flatRow(o, sub, parentId, pre = "", depth = 0, out = {}) {
  for (const [k, v] of Object.entries(o)) {
    const key = pre + k;
    if (v == null) out[key] = "";
    else if (isObj(v)) { if (depth < 3) flatRow(v, sub, parentId, key + ".", depth + 1, out); else out[key] = JSON.stringify(v); }
    else if (Array.isArray(v)) {
      if (v.length && v.every(isObj)) { (sub[key] ||= []).push(...v.map((x, n) => ({ zu: parentId, nr: n + 1, ...flatRow(x, {}, parentId, "", 3) }))); out[key] = v.length + " Einträge (siehe eigene Tabelle)"; }
      else out[key] = v.map((x) => (x != null && typeof x === "object" ? JSON.stringify(x) : String(x ?? ""))).join(", ");
    } else out[key] = typeof v === "string" && v.length > 30000 ? v.slice(0, 200) + " … (gekürzt, vollständig in findocu-gesamt.json)" : v;
  }
  return out;
}
export async function runExport(stamp = new Date().toLocaleDateString("sv-SE")) {
  const out = path.join(DIR.exp, stamp); await fsp.mkdir(out, { recursive: true });
  const all = db.prepare("SELECT c,i,v FROM records WHERE d=0 ORDER BY c,i").all();
  const byC = {}; for (const r of all) (byC[r.c] ||= []).push(r);
  const state = {};
  for (const [c, list] of Object.entries(byC)) {
    state[c] = Object.fromEntries(list.map((r) => [r.i, r.v]));
    const rows = [], sub = {};
    for (const r of list) {
      if (r.i === "__order") continue;
      let o; try { o = JSON.parse(r.v); } catch { o = r.v; }
      if (r.i === "__") {   // einzelner Wert (z. B. Firmendaten, Fahrtenbuch): steht doppelt verpackt als Text
        if (typeof o === "string") { try { o = JSON.parse(o); } catch {} }
        if (isObj(o)) rows.push(flatRow(o, sub, "")); else if (Array.isArray(o)) rows.push(...o.map((x, n) => (isObj(x) ? { nr: n + 1, ...flatRow(x, sub, n + 1) } : { nr: n + 1, wert: x }))); else rows.push({ wert: o });
        continue;
      }
      if (c === "docs" && isObj(o)) delete o.thumb;
      rows.push(isObj(o) ? { id: r.i, ...flatRow(o, sub, r.i) } : { id: r.i, wert: r.v });
    }
    const base = safe(c.replace(/^ls:/, ""), 60) || "daten";
    for (const [k, list2] of Object.entries(sub)) if (list2.length) await fsp.writeFile(path.join(out, `${base}-${safe(k, 40)}.csv`), toCsv(list2));
    if (c === "docs") { const fl = Object.fromEntries(db.prepare("SELECT id,rel FROM files").all().map((f) => [f.id, f.rel])); for (const r of rows) { r.datei = fl[r.id] ? path.join("Dokumente", fl[r.id]) : ""; delete r.thumb; } }
    if (rows.length) await fsp.writeFile(path.join(out, `${base}.csv`), toCsv(rows));
  }
  await fsp.writeFile(path.join(out, "findocu-gesamt.json"), JSON.stringify({ app: "FinDocu", server: VERSION, at: new Date().toISOString(), state }));
  const bak = path.join(DIR.bak, `findocu-${stamp}.db`);
  if (!fs.existsSync(bak)) db.exec(`VACUUM INTO '${bak.replace(/'/g, "''")}'`);
  // alte Exporte/Sicherungen aufräumen
  const cut = new Date(Date.now() - KEEP_DAYS * 864e5).toLocaleDateString("sv-SE");
  for (const n of await fsp.readdir(DIR.exp)) if (/^\d{4}-\d{2}-\d{2}$/.test(n) && n < cut) await fsp.rm(path.join(DIR.exp, n), { recursive: true, force: true });
  for (const n of await fsp.readdir(DIR.bak)) { const m = /findocu-(\d{4}-\d{2}-\d{2})\.db$/.exec(n); if (m && m[1] < cut) await fsp.rm(path.join(DIR.bak, n), { force: true }); }
  await purgeTrash().catch((e) => log("Papierkorb aufräumen fehlgeschlagen:", e.message));
  metaSet("lastExport", new Date().toISOString());
  return { folder: path.join("Export", stamp), collections: Object.keys(byC).length, records: all.length };
}
function scheduleExport() {
  setInterval(() => {
    const now = new Date(), today = now.toLocaleDateString("sv-SE");
    if (now.getHours() === EXPORT_HOUR && !String(metaGet("lastExport") || "").startsWith(today) && (metaGet("lastExportDay") !== today)) {
      metaSet("lastExportDay", today); runExport(today).then((r) => log("Export", r.folder)).catch((e) => log("Export fehlgeschlagen:", e.message))
        .then(() => (bkKey() ? runBackup().then(() => metaSet("lastBackupError", "")).catch((e) => { metaSet("lastBackupError", e.message); log("Backup fehlgeschlagen:", e.message); }) : null));
    }
  }, 60e3).unref();
}

/* ---------- Verschlüsseltes Backup (AES-256-GCM) ----------
   <Backup>/findocu-backup.json        Kennung + Salz (kein Schlüssel!)
   <Backup>/dateien/ab/<sha256>.fdb    jede Dokument-Datei einzeln verschlüsselt, Name = Prüfsumme des Inhalts → nur Neues kommt dazu
   <Backup>/stand/findocu-<Datum>.db.fdb   verschlüsselter Tagesstand der Datenbank (enthält auch, welche Datei wohin gehört)
   Dateiformat: "FDB1" + 12 Byte Startwert + verschlüsselte Daten + 16 Byte Prüfwert. Wiederherstellen: node restore.mjs <Backup> <Ziel>
   Der Schlüssel wird aus dem Backup-Passwort berechnet (scrypt) und liegt nur in _System/backup-key.json (im verschlüsselten DSM-Ordner). */
const BK_KEYFILE = path.join(DIR.sys, "backup-key.json"), BK_KDF = { N: 32768, r: 8, p: 1, maxmem: 96 * 1024 * 1024 };
const bkKey = () => { try { return Buffer.from(JSON.parse(fs.readFileSync(BK_KEYFILE, "utf8")).key, "hex"); } catch { return null; } };
const bkCheck = (key) => crypto.createHmac("sha256", key).update("findocu-backup-check").digest("hex");
export function setBackupPassword(pw) {
  const salt = crypto.randomBytes(16), key = crypto.scryptSync(String(pw), salt, 32, BK_KDF);
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const head = path.join(BACKUP_DIR, "findocu-backup.json");
  // gibt es schon ein Backup mit anderem Schlüssel, wird es beiseitegelegt (bleibt mit dem alten Passwort lesbar) und ein neues begonnen
  if (fs.existsSync(head)) { let old = {}; try { old = JSON.parse(fs.readFileSync(head, "utf8")); } catch {}
    const same = old.salt && crypto.scryptSync(String(pw), Buffer.from(old.salt, "hex"), 32, BK_KDF);
    if (same && bkCheck(same) === old.check) { fs.writeFileSync(BK_KEYFILE, JSON.stringify({ key: same.toString("hex"), at: new Date().toISOString() }), { mode: 0o600 }); return { reused: true }; }
    const aside = path.join(BACKUP_DIR, "alt-" + new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")); fs.mkdirSync(aside);
    for (const n of ["findocu-backup.json", "dateien", "stand"]) if (fs.existsSync(path.join(BACKUP_DIR, n))) fs.renameSync(path.join(BACKUP_DIR, n), path.join(aside, n));
  }
  fs.writeFileSync(head, JSON.stringify({ app: "FinDocu-Backup", v: 1, kdf: "scrypt", ...BK_KDF, salt: salt.toString("hex"), check: bkCheck(key), created: new Date().toISOString() }, null, 1));
  fs.writeFileSync(BK_KEYFILE, JSON.stringify({ key: key.toString("hex"), at: new Date().toISOString() }), { mode: 0o600 });
  return { reused: false };
}
async function encFile(key, from, to) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key, iv), tmp = to + ".tmp-" + process.pid;
  await fsp.mkdir(path.dirname(to), { recursive: true });
  const out = fs.createWriteStream(tmp); out.write(Buffer.concat([Buffer.from("FDB1"), iv]));
  await pipeline(fs.createReadStream(from), c, out, { end: false });
  await new Promise((res, rej) => out.end(c.getAuthTag(), (e) => (e ? rej(e) : res())));
  await fsp.rename(tmp, to);
}
let bkRunning = null;
export function runBackup() { if (!bkRunning) bkRunning = doBackup().finally(() => { bkRunning = null; }); return bkRunning; }
async function doBackup() {
  const key = bkKey(); if (!key) throw Object.assign(new Error("Noch kein Backup-Passwort festgelegt"), { code: 409 });
  const t0 = Date.now(); let added = 0, bytes = 0, missing = 0;
  const blob = (sha) => path.join(BACKUP_DIR, "dateien", sha.slice(0, 2), sha + ".fdb");
  const list = [...db.prepare("SELECT id,rel,sha,size FROM files").all().map((f) => ({ ...f, abs: path.join(DIR.docs, f.rel) })), ...db.prepare("SELECT id,trel AS rel,sha,size FROM trashfiles").all().map((f) => ({ ...f, abs: path.join(DIR.trash, f.rel) }))];
  const wanted = new Set();
  for (const f of list) {
    if (!f.sha) continue; wanted.add(f.sha);
    const to = blob(f.sha); if (fs.existsSync(to)) continue;
    if (!fs.existsSync(f.abs)) { missing++; log("Backup: Datei fehlt in der Ablage", f.rel); continue; }
    await encFile(key, f.abs, to); added++; bytes += f.size || 0;
  }
  // Tagesstand der Datenbank
  const stamp = new Date().toLocaleDateString("sv-SE"), snap = path.join(DIR.sys, `backup-stand-${process.pid}.db`);
  await fsp.rm(snap, { force: true }); db.exec(`VACUUM INTO '${snap.replace(/'/g, "''")}'`);
  await encFile(key, snap, path.join(BACKUP_DIR, "stand", `findocu-${stamp}.db.fdb`)); await fsp.rm(snap, { force: true });
  // Aufräumen: alte Tagesstände und Dateien, die seit BACKUP_KEEP Tagen nirgends mehr gebraucht werden
  const cut = Date.now() - BACKUP_KEEP * 864e5; let pruned = 0;
  const stands = (await fsp.readdir(path.join(BACKUP_DIR, "stand"))).filter((n) => /^findocu-\d{4}-\d{2}-\d{2}\.db\.fdb$/.test(n)).sort();
  for (const n of stands.slice(0, -3)) if (Date.parse(n.slice(8, 18)) < cut) { await fsp.rm(path.join(BACKUP_DIR, "stand", n), { force: true }); pruned++; }
  for (const d of await fsp.readdir(path.join(BACKUP_DIR, "dateien")).catch(() => [])) for (const n of await fsp.readdir(path.join(BACKUP_DIR, "dateien", d)).catch(() => [])) {
    if (!n.endsWith(".fdb") || wanted.has(n.slice(0, -4))) continue; const p = path.join(BACKUP_DIR, "dateien", d, n);
    if ((await fsp.stat(p)).mtimeMs < cut) { await fsp.rm(p, { force: true }); pruned++; }
  }
  const r = { at: new Date().toISOString(), files: wanted.size, added, bytes, missing, pruned, ms: Date.now() - t0, stand: `findocu-${stamp}.db.fdb` };
  metaSet("lastBackup", JSON.stringify(r)); log("Backup", JSON.stringify(r));
  return r;
}
const backupStatus = () => { let last = null; try { last = JSON.parse(metaGet("lastBackup") || "null"); } catch {} return { ready: !!bkKey(), folder: BACKUP_DIR, keepDays: BACKUP_KEEP, last, error: metaGet("lastBackupError") || "" }; };

/* ---------- HTTP ---------- */
const log = (...a) => console.log(new Date().toISOString(), ...a);
function cors(req, res) {
  const o = req.headers.origin;
  if (o && (ORIGINS.includes("*") || ORIGINS.includes(o))) {
    res.setHeader("Access-Control-Allow-Origin", o); res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "authorization, content-type, x-file-name, x-app-token");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.setHeader("Access-Control-Expose-Headers", "x-file-name, x-seq");
    res.setHeader("Access-Control-Max-Age", "600");
  }
}
const send = (res, code, obj) => {
  const txt = JSON.stringify(obj), h = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  if (res.__gz && txt.length > 2048) { const z = zlib.gzipSync(txt, { level: 5 }); res.writeHead(code, { ...h, "content-encoding": "gzip", vary: "Accept-Encoding", "content-length": z.length }); return res.end(z); }
  res.writeHead(code, h); res.end(txt);
};
const fail = (res, code, msg) => send(res, code, { error: msg });
async function body_(req, limit = 20 * 1024 * 1024) {
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > limit) throw Object.assign(new Error("Zu groß"), { code: 413 }); chunks.push(c); }
  return Buffer.concat(chunks);
}
const json = async (req) => { const b = await body_(req); try { return b.length ? JSON.parse(b.toString("utf8")) : {}; } catch { throw Object.assign(new Error("Ungültige Daten"), { code: 400 }); } };
// x-forwarded-for gilt nur, wenn die Anfrage vom eigenen Rechner kommt (tailscale serve leitet von 127.0.0.1 weiter) – sonst die echte Gegenstelle
const ipOf = (req) => { const ra = String(req.socket.remoteAddress || ""), local = /^(::1|127\.|::ffff:127\.)/.test(ra); return local ? String(req.headers["x-forwarded-for"] || ra).split(",").pop().trim() : ra; };
function auth(req) {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || ""); if (!m) return null;
  const d = db.prepare("SELECT id,name,seen FROM devices WHERE token=?").get(tokHash(m[1].trim())); if (!d) return null;
  if (!d.seen || Date.now() - Date.parse(d.seen) > 60e3) db.prepare("UPDATE devices SET seen=?, ip=? WHERE id=?").run(new Date().toISOString(), ipOf(req), d.id);
  return d;
}

const ROUTES = [];
const route = (method, re, needAuth, fn) => ROUTES.push({ method, re, needAuth, fn });

route("GET", /^\/nas\/v1\/status$/, false, (req, res) => send(res, 200, { app: "FinDocu-NAS", setup: !metaGet("pw"), ...(auth(req) ? { version: VERSION, seq: +metaGet("seq") || 0, lastExport: metaGet("lastExport"), features: ["versions", "trash", "counter", "gzip", "backup"] } : {}) }));   // v1.5.0: Version/Stand nur für angemeldete Geräte

route("POST", /^\/nas\/v1\/setup$/, false, async (req, res) => {
  if (metaGet("pw")) return fail(res, 409, "Passwort ist schon festgelegt");
  const { password, device } = await json(req);
  if (!password || String(password).length < 8) return fail(res, 400, "Passwort: mindestens 8 Zeichen");
  metaSet("pw", hashPw(String(password)));
  send(res, 200, newDevice(device, ipOf(req)));
});
route("POST", /^\/nas\/v1\/login$/, false, async (req, res) => {
  const ip = ipOf(req); if (loginBlocked(ip)) return fail(res, 429, "Zu viele Fehlversuche – in 15 Minuten erneut versuchen");
  const { password, device } = await json(req);
  if (!checkPw(String(password || ""), metaGet("pw"))) { loginFailed(ip); await new Promise((r) => setTimeout(r, 800)); return fail(res, 401, metaGet("pw") ? "Passwort falsch" : "Server noch nicht eingerichtet"); }
  FAILS.delete(ip); send(res, 200, newDevice(device, ip));
});
route("POST", /^\/nas\/v1\/logout$/, true, (req, res, dev) => { db.prepare("DELETE FROM devices WHERE id=?").run(dev.id); send(res, 200, { ok: true }); });
route("POST", /^\/nas\/v1\/password$/, true, async (req, res, dev) => {
  const { old, password, logoutOthers } = await json(req);
  if (!checkPw(String(old || ""), metaGet("pw"))) return fail(res, 401, "Altes Passwort falsch");
  if (!password || String(password).length < 8) return fail(res, 400, "Passwort: mindestens 8 Zeichen");
  metaSet("pw", hashPw(String(password))); if (logoutOthers) db.prepare("DELETE FROM devices WHERE id<>?").run(dev.id);
  send(res, 200, { ok: true });
});
route("GET", /^\/nas\/v1\/devices$/, true, (req, res, dev) => send(res, 200, { me: dev.id, devices: db.prepare("SELECT id,name,created,seen,ip FROM devices ORDER BY seen DESC").all() }));
route("DELETE", /^\/nas\/v1\/devices\/([\w-]+)$/, true, (req, res, dev, m) => { db.prepare("DELETE FROM devices WHERE id=?").run(m[1]); send(res, 200, { ok: true }); });

// Datensätze: c = Sammlung (docs, tx, ls:<key>, logos), i = Kennung, v = JSON-Text
route("GET", /^\/nas\/v1\/records$/, true, (req, res) => {
  const u = new URL(req.url, "http://x"), since = +(u.searchParams.get("since") || 0);
  const rows = since > 0 ? db.prepare("SELECT c,i,v,u,d FROM records WHERE u>? ORDER BY u").all(since) : db.prepare("SELECT c,i,v,u,d FROM records WHERE d=0 ORDER BY u").all();
  send(res, 200, { seq: +metaGet("seq") || 0, full: !(since > 0), records: rows.map((r) => (r.d ? { c: r.c, i: r.i, u: r.u, d: 1 } : { c: r.c, i: r.i, u: r.u, v: r.v })) });
});
// Löschbremse: löscht ein Gerät in kurzer Zeit auffällig viel, wird nachgefragt (Schutz vor „alles gelöscht“ durch ein geleertes Gerät)
const DELS = new Map(); // Gerät → { n, since }
route("POST", /^\/nas\/v1\/records$/, true, async (req, res, dev) => {
  const { changes, confirm } = await json(req);
  if (!Array.isArray(changes)) return fail(res, 400, "changes fehlt");
  const cur = db.prepare("SELECT v,d FROM records WHERE c=? AND i=?");
  const valid = changes.filter((ch) => ch && typeof ch.c === "string" && typeof ch.i === "string" && ch.c && ch.i && (ch.v == null || typeof ch.v === "string"));
  const realDels = valid.filter((ch) => ch.v == null && (() => { const e = cur.get(ch.c, ch.i); return e && !e.d; })()).length;
  if (realDels) {
    const live = db.prepare("SELECT COUNT(*) n FROM records WHERE d=0").get().n;
    const st = DELS.get(dev.id) || { n: 0, since: Date.now() }; if (Date.now() - st.since > 10 * 60e3) { st.n = 0; st.since = Date.now(); }
    if (!confirm && st.n + realDels > 25 && st.n + realDels > live * 0.2) return send(res, 409, { error: `Dieses Gerät will ${st.n + realDels} von ${live} Einträgen löschen – bitte bestätigen`, massDelete: st.n + realDels, live });
    st.n += realDels; DELS.set(dev.id, st);
  }
  const movedDocs = [], conflicts = [];
  const seq = tx(() => {
    const s = nextSeq(), now = new Date().toISOString();
    const up = db.prepare("INSERT INTO records(c,i,v,u,d) VALUES(?,?,?,?,0) ON CONFLICT(c,i) DO UPDATE SET pv=CASE WHEN records.d=0 THEN records.v ELSE records.pv END, v=excluded.v, u=excluded.u, d=0, dt=NULL");
    const del = db.prepare("UPDATE records SET d=1, u=?, dt=? WHERE c=? AND i=?");   // Wert bleibt für den Server-Papierkorb erhalten
    for (const ch of valid) {
      const isDel = ch.v == null, ex = cur.get(ch.c, ch.i), exV = ex && !ex.d ? ex.v : null;
      // Versionsprüfung: p = Fingerabdruck des Stands, den das Gerät zuletzt vom Server kannte. Passt er nicht (und will das Gerät nicht ohnehin dasselbe), gewinnt der Server.
      if (typeof ch.p === "string" && fp(exV) !== ch.p && exV !== (isDel ? null : ch.v)) { conflicts.push(exV == null ? { c: ch.c, i: ch.i, d: 1 } : { c: ch.c, i: ch.i, v: exV }); continue; }
      if (isDel) { if (exV != null) del.run(s, now, ch.c, ch.i); else if (!ex) db.prepare("INSERT INTO records(c,i,v,u,d,dt) VALUES(?,?,NULL,?,1,?)").run(ch.c, ch.i, s, now); }
      else if (exV !== ch.v) up.run(ch.c, ch.i, ch.v, s);
      if (ch.c === "docs") movedDocs.push([ch.i, isDel]);
    }
    return s;
  });
  for (const [id, del] of movedDocs) if (!del) await placeFile(id).catch((e) => log("Verschieben fehlgeschlagen", id, e.message));
  if (conflicts.length) log("Veralteter Schreibzugriff abgelehnt:", dev.name, conflicts.length, "Einträge");
  send(res, 200, { seq, conflicts });
});

// Zähler (Rechnungs- und Kassabuchnummern): der Server vergibt die nächste Nummer – zwei Geräte bekommen nie dieselbe
route("POST", /^\/nas\/v1\/counter$/, true, async (req, res) => {
  const { k, min } = await json(req);
  if (typeof k !== "string" || !k || k.length > 120) return fail(res, 400, "Zähler fehlt");
  const n = tx(() => { const c = db.prepare("SELECT n FROM counters WHERE k=?").get(k)?.n || 0, n = Math.max(c, Math.floor(+min) || 0) + 1; db.prepare("INSERT INTO counters(k,n) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET n=excluded.n").run(k, n); return n; });
  send(res, 200, { k, n });
});

/* ---------- Server-Papierkorb ---------- */
async function trashFile(f) {
  const from = path.join(DIR.docs, f.rel); if (!fs.existsSync(from)) return;
  let trel = f.rel, n = 2; const pp = path.parse(f.rel);
  while (fs.existsSync(path.join(DIR.trash, trel))) trel = path.join(pp.dir, `${pp.name} (${n++})${pp.ext}`);
  const to = path.join(DIR.trash, trel); await fsp.mkdir(path.dirname(to), { recursive: true }); await fsp.rename(from, to);
  const old = db.prepare("SELECT trel FROM trashfiles WHERE id=?").get(f.id); if (old) await fsp.rm(path.join(DIR.trash, old.trel), { force: true });
  db.prepare("INSERT INTO trashfiles(id,rel,trel,mime,size,sha,at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET rel=excluded.rel,trel=excluded.trel,mime=excluded.mime,size=excluded.size,sha=excluded.sha,at=excluded.at").run(f.id, f.rel, trel, f.mime, f.size, f.sha, new Date().toISOString());
  await removeEmptyDirs(path.dirname(from));
}
async function removeEmptyTrashDirs(dir) { while (dir.startsWith(DIR.trash) && dir !== DIR.trash) { try { await fsp.rmdir(dir); } catch { return; } dir = path.dirname(dir); } }
export async function purgeTrash(days = TRASH_DAYS) {
  const cut = new Date(Date.now() - days * 864e5).toISOString(); let n = 0;
  for (const t of db.prepare("SELECT * FROM trashfiles WHERE at<?").all(cut)) { const p = path.join(DIR.trash, t.trel); await fsp.rm(p, { force: true }); await removeEmptyTrashDirs(path.dirname(p)); db.prepare("DELETE FROM trashfiles WHERE id=?").run(t.id); n++; }
  n += db.prepare("UPDATE records SET v=NULL, pv=NULL WHERE d=1 AND v IS NOT NULL AND (dt IS NULL OR dt<?)").run(cut).changes;
  return n;
}
const trashTitle = (c, v) => { try { const o = JSON.parse(v); if (o && typeof o === "object" && !Array.isArray(o)) return String(o.title || o.name || o.number || o.text || o.counterparty || o.purpose || "").slice(0, 120); } catch {} return ""; };
route("GET", /^\/nas\/v1\/trash$/, true, (req, res) => {
  const rows = db.prepare("SELECT c,i,v,dt FROM records WHERE d=1 AND v IS NOT NULL ORDER BY dt DESC LIMIT 2000").all();
  const files = new Set(db.prepare("SELECT id FROM trashfiles").all().map((f) => f.id));
  send(res, 200, { days: TRASH_DAYS, records: rows.map((r) => ({ c: r.c, i: r.i, at: r.dt, title: trashTitle(r.c, r.v), file: r.c === "docs" && files.has(r.i) })), total: db.prepare("SELECT COUNT(*) n FROM records WHERE d=1 AND v IS NOT NULL").get().n });
});
route("POST", /^\/nas\/v1\/trash\/restore$/, true, async (req, res) => {
  const { items, since } = await json(req);
  const rows = Array.isArray(items) ? items.map((x) => db.prepare("SELECT c,i FROM records WHERE c=? AND i=? AND d=1 AND v IS NOT NULL").get(String(x.c), String(x.i))).filter(Boolean)
    : typeof since === "string" ? db.prepare("SELECT c,i FROM records WHERE d=1 AND v IS NOT NULL AND dt>=?").all(since) : [];
  if (!rows.length) return send(res, 200, { restored: 0, seq: +metaGet("seq") || 0 });
  const seq = tx(() => { const s = nextSeq(); const st = db.prepare("UPDATE records SET d=0, dt=NULL, u=? WHERE c=? AND i=?"); for (const r of rows) st.run(s, r.c, r.i); return s; });
  let files = 0;
  for (const r of rows) if (r.c === "docs") {
    const t = db.prepare("SELECT * FROM trashfiles WHERE id=?").get(r.i); if (!t || db.prepare("SELECT id FROM files WHERE id=?").get(r.i)) continue;
    const rel = freeRel(t.rel, r.i), to = path.join(DIR.docs, rel);
    try { await fsp.mkdir(path.dirname(to), { recursive: true }); await fsp.rename(path.join(DIR.trash, t.trel), to); await removeEmptyTrashDirs(path.dirname(path.join(DIR.trash, t.trel)));
      db.prepare("INSERT INTO files(id,rel,mime,size,sha,u) VALUES(?,?,?,?,?,?)").run(r.i, rel, t.mime, t.size, t.sha, seq); db.prepare("DELETE FROM trashfiles WHERE id=?").run(r.i); files++; } catch (e) { log("Wiederherstellen fehlgeschlagen", r.i, e.message); }
  }
  log("Papierkorb: wiederhergestellt", rows.length, "Einträge,", files, "Dateien");
  send(res, 200, { restored: rows.length, files, seq });
});

// Dateien (Original-PDF/Bild eines Dokuments, Kennung = Dokument-id)
route("GET", /^\/nas\/v1\/files\/([\w.-]+)$/, true, async (req, res, dev, m) => {
  const f = db.prepare("SELECT * FROM files WHERE id=?").get(m[1]); if (!f) return fail(res, 404, "Datei nicht vorhanden");
  const p = path.join(DIR.docs, f.rel); let st; try { st = await fsp.stat(p); } catch { return fail(res, 404, "Datei fehlt in der Ablage: " + f.rel); }
  res.writeHead(200, { "content-type": f.mime || "application/octet-stream", "content-length": st.size, "x-file-name": encodeURIComponent(path.basename(f.rel)), "cache-control": "private, max-age=0" });
  fs.createReadStream(p).pipe(res);
});
route("PUT", /^\/nas\/v1\/files\/([\w.-]+)$/, true, async (req, res, dev, m) => {
  const id = m[1], mime = String(req.headers["content-type"] || "application/octet-stream").split(";")[0].trim();
  const name = decodeURIComponent(String(req.headers["x-file-name"] || ""));
  const buf = await body_(req, MAX_FILE);
  const old = db.prepare("SELECT * FROM files WHERE id=?").get(id);
  const rel = freeRel(relPathFor(docOf(id), mime, name || old?.rel), id);
  const abs = path.join(DIR.docs, rel), tmp = abs + ".tmp-" + process.pid;
  const sha = crypto.createHash("sha256").update(buf).digest("hex");
  // v1.1.0: wird eine vorhandene Datei durch einen ANDEREN Inhalt ersetzt, wandert die alte in den Server-Papierkorb
  if (old && old.sha && old.sha !== sha) await trashFile(old).catch((e) => log("Papierkorb fehlgeschlagen", id, e.message));
  await fsp.mkdir(path.dirname(abs), { recursive: true });
  await fsp.writeFile(tmp, buf); await fsp.rename(tmp, abs);
  if (old && old.rel !== rel) { await fsp.rm(path.join(DIR.docs, old.rel), { force: true }); await removeEmptyDirs(path.dirname(path.join(DIR.docs, old.rel))); }
  const s = nextSeq();
  db.prepare("INSERT INTO files(id,rel,mime,size,sha,u) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET rel=excluded.rel,mime=excluded.mime,size=excluded.size,sha=excluded.sha,u=excluded.u").run(id, rel, mime, buf.length, sha, s);
  send(res, 200, { id, path: path.join("Dokumente", rel), size: buf.length, sha });
});
route("DELETE", /^\/nas\/v1\/files\/([\w.-]+)$/, true, async (req, res, dev, m) => {
  const f = db.prepare("SELECT * FROM files WHERE id=?").get(m[1]);
  if (f) { await trashFile(f).catch(async (e) => { log("Papierkorb fehlgeschlagen", f.id, e.message); }); db.prepare("DELETE FROM files WHERE id=?").run(m[1]); }
  send(res, 200, { ok: true });
});
route("GET", /^\/nas\/v1\/files$/, true, (req, res) => send(res, 200, { files: db.prepare("SELECT id,rel,mime,size,sha,u FROM files ORDER BY rel").all() }));
route("POST", /^\/nas\/v1\/export$/, true, async (req, res) => send(res, 200, await runExport()));
// Verschlüsseltes Backup
route("GET", /^\/nas\/v1\/backup$/, true, (req, res) => send(res, 200, backupStatus()));
route("POST", /^\/nas\/v1\/backup\/password$/, true, async (req, res) => {
  const { password, login } = await json(req);
  if (!checkPw(String(login || ""), metaGet("pw"))) return fail(res, 401, "Server-Passwort falsch");
  if (!password || String(password).length < 10) return fail(res, 400, "Backup-Passwort: mindestens 10 Zeichen");
  const r = setBackupPassword(String(password)); metaSet("lastBackupError", "");
  send(res, 200, { ok: true, ...r, ...backupStatus() });
});
route("POST", /^\/nas\/v1\/backup\/run$/, true, async (req, res) => { try { const r = await runBackup(); metaSet("lastBackupError", ""); send(res, 200, r); } catch (e) { if (e.code !== 409) metaSet("lastBackupError", e.message); throw e; } });



/* ---------- Eingangsordner (Etappe 3b) ----------
   Dateien in <Ablage>/Eingang holt die laufende App ab (wie bei der Ordnerüberwachung): sie fragt /inbox, nimmt Dateien
   mit /inbox/take (→ Eingang/.wird-importiert), lädt sie, legt das Dokument wie beim Hineinziehen an und meldet /inbox/done.
   Bleibt eine Datei länger als 30 Minuten in .wird-importiert (App abgestürzt), kommt sie zurück nach Eingang. */
const INBOX_RE = /\.(pdf|jpe?g|png|heic|heif|webp|xml|vcf|csv|txt)$/i;
const inboxName = (n) => typeof n === "string" && n && !n.includes("/") && !n.includes("\\") && !n.startsWith(".") && n.length < 200;
async function inboxList() {
  await fsp.mkdir(DIR.inboxWork, { recursive: true });
  const out = [];
  for (const e of await fsp.readdir(DIR.inbox, { withFileTypes: true })) {
    if (!e.isFile() || e.name.startsWith(".") || !INBOX_RE.test(e.name)) continue;
    const st = await fsp.stat(path.join(DIR.inbox, e.name));
    if (Date.now() - st.mtimeMs < 5000) continue; // wird vielleicht gerade noch kopiert
    out.push({ name: e.name, size: st.size, at: st.mtime.toISOString() });
  }
  return out;
}
async function inboxRecover() {
  try { for (const e of await fsp.readdir(DIR.inboxWork, { withFileTypes: true })) { if (!e.isFile()) continue; const p = path.join(DIR.inboxWork, e.name); const st = await fsp.stat(p); if (Date.now() - st.mtimeMs > 30 * 60e3) { await fsp.rename(p, path.join(DIR.inbox, e.name)).catch(() => {}); log("Eingang: zurückgelegt", e.name); } } } catch {}
}
route("GET", /^\/nas\/v1\/inbox$/, true, async (req, res) => { await inboxRecover(); send(res, 200, { files: await inboxList() }); });
route("POST", /^\/nas\/v1\/inbox\/take$/, true, async (req, res, dev) => {
  const { names } = await json(req); const taken = [];
  for (const n of Array.isArray(names) ? names : []) {
    if (!inboxName(n)) continue;
    try { await fsp.rename(path.join(DIR.inbox, n), path.join(DIR.inboxWork, n)); const now = new Date(); await fsp.utimes(path.join(DIR.inboxWork, n), now, now); taken.push(n); } catch {}
  }
  send(res, 200, { taken });
});
route("GET", /^\/nas\/v1\/inbox\/file$/, true, async (req, res) => {
  const n = new URL(req.url, "http://x").searchParams.get("name"); if (!inboxName(n)) return fail(res, 400, "Name fehlt");
  const p = path.join(DIR.inboxWork, n); let st; try { st = await fsp.stat(p); } catch { return fail(res, 404, "Datei nicht (mehr) da"); }
  res.writeHead(200, { "content-type": MIME_IN[path.extname(n).toLowerCase()] || "application/octet-stream", "content-length": st.size, "x-file-name": encodeURIComponent(n) });
  fs.createReadStream(p).pipe(res);
});
route("POST", /^\/nas\/v1\/inbox\/done$/, true, async (req, res) => {
  const { name, ok, why } = await json(req); if (!inboxName(name)) return fail(res, 400, "Name fehlt");
  const p = path.join(DIR.inboxWork, name);
  if (ok) { await fsp.rm(p, { force: true }); }
  else { await fsp.mkdir(DIR.inboxErr, { recursive: true }); await fsp.rename(p, path.join(DIR.inboxErr, name)).catch(() => {}); if (why) await fsp.writeFile(path.join(DIR.inboxErr, name + ".fehler.txt"), `${new Date().toLocaleString("de-AT")}: ${why}\n`).catch(() => {}); }
  send(res, 200, { ok: true });
});
const MIME_IN = { ".pdf": "application/pdf", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".heic": "image/heic", ".heif": "image/heif", ".webp": "image/webp", ".xml": "application/xml", ".vcf": "text/vcard", ".csv": "text/csv", ".txt": "text/plain" };

/* ---------- /api/… : dieselben Funktionen wie auf Vercel (Ordner api/), hier auf der NAS ----------
   Zugang: angemeldetes Gerät (Bearer-Token) oder x-app-token = FD_APP_TOKEN. Claude-Schlüssel: ANTHROPIC_API_KEY. */
const API_CACHE = new Map();
async function loadApi(name) {
  if (!/^[a-z]+$/.test(name) || name.startsWith("_")) return null;
  if (API_CACHE.has(name)) return API_CACHE.get(name);
  const file = path.join(API_DIR, name + ".js");
  let mod = null;
  if (fs.existsSync(file)) { try { mod = (await import("file://" + file)).default; } catch (e) { log("API laden fehlgeschlagen", name, e.message); } }
  API_CACHE.set(name, mod); return mod;
}
// Kalender-Abo: statt Vercel Blob eine Datei pro Schlüssel unter _System/Kalender
async function calHandler(req, res) {
  const key = String(req.query.k || req.body?.k || "");
  if (!/^[a-z0-9]{24,64}$/i.test(key)) return res.status(400).send("Ungültiger Schlüssel");
  const file = path.join(DIR.cal, key + ".ics");
  if (req.method === "GET" || req.method === "HEAD") {
    if (!fs.existsSync(file)) return res.status(404).send("Kalender nicht gefunden");
    res.setHeader("content-type", "text/calendar; charset=utf-8"); res.setHeader("content-disposition", 'inline; filename="findocu-fristen.ics"'); res.setHeader("cache-control", "no-cache, max-age=0");
    return res.status(200).send(await fsp.readFile(file, "utf8"));
  }
  if (!req.authed) return res.status(401).json({ error: "Nicht angemeldet" });
  if (req.method === "POST") {
    const ics = String(req.body?.ics || "");
    if (!ics.startsWith("BEGIN:VCALENDAR") || ics.length > 3_000_000) return res.status(400).json({ error: "Ungültiger Kalender" });
    await fsp.mkdir(DIR.cal, { recursive: true }); await fsp.writeFile(file, ics); return res.status(200).json({ ok: true, at: new Date().toISOString() });
  }
  if (req.method === "DELETE") { await fsp.rm(file, { force: true }); return res.status(200).json({ ok: true }); }
  return res.status(405).json({ error: "Methode nicht erlaubt" });
}
async function serveApi(req, res, name) {
  const u = new URL(req.url, "http://x");
  const dev = auth(req), appTok = env.APP_TOKEN;
  const authed = !!dev || (!!appTok && req.headers["x-app-token"] === appTok);
  // Die Vercel-Funktionen prüfen x-app-token gegen APP_TOKEN – ein angemeldetes Gerät bekommt ihn hier eingesetzt
  const headers = { ...req.headers }; if (dev && appTok) headers["x-app-token"] = appTok;
  let body = undefined;
  if (req.method !== "GET" && req.method !== "HEAD") {
    const raw = await body_(req, API_MAX); const ct = String(req.headers["content-type"] || "");
    body = /json/.test(ct) ? (raw.length ? JSON.parse(raw.toString("utf8")) : {}) : raw.toString("utf8");
  }
  const vreq = { method: req.method, headers, query: Object.fromEntries(u.searchParams), body, authed, url: req.url };
  let code = 200; const hdr = {};
  const vres = {
    setHeader: (k, v) => { hdr[k.toLowerCase()] = v; return vres; },
    status: (c) => { code = c; return vres; },
    json: (o) => { res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...hdr }); res.end(JSON.stringify(o)); },
    send: (t) => { res.writeHead(code, { "content-type": "text/plain; charset=utf-8", ...hdr }); res.end(t == null ? "" : typeof t === "string" || Buffer.isBuffer(t) ? t : JSON.stringify(t)); },
    end: (t) => { res.writeHead(code, hdr); res.end(t); }
  };
  if (name === "cal") return calHandler(vreq, vres);
  // v1.5.0: ohne Anmeldung nur „läuft, Anmeldung nötig“ – Version, Schlüssel und Modell erst für angemeldete Geräte
  if (name === "health") return vres.status(200).json({ ok: true, nas: true, tokenRequired: true, tokenOk: authed, ...(authed ? { version: VERSION, key: !!env.ANTHROPIC_API_KEY, claudeKey: !!env.ANTHROPIC_API_KEY, model: env.CLAUDE_MODEL || "claude-sonnet-5-6", calendar: true } : {}) });
  if (!authed) return vres.status(401).json({ error: "Nicht angemeldet" });
  const h = await loadApi(name);
  if (!h) return vres.status(404).json({ error: `Funktion /api/${name} ist auf der NAS nicht vorhanden` });
  if (!env.ANTHROPIC_API_KEY && !["fx", "nearby", "oauth"].includes(name)) return vres.status(500).json({ error: "ANTHROPIC_API_KEY fehlt – in docker-compose.yml eintragen und Container neu starten" });
  return h(vreq, vres);
}

/* ---------- statische Web-App (optional, falls nach /app/web kopiert) ---------- */
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2", ".wasm": "application/wasm", ".mjs": "text/javascript" };
async function serveWeb(req, res) {
  if (!fs.existsSync(WEB)) return false;
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
  let abs = path.join(WEB, path.normalize(p).replace(/^(\.\.[/\\])+/, ""));
  if (!abs.startsWith(WEB)) return false;
  if (!fs.existsSync(abs) || fs.statSync(abs).isDirectory()) abs = path.join(WEB, "index.html");
  if (!fs.existsSync(abs)) return false;
  res.writeHead(200, { "content-type": MIME[path.extname(abs)] || "application/octet-stream", "cache-control": /\/assets\//.test(abs) ? "public, max-age=31536000, immutable" : "no-cache" });
  fs.createReadStream(abs).pipe(res); return true;
}

export const server = http.createServer(async (req, res) => {
  cors(req, res);
  res.__gz = /\bgzip\b/.test(String(req.headers["accept-encoding"] || ""));
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  const p = new URL(req.url, "http://x").pathname;
  try {
    for (const r of ROUTES) {
      if (r.method !== req.method) continue; const m = r.re.exec(p); if (!m) continue;
      let dev = null; if (r.needAuth && !(dev = auth(req))) return fail(res, 401, "Nicht angemeldet");
      return await r.fn(req, res, dev, m);
    }
    if (p.startsWith("/nas/")) return fail(res, 404, "Unbekannt");
    { const m = /^\/api\/([a-z]+)$/.exec(p); if (m) return await serveApi(req, res, m[1]); }
    if (req.method === "GET" && (await serveWeb(req, res))) return;
    fail(res, 404, "Nicht gefunden");
  } catch (e) {
    log("Fehler", req.method, p, e.message);
    if (!res.headersSent) fail(res, e.code >= 400 && e.code < 600 ? e.code : 500, e.message || "Serverfehler");
  }
});

if (!env.FD_NO_LISTEN) {
  server.listen(PORT, HOST, () => log(`FinDocu-NAS ${VERSION} läuft auf ${HOST}:${PORT}, Ablage ${ROOT}`));
  scheduleExport();
}
