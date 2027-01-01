// v1.5.0: aus App.jsx ausgelagert – wird erst geladen, wenn dieser Bereich geöffnet wird (schnellerer Start).
// Erzeugt mit dem Aufteil-Werkzeug; der Inhalt ist unverändert aus App.jsx übernommen.
import { version as APP_VER } from "../../package.json";
import React, { useEffect, useRef, useState } from "react";
import { SKIP as SYNC_SKIP, PROVIDERS, PROVIDER_LIST, syncCfg, setSyncCfg, syncNow, oauthLogin, oauthConfig, setupKey, cloudState, disconnect, remoteDevices, defaultDeviceName, deviceId, changePassword } from "../sync.js";
import * as NAS from "../nas.js";
import { bioEnabled, bioKind, bioAvailable, bioSetup, bioDisable } from "../lock.js";
import { canUpdate, appVersion, hasDisk, native, isMacApp, isWinApp } from "../platform.js";
import { parseFile } from "../importers.js";
import { Glyph } from "../icons.jsx";
import { AB_MAX, APP_FONTS, MODES, appMode, AddressText, AmtInput, AreaSettings, ArticleSettings, BACKUP_SKIP, CmpSetting, ColorDot, ContactTypeSettings, DAY_FROM, DAY_TO, DESIGN_PRESETS, DEV_SIZE_KEYS, DK_DEF, DUP_DEF, DocNavSettings, DockSetting, DunningSettings, FS_CATS, FbIconSettings, FolderWatchSettings, IMPORT_ACCEPT, IcoTrash, IconSettings, IconSlotEditor, ImportSheet, InfoSection, InvoiceDesignSettings, InvoiceSettings, IpadPortraitSetting, JDetailSetting, JStripSetting, MEmpty, MobNavEditor, NavBadgeSetting, NavSettings, NewMarkSetting, PSelect, PickMenu, PwInput, RO, RT_DEF, SetCtx, SetSec, SettingsTransfer, StmtColorSetting, StmtZoomSetting, Swatches, TRASH_DAYS, TabbarSetting, UI_STYLES, ViewSettings, Win, WipeAll, XBtn, abList, abRun, applyFontSizes, applyUiScale, base64ToBlob, blobToBase64, createAutoBackup, db, devLabel, dkCfg, dkDir, download, dupCfgGet, fbSlot, findContentDup, fmtDate, fmtMoney, fmtStamp, loadFonts, lockActive, lockCheck, lockHash, ls, lsSetEv, moveBetween, rtCfgGet, rtDocEnd, runUpdateCheck, sha256Hex, srvWo, todayISO, uiAlert, uiAsk, updSchedule, updState, useAppUpdate, useDnd, useEdgeBack, useIconStore, useLsState, useMedia } from "../App.jsx";

const RT_MODES = [["warn", "Nur Warnung mit Bestätigung"], ["word", "Bestätigen durch Eingabe eines Worts"], ["pw", "Nur mit Passwort löschbar"], ["pwword", "Passwort und Eingabe"], ["block", "Gar nicht löschbar, solange die Frist läuft"]];
function RtSettings({ docs = [], purgeMany, notify }) {
  const [c0] = useLsState("rtCfg", RT_DEF), cfg = { ...RT_DEF, ...c0 }, set = (p) => lsSetEv("rtCfg", { ...rtCfgGet(), ...p });
  const [pwOn, setPwOn] = useState(() => !!ls.get("rtPw", null)), [p1, setP1] = useState(""), [p2, setP2] = useState(""), [showExp, setShowExp] = useState(false), [sel, setSel] = useState([]);
  const today = todayISO(), live = docs.filter((d) => !d.deletedAt);
  const prot = live.filter((d) => (rtDocEnd(d, cfg) || "") >= today), exp = live.filter((d) => { const e = rtDocEnd(d, cfg); return e && e < today; }), long = live.filter((d) => +d.retainYears > 7);
  const savePw = async () => { if (p1.length < 4) return notify?.("Passwort zu kurz (mind. 4 Zeichen)"); if (p1 !== p2) return notify?.("Passwörter stimmen nicht überein"); ls.set("rtPw", await lockHash(p1)); setPwOn(true); setP1(""); setP2(""); notify?.("Löschschutz-Passwort gespeichert"); };
  return (<div className="rtset">
    <p className="muted small">Belege und Aufzeichnungen sind 7 Jahre ab Ende des Kalenderjahres aufzubewahren (§ 132 BAO), Unterlagen zu Grundstücken 12 bzw. 22 Jahre. Nichts wird automatisch gelöscht.</p>
    <label>Geschützt sind<PSelect value={cfg.scope} onChange={(e) => set({ scope: e.target.value })}><option value="firma">nur Firmenbelege</option><option value="firma_steuer">Firmenbelege und private steuerrelevante Belege</option></PSelect></label>
    <label>Schutz für Dokumente<PSelect value={cfg.docMode} onChange={(e) => set({ docMode: e.target.value })}>{RT_MODES.map(([k, l]) => <option key={k} value={k}>{l}{k === "word" ? " (LÖSCHEN)" : k === "pwword" ? " (LÖSCHEN)" : ""}</option>)}</PSelect></label>
    <label>Schutz für Buchungen, Rechnungen und Kassabuch<PSelect value={cfg.dataMode} onChange={(e) => set({ dataMode: e.target.value })}>{RT_MODES.map(([k, l]) => <option key={k} value={k}>{l}{k === "word" || k === "pwword" ? " (ALLES LÖSCHEN)" : ""}</option>)}</PSelect></label>
    <fieldset><legend>Löschschutz-Passwort</legend>
      {pwOn ? <div className="row"><span className="grow">✓ Passwort gesetzt</span><button className="link red" onClick={async () => { if (!(await uiAsk("Löschschutz-Passwort entfernen?"))) return; localStorage.removeItem("rtPw"); setPwOn(false); notify?.("Passwort entfernt"); }}>Entfernen</button></div>
        : <><div className="grid2"><label>Passwort<input type="password" autoComplete="new-password" value={p1} onChange={(e) => setP1(e.target.value)} /></label><label>Wiederholen<input type="password" autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} /></label></div>
          <button className="btn" disabled={!p1} onClick={savePw}>Passwort speichern</button></>}
      <small className="muted block">Wird nur als Prüfsumme auf diesem Gerät gespeichert und nicht ins Backup übernommen.</small>
    </fieldset>
    <label className="check"><input type="checkbox" checked={cfg.remind} onChange={(e) => set({ remind: e.target.checked })} /> Jährliche Erinnerung in „Fristen“, wenn Aufbewahrungsfristen abgelaufen sind</label>
    <div className="rtstats">
      <div><small>Geschützt (Frist läuft)</small><b>{prot.length}</b></div>
      <div className="click" onClick={() => setShowExp(!showExp)}><small>Frist abgelaufen</small><b>{exp.length}</b>{exp.length > 0 && <span className="link small">{showExp ? "ausblenden" : "prüfen ›"}</span>}</div>
      <div><small>Grundstücke (12/22 Jahre)</small><b>{long.length}</b></div>
    </div>
    {showExp && exp.length > 0 && <div className="rtexp">
      <div className="row"><label className="check"><input type="checkbox" checked={sel.length === exp.length} onChange={(e) => setSel(e.target.checked ? exp.map((d) => d.id) : [])} /> Alle auswählen</label><span className="grow" />
        <button className="btn danger sm" disabled={!sel.length} onClick={async () => { if (!(await uiAsk(`${sel.length} Dokument(e) mit abgelaufener Aufbewahrungsfrist endgültig löschen?`))) return; await purgeMany?.(sel); setSel([]); }}>Ausgewählte löschen ({sel.length})</button></div>
      <ul className="rtlist">{exp.map((d) => <li key={d.id}><label className="check grow"><input type="checkbox" checked={sel.includes(d.id)} onChange={(e) => setSel((s) => (e.target.checked ? [...s, d.id] : s.filter((x) => x !== d.id)))} /> <span className="one">{d.title}</span></label><small className="muted">abgelaufen {fmtDate(rtDocEnd(d, cfg))}</small></li>)}</ul>
    </div>}
  </div>);
}
function DupSettings({ docs = [], saveDoc, notify }) {
  const [c0] = useLsState("dupCfg", DUP_DEF), cfg = { ...DUP_DEF, ...c0 }, set = (p) => lsSetEv("dupCfg", { ...dupCfgGet(), ...p });
  const [busy, setBusy] = useState(""), [res, setRes] = useState(null);
  const scan = async () => {
    const live = docs.filter((d) => !d.deletedAt); let n = 0;
    for (const d of live) { if (d.blobHash) continue; const b = await db.getFile(d.id); if (b) { const h = await sha256Hex(b); if (h) { d.blobHash = h; await saveDoc({ ...d, blobHash: h }); } } if (++n % 10 === 0) setBusy(`Berechne Fingerabdrücke … ${n}/${live.length}`); }
    setBusy("Vergleiche Inhalte …");
    const byHash = {}; let same = 0, cont = 0;
    for (const d of live) { const h = d.blobHash || d.fileHash; if (!h) continue; if (byHash[h] && !(d.dupOk || []).includes(byHash[h].id)) { same++; if (d.dupOf !== byHash[h].id) await saveDoc({ ...d, dupOf: byHash[h].id, dupWhy: "identische Datei" }); } else byHash[h] = d; }
    const sorted = [...live].sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
    for (let i = 0; i < sorted.length; i++) { const d = sorted[i]; if (d.dupOf) continue; const c = findContentDup(d, sorted.slice(0, i)); if (c) { cont++; await saveDoc({ ...d, dupOf: c.doc.id, dupWhy: c.why }); } }
    setBusy(""); setRes({ same, cont, total: live.length }); notify?.(same + cont ? `${same + cont} mögliche Duplikate gefunden – in Dokumente unter „Mögliche Duplikate“` : "Keine Duplikate gefunden");
  };
  const marked = docs.filter((d) => !d.deletedAt && d.dupOf).length;
  return (<div className="rtset">
    <label>Gleiche Datei wird nochmal hochgeladen<PSelect value={cfg.fileMode} onChange={(e) => set({ fileMode: e.target.value })}><option value="ask">Nachfragen (Überspringen / Ansehen / Trotzdem ablegen)</option><option value="skip">Automatisch überspringen (mit Hinweis)</option><option value="keep">Immer ablegen</option></PSelect></label>
    <label>Gleicher Beleg in anderer Datei (nach dem Auslesen)<PSelect value={cfg.contentMode} onChange={(e) => set({ contentMode: e.target.value })}><option value="ask">Nachfragen und markieren</option><option value="mark">Nur markieren</option><option value="off">Nicht prüfen</option></PSelect></label>
    <label>Kontoauszug für gleiches Konto und gleichen Zeitraum<PSelect value={cfg.stmtMode} onChange={(e) => set({ stmtMode: e.target.value })}><option value="ask">Nachfragen</option><option value="skip">Automatisch nicht nochmal ablegen</option><option value="keep">Immer ablegen</option></PSelect></label>
    <div className="row"><button className="btn" disabled={!!busy} onClick={() => scan().catch((e) => { setBusy(""); notify?.("Prüfung fehlgeschlagen: " + e.message); })}>{busy || "🔍 Vorhandene Dokumente jetzt prüfen"}</button><span className="grow" /><small className="muted">{marked ? `${marked} markiert` : ""}</small></div>
    {res && <small className="muted block">{res.total} Dokumente geprüft · {res.same} identische Dateien · {res.cont} inhaltlich gleiche Belege</small>}
  </div>);
}

const SET_GROUPS = [["Allgemein", ["darstellung", "design", "applock", "datenschutz", "verbindung", "info"]], ["Daten & Ablage", ["watch", "import", "bereiche", "docgroups", "doccats", "rules", "kontaktarten", "fbicons", "trash"]],
  ["Navigation & Budgets", ["nav-tabs", "nav-mob", "nav-accounts", "budgets"]], ["Firma", ["meinedaten", "rechnungen", "rechnungsdesign", "mahnwesen", "artikel"]]];
const SET_TITLES = { bereiche: "Privat, Firma & Bereiche", docgroups: "Dokumente – Gruppen", doccats: "Dokumente – Kategorien", rules: "Regeln", "nav-tabs": "Seitenleiste", "nav-mob": "Handy-Menü", info: "Info & Versionen", "nav-accounts": "Konten & Gruppen" };
const SET_ICONS = { bereiche: "🧭", fbicons: "🚗", darstellung: "🌓", design: "🎨", applock: "🔒", datenschutz: "🛡️", verbindung: "🔌", import: "📥", docgroups: "🗂️", doccats: "🏷️", rules: "⚙️", kontaktarten: "👥", trash: "🗑️",
  "nav-tabs": "📑", "nav-mob": "📱", info: "ℹ️", "nav-accounts": "🏦", budgets: "💶", meinedaten: "🏢", rechnungen: "🧾", rechnungsdesign: "🖌️", mahnwesen: "⚠️", artikel: "📦" };
