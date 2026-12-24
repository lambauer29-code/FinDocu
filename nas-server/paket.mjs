// Baut den Ordner „FinDocu-NAS“ (auf dem Schreibtisch), der komplett nach /docker/findocu auf die NAS kopiert wird:
// Server, Docker-Dateien, KI-Funktionen (api/) und die Web-Oberfläche (web/).  Aufruf: npm run nas:paket
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execSync } from "node:child_process";
const root = path.resolve(import.meta.dirname, "..");
const out = process.argv[2] || path.join(os.homedir(), "Desktop", "FinDocu-NAS");
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
for (const f of ["server.mjs", "restore.mjs", "Dockerfile", "docker-compose.yml", "ANLEITUNG.md"]) fs.copyFileSync(path.join(root, "nas-server", f), path.join(out, f));
fs.cpSync(path.join(root, "api"), path.join(out, "api"), { recursive: true });
if (!process.env.NAS_PAKET_NO_BUILD) execSync("npx vite build", { cwd: root, stdio: "inherit" });
fs.cpSync(path.join(root, "dist"), path.join(out, "web"), { recursive: true });
console.log("Fertig:", out, "\n→ Inhalt nach /docker/findocu auf die NAS kopieren, dann Projekt im Container Manager (neu) starten.");
