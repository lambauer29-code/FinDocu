// Teilt große, selten gebrauchte Bereiche aus src/App.jsx in eigene Dateien (src/parts/*.jsx), die erst bei Bedarf geladen werden.
// Aufruf: node split.mjs <repo>   (liest immer die Fassung aus git HEAD:src/App.jsx → wiederholbar)
import { createRequire } from "node:module"; import fs from "node:fs"; import path from "node:path"; import { execSync } from "node:child_process";
const repo = process.argv[2]; const req = createRequire(repo + "/package.json");
const parser = req("@babel/parser"); const traverse = req("@babel/traverse").default;
const src = execSync("git show HEAD:src/App.jsx", { cwd: repo, maxBuffer: 1 << 28 }).toString();
if (src.includes("const __PARTS = {")) { console.log("App.jsx ist bereits aufgeteilt (src/parts). Dieses Werkzeug war für die einmalige Aufteilung in v1.5.0 – Änderungen jetzt direkt in src/parts/*.jsx machen."); process.exit(0); }
const CFG = JSON.parse(fs.readFileSync(new URL("./parts.json", import.meta.url)));
const MIN_LAZY = CFG.minLazyLines || 60;
const ast = parser.parse(src, { sourceType: "module", plugins: ["jsx"] });
const body = ast.program.body; const N = body.length;
const lineOf = (pos) => src.slice(0, pos).split("\n").length;
const stmtOf = (pos) => { let lo = 0, hi = N - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (body[m].start <= pos) lo = m; else hi = m - 1; } return lo; };
const text = (i) => src.slice(body[i].start, body[i].end);
// Kandidaten je Teil
const partOf = new Array(N).fill(null);
const cssIdx = body.findIndex((s) => s.type === "VariableDeclaration" && s.declarations[0]?.id?.name === "CSS");
body.forEach((s, i) => {
  if (!(s.type === "FunctionDeclaration" || s.type === "VariableDeclaration")) return;
  if (i === cssIdx) return;
  const nm = s.type === "FunctionDeclaration" ? [s.id.name] : s.declarations.map((d) => d.id.name);
  if (nm.some((n) => (CFG.keep || []).includes(n))) return;
  const ln = s.loc.start.line;
  for (const p of CFG.parts) if (p.ranges.some(([a, b]) => ln >= a && ln < b)) partOf[i] = p.name;
});
// Bindungen
let prog; traverse(ast, { Program(p) { prog = p; p.stop(); } });
const B = prog.scope.bindings; const names = Object.keys(B);
const declStmt = {}, uses = {}, viol = {};   // name → stmt index; name → Set(stmt); name → Set(stmt)
for (const n of names) {
  const b = B[n]; declStmt[n] = stmtOf(b.identifier.start);
  uses[n] = new Set(b.referencePaths.map((r) => stmtOf(r.node.start)));
  viol[n] = new Set(b.constantViolations.map((r) => stmtOf(r.node.start)).filter((i) => i !== declStmt[n]));
  for (const i of viol[n]) uses[n].add(i);
}
const declared = body.map(() => []); for (const n of names) declared[declStmt[n]].push(n);
const isComp = (i) => { const s = body[i]; const t = text(i);
  if (s.type === "FunctionDeclaration") return /^[A-Z]/.test(s.id.name) && /<[A-Za-z>]/.test(t) && !s.async && !s.generator;
  return false; };
const lines = (i) => body[i].loc.end.line - body[i].loc.start.line + 1;
// Fixpunkt: was von außerhalb des eigenen Teils gebraucht wird, ist entweder eine große Komponente (→ lazy) oder bleibt in App
const lazy = new Set(); let changed = true, rounds = 0;
while (changed) { changed = false; rounds++;
  for (let i = 0; i < N; i++) { if (!partOf[i]) continue;
    // (a) weist dieser Abschnitt einer Variablen zu, die woanders liegt? → bleibt
    let back = false;
    for (const n of names) if (viol[n].has(i) && partOf[declStmt[n]] !== partOf[i]) back = true;
    // (b) wird etwas hier Deklariertes woanders gebraucht?
    for (const n of declared[i]) { const ext = [...uses[n]].some((u) => partOf[u] !== partOf[i]);
      if (!ext) continue;
      if (viol[n].size && [...viol[n]].some((u) => partOf[u] !== partOf[i])) { back = true; continue; }
      if (isComp(i) && lines(i) >= MIN_LAZY && declared[i].length === 1) lazy.add(n); else back = true; }
    if (back) { partOf[i] = null; for (const n of declared[i]) lazy.delete(n); changed = true; }
  }
}
// lazy-Namen, deren Abschnitt doch zurückwanderte, entfernen
for (const n of [...lazy]) if (!partOf[declStmt[n]]) lazy.delete(n);
// Importe der Teile bestimmen
const importInfo = {}; for (const s of body) if (s.type === "ImportDeclaration") for (const sp of s.specifiers) importInfo[sp.local.name] = { src: s.source.value, kind: sp.type, imported: sp.imported?.name };
const parts = {}; for (const p of CFG.parts) parts[p.name] = { stmts: [], needApp: new Set(), needLib: {}, lazy: [] };
for (let i = 0; i < N; i++) if (partOf[i]) parts[partOf[i]].stmts.push(i);
const appExports = new Set();
for (const n of names) for (const u of uses[n]) { const pu = partOf[u]; if (!pu) continue; const pd = partOf[declStmt[n]];
  if (pd === pu) continue;
  if (importInfo[n]) { (parts[pu].needLib[importInfo[n].src] ||= new Set()).add(n); continue; }
  parts[pu].needApp.add(n); appExports.add(n); }
