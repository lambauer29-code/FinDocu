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
// v1.5.0: verschachtelte Felder im CSV-Export (Unterfelder als Spalten, Positionen als eigene Tabelle)
[s,r]=await j("POST","/records",{changes:[{c:"ls:invoices",i:"invX",v:JSON.stringify({id:"invX",number:"RE-1",customer:{name:"Huber GmbH",address:"Wels"},tags:["a","b"],items:[{text:"Arbeit",qty:2,price:50},{text:"Material",qty:1,price:9.9}]})},{c:"ls:company",i:"__",v:JSON.stringify({name:"Muster e.U.",bank:{iban:"AT00"}})}]}); ok(s===200,"Testdaten für CSV-Export");
[s,r]=await j("POST","/export"); ok(s===200,"Export "+JSON.stringify(r));
if(!ARG_BASE){const ex=ABL+"/Export"; const day=fs.existsSync(ex)?fs.readdirSync(ex).sort().pop():null; const rd=(f)=>{try{return fs.readFileSync(ex+"/"+day+"/"+f,"utf8");}catch{return "";}};
  const inv=rd("invoices.csv"), it=rd("invoices-items.csv"), co=rd("company.csv");
  ok(/customer\.name/.test(inv)&&/Huber GmbH/.test(inv)&&/a, b/.test(inv)&&!/\{\"name/.test(inv),"CSV: Unterfelder als Spalten, Listen mit Komma");
  ok(/zu;nr;text;qty;price/.test(it)&&/invX;2;Material;1;9\.9/.test(it),"CSV: Positionen als eigene Tabelle");
  ok(/bank\.iban/.test(co)&&/Muster e\.U\./.test(co),"CSV: einzelner Wert (Firmendaten) als Tabelle");}
ok(fs.readdirSync(ABL+"/"+r.folder).includes("docs.csv")&&fs.readdirSync(ABL+"/_System/Sicherung").length===1,"Export-Dateien + Datenbank-Sicherung vorhanden");
ok(fs.readFileSync(ABL+"/"+r.folder+"/docs.csv","utf8").includes("Dokumente/2025/Verträge/"),"CSV verweist auf lesbaren Dateipfad");
// ---- v1.1.0: Versionsprüfung, Papierkorb, Zähler, Löschbremse ----
const FP = ((x)=>{ if (x == null) return ""; let h = 0x811c9dc5; for (let k = 0; k < x.length; k++) { h ^= x.charCodeAt(k); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36) + "." + x.length; });
const fb1=JSON.stringify({vehicles:[{id:"v1"}],entries:[]}), fb2=JSON.stringify({vehicles:[{id:"v1"}],entries:[{id:"e1"}]}), fb3=JSON.stringify({vehicles:[{id:"v1"}],entries:[],rem:[1]});
[s,r]=await j("POST","/records",{changes:[{c:"ls:fbook",i:"__",v:fb1,p:""}]}); ok(s===200&&!r.conflicts.length,"neuer Datensatz mit Fingerabdruck angenommen");
[s,r]=await j("POST","/records",{changes:[{c:"ls:fbook",i:"__",v:fb2,p:FP(fb1)}]}); ok(!r.conflicts.length,"Änderung auf aktuellem Stand angenommen (iPhone tankt)");
[s,r]=await j("POST","/records",{changes:[{c:"ls:fbook",i:"__",v:fb3,p:FP(fb1)}]}); ok(r.conflicts.length===1&&r.conflicts[0].v===fb2,"veralteter Schreibzugriff abgelehnt, Server-Stand kommt zurück (Mac mit altem Stand)");
[s,r]=await j("GET","/records"); ok(r.records.find(x=>x.c==="ls:fbook").v===fb2,"Fahrtenbuch-Eintrag vom iPhone ist erhalten");
[s,r]=await j("POST","/records",{changes:[{c:"ls:fbook",i:"__",v:fb2,p:FP(fb1)}]}); ok(!r.conflicts.length,"gleicher Wert trotz altem Fingerabdruck = kein Konflikt");
[s,r]=await j("POST","/records",{changes:[{c:"ls:fbook",i:"__",v:fb3}]}); ok(!r.conflicts.length,"altes Gerät ohne Fingerabdruck wird wie bisher angenommen");
// Papierkorb: Dokument + Datei löschen und zurückholen
[s,r]=await j("POST","/records",{changes:[{c:"docs",i:"d1",v:null}]}); [s,r]=await j("DELETE","/files/d1");
ok(!fs.existsSync(ABL+"/Dokumente/2025")&&fs.readdirSync(ABL+"/_Papierkorb/2025/Verträge").length===1,"gelöschte Datei liegt im _Papierkorb");
[s,r]=await j("GET","/trash"); ok(r.records.some(x=>x.c==="docs"&&x.i==="d1"&&x.file&&x.title.startsWith("Strom")),"Papierkorb listet Dokument mit Titel");
[s,r]=await j("GET","/records"); ok(!r.records.some(x=>x.c==="docs"),"gelöschtes Dokument ist aus dem Bestand");
[s,r]=await j("POST","/trash/restore",{items:[{c:"docs",i:"d1"}]}); ok(r.restored===1&&r.files===1,"Wiederherstellen: Eintrag + Datei");
[s,r]=await j("GET","/files/d1"); ok(s===200,"wiederhergestellte Datei ist ladbar");
[s,r]=await j("GET","/records"); ok(r.records.some(x=>x.c==="docs"&&x.i==="d1"),"Dokument wieder im Bestand");
// Datei mit anderem Inhalt ersetzen → alte in den Papierkorb
[s,r]=await j("PUT","/files/d1",new TextEncoder().encode("%PDF-1.4 anders"),{"content-type":"application/pdf","x-file-name":"scan.pdf"}); ok(s===200&&fs.existsSync(ABL+"/_Papierkorb/2025/Verträge"),"ersetzte Datei: alte Fassung im Papierkorb");
// Zähler
[s,r]=await j("POST","/counter",{k:"inv:RE:2026",min:3}); const n1=r.n; [s,r]=await j("POST","/counter",{k:"inv:RE:2026",min:1}); ok(n1===4&&r.n===5,"Zähler: 4, dann 5 (nie doppelt)");
const par=await Promise.all(Array.from({length:8},()=>j("POST","/counter",{k:"kb:2026",min:0}))); ok(new Set(par.map(x=>x[1].n)).size===8,"8 gleichzeitige Anfragen → 8 verschiedene Nummern");
// Löschbremse
const many=Array.from({length:60},(_,k)=>({c:"tx",i:"m"+k,v:JSON.stringify({id:"m"+k})}));
[s,r]=await j("POST","/records",{changes:many});
[s,r]=await j("POST","/records",{changes:many.map(x=>({c:x.c,i:x.i,v:null}))}); ok(s===409&&r.massDelete>=60,"Massenlöschung wird angehalten ("+r.error+")");
[s,r]=await j("GET","/records"); ok(r.records.filter(x=>x.c==="tx").length===60,"nichts gelöscht");
[s,r]=await j("POST","/records",{changes:many.map(x=>({c:x.c,i:x.i,v:null})),confirm:true}); ok(s===200,"mit Bestätigung gelöscht");
[s,r]=await j("POST","/trash/restore",{since:"2000-01-01"}); ok(r.restored>=60,"alles aus dem Papierkorb zurück ("+r.restored+")");
const gz=await fetch(B+"/records",{headers:{authorization:"Bearer "+T,"accept-encoding":"gzip"}}); ok(gz.headers.get("content-encoding")==="gzip"&&(await gz.json()).records.length>60,"Antwort komprimiert und lesbar");
// ---- verschlüsseltes Backup + Wiederherstellen ----
[s,r]=await j("POST","/backup/run"); ok(s===409,"Backup ohne Passwort wird abgelehnt");
[s,r]=await j("POST","/backup/password",{password:"backup-passwort-1",login:"falsch"}); ok(s===401,"Backup-Passwort setzen braucht das Server-Passwort");
[s,r]=await j("POST","/backup/password",{password:"backup-passwort-1",login:"geheim123"}); ok(s===200&&r.ready,"Backup-Passwort gesetzt");
[s,r]=await j("POST","/backup/run"); ok(s===200&&r.added>=1,"Backup gelaufen: "+JSON.stringify(r));
const BK=ABL+"/Backup-verschluesselt"; const blobs=fs.readdirSync(BK+"/dateien").flatMap(d=>fs.readdirSync(BK+"/dateien/"+d).map(n=>BK+"/dateien/"+d+"/"+n));
ok(blobs.length>=1&&!blobs.some(f=>fs.readFileSync(f).includes("%PDF"))&&!fs.readFileSync(BK+"/stand/"+r.stand).includes("SQLite format"),"Backup-Dateien sind nicht lesbar (verschlüsselt)");
ok(!fs.readFileSync(BK+"/findocu-backup.json","utf8").includes('"key"'),"kein Schlüssel im Backup-Ordner");
[s,r]=await j("POST","/backup/run"); ok(r.added===0,"zweiter Lauf: nichts Neues (nur Änderungen kommen dazu)");
const { execFileSync } = await import("node:child_process"); const RST=ABL+"-restore"; fs.rmSync(RST,{recursive:true,force:true});
let outR=""; try { outR=execFileSync(process.execPath,[new URL("./restore.mjs",import.meta.url).pathname,BK,RST],{env:{...process.env,FD_BACKUP_PW:"backup-passwort-1",NODE_NO_WARNINGS:"1"},encoding:"utf8"}); } catch(e){ outR=String(e.stdout)+String(e.stderr); }
ok(/✓ Fertig/.test(outR),"Wiederherstellen: "+outR.trim().split("\n").find(l=>/Fertig/.test(l)));
const live=fs.readdirSync(ABL+"/Dokumente",{recursive:true}).filter(n=>/\.pdf$/.test(n)).sort(), back=fs.readdirSync(RST+"/Dokumente",{recursive:true}).filter(n=>/\.pdf$/.test(n)).sort();
ok(live.length>0&&JSON.stringify(live)===JSON.stringify(back)&&live.every(n=>fs.readFileSync(ABL+"/Dokumente/"+n).equals(fs.readFileSync(RST+"/Dokumente/"+n))),"wiederhergestellte Dokumente sind identisch ("+back.length+")");
let outW=""; try { execFileSync(process.execPath,[new URL("./restore.mjs",import.meta.url).pathname,BK,RST+"2"],{env:{...process.env,FD_BACKUP_PW:"falsch",NODE_NO_WARNINGS:"1"},encoding:"utf8",stdio:"pipe"}); } catch(e){ outW=String(e.stderr); }
ok(/passt nicht/.test(outW),"falsches Backup-Passwort wird erkannt");
const T1=T; T=""; [s,r]=await j("POST","/login",{password:"falsch"}); ok(s===401,"falsches Passwort");
[s,r]=await j("POST","/login",{password:"geheim123",device:"iPhone"}); ok(s===200,"Login 2. Gerät"); T=r.token;
[s,r]=await j("GET","/devices"); ok(r.devices.length===2,"2 Geräte");
[s,r]=await j("POST","/logout"); T=T1; [s,r]=await j("GET","/devices"); ok(r.devices.length===1,"Abmelden entfernt Gerät");
const o=await fetch(B+"/status",{method:"OPTIONS",headers:{origin:"https://fido-five.vercel.app","access-control-request-method":"GET"}}); ok(o.headers.get("access-control-allow-origin")==="https://fido-five.vercel.app","CORS für Web-App");
const o2=await fetch(B+"/status",{headers:{origin:"https://boese.example"}}); ok(!o2.headers.get("access-control-allow-origin"),"fremde Seite ohne CORS");
{const u=await (await fetch(B+"/status")).json(); ok(u.app==="FinDocu-NAS"&&u.version===undefined&&u.seq===undefined,"status ohne Anmeldung: keine Version, kein Stand"); const [,a]=await j("GET","/status"); ok(!!a.version&&Array.isArray(a.features),"status mit Anmeldung: Version und Funktionen"); const h=await (await fetch(B.replace("/nas/v1","")+"/api/health")).json(); ok(h.key===undefined&&h.model===undefined&&h.tokenOk===false,"health ohne Anmeldung verrät nichts");}
const tr=await fetch(ROOTURL+"/../../etc/passwd"); ok(!(await tr.text()).includes("root:"),"kein Pfad-Ausbruch");
console.log(bad?`${bad} Fehler`:"Alles in Ordnung"); server?.close(); process.exit(bad?1:0);
