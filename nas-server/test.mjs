// Selbsttest des FinDocu-Servers. Aufruf: node test.mjs [Basis-URL] [Ablage-Pfad]
// Ohne Basis-URL startet der Test den Server selbst mit einer leeren Test-Ablage.
import fs from "node:fs";
const ARG_BASE = process.argv[2], ABL = process.argv[3] || "/tmp/findocu-test";
let server = null;
if (!ARG_BASE) { fs.rmSync(ABL, { recursive: true, force: true }); process.env.FD_ABLAGE = ABL; process.env.FD_PORT = "18770"; process.env.FD_NO_EXPORT_TIMER = "1"; ({ server } = await import("./server.mjs")); await new Promise((r) => setTimeout(r, 300)); }
const ROOTURL = ARG_BASE || "http://127.0.0.1:18770"; const B = ROOTURL + "/nas/v1"; let T = ""; let bad = 0;
const j=async(m,u,b,h={})=>{const r=await fetch(B+u,{method:m,headers:{"content-type":"application/json",...(T?{authorization:"Bearer "+T}:{}),...h},body:b&&typeof b!=="string"&&!(b instanceof Uint8Array)?JSON.stringify(b):b});const t=r.headers.get("content-type")?.includes("json")?await r.json():await r.arrayBuffer();return [r.status,t];};
const ok=(c,m)=>{if(!c)bad++;console.log(c?"✓":"✗",m);};
let [s,r]=await j("GET","/status"); ok(r.setup===true,"status: noch nicht eingerichtet");
[s,r]=await j("GET","/records"); ok(s===401,"ohne Login gesperrt");
[s,r]=await j("POST","/setup",{password:"kurz"}); ok(s===400,"zu kurzes Passwort abgelehnt");
[s,r]=await j("POST","/setup",{password:"geheim123",device:"Test-Mac"}); ok(s===200&&r.token,"Einrichten liefert Token"); T=r.token;
[s,r]=await j("POST","/setup",{password:"x2345678"}); ok(s===409,"zweites Einrichten verweigert");
const doc={id:"d1",title:"Strom A1/Energie AG",docType:"Rechnung",documentDate:"2026-03-04",fileName:"scan.pdf"};
const pdf=new TextEncoder().encode("%PDF-1.4 test");
[s,r]=await j("PUT","/files/d1",pdf,{"content-type":"application/pdf","x-file-name":"scan.pdf"}); ok(s===200&&r.path.includes("Unsortiert"),"Datei vor Dokument → "+r.path);
[s,r]=await j("POST","/records",{changes:[{c:"docs",i:"d1",v:JSON.stringify(doc)},{c:"tx",i:"t1",v:JSON.stringify({id:"t1",amount:-12.5,text:"Billa; Einkauf"})},{c:"ls:customers",i:"k1",v:JSON.stringify({id:"k1",name:"Müller"})}]}); ok(s===200&&r.seq>0,"Datensätze gespeichert seq "+r.seq); const s1=r.seq;
[s,r]=await j("GET","/files"); ok(r.files[0].rel==="2026/Rechnungen/2026-03-04 Strom A1 Energie AG.pdf","Datei einsortiert → "+r.files[0].rel);
ok(fs.existsSync(ABL+"/Dokumente/2026/Rechnungen/2026-03-04 Strom A1 Energie AG.pdf")&&!fs.existsSync(ABL+"/Dokumente/2026/Unsortiert"),"lesbar im Ordner, leerer Ordner entfernt");
[s,r]=await j("POST","/records",{changes:[{c:"docs",i:"d1",v:JSON.stringify({...doc,documentDate:"2025-12-30",docType:"Vertrag"})}]});
[s,r]=await j("GET","/files"); ok(r.files[0].rel.startsWith("2025/Verträge/"),"nach Änderung verschoben → "+r.files[0].rel);
[s,r]=await j("GET","/files/d1"); ok(s===200&&new TextDecoder().decode(r).startsWith("%PDF"),"Datei laden");
[s,r]=await j("POST","/records",{changes:[{c:"tx",i:"t1",v:null}]});
[s,r]=await j("GET","/records?since="+s1); ok(r.records.length===2&&r.records.some(x=>x.d===1&&x.i==="t1"),"Änderungen seit seq inkl. Löschung");
[s,r]=await j("GET","/records"); ok(r.full&&r.records.length===2,"Gesamtstand ohne Gelöschte");
[s,r]=await j("POST","/export"); ok(s===200,"Export "+JSON.stringify(r));
ok(fs.readdirSync(ABL+"/"+r.folder).includes("docs.csv")&&fs.readdirSync(ABL+"/_System/Sicherung").length===1,"Export-Dateien + Datenbank-Sicherung vorhanden");
ok(fs.readFileSync(ABL+"/"+r.folder+"/docs.csv","utf8").includes("Dokumente/2025/Verträge/"),"CSV verweist auf lesbaren Dateipfad");
const T1=T; T=""; [s,r]=await j("POST","/login",{password:"falsch"}); ok(s===401,"falsches Passwort");
[s,r]=await j("POST","/login",{password:"geheim123",device:"iPhone"}); ok(s===200,"Login 2. Gerät"); T=r.token;
[s,r]=await j("GET","/devices"); ok(r.devices.length===2,"2 Geräte");
[s,r]=await j("POST","/logout"); T=T1; [s,r]=await j("GET","/devices"); ok(r.devices.length===1,"Abmelden entfernt Gerät");
const o=await fetch(B+"/status",{method:"OPTIONS",headers:{origin:"https://fido-five.vercel.app","access-control-request-method":"GET"}}); ok(o.headers.get("access-control-allow-origin")==="https://fido-five.vercel.app","CORS für Web-App");
const o2=await fetch(B+"/status",{headers:{origin:"https://boese.example"}}); ok(!o2.headers.get("access-control-allow-origin"),"fremde Seite ohne CORS");
const tr=await fetch(ROOTURL+"/../../etc/passwd"); ok(!(await tr.text()).includes("root:"),"kein Pfad-Ausbruch");
console.log(bad?`${bad} Fehler`:"Alles in Ordnung"); server?.close(); process.exit(bad?1:0);