const SET_IDS = ["darstellung", "design", "applock", "datenschutz", "watch", "import", "bereiche", "nav-tabs", "nav-mob", "nav-accounts", "info", "budgets", "meinedaten", "rechnungen", "rechnungsdesign", "mahnwesen", "artikel", "kontaktarten", "docgroups", "doccats", "rules", "trash", "backup", "fbicons", "verbindung"];
// gespeicherte Reihenfolge + neue Bereiche an ihrer Standardposition einfügen
function mergeOrder(cur, ids) {
  const out = cur.filter((x) => ids.includes(x));
  ids.forEach((id, i) => {
    if (out.includes(id)) return;
    const prev = ids.slice(0, i).reverse().find((x) => out.includes(x));
    out.splice(prev ? out.indexOf(prev) + 1 : 0, 0, id);
  });
  return out;
}
const FLAT_ACC = ["#c8a24a", "#d4af37", "#7fb0ff", "#2563eb", "#a5a8ff", "#2dd4bf", "#9fd3a3", "#e08a5a", "#f19ab0", "#e5484d", "#c084fc", "#f5f5f5"];
const POS_SWATCHES = ["#16a34a", "#22c55e", "#00a87e", "#0d9488", "#36a18b", "#0b63f6", "#2eaadc", "#494fdf", "#a67931"];
const NEG_SWATCHES = ["#e5484d", "#dc2626", "#fe4b60", "#e16259", "#b55b64", "#ec7e00", "#f59e0b", "#9333ea", "#475569"];
/* v0.99.67: Größe von Buttons und Dropdown-Menüs – Stufen + Regler (pro Gerät) */
const UI_SCALE_PRESETS = [["Klein", 80], ["Mittel", 90], ["Standard", 100]];
function UiScaleSettings() {
  const [v, setV] = useLsState("dev:uiScale", {}), [mo, setMo] = useState(false);
  useEffect(() => { if (ls.get("jumpTo", "") !== "uis-sec") return; ls.set("jumpTo", ""); setTimeout(() => { const el = document.getElementById("uis-sec"); el?.scrollIntoView({ behavior: "smooth", block: "start" }); el?.classList.add("flashsec"); setTimeout(() => el?.classList.remove("flashsec"), 1600); }, 350); }, []);
  useEffect(() => applyUiScale(v), [v.btn, v.menu]);
  const val = (k) => v[k] || 100, set = (k, n) => setV({ ...v, [k]: Math.max(70, Math.min(120, n)) });
  const ctl = (k, label, sub) => (<div className="uisrow"><div className="uish"><b>{label}</b><small className="muted block">{sub}</small></div>
    <div className="uisctl"><div className="seg">{UI_SCALE_PRESETS.map(([l, n]) => <button key={n} type="button" className={val(k) === n ? "on" : ""} onClick={() => set(k, n)}>{l}</button>)}</div>
      <input type="range" min="70" max="120" step="5" value={val(k)} onChange={(e) => set(k, +e.target.value)} aria-label={label + " in Prozent"} /><span className="uisv">{val(k)} %</span></div></div>);
  return (<>
    <h4 className="subhead" id="uis-sec">Buttons & Menüs</h4>
    <p className="muted small">Größe aller Buttons, Filter-Chips, Umschalter und Auswahlfelder sowie der aufklappenden Dropdown-Menüs – gilt nur für dieses Gerät.</p>
    {ctl("btn", "Buttons", "z. B. „＋ Einnahme“, „Vorlage ▾“, Filter, Reiter")}
    {ctl("menu", "Dropdown-Menüs", "Einträge in aufklappenden Auswahl-Menüs")}
    <div className="uisprev"><button type="button" className="btn">＋ Einnahme</button><button type="button" className="chip on">Alle</button><button type="button" className="chip">Offen</button>
      <PickMenu label="Vorschau-Menü" title="Vorschau" items={[{ k: "a", title: "Datum – neueste zuerst", on: true, run: () => {} }, { k: "b", title: "Zuletzt hinzugefügt", run: () => {} }, { k: "c", title: "Betrag", sub: "höchster zuerst", run: () => {} }]} /></div>
  </>);
}
const FS_PRESETS = [["Kompakt", 90], ["Standard", 100], ["Groß", 115], ["Sehr groß", 130]];
function FontSizeSettings({ sty = "klassisch" }) {
  const [gl, setGl] = useLsState("dev:fontSizes", {}), [by, setBy] = useLsState("dev:fontSizesSty", {});
  const own = !!by[sty], fs = own ? by[sty] : gl, styName = UI_STYLES.find((x) => x[0] === sty)?.[1] || sty;
  const setFs = (n) => (own ? setBy({ ...by, [sty]: n }) : setGl(n));
  useEffect(() => applyFontSizes(fs), [JSON.stringify(fs)]);
  const v = (k) => fs[k] || 100, set = (k, n) => setFs({ ...fs, [k]: Math.max(70, Math.min(170, n)) });
  const setOwn = (on) => { const n = { ...by }; if (on) n[sty] = { ...gl }; else delete n[sty]; setBy(n); };
  const all = FS_CATS.every(([k]) => v(k) === v(FS_CATS[0][0])) ? v(FS_CATS[0][0]) : null;
  return (<>
    <h4 className="subhead" id="fs-sec">Schrift- & Zahlengrößen</h4>
    <p className="muted small">Gilt nur für dieses Gerät (iPad, Mac und Handy getrennt) – in % der Standardgröße.</p>
    <label className="switchrow fsown"><span><b>Eigene Größen für „{styName}“</b><small className="muted block">{own ? `Diese Größen gelten nur, solange „${styName}“ gewählt ist.` : "Aus: es gelten die allgemeinen Größen (für alle Designs ohne eigene Größen)."}</small></span>
      <input type="checkbox" className="switch" checked={own} onChange={(e) => setOwn(e.target.checked)} /></label>
    {Object.keys(by).length > 0 && <small className="muted block fsownlist">Eigene Größen bei: {Object.keys(by).map((k) => UI_STYLES.find((x) => x[0] === k)?.[1] || k).join(", ")}</small>}
    <div className="seg fspreset">{FS_PRESETS.map(([l, n]) => <button key={n} className={all === n ? "on" : ""} onClick={() => setFs(Object.fromEntries(FS_CATS.map(([k]) => [k, n])))}>{l}</button>)}</div>
    <div className="fslist">{FS_CATS.map(([k, label, , sample, cls]) => (
      <div key={k} className="fsrow">
        <div className="grow"><small className="muted block">{label}</small><span className={"fssample " + cls} style={{ zoom: v(k) / 100 }}>{sample}</span></div>
        <div className="fsctl">
          <button className="iconbtn" aria-label={label + " kleiner"} onClick={() => set(k, v(k) - 5)}>A−</button>
          <button className={"fsval" + (v(k) !== 100 ? " on" : "")} title="Auf Standard zurücksetzen" onClick={() => set(k, 100)}>{v(k)} %</button>
          <button className="iconbtn" aria-label={label + " größer"} onClick={() => set(k, v(k) + 5)}>A+</button>
        </div>
      </div>))}
    </div>
  </>);
}
function DesignSettings({ design, setDesign, theme }) {
  const pick = (k, v) => setDesign({ ...design, [k]: v });
  const cur = design.preset || "fido";
  const setOv = (pid, k, v) => setDesign({ ...design, preset: pid, over: { ...(design.over || {}), [pid]: { ...(design.over?.[pid] || {}), [k]: v } } });
  const resetOv = (pid) => { const o = { ...(design.over || {}) }; delete o[pid]; setDesign({ ...design, over: o }); };
  const addTo = (listKey, k) => (c) => {
    const l = design[listKey] || [], base = k === "pos" ? POS_SWATCHES : NEG_SWATCHES;
    setDesign({ ...design, [k]: c, [listKey]: base.includes(c) || l.includes(c) ? l : [...l, c].slice(-8) });
  };
  const rmFrom = (listKey, k) => (c) => setDesign({ ...design, [listKey]: (design[listKey] || []).filter((x) => x !== c), [k]: design[k] === c ? null : design[k] });
  const bgKey = theme === "dark" ? "bgDark" : "bgLight";
  return (
    <>
      <h4 className="subhead">Stil</h4>
      <p className="muted small">Ändert Schriftart, Ecken, Schatten, Kartenform, Dichte und Grundfarben der ganzen App. „Aurora“, „Kompakt Pro“ und „Großer Kontrast“ bringen eigene Farben mit; bei den anderen gilt zusätzlich der Farbstil darunter.</p>
      <StylePicker value={design.style} onPick={(k) => pick("style", k)} />
      <button type="button" className="link small fsjump" onClick={() => document.getElementById("fs-sec")?.scrollIntoView({ behavior: "smooth", block: "start" })}>Aa Schrift- & Zahlengrößen für „{UI_STYLES.find((x) => x[0] === (design.style || "klassisch"))?.[1] || "dieses Design"}“ ›</button>
      {UI_STYLES.find((x) => x[0] === design.style)?.[4]?.flat && (() => { const st = UI_STYLES.find((x) => x[0] === design.style), cur = design.flatAcc?.[design.style] || null;
        const setFa = (c) => setDesign({ ...design, flatAcc: { ...(design.flatAcc || {}), [design.style]: c || undefined } });
        return (<div className="flatacc"><div className="colorrow"><span><b>Markierungsfarbe für „{st[1]}“</b><small className="muted block">Links, ausgewählte Chips, Fortschrittsbalken und Hinweise – „A“ = Farbe des Stils</small></span><span className="flataccpv" style={{ color: "var(--acc)" }}>● Markierung</span></div>
          <Swatches value={cur} list={FLAT_ACC} custom={design.flatAccList} def={st[4].acc} onPick={setFa} onAdd={(c) => setDesign({ ...design, flatAcc: { ...(design.flatAcc || {}), [design.style]: c }, flatAccList: [...new Set([...(design.flatAccList || []), c])].slice(-8) })} onRemove={(c) => setDesign({ ...design, flatAccList: (design.flatAccList || []).filter((x) => x !== c), flatAcc: cur === c ? { ...design.flatAcc, [design.style]: undefined } : design.flatAcc })} /></div>); })()}
      <IconSettings />
      <ViewSettings />
      <h4 className="subhead">Schriftart</h4>
      <p className="muted small">Schrift für Text und Überschriften der ganzen App – unabhängig vom Stil wählbar. Die Größen stellst du unter „Schriftgrößen“ ein.</p>
      {design.style === "apple" && <p className="muted small"><b>Im Stil „Apple“ gilt immer die Systemschrift.</b> Deine Auswahl hier bleibt gespeichert und gilt wieder, sobald du einen anderen Stil wählst.</p>}
      <FontPicker design={design} pick={pick} />
      <h4 className="subhead">Farbstil</h4>
      <p className="muted small">Farbstil der App – Voreinstellungen angelehnt an bekannte Finanz- und Dokumenten-Apps. Auf die Kreise tippen, um einzelne Farben anzupassen (Akzent · Zweitfarbe · Hintergrund {theme === "dark" ? "Nacht" : "Tag"}).</p>
      <div className="presets">
        {DESIGN_PRESETS.map((pr) => {
          const ov = design.over?.[pr.id] || {};
          const acc = ov.acc || pr.acc, acc2 = ov.acc2 || pr.acc2;
          const bg = ov[bgKey] || (theme === "dark" ? pr.dark?.bg || "#0d1117" : pr.light?.bg || "#f3f5f9");
          const changed = Object.keys(ov).length > 0;
          return (
            <div key={pr.id} role="button" tabIndex={0} className={"preset" + (cur === pr.id ? " on" : "")} onClick={() => pick("preset", pr.id)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && pick("preset", pr.id)}>
              <span className="pv" style={{ background: `linear-gradient(135deg,${pr.hero[0]},${ov.acc || pr.hero[1]} 55%,${ov.acc2 || pr.hero[2]})` }}>
                <ColorDot value={acc} title="Akzentfarbe ändern" style={{ background: acc }} onInput={(c) => setOv(pr.id, "acc", c)} />
                <ColorDot value={acc2} title="Zweitfarbe ändern" style={{ background: acc2 }} onInput={(c) => setOv(pr.id, "acc2", c)} />
                <ColorDot value={bg} title={`Hintergrund (${theme === "dark" ? "Nacht" : "Tag"}) ändern`} style={{ background: bg }} onInput={(c) => setOv(pr.id, bgKey, c)} />
              </span>
              <b>{pr.name}</b><small>{pr.note}</small>
              {changed && <button className="link small presetreset" onClick={(e) => { e.stopPropagation(); resetOv(pr.id); }}>↺ Originalfarben</button>}
            </div>
          );
        })}
      </div>
      <h4 className="subhead">Farben für Guthaben & Schulden</h4>
      <div className="colorrow"><span><b>Guthaben</b><small className="muted block">positive Kontostände, Eingänge, Einnahmen im Verlauf</small></span><b className="pos">+{fmtMoney(1234.56)}</b></div>
      <Swatches value={design.pos} list={POS_SWATCHES} custom={design.posList} def="#16a34a" onPick={(c) => pick("pos", c)} onAdd={addTo("posList", "pos")} onRemove={rmFrom("posList", "pos")} />
      <div className="colorrow"><span><b>Schulden</b><small className="muted block">negative Kontostände, Ausgaben im Verlauf</small></span><b className="neg">{fmtMoney(-567.89)}</b></div>
      <Swatches value={design.neg} list={NEG_SWATCHES} custom={design.negList} def="#e5484d" onPick={(c) => pick("neg", c)} onAdd={addTo("negList", "neg")} onRemove={rmFrom("negList", "neg")} />
      <label className="switchrow">
        <span><b>Ausgaben in Schulden-Farbe</b><small className="muted block">Auch einzelne Abbuchungen in Listen einfärben (sonst neutral)</small></span>
        <input type="checkbox" className="switch" checked={!!design.outNeg} onChange={(e) => pick("outNeg", e.target.checked)} />
      </label>
      <UiScaleSettings />
      <FontSizeSettings sty={design.style || "klassisch"} />
    </>
  );
}

// v1.4.0: Face ID / Touch ID / Windows Hello zusätzlich zum Passwort (pro Gerät)
function BioSettings({ notify }) {
  const [on, setOn] = useState(bioEnabled()), [avail, setAvail] = useState(null), [busy, setBusy] = useState(false);
  useEffect(() => { bioAvailable().then(setAvail); }, []);
  const toggle = async (want) => {
    setBusy(true);
    try { if (want) { const r = await bioSetup(); setOn(true); notify(`${r.kind} eingeschaltet`); } else { bioDisable(); setOn(false); notify("Nur noch Passwort"); } }
    catch (e) { notify("Nicht eingerichtet: " + (e.message || e.name)); }
    setBusy(false);
  };
  return (
    <label className="switchrow">
      <span><b>{avail?.kind || bioKind()} zum Entsperren</b><small className="muted block">{avail && !avail.ok ? avail.why : "Beim Öffnen fragt das Gerät nach Gesicht bzw. Finger. Das Passwort funktioniert weiterhin."}</small></span>
      <input type="checkbox" className="switch" checked={on} disabled={busy || (avail && !avail.ok && !on)} onChange={(e) => toggle(e.target.checked)} />
    </label>
  );
}
function AppLockSettings({ notify }) {
  const [on, setOn] = useState(lockActive());
  const [mode, setMode] = useState(""); // "set" | "change" | "off"
  const [cur, setCur] = useState(""), [pw, setPw] = useState(""), [pw2, setPw2] = useState(""), [err, setErr] = useState("");
  const reset = () => { setMode(""); setCur(""); setPw(""); setPw2(""); setErr(""); };
  const save = async () => {
    if (mode !== "set" && !(await lockCheck(cur))) return setErr("Aktuelles Passwort stimmt nicht");
    if (mode === "off") { localStorage.removeItem("appLock"); setOn(false); reset(); return notify("App-Sperre ausgeschaltet"); }
    if (pw.length < 4) return setErr("Mindestens 4 Zeichen");
    if (pw !== pw2) return setErr("Passwörter stimmen nicht überein");
    ls.set("appLock", await lockHash(pw)); try { sessionStorage.setItem("findocuUnlocked", "1"); } catch {}
    setOn(true); reset(); notify(mode === "set" ? "App-Sperre eingeschaltet" : "Passwort geändert");
  };
  return (<>
    <label className="switchrow">
      <span><b>Passwort beim Öffnen verlangen</b><small className="muted block">Beim Start der App (und nach „Jetzt sperren“) erscheint ein Anmeldebildschirm. Standard: aus.</small></span>
      <input type="checkbox" className="switch" checked={on || mode === "set"} onChange={(e) => { reset(); setMode(e.target.checked ? "set" : on ? "off" : ""); }} />
    </label>
    {mode && <div className="bkimp">
      {mode !== "set" && <label>Aktuelles Passwort<input type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} /></label>}
      {mode !== "off" && <div className="grid2">
        <label>{mode === "change" ? "Neues Passwort" : "Passwort"} (mind. 4 Zeichen)<input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        <label>Wiederholen<input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
      </div>}
      {err && <small className="red block">{err}</small>}
      <div className="actions"><button className="btn primary" onClick={save}>{mode === "off" ? "Sperre ausschalten" : mode === "change" ? "Passwort ändern" : "Sperre einschalten"}</button><button className="link" onClick={reset}>Abbrechen</button></div>
    </div>}
    {on && !mode && <div className="actions">
      <button className="btn" onClick={() => { try { sessionStorage.removeItem("findocuUnlocked"); } catch {} window.dispatchEvent(new Event("findocu-lock")); }}>🔒 Jetzt sperren</button>
      <button className="btn" onClick={() => { reset(); setMode("change"); }}>Passwort ändern</button>
    </div>}
    {on && !mode && <BioSettings notify={notify} />}
    <p className="muted small">Hinweis: Die Sperre schützt vor neugierigen Blicken auf diesem Gerät. Gespeichert wird nur ein Prüfwert (PBKDF2-SHA-256), nicht das Passwort. Passwort vergessen? {NAS.nasOn() ? <>Mit NAS liegen deine Daten am Server: die App-Daten auf diesem Gerät löschen und danach neu mit der NAS verbinden (Server-Passwort). </> : null}{NAS.nasOn() ? null : isMacApp ? <>Dann FinDocu beenden, im Finder den Ordner „Library/WebKit/at.findocu.app“ in deinem Benutzerordner löschen und ein Backup zurückspielen.</> : isWinApp ? <>Dann FinDocu beenden, den Ordner „%LOCALAPPDATA%\at.findocu.app“ löschen und ein Backup zurückspielen.</> : <>Dann die Website-Daten im Browser löschen und ein Backup zurückspielen.</>}</p>
  </>);
}