for (const n of lazy) parts[partOf[declStmt[n]]].lazy.push(n);
// Dateien schreiben
const outDir = path.join(repo, "src/parts"); fs.rmSync(outDir, { recursive: true, force: true }); fs.mkdirSync(outDir, { recursive: true });
const rel = (s) => (s.startsWith("./") ? "../" + s.slice(2) : s.startsWith("../") ? "../" + s : s);
const segStart = (i) => (i === 0 ? 0 : body[i - 1].end);   // inkl. Kommentare/Leerzeilen davor
let report = [];
for (const p of CFG.parts) { const P = parts[p.name]; if (!P.stmts.length || !P.lazy.length) { for (const i of P.stmts) partOf[i] = null; report.push(`${p.name}: nichts auszulagern`); P.skip = true; continue; }
  let head = `// v1.5.0: aus App.jsx ausgelagert – wird erst geladen, wenn dieser Bereich geöffnet wird (schnellerer Start).\n// Erzeugt mit dem Aufteil-Werkzeug; der Inhalt ist unverändert aus App.jsx übernommen.\n`;
  for (const [s, set] of Object.entries(P.needLib)) { const def = [], ns = [], named = [];
    for (const n of set) { const inf = importInfo[n]; if (inf.kind === "ImportDefaultSpecifier") def.push(n); else if (inf.kind === "ImportNamespaceSpecifier") ns.push(n); else named.push(inf.imported === n ? n : `${inf.imported} as ${n}`); }
    for (const n of ns) head += `import * as ${n} from ${JSON.stringify(rel(s))};\n`;
    if (def.length || named.length) head += `import ${[def[0], named.length ? `{ ${named.join(", ")} }` : null].filter(Boolean).join(", ")} from ${JSON.stringify(rel(s))};\n`; }
  if (P.needApp.size) head += `import { ${[...P.needApp].sort().join(", ")} } from "../App.jsx";\n`;
  const code = P.stmts.map((i) => src.slice(segStart(i), body[i].end)).join("").replace(/import\(\s*(["'`])\.\//g, "import($1../");   // Pfade der bei Bedarf geladenen Hilfsdateien gelten jetzt eine Ebene tiefer
  fs.writeFileSync(path.join(outDir, p.name + ".jsx"), head + code + `\n\nexport { ${P.lazy.sort().join(", ")} };\n`);
  report.push(`${p.name}: ${P.stmts.reduce((s, i) => s + lines(i), 0)} Zeilen, ${P.stmts.length} Abschnitte, lazy: ${P.lazy.join(", ")}`);
}
// App.jsx neu
let out = "", pos = 0; const lastImport = body.reduce((m, s, i) => (s.type === "ImportDeclaration" ? i : m), -1);
const already = new Set(); for (const s of body) { if (s.type === "ExportNamedDeclaration") { for (const sp of s.specifiers || []) already.add(sp.exported.name); if (s.declaration) { if (s.declaration.id) already.add(s.declaration.id.name); for (const d of s.declaration.declarations || []) already.add(d.id.name); } } }
const lazyBlock = () => { const act = CFG.parts.filter((p) => !parts[p.name].skip); if (!act.length) return "";
  let s = `\n// ---------- v1.5.0: Bereiche, die erst bei Bedarf geladen werden (siehe src/parts) ----------\nimport { lazy as __lazy, Suspense as __Suspense } from "react";\n`;
  s += `const __again = (f) => () => f().catch(() => new Promise((r) => setTimeout(r, 1200)).then(f));   // ein zweiter Versuch bei Netz-Schluckauf\n`;
  s += `const __PARTS = {\n${act.map((p) => `  ${JSON.stringify(p.name)}: __again(() => import("./parts/${p.name}.jsx"))`).join(",\n")}\n};\n`;
  s += `const __part = (part, name) => { const C = __lazy(() => __PARTS[part]().then((m) => ({ default: m[name] }))); const W = (p) => <__Suspense fallback={null}><C {...p} /></__Suspense>; W.displayName = name; return W; };\n`;
  s += `// nach dem Start in Ruhe vorladen – damit ist jeder Bereich sofort da und auch ohne Netz verfügbar\nif (typeof window !== "undefined") setTimeout(() => { const ks = Object.keys(__PARTS); const next = () => { const k = ks.shift(); if (!k) return; __PARTS[k]().catch(() => {}).finally(() => setTimeout(next, 400)); }; next(); }, 3500);\n`;
  for (const p of act) for (const n of parts[p.name].lazy) s += `const ${n} = __part(${JSON.stringify(p.name)}, ${JSON.stringify(n)});\n`;
  return s; };
for (let i = 0; i < N; i++) { const a = segStart(i), b = body[i].end;
  if (partOf[i]) { out += src.slice(pos, a); pos = b; continue; }
  if (i === lastImport) { out += src.slice(pos, b) + lazyBlock(); pos = b; } }
out += src.slice(pos);
const exp = [...appExports].filter((n) => !already.has(n) && !lazy.has(n) || (lazy.has(n) && !already.has(n))).sort();
if (exp.length) out += `\n// v1.5.0: von den ausgelagerten Bereichen (src/parts) gebraucht\nexport { ${exp.join(", ")} };\n`;
fs.writeFileSync(path.join(repo, "src/App.jsx"), out);
console.log(report.join("\n")); console.log("Runden", rounds, "| App.jsx Zeilen:", out.split("\n").length, "| Exporte:", exp.length);
