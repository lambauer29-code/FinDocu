// FinDocu – verschlüsseltes Backup wiederherstellen (läuft ohne den Server, nur Node.js ab Version 22 nötig).
// Aufruf:  node restore.mjs <Backup-Ordner> <Ziel-Ordner> [Datum JJJJ-MM-TT]
// Das Backup-Passwort wird abgefragt (oder steht in der Umgebungsvariable FD_BACKUP_PW).
// Ergebnis im Ziel-Ordner: _System/findocu.db und Dokumente/<Jahr>/<Kategorie>/… – genau die Ablage, die der FinDocu-Server erwartet.
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import readline from "node:readline";
import { pipeline } from "node:stream/promises";
import { DatabaseSync } from "node:sqlite";

const [src, dst, want] = process.argv.slice(2);
if (!src || !dst) { console.log("Aufruf: node restore.mjs <Backup-Ordner> <Ziel-Ordner> [Datum JJJJ-MM-TT]"); process.exit(2); }
const head = JSON.parse(fs.readFileSync(path.join(src, "findocu-backup.json"), "utf8"));
const ask = (q) => new Promise((res) => { const rl = readline.createInterface({ input: process.stdin, output: process.stdout }); rl.question(q, (a) => { rl.close(); res(a); }); });
const pw = process.env.FD_BACKUP_PW || await ask("Backup-Passwort: ");
const key = crypto.scryptSync(String(pw), Buffer.from(head.salt, "hex"), 32, { N: head.N, r: head.r, p: head.p, maxmem: 96 * 1024 * 1024 });
if (crypto.createHmac("sha256", key).update("findocu-backup-check").digest("hex") !== head.check) { console.error("✗ Das Passwort passt nicht zu diesem Backup."); process.exit(1); }

async function decFile(from, to) {
  const st = await fsp.stat(from), fd = await fsp.open(from, "r");
  try {
    const hd = Buffer.alloc(16), tag = Buffer.alloc(16);
    await fd.read(hd, 0, 16, 0); await fd.read(tag, 0, 16, st.size - 16);
    if (hd.subarray(0, 4).toString() !== "FDB1") throw new Error("kein FinDocu-Backup: " + from);
    const d = crypto.createDecipheriv("aes-256-gcm", key, hd.subarray(4, 16)); d.setAuthTag(tag);
    await fsp.mkdir(path.dirname(to), { recursive: true });
    const sha = crypto.createHash("sha256");
    d.on("data", (c) => sha.update(c));
    await pipeline(fs.createReadStream(from, { start: 16, end: st.size - 17 }), d, fs.createWriteStream(to));
    return sha.digest("hex");
  } finally { await fd.close(); }
}

const stands = fs.readdirSync(path.join(src, "stand")).filter((n) => /^findocu-\d{4}-\d{2}-\d{2}\.db\.fdb$/.test(n)).sort();
const pick = want ? stands.find((n) => n.includes(want)) : stands.at(-1);
if (!pick) { console.error("✗ Kein Tagesstand gefunden" + (want ? " für " + want : "") + ". Vorhanden: " + stands.map((n) => n.slice(8, 18)).join(", ")); process.exit(1); }
if (fs.existsSync(path.join(dst, "_System", "findocu.db"))) { console.error("✗ Im Ziel-Ordner liegt schon eine FinDocu-Ablage. Bitte einen leeren Ordner angeben."); process.exit(1); }
console.log("Stelle Stand vom", pick.slice(8, 18), "wieder her …");
const dbFile = path.join(dst, "_System", "findocu.db");
await decFile(path.join(src, "stand", pick), dbFile);
const db = new DatabaseSync(dbFile);
let ok = 0, bad = 0, miss = 0;
const one = async (sha, to, label) => {
  const from = path.join(src, "dateien", sha.slice(0, 2), sha + ".fdb");
  if (!fs.existsSync(from)) { miss++; console.log("  fehlt im Backup:", label); return; }
  try { const got = await decFile(from, to); if (got !== sha) { bad++; console.log("  Prüfsumme falsch:", label); } else ok++; } catch (e) { bad++; console.log("  nicht lesbar:", label, e.message); }
};
for (const f of db.prepare("SELECT rel,sha FROM files").all()) if (f.sha) await one(f.sha, path.join(dst, "Dokumente", f.rel), f.rel);
let trash = []; try { trash = db.prepare("SELECT trel,sha FROM trashfiles").all(); } catch {}
for (const f of trash) if (f.sha) await one(f.sha, path.join(dst, "_Papierkorb", f.trel), "_Papierkorb/" + f.trel);
const n = db.prepare("SELECT COUNT(*) n FROM records WHERE d=0").get().n; db.close();
console.log(`${bad || miss ? "⚠" : "✓"} Fertig: ${n} Datensätze, ${ok} Dateien wiederhergestellt${miss ? `, ${miss} fehlen` : ""}${bad ? `, ${bad} fehlerhaft` : ""}.`);
console.log("Ziel:", path.resolve(dst), "\n→ Diesen Ordner als Ablage (/volume1/FinDocu) verwenden und den Container starten. Das Server-Passwort ist dasselbe wie zum Zeitpunkt der Sicherung.");
process.exit(bad || miss ? 1 : 0);