/* ---------- Backup-Verschlüsselung: AES-256-GCM, Schlüssel per PBKDF2-SHA-256 aus dem Passwort ---------- */
const BK_ITER = 310000;
const u8ToB64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const b64ToU8 = (b) => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
async function bkKey(pw, salt, iter) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
// v1.0.17: wie oft automatisch nach Updates gesucht wird – einstellbar wie beim Auto-Backup
const UPD_INTERVALS = [["start", "Nur beim App-Start", "einmal kurz nach dem Öffnen"], ["5min", "Alle 5 Minuten", ""], ["10min", "Alle 10 Minuten", ""], ["15min", "Alle 15 Minuten", ""], ["30min", "Alle 30 Minuten", ""],
  ["stuendlich", "Stündlich", ""], ["6std", "Alle 6 Stunden", "Standard"], ["taeglich", "Täglich", "einmal pro Tag"], ["aus", "Nie automatisch", "nur über „Nach Updates suchen“"]];
function AppUpdateCard() {
  const u = useAppUpdate(), [ver, setVer] = useState(""), [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  const [every, setEvery] = useLsState("updEvery", "6std");
  useEffect(() => { appVersion().then((v) => setVer(v || "")); }, []);
  if (!canUpdate) return null;
  const check = async () => { setBusy(true); setMsg(""); const r = await runUpdateCheck(); setBusy(false); setMsg(r ? "" : updState.err ? "" : "Du hast die neueste Version."); };
  return (<div className="updcard">
    <b>App-Version {ver}</b>
    {u.update ? <p className="small">Neue Version <b>{u.update.version}</b> verfügbar{u.update.body ? " – " + u.update.body.slice(0, 160) : ""}</p> : msg && <p className="muted small">✓ {msg}</p>}
    {u.err && <p className="red small">✕ {u.err}</p>}
    <div className="actions">
      {u.update ? <button className="btn primary" disabled={u.pct != null} onClick={u.install}>{u.pct != null ? `Installiere … ${u.pct}%` : "Jetzt aktualisieren"}</button>
        : <button className="btn" disabled={busy} onClick={check}>{busy ? "Suche …" : "Nach Updates suchen"}</button>}
    </div>
    <div className="updevery"><span>Automatisch suchen</span>
      <PickMenu click icon="🔄" label={UPD_INTERVALS.find(([k]) => k === every)?.[1] || "Alle 6 Stunden"} title="Wie oft nach Updates suchen"
        items={UPD_INTERVALS.map(([k, l, sub]) => ({ k, title: l, sub, on: every === k, run: () => { setEvery(k); ls.set("updEvery", k); updSchedule(); } }))} /></div>
    <small className="muted block">{every === "aus" ? "Automatische Suche ist aus – nur über „Nach Updates suchen“." : every === "start" ? "Die App sucht nur kurz nach dem Start nach Updates." : `Die App sucht beim Start und ${((l) => l.charAt(0).toLowerCase() + l.slice(1))(UPD_INTERVALS.find(([k]) => k === every)?.[1] || "")} selbst nach Updates – nach Ruhezustand sofort beim Zurückkehren.`}{u.checked ? ` Zuletzt gesucht: ${new Date(u.checked).toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" })}.` : ""}</small>
  </div>);
}
const PROV_ICON = { onedrive: "🟦", gdrive: "🟩", dropbox: "🔷", mega: "🟥", test: "🧪" };
// Original-Logos der Anbieter: Dateien von den offiziellen Marken-Seiten in public/brand/ legen
// (onedrive.svg|png, gdrive.svg|png, dropbox.svg|png, mega.svg|png). Fehlt eine Datei, erscheint ein neutrales Symbol.
function ProvIcon({ id, size = 26 }) {
  const [ext, setExt] = useState("svg"), [own] = useIconStore("provIcons");
  if (own[id]?.img) return <img className="syncpico syncplogo" src={own[id].img} width={size} height={size} alt="" aria-hidden="true" />;
  if (own[id]?.emoji) return <span className="syncpico" aria-hidden="true">{own[id].emoji}</span>;
  if (!ext) return <span className="syncpico" aria-hidden="true">{PROV_ICON[id]}</span>;
  return <img className="syncpico syncplogo" src={`/brand/${id}.${ext}`} width={size} height={size} alt="" aria-hidden="true" onError={() => setExt(ext === "svg" ? "png" : "")} />;
}
/* ---------- v1.2.0: Einstellungen „Eigener Server (NAS)“ ---------- */
/* v1.6.0: Betriebsart – eine App, zwei Arten zu arbeiten */
function ModeSettings({ notify, view, setView }) {
  const [step, setStep] = useState(""), [err, setErr] = useState(""), stopRef = useRef(false), [leaving, setLeaving] = useState(() => NAS.nasOn() && NAS.nasCfg().leaving);
  const cur = appMode();
  const leave = async (ask = true) => {
    if (!NAS.nasCfg().ready) { await NAS.nasDisconnect(); ls.set("dev:mode", "app"); setView("app"); return; }   // Verbindung war noch nicht fertig eingerichtet: hier liegt noch alles
    if (ask && !(await uiAsk("Dieses Gerät auf „Nur App“ umstellen?\n\n• Alle Dokumente samt Dateien werden von der NAS auf dieses Gerät geholt und geprüft. Bitte so lange geöffnet lassen.\n• Danach arbeitet dieses Gerät ohne NAS. Was du hier änderst, kommt nicht mehr auf die NAS – und umgekehrt.\n• Die Daten auf der NAS bleiben dort liegen.\n• Backup und Abgleich mit anderen Geräten richtest du danach hier ein (Cloud-Sync).", { ok: "Umstellen" }))) return;
    stopRef.current = false; setErr(""); setStep("Beginne …");
    try {
      const r = await NAS.nasLeave(db, { onStep: setStep, cancelled: () => stopRef.current });
      ls.set("dev:mode", "app"); setStep("");
      await uiAlert(`Fertig: Dieses Gerät arbeitet jetzt als reine App. ${r.files} ${r.files === 1 ? "Datei liegt" : "Dateien liegen"} auf dem Gerät.` + (r.missing.length ? `\n\nBei ${r.missing.length} ${r.missing.length === 1 ? "Dokument" : "Dokumenten"} gab es schon auf der NAS keine Datei: ${r.missing.slice(0, 5).join(", ")}${r.missing.length > 5 ? " …" : ""}` : "") + "\n\nRichte jetzt am besten den Cloud-Sync oder ein Backup ein.");
      ls.set("openSettingsSec", "backup"); location.reload();
    } catch (e) { setStep(""); setErr(e.message || String(e)); setLeaving(NAS.nasOn() && NAS.nasCfg().leaving); }
  };
  const pick = (k) => { if (step) return; setErr("");
    if (k === "app" && NAS.nasOn()) return leave();
    ls.set("dev:mode", k); setView(k); };
  return (<section className="bkcard">
    <h4>Betriebsart dieses Geräts</h4>
    <div className="modegrid">{MODES.map(([k, ico, l, sub]) => <button key={k} type="button" className={"modecard" + (view === k ? " on" : "")} aria-pressed={view === k} onClick={() => k !== view && pick(k)}><span className="modeico" aria-hidden="true">{ico}</span><span><b>{l}</b>{cur === k && <span className="modenow">aktiv</span>}<small className="muted block">{sub}</small></span></button>)}</div>
    {view === "nas" && cur === "app" && <p className="small">Noch nicht verbunden – bis dahin arbeitet die App wie bisher auf diesem Gerät. Trage unten die Adresse deiner NAS ein.</p>}
    <p className="muted small">Geräte, die dieselben Daten nutzen, sollten in derselben Betriebsart laufen.</p>
    {leaving && !step && <div><p className="small warnc">⚠️ Die Umstellung auf „Nur App“ ist nicht fertig geworden. Das Gerät ist weiter mit der NAS verbunden, es ist nichts verloren.</p>
      <div className="actions"><button className="btn primary" onClick={() => leave(false)}>Umstellung fortsetzen</button><button className="btn" onClick={() => { NAS.nasLeaveAbort(); setLeaving(null); setErr(""); }}>Bei der NAS bleiben</button></div></div>}
    {err && <p className="small neg">⚠️ {err}</p>}
    {step && <div className="uidlg-bg"><div className="uidlg modal" role="dialog" aria-modal="true" aria-live="polite"><div className="uidlg-msg"><b>Umstellung auf „Nur App“</b>{"\n\n"}⏳ {step}{"\n\n"}Bitte die App geöffnet lassen.</div><div className="uidlg-btns"><button type="button" className="btn" onClick={() => { stopRef.current = true; setStep("Wird abgebrochen …"); }}>Abbrechen</button></div></div></div>}
  </section>);
}
function BackupTop({ notify, children }) {
  const [view, setView] = useState(() => (NAS.nasOn() ? "nas" : ls.get("dev:mode", "app") === "nas" ? "nas" : "app"));
  const [oauthBack] = useState(() => !!localStorage.getItem("syncNext"));   // Rückkehr von der Cloud-Anmeldung → Bereich offen zeigen
  const on = NAS.nasOn();
  return (<>
    <ModeSettings notify={notify} view={view} setView={setView} />
    {view === "nas" && <NasSettings notify={notify} />}
    {view === "app" && <SyncSettings notify={notify} />}
    <BkFold fold={on} open={oauthBack}>{view === "nas" && <SyncSettings notify={notify} />}{children}</BkFold>
  </>);
}
function NasSettings({ notify }) {
  const [cfg, setCfg] = useState(NAS.nasCfg());
  const [url, setUrl] = useState(cfg.url || ""), [pw, setPw] = useState(""), [pw2, setPw2] = useState(""), [name, setName] = useState(cfg.deviceName || defaultDeviceName());
  const [probe, setProbe] = useState(null), [busy, setBusy] = useState(""), [err, setErr] = useState(""), [first, setFirst] = useState(null), [devs, setDevs] = useState(null), [srv, setSrv] = useState(null);
  useEffect(() => { const f = () => setCfg(NAS.nasCfg()); addEventListener("findocu-nas", f); return () => removeEventListener("findocu-nas", f); }, []);
  const on = !!(cfg.url && cfg.token);
  const loadInfo = async () => { try { setSrv(await NAS.nasStatus()); setDevs(await NAS.nasDevices()); } catch (e) { setErr(e.message); } };
  useEffect(() => { if (on && cfg.ready && !cfg.needsLogin) loadInfo(); }, [on, cfg.ready]);
  const check = async () => {
    setErr(""); setProbe(null); setBusy("Prüfe Adresse …");
    try { const r = await NAS.nasProbe(url); if (r.app !== "FinDocu-NAS") throw new Error("Unter dieser Adresse läuft kein FinDocu-Server"); setProbe(r); }
    catch (e) { setErr(e.message); } finally { setBusy(""); }
  };
  const connect = async () => {
    setErr("");
    if (probe?.setup && pw !== pw2) return setErr("Die beiden Passwörter stimmen nicht überein");
    setBusy(probe?.setup ? "Lege Server-Passwort fest …" : "Melde an …");
    try {
      await NAS.nasConnect(url, pw, name, { setup: !!probe?.setup });
      // v1.4.0: mit der NAS verbunden → App-Sperre mit demselben Passwort (Face ID lässt sich unter Datenschutz dazuschalten)
      if (!lockActive()) { ls.set("appLock", await lockHash(pw)); try { sessionStorage.setItem("findocuUnlocked", "1"); } catch {} }
      setPw(""); setPw2("");
      const st = await NAS.nasStatus(); const local = (await db.allDocs()).length + (await db.allTx()).length;
      if (!st.seq) setFirst(local ? "upload-only" : "empty"); else setFirst(local ? "choose" : "take");
      if (!st.seq && !local) { await NAS.nasFirstSync(db, "take", setBusy); notify("Mit der NAS verbunden"); setFirst(null); }
    } catch (e) { setErr(e.message); } finally { setBusy(""); }
  };
  const doFirst = async (how) => {
    if (how === "take" && first === "choose" && !(await uiAsk("Den Stand der NAS übernehmen? Was nur auf diesem Gerät liegt, wird ersetzt. (Vorher wird ein Backup empfohlen.)"))) return;
    setErr("");
    try { await NAS.nasFirstSync(db, how, setBusy); setBusy("Fertig – lade neu …"); setTimeout(() => location.reload(), 600); }
    catch (e) { setErr(e.message); setBusy(""); }
  };
  const disconnect = async () => { if (!(await uiAsk("Von der NAS abmelden?\n\nAlle Daten bleiben auf der NAS. Auf diesem Gerät bleiben die Angaben als letzter Stand – die Dateien (PDFs, Fotos) aber nicht, die liegen nur auf der NAS.\n\nWillst du ohne NAS weiterarbeiten, wähle stattdessen oben „Nur App“ – dann werden die Dateien vorher auf dieses Gerät geholt.", { ok: "Abmelden" }))) return; await NAS.nasDisconnect(); setFirst(null); setDevs(null); setSrv(null); notify("Vom NAS abgemeldet"); };
  const removeDev = async (d) => { if (!(await uiAsk(`„${d.name}“ vom NAS abmelden?`))) return; try { await NAS.nasRemoveDevice(d.id); loadInfo(); } catch (e) { setErr(e.message); } };
  const exportNow = async () => { setBusy("Export läuft …"); try { const r = await NAS.nasRunExport(); notify("Export fertig: " + r.folder); loadInfo(); } catch (e) { setErr(e.message); } finally { setBusy(""); } };
  const ro = on && NAS.nasReadOnly();
  // v1.5.0: Server-Papierkorb
  const [trash, setTrash] = useState(null);
  const hasTrash = (srv?.features || []).includes("trash");
  const loadTrash = async () => { try { setTrash(await NAS.nasTrash()); } catch (e) { setErr(e.message); } };
  const restore = async (body, label) => { if (!(await uiAsk(`${label} wiederherstellen?`, { ok: "Wiederherstellen" }))) return; setBusy("Stelle wieder her …");
    try { const r = await NAS.nasTrashRestore(body); notify(`${r.restored} Einträge wiederhergestellt – lade neu …`); await NAS.nasPull(db, {}); setTimeout(() => location.reload(), 700); } catch (e) { setErr(e.message); setBusy(""); } };
  // v1.5.0: verschlüsseltes Backup am Server
  const hasBk = (srv?.features || []).includes("backup");
  const [bk, setBk] = useState(null), [bkPw, setBkPw] = useState(null);   // bkPw: { p1, p2, login }
  const loadBk = async () => { try { setBk(await NAS.nasBackupStatus()); } catch (e) { setErr(e.message); } };
  useEffect(() => { if (hasBk && !ro) loadBk(); }, [hasBk, ro]);
  const saveBkPw = async () => {
    if (bkPw.p1 !== bkPw.p2) return setErr("Die beiden Backup-Passwörter stimmen nicht überein");
    setErr(""); setBusy("Lege Backup-Passwort fest …");
    try { const r = await NAS.nasBackupPassword(bkPw.p1, bkPw.login); setBk(r); setBkPw(null); notify(r.reused ? "Backup-Passwort bestätigt – das vorhandene Backup wird weitergeführt" : "Backup-Passwort festgelegt"); setBusy("Erstes Backup läuft …"); await NAS.nasBackupRun(); await loadBk(); notify("Verschlüsseltes Backup erstellt"); }
    catch (e) { setErr(e.message); } finally { setBusy(""); }
  };
  const runBk = async () => { setErr(""); setBusy("Backup läuft …"); try { const r = await NAS.nasBackupRun(); await loadBk(); notify(`Backup fertig · ${r.added} neue Datei${r.added === 1 ? "" : "en"}`); } catch (e) { setErr(e.message); } finally { setBusy(""); } };
  const trashKind = (c) => ({ docs: "Dokument", tx: "Buchung", "ls:invoices": "Rechnung", "ls:customers": "Kontakt", "ls:kassaEntries": "Kassabuch", "ls:contractList": "Vertrag", "ls:besitz": "Besitz", "ls:articles": "Artikel" }[c] || c.replace(/^ls:/, ""));
  return (
    <section className="bkcard nascard">
      <h4>🗄️ Eigener Server (NAS)</h4>
      {!on || first ? <>
        {!on && <>
          <p className="muted small">Alle Daten und Dokumente liegen auf deiner NAS – die App ist nur noch das Fenster dazu: Dateien werden beim Öffnen von der NAS geholt und nicht am Gerät behalten. Ist die NAS nicht erreichbar, kannst du nur lesen. Beim Verbinden wird die App-Sperre mit dem Server-Passwort eingeschaltet (Face ID unter Datenschutz). Anleitung: <code>nas-server/ANLEITUNG.md</code>.</p>
          <label>Adresse<input value={url} onChange={(e) => { setUrl(e.target.value); setProbe(null); }} placeholder="https://nas.tailxxxx.ts.net:8443" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} /></label>
          {!probe && <div className="actions"><button className="btn primary" disabled={!url.trim() || !!busy} onClick={check}>Verbindung prüfen</button></div>}
          {probe && <>
            <p className="small">✓ FinDocu-Server gefunden{probe.setup ? " – noch nicht eingerichtet. Lege jetzt das Server-Passwort fest (mindestens 8 Zeichen)." : "."}</p>
            <label>Gerätename<input value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label>{probe.setup ? "Neues Server-Passwort" : "Server-Passwort"}<input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={probe.setup ? "new-password" : "current-password"} /></label>
            {probe.setup && <label>Passwort wiederholen<input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></label>}
            <div className="actions"><button className="btn primary" disabled={(probe.setup ? pw.length < 8 : !pw) || !!busy} onClick={connect}>{probe.setup ? "Einrichten & verbinden" : "Anmelden"}</button><button className="btn" onClick={() => setProbe(null)}>Zurück</button></div>
          </>}
        </>}
        {first === "upload-only" && <><p className="small">Die NAS ist noch leer. Deine Daten von diesem Gerät jetzt hochladen?</p>
          <div className="actions"><button className="btn primary" disabled={!!busy} onClick={() => doFirst("upload")}>Daten auf die NAS hochladen</button></div></>}
        {first === "choose" && <><p className="small">Auf der NAS liegen schon Daten, und auf diesem Gerät auch. Wie weiter?</p>
          <div className="actions"><button className="btn primary" disabled={!!busy} onClick={() => doFirst("take")}>Stand der NAS übernehmen</button><button className="btn" disabled={!!busy} onClick={() => doFirst("upload")}>Beides zusammenführen</button></div>
          <small className="muted block">Zusammenführen: Daten dieses Geräts werden zusätzlich hochgeladen; bei gleichen Einträgen gewinnt dieses Gerät.</small></>}
        {first === "take" && <div className="actions"><button className="btn primary" disabled={!!busy} onClick={() => doFirst("take")}>Daten von der NAS laden</button></div>}
      </> : <>
        <p className="small">{ro ? <b className="neg">🔒 {cfg.needsLogin ? "Abgemeldet" : "Nicht erreichbar"} – nur lesen</b> : <b className="pos">● Verbunden</b>} · <span className="muted">{cfg.url}</span></p>
        {cfg.lastSync && <small className="muted block">Zuletzt gespeichert: {new Date(cfg.lastSync).toLocaleString("de-AT")}{srv?.lastExport ? ` · Letzter Export: ${new Date(srv.lastExport).toLocaleString("de-AT")}` : ""}</small>}
        {cfg.needsLogin && <>
          <label>Server-Passwort<input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" /></label>
          <div className="actions"><button className="btn primary" disabled={!pw || !!busy} onClick={async () => { setBusy("Melde an …"); try { const kept = !!NAS.nasCfg().ready; await NAS.nasConnect(cfg.url, pw, cfg.deviceName, { keep: true }); setPw("");
            // v1.5.0: nach dem Neu-Anmelden nur die eigenen Änderungen senden (der Server lehnt Veraltetes ab), dann den Stand der NAS laden
            if (kept && NAS.nasCfg().seq) { setBusy("Gleiche mit der NAS ab …"); await NAS.nasPush(db, { onStep: setBusy }); await NAS.nasPull(db, { onStep: setBusy }); } else await NAS.nasFirstSync(db, "take", setBusy);
            location.reload(); } catch (e) { setErr(e.message); setBusy(""); } }}>Neu anmelden</button></div>
        </>}
        {devs && <details className="nasdevs"><summary>Angemeldete Geräte ({devs.devices.length})</summary>
          <ul className="plain">{devs.devices.map((d) => <li key={d.id}><span>{d.name}{d.id === devs.me ? " (dieses Gerät)" : ""}</span> <small className="muted">zuletzt {d.seen ? new Date(d.seen).toLocaleString("de-AT") : "–"}</small> {d.id !== devs.me && <button className="btn small" onClick={() => removeDev(d)}>Abmelden</button>}</li>)}</ul>
        </details>}
        {srv && !hasTrash && <p className="small warnc">⚠️ Der Server auf der NAS ist älter als diese App (Version {srv.version}). Für Versionsprüfung, Server-Papierkorb und Nummern vom Server bitte den Server aktualisieren (Anleitung: <code>nas-server/ANLEITUNG.md</code>, Abschnitt „Aktualisieren“).</p>}
        {hasBk && !ro && <div className="nasbk">
          <b>🔐 Verschlüsseltes Backup</b>
          {!bk ? <p className="small">⏳ Lade …</p> : !bk.ready ? <>
            <p className="muted small">Die NAS schreibt jede Nacht ein verschlüsseltes Backup aller Dokumente und Daten in einen eigenen Ordner. Diesen Ordner kann „Cloud Sync“ der Synology zu deinem Cloud-Anbieter hochladen – dort sind nur unlesbare Dateien zu sehen. Anleitung: <code>nas-server/ANLEITUNG.md</code>.</p>
            {!bkPw && <div className="actions"><button className="btn primary" onClick={() => setBkPw({ p1: "", p2: "", login: "" })}>Backup-Passwort festlegen</button></div>}
          </> : <>
            <p className="small">{bk.last ? <>Letztes Backup: <b>{new Date(bk.last.at).toLocaleString("de-AT")}</b> · {bk.last.files} {bk.last.files === 1 ? "Datei" : "Dateien"} im Backup{bk.last.missing ? <b className="neg"> · {bk.last.missing} Dateien fehlen in der Ablage</b> : ""}</> : "Noch kein Backup gelaufen."}</p>
            {bk.error && <p className="small neg">⚠️ Letzter Lauf fehlgeschlagen: {bk.error}</p>}
            {bk.last && Date.now() - Date.parse(bk.last.at) > 3 * 864e5 && <p className="small warnc">⚠️ Das letzte Backup ist älter als 3 Tage.</p>}
            <small className="muted block">Ordner auf der NAS: <code>{bk.folder}</code> · läuft jede Nacht von selbst · alte Stände bleiben {bk.keepDays} Tage</small>
            {!bkPw && <div className="actions"><button className="btn" disabled={!!busy} onClick={runBk}>Jetzt sichern</button><button className="btn" disabled={!!busy} onClick={() => setBkPw({ p1: "", p2: "", login: "" })}>Backup-Passwort ändern</button></div>}
          </>}
          {bkPw && <>
            <p className="small warnc"><b>Wichtig:</b> Schreib dir das Backup-Passwort auf. Ohne es ist das Backup nicht lesbar, und es lässt sich nicht zurücksetzen.{bk?.ready ? " Mit einem neuen Passwort beginnt ein neues Backup; das bisherige bleibt im Unterordner „alt-…“ mit dem alten Passwort lesbar." : ""}</p>
            <label>Backup-Passwort (mindestens 10 Zeichen)<input type="password" value={bkPw.p1} onChange={(e) => setBkPw({ ...bkPw, p1: e.target.value })} autoComplete="new-password" /></label>
            <label>Backup-Passwort wiederholen<input type="password" value={bkPw.p2} onChange={(e) => setBkPw({ ...bkPw, p2: e.target.value })} autoComplete="new-password" /></label>
            <label>Zur Bestätigung: Server-Passwort<input type="password" value={bkPw.login} onChange={(e) => setBkPw({ ...bkPw, login: e.target.value })} autoComplete="current-password" /></label>
            <div className="actions"><button className="btn primary" disabled={bkPw.p1.length < 10 || !bkPw.p2 || !bkPw.login || !!busy} onClick={saveBkPw}>Speichern & Backup starten</button><button className="btn" onClick={() => setBkPw(null)}>Abbrechen</button></div>
          </>}
        </div>}
        {hasTrash && !ro && <details className="nasdevs" onToggle={(e) => { if (e.currentTarget.open && !trash) loadTrash(); }}><summary>Server-Papierkorb</summary>
          <p className="muted small">Was gelöscht wird, bleibt auf der NAS noch {trash?.days || 30} Tage wiederherstellbar – auch die Dateien (Ordner <code>_Papierkorb</code>).</p>
          {!trash ? <p className="small">⏳ Lade …</p> : !trash.records.length ? <p className="small muted">Der Papierkorb ist leer.</p> : <>
            <div className="actions"><button className="btn small" disabled={!!busy} onClick={() => restore({ since: new Date(Date.now() - 864e5).toISOString() }, "Alles, was in den letzten 24 Stunden gelöscht wurde,")}>Letzte 24 Stunden wiederherstellen</button><button className="btn small" disabled={!!busy} onClick={loadTrash}>Aktualisieren</button></div>
            <ul className="plain nastrash">{trash.records.slice(0, 200).map((r) => <li key={r.c + r.i}><span className="one"><small className="muted">{trashKind(r.c)}</small> {r.title || (r.i.startsWith("__") ? "(ganze Liste / Einstellung)" : r.i)}{r.file ? " 📎" : ""}</span> <small className="muted">{r.at ? new Date(r.at).toLocaleString("de-AT") : ""}</small> <button className="btn small" disabled={!!busy} onClick={() => restore({ items: [{ c: r.c, i: r.i }] }, `„${r.title || r.i}“`)}>Zurückholen</button></li>)}</ul>
            {trash.total > 200 && <small className="muted block">… und {trash.total - 200} weitere</small>}
          </>}
        </details>}
        <div className="actions">
          {!ro && <button className="btn" disabled={!!busy} onClick={exportNow}>Export jetzt erstellen</button>}
          {ro && !cfg.needsLogin && <button className="btn" onClick={() => NAS.nasCheck().then((ok) => ok ? location.reload() : notify("NAS weiterhin nicht erreichbar"))}>Erneut versuchen</button>}
          <button className="btn danger" onClick={disconnect}>Abmelden</button>
        </div>
      </>}
      {busy && <p className="small">⏳ {busy}</p>}
      {(err || (on && cfg.lastError && !ro)) && <p className="small neg">⚠️ {err || cfg.lastError}</p>}
    </section>
  );
}
function SyncSettings({ notify }) {
  const [cfg, setCfg] = useState(syncCfg), [conf, setConf] = useState(null), [busy, setBusy] = useState(""), [err, setErr] = useState("");
  const [step, setStep] = useState(() => { const n = localStorage.getItem("syncNext") || ""; localStorage.removeItem("syncNext"); return n; });
  const [cloud, setCloud] = useState(null), [pw, setPw] = useState(""), [pw2, setPw2] = useState(""), [show, setShow] = useState(false), [others, setOthers] = useState(0);
  const [mega, setMega] = useState(null), [devs, setDevs] = useState(null), [help, setHelp] = useState(false);
  const [pwc, setPwc] = useState(null); // Passwort ändern: { old, n1, n2 }
  const doChangePw = async () => {
    setErr("");
    try { const r = await changePassword(pwc.old, pwc.n1, setBusy); setBusy(""); setPwc(null); setCfg(syncCfg());
      notify?.(`Sync-Passwort geändert · ${r.files} Datei${r.files === 1 ? "" : "en"} neu verschlüsselt – auf den anderen Geräten einmal das neue Passwort eingeben`);
    } catch (e) { setErr(e.message); setBusy(""); }
  };
  useEffect(() => { const f = () => setCfg(syncCfg()); addEventListener("findocu-sync", f); return () => removeEventListener("findocu-sync", f); }, []);
  useEffect(() => { oauthConfig().then(setConf); deviceId(); }, []);
  useEffect(() => { if (step.startsWith("error:")) { setErr(step.slice(6)); setStep(""); } }, [step]);
  const P = cfg.provider && PROVIDERS[cfg.provider];
  const needPw = cfg.provider && !cfg.ready;
  useEffect(() => { if (!needPw) return; setCloud(null); cloudState().then(setCloud).catch((e) => setErr(e.message)); }, [needPw, cfg.provider]);
  useEffect(() => { if (cfg.ready) remoteDevices().then(setDevs).catch(() => setDevs([])); }, [cfg.ready, cfg.lastSync]);
  const connect = async (id) => {
    setErr("");
    if (id === "mega") { setMega({ email: "", pw: "", code: "" }); return; }
    setBusy("Anmeldung bei " + PROVIDERS[id].name + " …");
    try { await oauthLogin(id); setCfg(syncCfg()); } catch (e) { setErr(e.message); } finally { setBusy(""); }
  };
  const megaLogin = async () => {
    setBusy("Anmeldung bei MEGA …"); setErr("");
    try { await PROVIDERS.mega.login(mega.email.trim(), mega.pw, mega.code.trim()); setSyncCfg({ provider: "mega", ready: false, account: mega.email.trim() }); setMega(null); setCfg(syncCfg()); }
    catch (e) { setErr(/mfa|EMFAREQUIRED|-26/i.test(String(e.message)) ? "Bei diesem MEGA-Konto ist die Zwei-Faktor-Anmeldung aktiv – bitte den 6-stelligen Code aus der Authenticator-App eintragen." : "MEGA-Anmeldung fehlgeschlagen: " + e.message); }
    finally { setBusy(""); }
  };
  const doKey = async () => {
    setBusy("Prüfe Sync-Passwort …"); setErr("");
    try { const r = await setupKey(pw); setOthers(r.others); setPw(""); setPw2("");
      if (cfg.pwChanged) { setSyncCfg({ ready: true, pwChanged: false, lastError: "" }); setCfg(syncCfg()); setBusy(""); notify?.("Neues Sync-Passwort übernommen"); now(); return; }
      if (r.others) setStep("first"); else await firstSync("local"); }
    catch (e) { setErr(e.message); } finally { setBusy(""); }
  };
  const firstSync = async (first) => {
    setErr("");
    try {
      await syncNow(db, { mode: "pull", first, onStep: setBusy });
      setSyncCfg({ ready: true, lastError: "", needsAuth: false }); notify?.("Synchronisierung eingerichtet – App wird neu geladen");
      setTimeout(() => location.reload(), 900);
    } catch (e) { setErr(e.message); setBusy(""); }
  };
  const now = async () => {
    setErr("");
    try { const r = await syncNow(db, { mode: "push", onStep: setBusy }); setBusy("");
      if (r.pending) { notify?.("Neue Daten gefunden – App wird neu geladen"); setTimeout(() => location.reload(), 700); }
      else notify?.(r.uploaded ? "Änderungen hochgeladen" + (r.up ? ` (${r.up} Dateien)` : "") : "Alles aktuell");
    } catch (e) { setErr(e.message); setSyncCfg({ lastError: e.message, needsAuth: !!e.auth }); setBusy(""); }
  };
  const off = async () => { if (!(await uiAsk("Synchronisierung auf diesem Gerät beenden?\n\nDeine Daten bleiben auf diesem Gerät und in der Cloud erhalten."))) return; await disconnect(); setCfg(syncCfg()); setStep(""); setDevs(null); notify?.("Synchronisierung beendet"); };
  const missing = (id) => id !== "mega" && conf && !conf[id];
  return (
    <section className="bkcard synccard">
      <h4>☁️ Cloud-Synchronisierung</h4>
      <p className="muted small">Gleicht alle Daten samt PDFs und Fotos zwischen deinen Geräten ab (Mac, iPhone, iPad …). Alles wird <b>vor dem Hochladen mit deinem Sync-Passwort verschlüsselt</b> – der Cloud-Anbieter sieht nur unlesbare Dateien.</p>
      <label className="bklabel">Name dieses Geräts</label>
      <input className="syncname" value={cfg.deviceName ?? defaultDeviceName()} onChange={(e) => setCfg(setSyncCfg({ deviceName: e.target.value }))} placeholder={defaultDeviceName()} />
      {busy && <p className="syncbusy">⏳ {busy}</p>}
      {err && <p className="red small syncerr">✕ {err}</p>}

      {!cfg.provider && !mega && <>
        <label className="bklabel">Anbieter wählen</label>
        <div className="syncprov">
          {PROVIDER_LIST.map(([id, l, sub]) => (
            <button key={id} className="syncpbtn" disabled={!!busy} onClick={() => connect(id)}>
              <ProvIcon id={id} /><b>{l}</b><small>{sub}</small>
              {missing(id) && <em className="syncwarn">{NAS.nasApiOn() ? "auf der NAS noch nicht eingerichtet" : "in Vercel noch nicht eingerichtet"}</em>}
            </button>))}
        </div>
        {conf && Object.keys(conf).length === 0 && <p className="muted small">Hinweis: Die Anbieter-Liste vom Server konnte nicht geladen werden – ist das App-Token unter Einstellungen → Verbindung eingetragen?</p>}
      </>}

      {mega && <div className="syncform">
        <b className="synchd"><ProvIcon id="mega" size={22} /> Mit MEGA verbinden</b>
        <label>E-Mail<input type="email" autoComplete="username" value={mega.email} onChange={(e) => setMega({ ...mega, email: e.target.value })} /></label>
        <label>MEGA-Passwort<PwInput show={show} setShow={setShow} autoComplete="current-password" value={mega.pw} onChange={(e) => setMega({ ...mega, pw: e.target.value })} /></label>
        <label>Zwei-Faktor-Code (falls aktiviert)<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={mega.code} onChange={(e) => setMega({ ...mega, code: e.target.value.replace(/\D/g, "") })} placeholder="123456" /></label>
        <small className="muted block">Das MEGA-Passwort wird nicht gespeichert – nur die Sitzung, und die bleibt auf diesem Gerät. FinDocu legt in deinem MEGA den Ordner „FinDocu Sync“ an.</small>
        <div className="actions"><button className="btn primary" disabled={!!busy || !mega.email || !mega.pw} onClick={megaLogin}>Anmelden</button><button className="link" onClick={() => setMega(null)}>Abbrechen</button></div>
      </div>}

      {needPw && step !== "first" && <div className="syncform">
        <b className="synchd"><ProvIcon id={cfg.provider} size={22} /> {P?.name} verbunden – Sync-Passwort</b>
        {cfg.pwChanged && <p className="small warnc"><b>Das Sync-Passwort wurde auf einem anderen Gerät geändert.</b> Gib hier das neue Passwort ein – deine Daten auf diesem Gerät bleiben erhalten.</p>}
        {!cloud ? <p className="muted small">Prüfe Cloud …</p> : cfg.pwChanged ? null : cloud.hasMeta
          ? <p className="muted small">In der Cloud gibt es schon FinDocu-Daten{cloud.devices ? ` von ${cloud.devices} Gerät${cloud.devices === 1 ? "" : "en"}` : ""}. Gib <b>dasselbe Sync-Passwort</b> ein wie auf dem anderen Gerät.</p>
          : <p className="muted small">Erstes Gerät: Lege ein Sync-Passwort fest (mind. 8 Zeichen). Du brauchst es auf jedem weiteren Gerät. <b>Ohne Passwort kann niemand die Daten öffnen – auch du nicht.</b></p>}
        <label>Sync-Passwort<PwInput show={show} setShow={setShow} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === "Enter" && cloud?.hasMeta && pw && doKey()} /></label>
        {cloud && !cloud.hasMeta && <label>Passwort wiederholen<PwInput show={show} setShow={setShow} autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>}
        {cloud && !cloud.hasMeta && pw2 && pw !== pw2 && <small className="red block">Passwörter stimmen nicht überein</small>}
        <div className="actions"><button className="btn primary" disabled={!!busy || !cloud || !pw || (!cloud.hasMeta && (pw.length < 8 || pw !== pw2))} onClick={doKey}>Weiter</button><button className="link" onClick={off}>Anderen Anbieter wählen</button></div>
      </div>}

      {needPw && step === "first" && <div className="syncform">
        <b>Erster Abgleich mit {others} anderen Gerät{others === 1 ? "" : "en"}</b>
        <p className="muted small">Was soll gelten, wenn derselbe Eintrag auf beiden Seiten unterschiedlich ist? Einträge, die es nur auf einer Seite gibt, bleiben immer erhalten.</p>
        <div className="syncprov">
          <button className="syncpbtn" disabled={!!busy} onClick={() => firstSync("remote")}><span className="syncpico">☁️</span><b>Cloud hat Vorrang</b><small>empfohlen für ein neues Gerät</small></button>
          <button className="syncpbtn" disabled={!!busy} onClick={() => firstSync("local")}><span className="syncpico">📱</span><b>Dieses Gerät hat Vorrang</b><small>wenn hier der aktuellste Stand ist</small></button>
        </div>
      </div>}

      {cfg.ready && <div className="syncstatus">
        <div className="frow"><ProvIcon id={cfg.provider} size={32} /><div className="grow"><b>{P?.name}{cfg.account ? " · " + cfg.account : ""}</b><small className="muted block">Ablage: {P?.where}</small></div></div>
        <p className="muted small bkline">Letzter Abgleich: <b>{fmtStamp(cfg.lastSync)}</b>{cfg.pending > 0 ? <> · <b className="warnc">neue Daten bereit</b></> : ""}</p>
        {cfg.lastError && <p className="red small">✕ {cfg.lastError}{cfg.needsAuth && <> · <button className="link" onClick={() => (cfg.provider === "mega" ? setMega({ email: cfg.account || "", pw: "", code: "" }) : connect(cfg.provider))}>neu anmelden</button></>}</p>}
        {devs && devs.length > 0 && <ul className="syncdevs">{devs.map((d) => <li key={d.file}>{d.me ? "📍" : "💻"} <b>{d.name}</b>{d.me ? " (dieses Gerät)" : ""} <small className="muted">· {fmtStamp(d.at)}</small></li>)}</ul>}
        <div className="actions">
          <button className="btn bkpress" disabled={!!busy} onClick={now}>🔄 Jetzt synchronisieren</button>
          <button className="btn" disabled={!!busy} onClick={() => { setErr(""); setPwc(pwc ? null : { old: "", n1: "", n2: "" }); }}>🔑 Passwort ändern</button>
          <button className="btn" disabled={!!busy} onClick={off}>Trennen</button>
        </div>
        {pwc && <div className="syncform syncpwc">
          <b className="synchd">🔑 Sync-Passwort ändern</b>
          <p className="muted small">Alle Daten und Dateien in der Cloud werden mit dem neuen Passwort <b>neu verschlüsselt</b> – bei vielen PDFs kann das ein paar Minuten dauern, App bitte offen lassen. Deine anderen Geräte fragen danach <b>einmal</b> nach dem neuen Passwort. Wird der Vorgang unterbrochen: einfach erneut starten, mit <b>demselben</b> neuen Passwort.</p>
          <label>Aktuelles Sync-Passwort<PwInput show={show} setShow={setShow} autoComplete="current-password" value={pwc.old} onChange={(e) => setPwc({ ...pwc, old: e.target.value })} /></label>
          <label>Neues Sync-Passwort<PwInput show={show} setShow={setShow} autoComplete="new-password" value={pwc.n1} onChange={(e) => setPwc({ ...pwc, n1: e.target.value })} /></label>
          <label>Neues Passwort wiederholen<PwInput show={show} setShow={setShow} autoComplete="new-password" value={pwc.n2} onChange={(e) => setPwc({ ...pwc, n2: e.target.value })} /></label>
          {pwc.n1 && pwc.n1.length < 8 && <small className="warnc block">Mindestens 8 Zeichen</small>}
          {pwc.n2 && pwc.n1 !== pwc.n2 && <small className="red block">Passwörter stimmen nicht überein</small>}
          {pwc.n1 && pwc.old && pwc.n1 === pwc.old && <small className="warnc block">Das neue Passwort ist gleich dem alten</small>}
          <div className="actions"><button className="btn primary" disabled={!!busy || !pwc.old || pwc.n1.length < 8 || pwc.n1 !== pwc.n2 || pwc.n1 === pwc.old} onClick={doChangePw}>Passwort ändern</button>
            <button className="link" disabled={!!busy} onClick={() => setPwc(null)}>Abbrechen</button></div>
        </div>}
        <p className="muted small">Automatisch: beim Öffnen der App, alle 90 Sekunden und beim Wechsel in eine andere App. Änderungen anderer Geräte werden beim nächsten Öffnen übernommen. Gilt bei einem Eintrag auf zwei Geräten etwas anderes, gewinnt die neuere Änderung.</p>
      </div>}

      <details className="syncicons"><summary className="link">🎨 Eigene Symbole für die Anbieter</summary>
        <IconSlotEditor storeKey="provIcons" round={false} slots={PROVIDER_LIST.map(([id, l]) => [id, l, <ProvIcon id={id} size={30} />, null])} hint="Eigenes Bild (PNG, JPG, SVG) oder Emoji je Anbieter – ersetzt das Standard-Symbol überall in der App." />
      </details>
      <button className="link synchelp" onClick={() => setHelp(!help)}>{help ? "▾" : "▸"} Einrichtung der Anbieter (einmalig {NAS.nasApiOn() ? "auf der NAS" : "in Vercel"})</button>
      {help && <div className="muted small synchelpbody">
        <p><b>Weiterleitungs-Adresse</b> für alle Anbieter: <code>{location.origin}/oauth-callback.html</code></p>
        <p><b>OneDrive:</b> portal.azure.com → „App-Registrierungen“ → Neue Registrierung · Kontotypen „Konten in einem beliebigen Organisationsverzeichnis und persönliche Microsoft-Konten“ · Plattform „Web“ mit obiger Adresse · unter „Zertifikate &amp; Geheimnisse“ ein Geheimnis anlegen · API-Berechtigungen: Microsoft Graph → Delegiert → <code>Files.ReadWrite.AppFolder</code>, <code>offline_access</code>. In Vercel: <code>MS_CLIENT_ID</code> (Anwendungs-ID) und <code>MS_CLIENT_SECRET</code>.</p>
        <p><b>Google Drive:</b> console.cloud.google.com → neues Projekt → „Google Drive API“ aktivieren → OAuth-Zustimmungsbildschirm (extern, Bereich <code>…/auth/drive.appdata</code>, danach „App veröffentlichen“, sonst läuft die Anmeldung nach 7 Tagen ab) → Anmeldedaten → OAuth-Client „Webanwendung“ mit obiger Weiterleitungs-Adresse. In Vercel: <code>GOOGLE_CLIENT_ID</code>, <code>GOOGLE_CLIENT_SECRET</code>.</p>
        <p><b>Dropbox:</b> dropbox.com/developers/apps → Create app → „Scoped access“ + „App folder“ → Permissions: <code>files.content.write</code>, <code>files.content.read</code> → Redirect URI eintragen. In Vercel: <code>DROPBOX_APP_KEY</code> (kein Secret nötig).</p>
        <p><b>MEGA:</b> nichts einzurichten – Anmeldung mit E-Mail und Passwort direkt hier.</p>
        {NAS.nasApiOn() ? <p><b>Mit NAS:</b> Die genannten Werte gehören statt in Vercel in die Datei <code>docker-compose.yml</code> auf der NAS (Abschnitt environment). Danach das Projekt im Container Manager neu erstellen.</p> : <p>Danach in Vercel unter Deployments → ⋯ → Redeploy, damit die neuen Variablen gelten.</p>}
      </div>}
    </section>
  );
}
/* ---------- Automatische Backups (im Browser, rotierend max. 10) ---------- */
const AB_INTERVALS = [["aus", "Aus", "keine automatischen Sicherungen"], ["5min", "Alle 5 Minuten", "nur wenn sich etwas geändert hat"], ["10min", "Alle 10 Minuten", "nur wenn sich etwas geändert hat"], ["30min", "Alle 30 Minuten", "nur wenn sich etwas geändert hat"], ["stuendlich", "Stündlich", "nur wenn sich etwas geändert hat"], ["start", "Bei jedem App-Start", "höchstens alle 2 Stunden"], ["taeglich", "Täglich", "einmal pro Tag"], ["woechentlich", "Wöchentlich", "einmal pro Woche"], ["monatlich", "Monatlich", "einmal pro Monat"]];
function DiskBackupCard({ notify, onRestore, ver }) {
  const [cfg, setCfg0] = useLsState("bkDiskCfg", DK_DEF), c = { ...DK_DEF, ...cfg }, setCfg = (p) => setCfg0({ ...c, ...p });
  const [dir, setDir] = useState(ls.get("bkDiskDir", "")), [list, setList] = useState(null), [busy, setBusy] = useState(""), [v, setV] = useState(0);
  const load = async () => { try { const d = await dkDir(); setDir(d); setList(await native("bk_list", { dir: d })); } catch (e) { setList([]); } };
  useEffect(() => { load(); }, [ver, v]);
  const pick = async () => { try { const { open } = await import("@tauri-apps/plugin-dialog"); const p = await open({ directory: true, defaultPath: dir || undefined, title: "Ordner für FinDocu-Backups" }); if (!p || Array.isArray(p)) return; ls.set("bkDiskDir", p); localStorage.removeItem("bkDiskLast"); setV((x) => x + 1); notify("Backup-Ordner geändert – das nächste Backup landet dort"); } catch (e) { uiAlert(e.message || e); } };
  const now = async () => { setBusy("now"); try { await createAutoBackup("manuell"); setV((x) => x + 1); notify("Backup auf der Festplatte gespeichert"); } catch (e) { notify("Sicherung fehlgeschlagen: " + (e.message || e)); } finally { setBusy(""); } };
  const restore = async (f) => { if (!(await uiAsk(`Stand vom ${fmtStamp(new Date(f.mtime).toISOString())} wiederherstellen?\nAktuelle Daten werden mit diesem Stand überschrieben.`))) return; setBusy(f.name);
    try { await createAutoBackup("manuell").catch(() => {}); const txt = await native("bk_read", { dir, name: f.name }); onRestore(new File([txt], f.name, { type: "application/json" })); } catch (e) { notify("Wiederherstellen fehlgeschlagen: " + (e.message || e)); } finally { setBusy(""); } };
  const err = ls.get("bkDiskErr", "");
  return (<section className="bkcard">
    <h4>💽 Backup-Ordner auf der Festplatte</h4>
    <label className="switchrow"><span><b>Auto-Backups auch als Datei speichern</b></span><input type="checkbox" className="switch" checked={!!c.on} onChange={(e) => setCfg({ on: e.target.checked })} /></label>
    {c.on && <>
      <div className="fwfolder"><span className="fwico">📁</span><div className="grow" style={{ minWidth: 0 }}><b className="block one" title={dir}>{dir ? dir.split(/[\\/]/).filter(Boolean).slice(-2).join(" › ") : "…"}</b><small className="muted block one" title={dir}>{dir}</small></div>
        <button className="btn sm" onClick={() => native("bk_reveal", { dir }).catch((e) => uiAlert(e))}>{/Win/i.test(navigator.userAgent) ? "Im Explorer zeigen" : "Im Finder zeigen"}</button><button className="btn sm" onClick={pick}>Ändern …</button></div>
      <label className="switchrow"><span><b>Original-Dateien mitsichern</b><small className="muted block">PDFs und Fotos – vollständiges Backup, braucht mehr Platz</small></span><input type="checkbox" className="switch" checked={!!c.files} onChange={(e) => setCfg({ files: e.target.checked })} /></label>
      <label className="fwevery">Aufheben<PSelect value={String(c.keep)} onChange={(e) => setCfg({ keep: +e.target.value })}>{[3, 5, 10, 20, 30].map((n) => <option key={n} value={String(n)}>die letzten {n}</option>)}</PSelect></label>
      <p className="muted small bkline">Gespeichert wird im Takt der automatischen Backups (oben) – nur wenn sich etwas geändert hat. Letztes: <b>{fmtStamp(ls.get("bkDiskLast", ""))}</b></p>
      {err && <p className="red small">✕ Letzter Versuch fehlgeschlagen: {err}</p>}
      <div className="actions"><button className={"btn bkpress" + (busy === "now" ? " on" : "")} disabled={!!busy} onClick={now}>{busy === "now" ? "⏳ Sichere …" : "💾 Jetzt auf Festplatte sichern"}</button></div>
      {list && list.length > 0 && <div className="fwqueue">{list.map((f) => (<div key={f.name} className="fwqrow" style={{ cursor: "default" }}>
        <span className="fwqn one"><b>{fmtStamp(new Date(f.mtime).toISOString())}</b><small className="muted block">{/manuell/.test(f.name) ? "manuell" : "automatisch"} · {fmtSize(f.size)}</small></span>
        <button className="btn sm" disabled={!!busy} onClick={() => restore(f)}>{busy === f.name ? "…" : "Wiederherstellen"}</button>
        <button className="iconbtn" title="Löschen" aria-label="Löschen" onClick={async () => { if (!(await uiAsk("Diese Sicherung von der Festplatte löschen?"))) return; await native("bk_delete", { dir, name: f.name }).catch((e) => uiAlert(e)); setV((x) => x + 1); }}>🗑</button></div>))}</div>}
      {list && !list.length && <p className="muted small">Noch keine Sicherung in diesem Ordner.</p>}
      <p className="muted small">Die Dateien sind <b>nicht verschlüsselt</b> – wähle einen Ordner auf deinem Mac oder in deiner eigenen Cloud (z. B. iCloud Drive, dann liegt die Sicherung auch außerhalb des Macs). Für Weitergabe nutze das verschlüsselte Backup.</p>
    </>}
  </section>);
}
// v1.5.0: mit NAS sind die Sicherungen am Gerät Nebensache → eingeklappt (die Karten bleiben dieselben, es wird nichts entfernt)
function BkFold({ fold, open = false, children }) {
  return fold ? <details className="bkfold" open={open}><summary>Zusätzlich: Cloud-Sync und Sicherung an diesem Gerät <small className="muted">– mit NAS nicht nötig</small></summary>{children}</details> : children;
}
function DiskUsageCard({ docs, txs, ver }) {
  const [info, setInfo] = useState(null), [err, setErr] = useState("");
  useEffect(() => { (async () => { try { const dir = dkCfg().on ? await dkDir() : null; setInfo(await native("disk_info", { dir })); } catch (e) { setErr(e.message || String(e)); } })(); }, [docs, txs, ver]);
  const gb = (n) => (n >= 1073741824 ? (n / 1073741824).toLocaleString("de-AT", { maximumFractionDigits: 1 }) + " GB" : fmtSize(n));
  const used = info ? info.total - info.free : 0;
  return (<section className="bkcard">
    <h4>Speicherverbrauch (Festplatte)</h4>
    {info ? <>
      <div className="bkbar dkbar"><i style={{ width: Math.max(0.5, Math.min(100, ((used - info.data - info.backups) / info.total) * 100)) + "%" }} /><i className="dk-app" style={{ width: Math.max(0.5, ((info.data + info.backups) / info.total) * 100) + "%" }} /></div>
      <p className="muted small bkline">FinDocu-Daten: <b>{gb(info.data)}</b>{dkCfg().on ? <> · Backups: <b>{gb(info.backups)}</b></> : null}</p>
      <p className="muted small bkline">Laufwerk: <b>{gb(info.free)} frei</b> von {gb(info.total)}</p>
      {info.free < 2147483648 && <p className="red small">Wenig freier Speicher – Backups und neue Dokumente könnten fehlschlagen.</p>}
    </> : err ? <p className="red small">✕ {err}</p> : <p className="muted small">Lade …</p>}
    <p className="muted small bkline">{docs} Dokumente · {txs} Umsätze</p>
    {NAS.nasOn() ? <p className="muted small">Dokumente, Dateien und alle Daten liegen auf der NAS. Auf diesem Gerät liegt nur eine Arbeitskopie der Daten (ohne die Dateien) – sie wird beim Start mit der NAS abgeglichen.</p>
      : <p className="muted small">Die Daten liegen auf dieser Festplatte im Benutzerordner der App{/Mac/i.test(navigator.userAgent) ? " (Library) und werden von Time Machine mitgesichert" : ""}. Die App löscht sie nicht von selbst.</p>}
  </section>);
}
const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toLocaleString("de-AT", { maximumFractionDigits: 1 }) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
function AutoBackupWin({ onRestore, onClose, notify }) {
  const [list, setList] = useState(null), [busy, setBusy] = useState(false);
  const load = async () => setList(await abList().catch(() => []));
  useEffect(() => { load(); }, []);
  return (
    <Win id="autobak" onClose={onClose} small dirty={false}>
      <div className="panelhead"><b>📋 Auto-Backups</b><XBtn /></div>
      <p className="muted small">Die letzten {AB_MAX} automatischen Sicherungen {hasDisk ? "in der App" : "in diesem Browser"}. Enthalten sind Dokument-Daten, Umsätze, Konten, Rechnungen, Kunden, Kassabuch, Lager und alle Einstellungen – die Original-Dateien (PDFs, Fotos) nur im externen Backup.</p>
      {!list ? <p className="muted small">Lade …</p> : !list.length ? <MEmpty>Noch keine automatische Sicherung.</MEmpty> : list.map((b) => (
        <div key={b.id} className="frow abrow">
          <span className="caticon" style={{ width: 40, height: 40 }}><Glyph e={b.reason === "manuell" ? "💾" : "🔄"} /></span>
          <div className="grow"><b>{fmtStamp(b.at)}</b><small className="muted block">{b.reason === "manuell" ? "manuell" : "automatisch"} · {fmtSize(b.size)} · {b.docs} Dokumente · {b.txs} Umsätze</small></div>
          <button className="iconbtn" title="Herunterladen" aria-label="Herunterladen" onClick={() => download(new Blob([b.data], { type: "application/json" }), `findocu-autobackup-${b.at.slice(0, 16).replace(/[:T]/g, "-")}.json`)}>⬇︎</button>
          <button className="btn sm" disabled={busy} onClick={async () => { if (!(await uiAsk(`Stand vom ${fmtStamp(b.at)} wiederherstellen?\nAktuelle Daten werden mit diesem Stand überschrieben.`))) return; setBusy(true); await createAutoBackup("manuell").catch(() => {}); onRestore(new File([b.data], "auto-backup.json", { type: "application/json" })); }}>Wiederherstellen</button>
          <button className="iconbtn" title="Löschen" aria-label="Löschen" onClick={async () => { if (!(await uiAsk("Diese Sicherung löschen?"))) return; await abRun("readwrite", (st) => st.delete(b.id)); load(); notify?.("Sicherung gelöscht"); }}><IcoTrash /></button>
        </div>
      ))}
    </Win>
  );
}

async function encryptBackup(text, pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await bkKey(pw, salt, BK_ITER), new TextEncoder().encode(text)));
  return JSON.stringify({ findocu: "backup-enc-v1", cipher: "AES-256-GCM", kdf: "PBKDF2-SHA-256", iter: BK_ITER, salt: u8ToB64(salt), iv: u8ToB64(iv), data: u8ToB64(ct) });
}
async function decryptBackup(j, pw) {
  try {
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64ToU8(j.iv) }, await bkKey(pw, b64ToU8(j.salt), j.iter || BK_ITER), b64ToU8(j.data));
    return new TextDecoder().decode(pt);
  } catch { throw new Error("Passwort falsch oder Datei beschädigt"); }
}

function Settings({ only = "", theme, design, setDesign, themeMode, setThemeMode, importTxs, hideAmounts, setHideAmounts, nav, setNav, deleteAccount, renameCategory, deleteCategory, txs, setTxs, accounts, setAccounts, rules, setRules, setTab, categories, setCategories, budgets, setBudgets, me, setMe, token, setToken, docs, setDocs, saveDoc, purgeDoc, purgeMany, notify }) {
  const [secOrder, setSecOrder] = useState(() => ls.get("settingsOrder", []));
  const phoneSet = useMedia("(max-width:700px)");
  const [drill, setDrill] = useState("");
  // v1.8.0 Stil „Apple“ am großen Bildschirm: gruppierte Liste links, gewählter Bereich rechts (wie die Einstellungen am iPad/Mac).
  const appleSplit = !phoneSet && typeof document !== "undefined" && document.documentElement.classList.contains("sty-apple");
  useEdgeBack(() => setDrill(""), phoneSet && !!drill);
  useEffect(() => { const on = phoneSet && !!drill && !only; document.documentElement.classList.toggle("setdrill-on", on); return () => document.documentElement.classList.remove("setdrill-on"); }, [phoneSet, drill, only]);
  const [secClosed, setSecClosed] = useState(() => ls.get("settingsClosed", null) ?? ["design", "datenschutz", "import", "nav-tabs", "nav-accounts", "budgets", "meinedaten", "rechnungen", "rechnungsdesign", "mahnwesen", "artikel", "kontaktarten", "docgroups", "doccats", "rules", "trash", "backup", "verbindung"]);
  useEffect(() => {
    const id = ls.get("openSettingsSec", null); if (!id) return; ls.set("openSettingsSec", null);
    setSecClosed((l) => l.filter((x) => x !== id)); if ((phoneSet || appleSplit) && !only) setDrill(id);
    setTimeout(() => document.getElementById("sec-" + id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  }, []);
  useEffect(() => ls.set("settingsOrder", secOrder), [secOrder]);
  useEffect(() => ls.set("settingsClosed", secClosed), [secClosed]);
  const secDnd = useDnd((d, over) => setSecOrder((cur) => moveBetween({ s: mergeOrder(cur, SET_IDS) }, "s", d.index, "s", over.index).s));
  const impRef = useRef();
  const [imp, setImp] = useState(null);
  const [health, setHealth] = useState(null);
  const [usage, setUsage] = useState("");
  const [busy, setBusy] = useState(false);
  const importRef = useRef();
  const trash = docs.filter((d) => d.deletedAt);

  useEffect(() => { navigator.storage?.estimate?.().then((e) => setUsage(`${(e.usage / 1048576).toFixed(1)} MB belegt`)); }, [docs.length]);

  const [bkPw, setBkPw] = useState(""), [bkPw2, setBkPw2] = useState(""), [bkPlain, setBkPlain] = useState(false), [bkShow, setBkShow] = useState(false);
  const [bkFile, setBkFile] = useState(null), [bkImpPw, setBkImpPw] = useState("");
  const bkOk = bkPlain || (bkPw.length >= 8 && bkPw === bkPw2);
  const [bkOpen, setBkOpen] = useState(false), [abOpen, setAbOpen] = useState(false), [abBusy, setAbBusy] = useState(false), [abVer, setAbVer] = useState(0);
  const [abIv, setAbIvState] = useState(() => ls.get("autoBackup", "taeglich"));
  const setAbIv = (v) => { ls.set("autoBackup", v); setAbIvState(v); };
  const [abCount, setAbCount] = useState(null), [quota, setQuota] = useState(null), [persist, setPersist] = useState(null);
  useEffect(() => { const f = () => setAbVer((v) => v + 1); addEventListener("findocu-autobak", f); return () => removeEventListener("findocu-autobak", f); }, []);
  useEffect(() => { abList().then((l) => setAbCount(l.length)).catch(() => setAbCount(0));
    navigator.storage?.estimate?.().then((e) => setQuota(e)).catch(() => {});
    navigator.storage?.persisted?.().then(setPersist).catch(() => {}); }, [abVer, docs.length]);
  async function exportBackup() {
    // v1.5.0: sehr große Archive passen nicht in eine einzelne Backup-Datei (Speicherfehler) – vorher fragen; mit NAS liegen die Dateien ohnehin dort
    const total = docs.reduce((n, d) => n + (d.size || 0), 0), big = total > 300 * 1048576;
    let withFiles = true;
    if (NAS.nasOn() || big) {
      const r = await uiAsk(`${NAS.nasOn() ? "Deine Dokument-Dateien liegen auf der NAS und werden dort gesichert (auch verschlüsselt)." : `Deine Dokument-Dateien sind zusammen ca. ${Math.round(total / 1048576)} MB groß – das ist für eine einzelne Backup-Datei meist zu viel.`}\n\nBackup ohne Original-Dateien erstellen? Es enthält dann alle Angaben, Buchungen, Rechnungen und Einstellungen.`, { ok: "Ohne Dateien (empfohlen)", cancel: "Mit Dateien versuchen" });
      withFiles = !r;
    }
    setBusy(true);
    try {
      const out = [];
      for (const d of docs) { const b = withFiles ? await db.getFile(d.id) : null; out.push({ doc: d, file: b ? await blobToBase64(b) : null }); }
      // alle App-Einstellungen und Firmendaten (Rechnungen, Kunden, Artikel, Verträge, Design …) – ohne Zugangscode und Zwischenstände
      const store = {};
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (!BACKUP_SKIP.test(k)) store[k] = localStorage.getItem(k); }
      const devSizes = Object.fromEntries(DEV_SIZE_KEYS.map((k) => [k, localStorage.getItem(k)]).filter(([, v]) => v != null && v !== "{}"));
      const plain = JSON.stringify({ version: 5, exported: new Date().toISOString(), categories, nav, budgets, accounts, rules, txs, store, ...(Object.keys(devSizes).length ? { devSizes, devFrom: devLabel() } : {}), items: out });
      const enc = !bkPlain;
      download(new Blob([enc ? await encryptBackup(plain, bkPw) : plain], { type: "application/json" }),
        `findocu-backup-${todayISO()}${enc ? "-verschluesselt" : ""}.json`);
      ls.set("lastExtBackup", new Date().toISOString()); setAbVer((v) => v + 1); setBkOpen(false);
      if (enc) { setBkPw(""); setBkPw2(""); notify("Verschlüsseltes Backup erstellt – Passwort gut aufbewahren, ohne es ist das Backup nicht lesbar"); }
    } catch (e) { /RangeError|Invalid string length|out of memory|allocation/i.test(String(e?.name) + String(e?.message)) ? uiAlert("Das Backup ist zu groß für eine einzelne Datei.\n\nBitte noch einmal starten und „Ohne Dateien“ wählen – die Original-Dateien sicherst du über den Backup-Ordner (Mac/Windows) oder das verschlüsselte Backup der NAS.") : notify("Backup fehlgeschlagen: " + e.message); }
    finally { setBusy(false); }
  }
  async function importBackup(file, pw) {
    if (RO()) return notify("NAS nicht erreichbar – nur lesen. Ein Backup kann jetzt nicht eingespielt werden.");
    setBusy(true);
    try {
      let j = JSON.parse(await file.text());
      if (j.findocu === "backup-enc-v1") {
        if (!pw) { setBkFile(file); setBusy(false); return; }
        j = JSON.parse(await decryptBackup(j, pw)); setBkFile(null); setBkImpPw("");
      }
      // v1.5.0: wählen, ob der Stand des Backups den jetzigen ERSETZT oder nur ergänzt (vorher wurde immer nur ergänzt, obwohl „überschrieben“ dastand)
      if (j.store) {
        const cnt = `${(j.items || []).length} Dokumente, ${(j.txs || []).length} Buchungen`;
        const replace = await uiAsk(`Backup vom ${fmtStamp(j.exported)} (${cnt}) einspielen.\n\n„Ersetzen“: FinDocu hat danach genau den Stand des Backups. Was seither dazugekommen ist, wird entfernt.${NAS.nasOn() ? " Das gilt dann auch für die NAS (dort 30 Tage im Server-Papierkorb)." : ""}\n\n„Nur ergänzen“: nichts wird gelöscht. Einträge aus dem Backup kommen dazu bzw. überschreiben gleiche Einträge.`, { ok: "Ersetzen", cancel: "Nur ergänzen" });
        if (replace) {
          if (!(await uiAsk("Wirklich ersetzen? Der jetzige Stand auf diesem Gerät wird verworfen.", { ok: "Ja, ersetzen", cancel: "Abbrechen" }))) { setBusy(false); return; }
          const keepFiles = (j.items || []).every((x) => !x.file);   // Backup ohne Dateien → vorhandene Dateien der Dokumente behalten, die es im Backup gibt
          const ids = new Set((j.items || []).map((x) => x.doc?.id));
          for (const d of await db.allDocs()) if (!ids.has(d.id) || !keepFiles) { if (!ids.has(d.id)) { await db.delDoc(d.id); await db.delFile(d.id).catch(() => {}); } }
          const old = await db.allTx(); if (old.length) await db.delTxs(old.map((t) => t.id));
          const keys = []; for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
          for (const k of keys) if (!BACKUP_SKIP.test(k) && !SYNC_SKIP.test(k) && !(k in j.store)) localStorage.removeItem(k);
        }
      }
      let n = 0;
      for (const { doc, file: f } of j.items || []) { if (f) await db.putFile(doc.id, base64ToBlob(f, doc.mimeType)); await db.putDoc(doc); n++; }
      if (j.nav) setNav(j.nav); else if (j.categories) setCategories(j.categories);
      if (j.budgets) setBudgets(j.budgets);
      if (j.accounts) setAccounts(j.accounts);
      if (j.rules) setRules(j.rules);
      if (j.txs) { await db.putTxs(j.txs); setTxs(await db.allTx()); }
      setDocs(await db.allDocs());
      if (j.store) {
        for (const [k, v] of Object.entries(j.store)) if (!BACKUP_SKIP.test(k)) try { localStorage.setItem(k, v); } catch {}
        const ds = j.devSizes && typeof j.devSizes === "object" ? Object.entries(j.devSizes).filter(([k, v]) => DEV_SIZE_KEYS.includes(k) && typeof v === "string") : [];
        // v0.99.102: nur fragen, wenn die Größen von einem ANDEREN Gerätetyp stammen und sich wirklich unterscheiden – vom selben Gerätetyp still übernehmen
        const diff = ds.filter(([k, v]) => localStorage.getItem(k) !== v);
        const same = !j.devFrom || j.devFrom === devLabel();
        if (diff.length && (same || (await uiAsk(`Das Backup enthält Schrift- und Button-Größen vom ${j.devFrom}.\n\nAuch auf diesem Gerät (${devLabel()}) übernehmen?\n\nOK = übernehmen\nAbbrechen = Größen dieses Geräts behalten`)))) for (const [k, v] of diff) try { localStorage.setItem(k, v); } catch {}
        notify(`${n} Dokumente + Einstellungen, Rechnungen, Kunden importiert – App wird neu geladen`);
        setTimeout(() => location.reload(), 1200); return;
      }
      notify(`${n} Dokumente importiert`);
    } catch (e) { notify("Import fehlgeschlagen: " + e.message); }
    finally { setBusy(false); }
  }

  const sections = {
    "darstellung": <><SetSec id="darstellung" title="Darstellung">
        <IpadPortraitSetting />
        <TabbarSetting />
        <CmpSetting />
        <StmtZoomSetting />
        <StmtColorSetting />
        <JDetailSetting />
        <JStripSetting />
        <NavBadgeSetting />
        <DockSetting />
        <NewMarkSetting />
        <small className="muted block tbsethead">Tag- und Nachtmodus</small>
        <div className="themeopts" role="radiogroup" aria-label="Tag- und Nachtmodus">
          {[["auto", "💻", "Automatisch", "wie das Gerät"], ["zeit", "🕖", "Nach Uhrzeit", `Tag ${DAY_FROM}–${DAY_TO} Uhr`], ["light", "☀️", "Tag", "immer hell"], ["dark", "🌙", "Nacht", "immer dunkel"]].map(([k, i, t, sub]) => (
            <button key={k} role="radio" aria-checked={themeMode === k} className={themeMode === k ? "on" : ""} onClick={() => setThemeMode(k)}>
              <span>{i}</span><b>{t}</b><small>{sub}</small>
            </button>
          ))}
        </div>

      </SetSec></>,
    "design": <><SetSec id="design" title="Design"><DesignSettings design={design} setDesign={setDesign} theme={theme} /></SetSec></>,
    "applock": <><SetSec id="applock" title="App-Sperre">
        <AppLockSettings notify={notify} />
      </SetSec></>,
    "datenschutz": <><SetSec id="datenschutz" title="Datenschutz">
        <label className="switchrow">
          <span><b>Geldbeträge anzeigen</b><small className="muted block">Aus = alle Beträge werden als „€ •••“ verdeckt (z. B. wenn jemand mitschaut). Schnell umschalten auch mit dem Augen-Symbol oben rechts.</small></span>
          <input type="checkbox" className="switch" checked={!hideAmounts} onChange={(e) => setHideAmounts(!e.target.checked)} />
        </label>
        <details className="privnote"><summary>Welche Daten verlassen dieses Gerät?</summary>
          <ul className="small muted">
            <li><b>KI-Auslesen:</b> Das Dokument bzw. der Kontoauszug geht an deinen Server ({NAS.nasApiOn() ? "NAS" : "Vercel"}) und von dort an Claude (Anthropic) – nur, wenn du etwas auslesen lässt.</li>
            <li><b>Adresssuche:</b> Was du in ein Adressfeld tippst, geht an photon.komoot.io; eine eingegebene Postleitzahl an api.zippopotam.us (Ort vorschlagen).</li>
            <li><b>Schrift:</b> Die Schriftarten liegen in der App selbst – es wird nichts von Google geladen.</li>
            <li><b>Wechselkurse und Firmenlogos:</b> werden bei Bedarf über deinen Server abgefragt (Währung bzw. Firmenname).</li>
            <li><b>Abgleich:</b> je nach Einstellung mit deiner NAS oder – verschlüsselt – mit deinem Cloud-Speicher.</li>
          </ul>
        </details>
      </SetSec></>,
    "watch": <><SetSec id="watch" title="Überwachter Ordner"><FolderWatchSettings /></SetSec></>,
    "import": <><SetSec id="import" title="Umsätze importieren">
        <p className="muted small">Kontoauszüge von Banken, Brokern & Co.: CSV · Excel · CAMT · MT940 · OFX · QIF · JSON · Finanzguru · PDF/Foto (per Claude). Doppelte Buchungen werden übersprungen, Kontostände übernommen.</p>
        <input ref={impRef} type="file" accept={IMPORT_ACCEPT} hidden onChange={async (e) => {
          const f = e.target.files[0]; e.target.value = ""; if (!f) return;
          try { setImp({ file: f, result: await parseFile(f, ls.get("mappings", {})) }); } catch (err) { notify("Datei nicht lesbar: " + err.message); }
        }} />
        <button className="btn primary" onClick={() => impRef.current.click()}>⬆︎ Datei auswählen …</button>
        {imp && <ImportSheet imp={imp} accounts={accounts} setAccounts={setAccounts} importTxs={importTxs} token={token} notify={notify} onClose={() => setImp(null)} />}
      </SetSec></>,
    "nav-tabs": <><NavSettings part="tabs" nav={nav} setNav={setNav} accounts={accounts} setAccounts={setAccounts} txs={txs} deleteAccount={deleteAccount} notify={notify} /></>,
    "info": <><SetSec id="info" title="Info & Versionen"><InfoSection /></SetSec></>,
    "nav-mob": <><SetSec id="nav-mob" title="Handy-Menü">
        <p className="muted small">Gilt fürs iPhone: welche Reiter in der Leiste unten stehen und wie sie in <b>Privat</b>, <b>Firma</b> und <b>Mehr</b> sortiert sind. Am Griff <b>⠿</b> ziehen – auch von einem Bereich in einen anderen – oder über <b>⋯</b> verschieben und ausblenden. Direkt am iPhone geht das auch über „⇄ Anordnen“ in Privat, Firma oder Mehr.</p>
        <MobNavEditor nav={nav} setNav={setNav} notify={notify} />
      </SetSec></>,
    "nav-accounts": <><NavSettings part="accounts" nav={nav} setNav={setNav} accounts={accounts} setAccounts={setAccounts} txs={txs} deleteAccount={deleteAccount} notify={notify} /></>,
    "budgets": <><SetSec id="budgets" title="Budgets pro Monat">
        <p className="muted small">Leer lassen = kein Budget. Ausgaben werden nach Dokumentdatum gezählt.</p>
        {categories.filter((c) => c !== "Sonstiges").map((c) => (
          <div key={c} className="budrow">
            <span>{c}</span>
            <AmtInput placeholder="€" value={budgets[c]} nullAs={undefined} onChange={(n) => setBudgets({ ...budgets, [c]: n })} />
          </div>
        ))}
      </SetSec></>,
    "meinedaten": <><SetSec id="meinedaten" title="Meine Daten">
        <label>Name<input value={me.name} onChange={(e) => setMe({ ...me, name: e.target.value })} /></label>
        <label>Firma (für die Trennung Privat/Firma)<input value={me.company || ""} placeholder="z. B. Mustermann e.U." onChange={(e) => setMe({ ...me, company: e.target.value })} /></label>
        <small className="muted block">Dokumente, die an deine Firma gehen oder betrieblich sind, ordnet Claude automatisch „🏢 Firma“ zu – änderbar im Dokument.</small>
        <AddressText label="Adresse" value={me.address || ""} onChange={(a, n) => setMe({ ...me, address: a, city: n.city || me.city })} />
      </SetSec></>,
    "rechnungen": <><SetSec id="rechnungen" title="Rechnungen"><InvoiceSettings me={me} /></SetSec></>,
    "rechnungsdesign": <><SetSec id="rechnungsdesign" title="Rechnungsdesign"><InvoiceDesignSettings /></SetSec></>,
    "mahnwesen": <><SetSec id="mahnwesen" title="Mahnungen"><DunningSettings /></SetSec></>,
    "artikel": <><SetSec id="artikel" title="Artikel"><ArticleSettings /></SetSec></>,
    "kontaktarten": <><SetSec id="kontaktarten" title="Kunden – Kategorien"><ContactTypeSettings /></SetSec></>,
    "bereiche": <><SetSec id="bereiche" title="Privat, Firma & Bereiche"><AreaSettings /></SetSec></>,
    "doccats": <><DocNavSettings part="cats" nav={nav} setNav={setNav} docs={docs.filter((d) => !d.deletedAt)} renameCategory={renameCategory} deleteCategory={deleteCategory} notify={notify} /></>,
    "docgroups": <><DocNavSettings nav={nav} setNav={setNav} docs={docs.filter((d) => !d.deletedAt)} renameCategory={renameCategory} deleteCategory={deleteCategory} notify={notify} /></>,
    "rules": <>{!!rules.length && (
        <SetSec id="rules" title={`Kategorie-Regeln (${rules.length})`}>
          {rules.map((r) => (
            <div key={r.match} className="frow">
              <div className="grow"><b className="small">„{r.match}“</b><small className="muted block">→ {r.category}</small></div>
              <button className="link red" onClick={() => setRules(rules.filter((x) => x.match !== r.match))}>✕</button>
            </div>
          ))}
        </SetSec>
      )}</>,
    "trash": <><SetSec id="trash" title={`Papierkorb (${trash.length})`}>
        <div className="trashbar">
          <p className="muted small grow">Wird nach {TRASH_DAYS} Tagen automatisch geleert – außer Dokumente mit laufender Aufbewahrungsfrist.</p>
          {!!trash.length && <>
            <button className="btn" title="Alle wiederherstellen" onClick={async () => { for (const d of trash) await saveDoc({ ...d, deletedAt: null }); notify(`${trash.length} Dokument(e) wiederhergestellt`); }}>↺ Alle</button>
            <button className="btn danger trashall" title="Papierkorb leeren – alles endgültig löschen"
              onClick={async () => { if (!(await uiAsk(`Papierkorb leeren? ${trash.length} Dokument(e) werden endgültig gelöscht.`))) return; await purgeMany(trash.map((d) => d.id)); }}>
              <IcoTrash /> Leeren</button>
          </>}
        </div>
        <ul className="list">
          {trash.map((d) => (
            <li key={d.id} className="static">
              <div className="row1"><span>{d.title}</span>{(rtDocEnd(d) || "") >= todayISO() && <small className="muted">🔒 bis {fmtDate(rtDocEnd(d))}</small>}</div>
              <div className="actions" style={{ margin: "6px 0 0" }}>
                <button className="btn" onClick={() => saveDoc({ ...d, deletedAt: null })}>Wiederherstellen</button>
                <button className="btn danger" onClick={async () => (await uiAsk("Endgültig löschen?")) && purgeDoc(d.id)}>Endgültig löschen</button>
              </div>
            </li>
          ))}
        </ul>
      </SetSec>
      <SetSec id="dups" title="Duplikaterkennung"><DupSettings docs={docs} saveDoc={saveDoc} notify={notify} /></SetSec>
      <SetSec id="retain" title="Aufbewahrungspflicht & Löschschutz"><RtSettings docs={docs} purgeMany={purgeMany} notify={notify} /></SetSec></>,
    "backup": <><SetSec id="backup" title="Datensicherung">
        <BackupTop notify={notify}>
        <section className="bkcard">
          <h4>Verschlüsseltes Backup</h4>
          {NAS.nasOn() && <p className="muted small bkline">Mit NAS sichert der Server (Karte oben). Dieses Backup brauchst du nur noch für einen Umzug oder als zusätzliche Kopie – am besten „ohne Dateien“.</p>}
          <div className="actions">
            <button className={"btn bkpress" + (bkOpen ? " on" : "")} disabled={busy} onClick={() => setBkOpen(true)}>🔐 Backup speichern</button>
            <button className="btn" disabled={busy} onClick={() => importRef.current.click()}>🔓 Backup wiederherstellen</button>
          </div>
          {bkFile && <div className="bkimp">
            <b>🔒 „{bkFile.name}“ ist verschlüsselt</b>
            <label>Passwort<PwInput show={bkShow} setShow={setBkShow} autoFocus value={bkImpPw} onChange={(e) => setBkImpPw(e.target.value)} onKeyDown={(e) => e.key === "Enter" && bkImpPw && importBackup(bkFile, bkImpPw)} /></label>
            <div className="actions"><button className="btn primary" disabled={busy || !bkImpPw} onClick={() => importBackup(bkFile, bkImpPw)}>Entschlüsseln &amp; importieren</button><button className="link" onClick={() => { setBkFile(null); setBkImpPw(""); }}>Abbrechen</button></div>
          </div>}
          <p className="muted small">Das Backup wird AES-256 verschlüsselt gespeichert (.json) und enthält <b>alle Dokumente samt Dateien, Umsätze, Konten, Rechnungen, Kunden, Artikel, Kassabuch, Lager, Verträge, Firmendaten und Einstellungen</b>. Nur mit dem richtigen Passwort wiederherstellbar. Regelmäßig sichern (z. B. in iCloud Drive) – darüber auch auf ein anderes Gerät übertragen.</p>
          <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={(e) => { e.target.files[0] && importBackup(e.target.files[0]); e.target.value = ""; }} />
        </section>
        <section className="bkcard">
          <h4>Automatische Backups</h4>
          {NAS.nasOn() && <p className="muted small bkline"><b>Mit NAS ausgeschaltet:</b> Die NAS sichert jede Nacht selbst. Am Gerät werden keine automatischen Sicherungen mehr angelegt; „Jetzt sichern“ geht weiterhin.</p>}
          <label className="bklabel">Intervall</label>
          <PickMenu click icon="🔄" label={AB_INTERVALS.find(([k]) => k === abIv)?.[1] || "Aus"} title="Intervall" items={AB_INTERVALS.map(([k, l, sub]) => ({ k, title: l, sub, on: abIv === k, run: () => setAbIv(k) }))} />
          <p className="muted small bkline">Letztes Auto-Backup: <b>{fmtStamp(ls.get("lastAutoBackup", ""))}</b>{abIv === "aus" ? " (deaktiviert)" : ""}{abCount != null ? ` · ${abCount} von ${AB_MAX} gespeichert` : ""}</p>
          <p className="muted small bkline">Letztes externes Backup: <b>{fmtStamp(ls.get("lastExtBackup", ""))}</b>{NAS.nasOn() ? null : (() => { const l = ls.get("lastExtBackup", ""); const d = l ? Math.floor((Date.now() - new Date(l)) / 864e5) : null; return d == null ? <span className="red"> – bitte bald sichern</span> : d > 30 ? <span className="red"> – vor {d} Tagen</span> : null; })()}</p>
          <div className="actions">
            <button className={"btn bkpress" + (abBusy ? " on" : "")} disabled={abBusy} onClick={async () => { setAbBusy(true); try { await createAutoBackup("manuell"); notify(hasDisk ? (dkCfg().on ? "Sicherung in der App und im Backup-Ordner erstellt" : "Sicherung in der App erstellt") : "Sicherung im Browser erstellt"); } catch (e) { notify("Sicherung fehlgeschlagen: " + e.message); } finally { setAbBusy(false); } }}>{abBusy ? "⏳ Sichere …" : "💾 Jetzt sichern"}</button>
            <button className="btn" onClick={() => setAbOpen(true)}>📋 Auto-Backups verwalten</button>
          </div>
          <p className="muted small">{hasDisk ? <>Auto-Backups werden in der App gespeichert (rotierend max. {AB_MAX} Stück) und – wenn unten eingeschaltet – zusätzlich als Datei im Backup-Ordner auf der Festplatte, dort auf Wunsch mit allen PDFs und Fotos.</> : <>Auto-Backups werden im Browser gespeichert (rotierend max. {AB_MAX} Stück). Das schützt vor versehentlichem Datenverlust in FinDocu, aber nicht vor dem Löschen der Website-Daten oder einem Geräteverlust – erstelle daher zusätzlich regelmäßig externe Backups. Die Original-Dateien (PDFs, Fotos) sind nur im externen Backup enthalten.</>}</p>
        </section>
        {hasDisk && <DiskBackupCard notify={notify} ver={abVer} onRestore={(f) => importBackup(f)} />}
        {hasDisk ? <DiskUsageCard docs={docs.length} txs={txs.length} ver={abVer} /> : <section className="bkcard">
          <h4>Speicherverbrauch (Browser)</h4>
          {quota ? <>
            <div className="bkbar"><i style={{ width: Math.max(1, Math.min(100, (quota.usage / quota.quota) * 100)) + "%" }} /></div>
            <p className="muted small bkline">Genutzt: <b>{fmtSize(quota.usage || 0)}</b> von ca. {quota.quota >= 1073741824 ? (quota.quota / 1073741824).toLocaleString("de-AT", { maximumFractionDigits: 1 }) + " GB" : fmtSize(quota.quota)} (IndexedDB)</p>
          </> : <p className="muted small">Speicherangaben werden von diesem Browser nicht unterstützt.</p>}
          <p className="muted small bkline">{docs.length} Dokumente · {txs.length} Umsätze</p>
          <p className="muted small bkline">Dauerhafter Speicher: {persist ? <b className="ok">✓ aktiv – der Browser löscht die Daten nicht von selbst</b> : <><b>nicht aktiv</b> <button className="link" onClick={async () => { const ok = await navigator.storage?.persist?.(); setPersist(!!ok); notify(ok ? "Dauerhafter Speicher aktiviert" : "Der Browser hat dauerhaften Speicher abgelehnt – am iPhone hilft „Zum Home-Bildschirm“"); }}>aktivieren</button></>}</p>
          {NAS.nasOn() ? <p className="muted small">Dokumente, Dateien und alle Daten liegen auf der NAS. In diesem Browser liegt nur eine Arbeitskopie der Daten (ohne die Dateien) – sie wird beim Start mit der NAS abgeglichen.</p>
            : <p className="muted small">Dokumente, Dateien und Umsätze sowie Einstellungen und Listen (Rechnungen, Kunden, Kassabuch …) liegen nur in diesem Browser auf diesem Gerät.</p>}
        </section>}
        </BackupTop>
        <SettingsTransfer notify={notify} />
        <WipeAll docs={docs.length} txs={txs.length} />
        {bkOpen && <Win id="bksave" onClose={() => setBkOpen(false)} small dirty={!!(bkPw || bkPw2)}>
          <div className="panelhead"><b>🔐 Backup speichern</b><button className="btn primary" disabled={busy || !bkOk} onClick={exportBackup}>{busy ? "⏳ …" : "Speichern"}</button><XBtn /></div>
          <p className="muted small">AES-256-GCM, Schlüssel per PBKDF2 mit SHA-256 ({BK_ITER.toLocaleString("de-AT")} Durchläufe) aus deinem Passwort. Ohne Passwort kann niemand – auch nicht FinDocu – das Backup öffnen. <b>Passwort nicht vergessen!</b></p>
          {!bkPlain && <div className="grid2">
            <label>Passwort (mind. 8 Zeichen)<PwInput show={bkShow} setShow={setBkShow} autoFocus autoComplete="new-password" value={bkPw} onChange={(e) => setBkPw(e.target.value)} /></label>
            <label>Passwort wiederholen<PwInput show={bkShow} setShow={setBkShow} autoComplete="new-password" value={bkPw2} onChange={(e) => setBkPw2(e.target.value)} onKeyDown={(e) => e.key === "Enter" && bkOk && exportBackup()} /></label>
          </div>}
          {!bkPlain && bkPw2 && bkPw !== bkPw2 && <small className="red block">Passwörter stimmen nicht überein</small>}
          {!bkPlain && bkPw2 && bkPw === bkPw2 && <small className={"block " + (bkPw.length >= 8 ? "ok" : "warnc")}>{bkPw.length >= 8 ? "✓ Passwörter stimmen überein" : "Passwörter gleich – aber mindestens 8 Zeichen nötig"}</small>}
          <label className="check"><input type="checkbox" checked={bkPlain} onChange={(e) => setBkPlain(e.target.checked)} /> Ohne Verschlüsselung speichern (nicht empfohlen)</label>
        </Win>}
        {abOpen && <AutoBackupWin notify={notify} onClose={() => setAbOpen(false)} onRestore={(f) => { setAbOpen(false); importBackup(f); }} />}
      </SetSec></>,
    "fbicons": <><SetSec id="fbicons" title="Fahrtenbuch – Symbole"><FbIconSettings /></SetSec></>,
    "verbindung": <><SetSec id="verbindung" title="Verbindung">
        <AppUpdateCard />
        {NAS.nasApiOn() && <p className="small">🗄️ KI-Auswertung, Kurse und Kalender-Abo laufen über deine NAS ({NAS.nasCfg().url}). Der Claude-Schlüssel liegt dort in der docker-compose.yml. Der App-Token wird dafür nicht gebraucht.</p>}
        <label>App-Token (wie APP_TOKEN in Vercel)
          <input type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="geheimes Passwort" />
        </label>
        <button className="btn" onClick={async () => {
          try {
            const r = await fetch("/api/health", { headers: { "x-app-token": token } });
            const j = await r.json();
            setHealth(j);
          } catch (e) { setHealth({ error: "Server nicht erreichbar (" + e.message + ")" }); }
        }}>🔌 Verbindung prüfen</button>
        {health && (
          <div className="healthbox">
            {health.error ? <p className="red">✕ {health.error}</p> : health.nas ? <>
              {health.tokenOk && <p className={health.claudeKey ? "ok" : "red"}>{health.claudeKey ? "✓ NAS-Server " + health.version + " – Claude-Schlüssel ist hinterlegt (" + health.model + ")" : "✕ ANTHROPIC_API_KEY fehlt auf der NAS – in docker-compose.yml eintragen und Container neu starten"}</p>}
              <p className={health.tokenOk ? "ok" : "red"}>{health.tokenOk ? "✓ Gerät ist an der NAS angemeldet" : "✕ Nicht angemeldet – unter Backup → Eigener Server (NAS) anmelden"}</p>
            </> : <>
              {health.tokenOk && <p className={health.key ? "ok" : "red"}>{health.key ? `✓ Claude-API-Key ist ${srvWo()} hinterlegt` : `✕ ANTHROPIC_API_KEY fehlt ${srvWo()}`}</p>}
              <p className={health.tokenOk ? "ok" : "red"}>{!health.tokenRequired ? "⚠︎ Kein APP_TOKEN gesetzt – jeder mit der URL könnte deinen Key nutzen" : health.tokenOk ? "✓ App-Token stimmt" : "✕ App-Token stimmt nicht mit APP_TOKEN in Vercel überein"}</p>
              {((health.tokenOk && !health.key) || (health.tokenRequired && !health.tokenOk)) && <p className="muted small">{NAS.nasApiOn() ? "Mit NAS: den Schlüssel in der Datei docker-compose.yml auf der NAS eintragen (ANTHROPIC_API_KEY) und das Projekt im Container Manager neu erstellen." : "Vercel → Projekt → Settings → Environment Variables eintragen, danach unter Deployments → ⋯ → Redeploy (neue Variablen gelten erst nach einem neuen Deployment)."}</p>}
            </>}
          </div>
        )}
      </SetSec></>
  };
  if (only) return <div className="settings onlysec">{sections[only]}</div>;
  const order = mergeOrder(secOrder, SET_IDS).filter((id) => id !== "backup");
  if (phoneSet || appleSplit) {
    const titleOf = (id) => React.Children.toArray(sections[id]?.props?.children)[0]?.props?.title || SET_TITLES[id] || id;
    if (!appleSplit && drill && sections[drill]) return (
      <SetCtx.Provider value={{ order, collapsed: [], dnd: secDnd, toggle: () => {} }}>
        <div className="settings setdrill">
          <div className="docsubbar"><button className="navback" data-fback="1" onClick={() => setDrill("")}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg><span>Einstellungen</span></button></div>
          <h2 className="setdrilltitle">{titleOf(drill)}</h2>
          {sections[drill]}
        </div>
      </SetCtx.Provider>);
    const show = order.filter((id) => id !== "rules" || rules.length);
    const groups = SET_GROUPS.map(([g, ids]) => [g, show.filter((id) => ids.includes(id))]).filter(([, l]) => l.length);
    const rest = show.filter((id) => !SET_GROUPS.some(([, ids]) => ids.includes(id)));
    if (rest.length) groups.push(["Weitere", rest]);
    const cur = appleSplit ? (sections[drill] ? drill : show[0]) : "";
    const listEl = (<div className="settings setlist">
      {groups.map(([g, ids]) => <section key={g}><h4 className="setgrouph">{g}</h4>
        <div className="setgroup">{ids.map((id) => (
          <button key={id} className={"setrow" + (cur === id ? " on" : "")} onClick={() => { setDrill(id); window.scrollTo(0, 0); document.querySelector(".fitscroll,.main")?.scrollTo?.(0, 0); }}>
            <span className="setico" aria-hidden="true">{SET_ICONS[id] || "⚙️"}</span><span className="grow">{titleOf(id)}</span>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
          </button>))}</div></section>)}
      <p className="muted small appver">FinDocu Version {APP_VER}</p>
    </div>);
    if (!appleSplit) return listEl;
    return (<div className="setsplit">
      {listEl}
      <SetCtx.Provider value={{ order, collapsed: [], dnd: secDnd, toggle: () => {} }}>
        <div className="settings setdrill" key={cur}>
          <h2 className="setdrilltitle">{titleOf(cur)}</h2>
          {sections[cur]}
        </div>
      </SetCtx.Provider>
    </div>);
  }
  const ctx = { order, collapsed: secClosed, dnd: secDnd,
    toggle: (id) => setSecClosed((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id])) };
  const allClosed = order.every((id) => secClosed.includes(id));
  return (
    <SetCtx.Provider value={ctx}>
    <div className="settings" data-sec-list={"s|" + order.length}>


      <div className="secbar">
        <small className="muted">Bereiche am Griff ⠿ ziehen zum Sortieren · Titel antippen zum Auf-/Zuklappen</small>
        <button className="link" onClick={() => setSecClosed(allClosed ? [] : order)}>{allClosed ? "Alle aufklappen" : "Alle zuklappen"}</button>
      </div>
      {order.map((id) => <React.Fragment key={id}>{sections[id]}</React.Fragment>)}
      <p className="muted small appver">FinDocu Version {APP_VER}</p>
      {secDnd.lineAt("sec", "s", order.length) && <div className="dropline" />}
      {secDnd.ghost}
    </div>
    </SetCtx.Provider>
  );
}
function FontPicker({ design, pick }) {
  useEffect(() => { loadFonts(APP_FONTS.map((f) => f[0]), "font-preview"); return () => document.getElementById("font-preview")?.remove(); }, []);
  const cur = design.font || "", head = design.fontHead || "same";
  const card = (id, name, fam, group, on, onClick) => (
    <button key={id || "stil"} type="button" className={"fontcard" + (on ? " on" : "")} aria-pressed={on} onClick={onClick}>
      <span className="fontpv" style={{ fontFamily: fam }}><b>Ag</b><span>Konten € 1.284,50</span></span>
      <b className="one">{name}</b><small className="muted">{group}</small>
    </button>);
  return (<>
    <div className="fontgrid">
      {card("", "Wie Stil", undefined, "Standard", !cur, () => pick("font", ""))}
      {APP_FONTS.map(([id, name, fam, , g]) => card(id, name, fam, g, cur === id, () => pick("font", id)))}
    </div>
    <label className="fontheadsel">Überschriften
      <PSelect value={head} onChange={(e) => pick("fontHead", e.target.value)}>
        <option value="same">wie Text</option>
        {APP_FONTS.map(([id, name, , , g]) => <option key={id} value={id}>{name} ({g})</option>)}
      </PSelect>
    </label>
    <p className="muted small">„Wie Stil“ nimmt die Schrift des gewählten Stils. Outfit und System sind eingebaut; die anderen werden beim ersten Mal von Google Fonts geladen (Internet nötig, danach vom Browser zwischengespeichert). Ohne Internet wird eine ähnliche Systemschrift verwendet.</p>
  </>);
}
function StylePicker({ value, onPick }) {
  return (<div className="stylegrid">{UI_STYLES.map(([k, name, sub, , p]) => (
    <button key={k} type="button" className={"stylecard" + ((value || "klassisch") === k ? " on" : "")} onClick={() => onPick(k)} aria-pressed={(value || "klassisch") === k}>
      <span className="stylepv" style={{ background: p.bg, fontFamily: p.font + ",system-ui,sans-serif" }}>
        <span className="stylepvt" style={{ color: p.big ? "#fff" : p.bg.startsWith("#0") || p.bg.includes("070a1a") || p.bg.includes("gradient(140") ? "#fff" : p.txt, fontSize: p.big ? 15 : 13 }}>Konten</span>
        <span className="stylepvc" style={{ background: p.card, color: p.txt, borderRadius: p.r, border: p.bd || "0", borderTop: p.bt || p.bd || "0", boxShadow: p.sh || "none", backdropFilter: k === "glas" ? "blur(6px)" : undefined }}>
          <small style={{ opacity: .7 }}>Gesamt</small><b>€ 84.883</b></span>
        <span className="stylepvchip" style={{ background: p.acc, color: k === "glas" ? "#7b3fe4" : k === "kontrast" ? "#000" : "#fff", borderRadius: typeof p.r === "number" ? Math.max(4, p.r) : 12, border: k === "brutal" ? "2px solid #111" : 0 }}>Alle</span>
      </span>
      <b>{name}</b><small className="muted">{sub}</small>
    </button>))}</div>);
}
const fbCol = (st, k) => st[k]?.color || fbSlot(k)[3];

export { Settings };
