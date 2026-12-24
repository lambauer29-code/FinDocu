// v1.5.0: aus App.jsx ausgelagert – wird erst geladen, wenn dieser Bereich geöffnet wird (schnellerer Start).
// Erzeugt mit dem Aufteil-Werkzeug; der Inhalt ist unverändert aus App.jsx übernommen.
import { createPortal } from "react-dom";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { parseReceiptQR, pastOrToday } from "../receipt.js";
import { saveBlob, downloadCsv, downloadXlsx } from "../exports.js";
import { hasDisk, isMacApp } from "../platform.js";
import { Bar, CalSyncSheet, ChipBar, CodeScanWin, ColRow, ColTable, DocPreview, DropField, ExportMenu, FB_EMPTY, FB_EXP, FbIco, FitScroll, IcoCalSync, IcoEdit, IcoEye, IcoPrint, IcoShare, IcoTrash, ImportBar, LineChart, MenuCancel, MiniBars, PALETTE, PSelect, SORT_NEW, SearchBox, SidePreview, SortCtl, Win, XBtn, addMon, amtStr, daysUntil, downloadIcs, fbPdf, fbSheets, fbSlot, fileSafe, fmtDate, fmtMoney, iconFromFile, isElec, kindIcon, ls, mGroup, monthLabel, norm, parseAmt, pct, permWhere, printDoc, pushCalendar, shareDocs, sortList, tintOf, todayISO, uiAlert, uiAsk, uid, unitOf, useCols, useIconStore, useLsState, useProgressiveAuto, useSortState } from "../App.jsx";

const ENERGY = ["Super 95", "Super 98", "Diesel", "Strom (kWh)", "Autogas (LPG)", "CNG"];
const FUELS = ["Super 95", "Super 98", "Diesel", "Hybrid (Benzin)", "Hybrid (Diesel)", "Plug-in-Hybrid (Benzin)", "Plug-in-Hybrid (Diesel)", "Strom (kWh)", "Autogas (LPG)", "CNG"];
const vehHasFuel = (v) => !/^Strom/.test(v?.fuel || "");
const vehHasPlug = (v) => /Plug-in|^Strom/.test(v?.fuel || "");
const vehDefFuel = (v) => { const f = v?.fuel || "Super 95"; return /^Strom/.test(f) ? "Strom (kWh)" : /Diesel/.test(f) ? "Diesel" : /Hybrid/.test(f) ? "Super 95" : f; };
const ecFuel = (f) => (/Diesel/.test(f) ? "DIE" : /CNG/.test(f) ? "GAS" : "SUP");
const FB_ICON = { fuel: "⛽", expense: "🧾", trip: "🛣️" };
const VEH_ICONS = ["🚗", "🚙", "🚐", "🛻", "🏍️", "🛵", "🚚", "⚡"];
const kmFmt = (v) => (v == null || isNaN(v) ? "—" : Math.round(v).toLocaleString("de-AT") + " km");

function consOf(fuel) {
  const cons = []; let lastFull = null, acc = 0;
  for (const f of fuel) {
    if (lastFull != null) acc += +f.liters || 0;
    if (f.full) { if (lastFull != null && f.km > lastFull.km && acc > 0) cons.push({ date: f.date, km: f.km, v: (acc / (f.km - lastFull.km)) * 100, dist: f.km - lastFull.km }); lastFull = f; acc = 0; }
  }
  const dist = cons.reduce((s, c) => s + c.dist, 0);
  return { cons, avg: dist ? (cons.reduce((s, c) => s + (c.v * c.dist) / 100, 0) / dist) * 100 : null, last: cons[cons.length - 1]?.v ?? null };
}
function fbStats(v, entries) {
  const e = entries.filter((x) => x.vid === v.id);
  const kms = [+v.startKm || 0, ...e.map((x) => +(x.type === "trip" ? x.endKm : x.km) || 0)];
  const odo = Math.max(...kms);
  const fuel = e.filter((x) => x.type === "fuel" && +x.km).sort((a, b) => a.km - b.km || a.date.localeCompare(b.date));
  // Verbrauch nach Volltank-Methode – Kraftstoff und Strom getrennt (Hybrid / Plug-in)
  const liq = consOf(fuel.filter((x) => !isElec(x.fuel))), el = consOf(fuel.filter((x) => isElec(x.fuel)));
  const costs = e.filter((x) => x.type !== "trip").reduce((s, x) => s + (+x.total || 0), 0);
  const firstKm = Math.min(...kms);
  const perKm = odo > firstKm ? costs / (odo - firstKm) : null;
  return { odo, cons: liq.cons, avg: liq.avg, last: liq.last, consE: el.cons, avgE: el.avg, lastE: el.last, costs, perKm, e };
}

// Standort ermitteln und Tankstellen / Ladestationen / Ort abfragen
function getPos() {
  return new Promise((ok, fail) => {
    if (!navigator.geolocation) return fail(new Error("Standort wird von diesem Gerät nicht unterstützt"));
    navigator.geolocation.getCurrentPosition((p) => ok(p.coords), (e) => fail(new Error(e.code === 1 ? "Standortzugriff verweigert – " + permWhere(isMacApp ? "Ortungsdienste" : "Standort") + (hasDisk ? ". Alternativ den Ort eintippen." : "") : "Standort nicht verfügbar" + (hasDisk ? " – bitte den Ort eintippen" : ""))), { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  });
}
async function nearby(kind, extra = {}) {
  const c = await getPos();
  const qs = new URLSearchParams({ kind, lat: c.latitude.toFixed(5), lon: c.longitude.toFixed(5), ...extra });
  const r = await fetch("/api/nearby?" + qs, { headers: { "x-app-token": ls.get("appToken", "") } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
  return { ...j, lat: c.latitude, lon: c.longitude };
}

function FbEntryWin({ init, vehicles, accounts, txs = [], docs = [], onSave, onDelete, onClose, lastKm, fuelPrice, onScan, onUpload, onOpen }) {
  const [x, setX] = useState(() => ({ date: todayISO(), ...init, acct: init.txId ? "link" : init.acct || "none" }));
  const set = (p) => setX((o) => ({ ...o, ...p }));
  const v = vehicles.find((y) => y.id === x.vid) || vehicles[0];
  const isNew = !init.id;
  const t = x.type;
  const n = (k) => parseAmt(x[k]);
  const [near, setNear] = useState(null); // { busy, err, stations, source, kind }
  const [placeBusy, setPlaceBusy] = useState("");
  const [txQ, setTxQ] = useState("");
  const fileRef = useRef();
  const elec = isElec(x.fuel || vehDefFuel(v));
  // Tanken: aus zwei Werten den dritten berechnen
  const calc = (p, base) => {
    const o = { ...(base || x), ...p }, L = parseAmt(o.liters), P = parseAmt(o.price), T = parseAmt(o.total);
    if ("liters" in p || "price" in p) { if (L > 0 && P > 0) o.total = amtStr(L * P); }
    else if ("total" in p && T > 0) { if (P > 0) o.liters = amtStr(T / P); else if (L > 0) o.price = (T / L).toFixed(3).replace(".", ","); }
    return o;
  };
  const doc = x.docId ? docs.find((d) => d.id === x.docId) : null;
  // Beleg ausgelesen → Felder füllen
  const filled = useRef(null);
  useEffect(() => {
    if (!doc || doc.status !== "done" || filled.current === doc.id) return;
    filled.current = doc.id;
    setX((o) => {
      let p = { ...o };
      if (!o.total && doc.amount?.total) p.total = amtStr(doc.amount.total);
      if (!o.station && (doc.merchant || doc.sender)) p.station = doc.merchant || doc.sender;
      const d = doc.purchaseDate || doc.documentDate; if (d) p.date = pastOrToday(d, todayISO());
      if (o.type === "fuel") {
        const it = (doc.lineItems || []).find((i) => i.qty > 3 && i.unitPrice > 0.2 && i.unitPrice < 4) || (doc.lineItems || []).find((i) => /super|diesel|benzin|strom|kwh|lpg|cng/i.test(i.name));
        if (it) { if (!o.liters) p.liters = amtStr(it.qty); if (!o.price && it.unitPrice) p.price = String(it.unitPrice).replace(".", ","); if (!o.total) p.total = amtStr(it.total); }
      }
      return p;
    });
  }, [doc?.status, doc?.id]);
  const attach = async (file, opts = {}) => { set({ attName: file.name, attBusy: true }); const id = await onUpload(file, opts); set({ docId: id || null, attBusy: false }); };
  const [qrOpen, setQrOpen] = useState(false);
  const onQr = (text) => {
    setQrOpen(false);
    const q = parseReceiptQR(text);
    if (!q) return uiAlert("Kein Kassenbon-QR erkannt (RKSV/TSE). Tipp: Beleg stattdessen scannen – die KI liest ihn aus.");
    setX((o) => { const p = { ...o, receiptQr: q }; if (q.total != null) { if (o.type === "fuel") Object.assign(p, calc({ total: amtStr(q.total) }, p)); else p.total = amtStr(q.total); } if (q.date) p.date = pastOrToday(q.date, todayISO()); return p; });
  };
  const findNear = async () => {
    const kind = elec ? "charge" : "fuel";
    setNear({ busy: true, kind });
    try { const j = await nearby(kind, kind === "fuel" ? { fuel: ecFuel(x.fuel || vehDefFuel(v)) } : {}); setNear({ ...j, kind, busy: false }); }
    catch (e) { setNear({ kind, busy: false, err: e.message }); }
  };
  const pickStation = (s) => {
    let o = { ...x, station: s.name + (s.address ? ` · ${s.address}` : ""), lat: s.lat, lon: s.lon };
    if (s.price && !n("price")) o = calc({ price: String(s.price).replace(".", ",") }, o);
    setX(o); setNear(null);
  };
  const fillPlace = async (field) => {
    setPlaceBusy(field);
    try { const j = await nearby("place"); set({ [field]: j.city && j.street ? `${j.city}, ${j.street}` : j.label || j.city }); }
    catch (e) { uiAlert(e.message); } finally { setPlaceBusy(""); }
  };
  // passende Kontobuchungen (Ausgang, Betrag & Datum in der Nähe)
  const amt = n("total");
  const cands = useMemo(() => txs.filter((tx) => tx.amount < 0 && (!tx.fbId || tx.fbId === x.id || tx.id === x.txId))
    .map((tx) => ({ tx, score: (amt > 0 && Math.abs(-tx.amount - amt) < 0.01 ? 6 : amt > 0 && Math.abs(-tx.amount - amt) < 1 ? 2 : 0) + (Math.abs(new Date(tx.date) - new Date(x.date)) < 4 * 864e5 ? 3 : 0)
      + (/tank|omv|bp|shell|eni|avanti|jet|turm|diskont|a1|ionity|smatrics|wien energie|energie|garage|autohaus|öamtc|arbö|asfinag|park/i.test(tx.counterparty + " " + tx.purpose) ? 1 : 0) }))
    .filter(({ tx }) => !txQ || norm(`${tx.counterparty} ${tx.purpose} ${amtStr(-tx.amount)}`).includes(norm(txQ)))
    .sort((a, b) => b.score - a.score || b.tx.date.localeCompare(a.tx.date)).slice(0, txQ ? 30 : 8), [txs.length, amt, x.date, txQ, x.txId]);
  const linked = x.txId && txs.find((tx) => tx.id === x.txId);
  const ok = x.vid && x.date && (t === "trip" ? n("endKm") > n("startKm") && (x.to || "").trim() : t === "fuel" ? n("total") > 0 && n("liters") > 0 : n("total") > 0 && (x.cat || "").trim())
    && !(x.acct === "link" && !x.txId);
  const save = () => {
    if (!ok) return;
    const out = { ...x, id: x.id || uid() };
    delete out.attBusy;
    ["km", "startKm", "endKm"].forEach((k) => { if (out[k] !== undefined && out[k] !== "") out[k] = Math.round(parseAmt(out[k])); });
    ["liters", "price", "total"].forEach((k) => { if (out[k] !== undefined && out[k] !== "") out[k] = parseAmt(out[k]); });
    if (t === "fuel" && !out.fuel) out.fuel = vehDefFuel(v);
    onSave(out);
  };
  const title = { fuel: elec ? "Laden" : "Tanken", expense: "Ausgabe", trip: "Fahrt" }[t];
  const placeBtn = (f) => <button className="iconbtn fbgps" title="Aktuellen Ort einsetzen" aria-label="Aktuellen Ort einsetzen" disabled={!!placeBusy} onClick={() => fillPlace(f)}>{placeBusy === f ? <span className="spin" /> : "📍"}</button>;
  return (
    <Win dock="fb" tint={tintOf(vehicles.find((v) => v.id === x.vid) || "privat")} id={"fb-" + t} onClose={onClose} small>
      <div className="panelhead"><b>{t === "fuel" && elec ? "⚡" : FB_ICON[t]} {isNew ? title + " erfassen" : title}</b><XBtn /></div>
      {vehicles.length > 1 && <label>Fahrzeug<PSelect value={x.vid} onChange={(e) => set({ vid: e.target.value })}>{vehicles.map((y) => <option key={y.id} value={y.id}>{y.icon || "🚗"} {y.name}</option>)}</PSelect></label>}
      {t === "trip" ? (<>
        <div className="seg">{[["business", "💼 Geschäftlich"], ["private", "🏠 Privat"], ["commute", "🏭 Arbeitsweg"]].map(([k, l]) => <button key={k} className={x.purpose === k ? "on" : ""} onClick={() => set({ purpose: k })}>{l}</button>)}</div>
        <div className="grid2">
          <label>Datum<input type="date" value={x.date} max={todayISO()} onChange={(e) => set({ date: e.target.value })} /></label>
          <label>Uhrzeit<input type="time" value={x.time || ""} onChange={(e) => set({ time: e.target.value })} /></label>
          <label>Von<span className="fbinbtn"><input value={x.from || ""} placeholder="z. B. Linz" onChange={(e) => set({ from: e.target.value })} />{placeBtn("from")}</span></label>
          <label>Nach<span className="fbinbtn"><input value={x.to || ""} placeholder="z. B. Wels, Kunde Huber" onChange={(e) => set({ to: e.target.value })} />{placeBtn("to")}</span></label>
          <label>km-Stand Beginn<input inputMode="numeric" value={x.startKm ?? ""} onChange={(e) => set({ startKm: e.target.value })} /></label>
          <label>km-Stand Ende<input inputMode="numeric" value={x.endKm ?? ""} onChange={(e) => set({ endKm: e.target.value })} /></label>
        </div>
        <div className="fbkmhint">{n("endKm") > n("startKm") ? <b>{kmFmt(n("endKm") - n("startKm"))}</b> : <span className="muted">Strecke wird aus den km-Ständen berechnet</span>}
          {x.purpose === "business" && n("endKm") > n("startKm") && <span className="muted"> · Kilometergeld {fmtMoney((n("endKm") - n("startKm")) * +(ls.get("fbook", {}).settings?.kmRate ?? 0.5))}</span>}</div>
        <label>Zweck der Fahrt{x.purpose === "business" ? " (Pflicht fürs Finanzamt)" : ""}<input value={x.note || ""} placeholder="z. B. Montage bei Kunde, Materialeinkauf" onChange={(e) => set({ note: e.target.value })} /></label>
      </>) : (<>
        <div className="fbbeleg">
          {x.docId || x.attBusy ? (
            <div className="expatt">
              {doc?.thumb ? <img src={doc.thumb} alt="" /> : <span className="attpdf">📄</span>}
              <div className="grow"><b>{x.attBusy ? "Beleg wird hochgeladen …" : doc?.status === "processing" ? "KI liest den Beleg …" : doc?.status === "error" ? "Auslesen fehlgeschlagen" : "Beleg angehängt"}</b>
                <small className="muted block">{doc?.status === "done" ? (doc.merchant || doc.sender || doc.title) + (doc.amount?.total ? " · " + fmtMoney(doc.amount.total) : "") : x.attName || ""}</small></div>
              {doc?.status === "processing" && <span className="spin" />}
              {doc && <button className="btn sm" onClick={() => onOpen(doc.id)}>Öffnen</button>}
              <button className="iconbtn" title="Beleg entfernen" aria-label="Beleg entfernen" onClick={() => set({ docId: null, attName: "" })}>✕</button>
            </div>
          ) : (
            <div className="expscan">
              <button className="expbig" onClick={() => onScan((f, o) => attach(f, { ...o, scanned: true }))}><span className="expico">📷</span><b>Beleg scannen</b><small>KI liest Tankstelle, Liter, Preis & Betrag</small></button>
              <button className="expbig" onClick={() => setQrOpen(true)}><span className="expico">▦</span><b>QR-Code</b><small>Registrierkassen-QR (RKSV)</small></button>
              <button className="expbig" onClick={() => fileRef.current.click()}><span className="expico">🖼</span><b>Foto / PDF</b><small>aus Galerie oder Dateien</small></button>
              <input ref={fileRef} type="file" accept="image/*,application/pdf" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) attach(f); }} />
            </div>
          )}
        </div>
        <div className="grid2">
          <label>Datum<input type="date" value={x.date} max={todayISO()} onChange={(e) => set({ date: e.target.value })} /></label>
          <label>Kilometerstand<input inputMode="numeric" value={x.km ?? ""} placeholder={lastKm ? String(lastKm) : ""} onChange={(e) => set({ km: e.target.value })} /></label>
        </div>
        {t === "fuel" ? (<>
          <label>{vehHasPlug(v) && vehHasFuel(v) ? "Kraftstoff / Strom" : "Kraftstoff"}<PSelect value={x.fuel || vehDefFuel(v)} onChange={(e) => set({ fuel: e.target.value })}>{ENERGY.map((f) => <option key={f}>{f}</option>)}</PSelect></label>
          <div className="grid3">
            <label>Preis/{elec ? "kWh" : "Liter"}<input inputMode="decimal" value={x.price ?? ""} placeholder={fuelPrice ? String(fuelPrice).replace(".", ",") : elec ? "0,49" : "1,659"} onChange={(e) => setX(calc({ price: e.target.value }))} /></label>
            <label>{elec ? "kWh" : "Liter"}<input inputMode="decimal" value={x.liters ?? ""} onChange={(e) => setX(calc({ liters: e.target.value }))} /></label>
            <label>Gesamt €<input inputMode="decimal" value={x.total ?? ""} onChange={(e) => setX(calc({ total: e.target.value }))} /></label>
          </div>
          {(() => { const cap = elec ? v?.battery : v?.tank, q = n("liters"); if (!cap) return null;
            const over = q > cap * 1.05, pw = elec ? (+x.dc ? v.dcKw : v.acKw) : null;
            return <div className={"fbcap" + (over ? " warn" : "")}>
              <div className="kubar"><div style={{ width: Math.min(100, (q / cap) * 100 || 0) + "%", background: over ? "var(--red)" : "var(--acc)" }} /></div>
              <small>{elec ? "Akku" : "Tank"} max. {String(cap).replace(".", ",")} {elec ? "kWh" : "l"}{q > 0 ? ` · ${Math.round((q / cap) * 100)} % gefüllt` : ""}{over ? " – mehr als möglich, bitte prüfen" : ""}
                {elec && pw && q > 0 ? ` · Ladedauer ca. ${(() => { const h = q / pw; return h >= 1 ? `${Math.floor(h)} h ${Math.round((h % 1) * 60)} min` : `${Math.round(h * 60)} min`; })()} bei ${String(pw).replace(".", ",")} kW` : ""}</small>
              {elec && v.dcKw && <div className="seg sm fbacdc"><button className={!+x.dc ? "on" : ""} onClick={() => set({ dc: 0 })}>AC (Wallbox/Säule)</button><button className={+x.dc ? "on" : ""} onClick={() => set({ dc: 1 })}>DC (Schnelllader)</button></div>}
            </div>; })()}
          <label className="check"><input type="checkbox" checked={x.full ?? true} onChange={(e) => set({ full: e.target.checked })} /> {elec ? "Voll geladen" : "Vollgetankt"} (für die Verbrauchsberechnung)</label>
          <label>{elec ? "Ladestation" : "Tankstelle"}<span className="fbinbtn"><input value={x.station || ""} placeholder={elec ? "z. B. SMATRICS Linz" : "z. B. OMV Linz Süd"} onChange={(e) => set({ station: e.target.value })} />
            <button className="btn sm fbnear" disabled={near?.busy} onClick={findNear}>{near?.busy ? <span className="spin" /> : "📍"} In der Nähe</button></span></label>
          {near && !near.busy && (
            <div className="fbnearlist">
              {near.err ? <p className="warn small">{near.err}</p> : !near.stations?.length ? <p className="muted small">Keine {near.kind === "charge" ? "Ladestationen" : "Tankstellen"} im Umkreis von 3 km gefunden.</p> : near.stations.slice(0, 8).map((s, i) => (
                <div key={i} className="frow click" onClick={() => pickStation(s)}>
                  <span className="fbic fuel">{near.kind === "charge" ? "⚡" : "⛽"}</span>
                  <div className="grow"><b>{s.name}</b><small className="muted block">{[s.address, s.dist != null && (s.dist < 1 ? Math.round(s.dist * 1000) + " m" : s.dist.toFixed(1).replace(".", ",") + " km"), s.power && s.power, s.open === false && "geschlossen"].filter(Boolean).join(" · ")}</small></div>
                  {s.price ? <b>{String(s.price.toFixed(3)).replace(".", ",")} €</b> : null}
                </div>))}
              {near.source && <small className="muted">Quelle: {near.source}{near.source.startsWith("E-Control") ? " – Preise nur für die günstigsten gemeldeten Stationen" : ""}</small>}
            </div>
          )}
        </>) : (<>
          <div className="fbcats">{FB_EXP.map(([c, i]) => <button key={c} className={"chip" + (x.cat === c ? " on" : "")} onClick={() => set({ cat: c })}>{i} {c}</button>)}</div>
          <div className="grid2">
            <label>Betrag €<input inputMode="decimal" value={x.total ?? ""} onChange={(e) => set({ total: e.target.value })} /></label>
            <label>Werkstatt / Anbieter<input value={x.station || ""} onChange={(e) => set({ station: e.target.value })} /></label>
          </div>
        </>)}
        <label>Notiz<input value={x.note || ""} onChange={(e) => set({ note: e.target.value })} /></label>
        {accounts.length > 0 && (
          <div className="fbbook">
            <small className="muted">Konto</small>
            {linked && x.acct === "link" ? (
              <div className="frow fblinked"><span className="fbic">🏦</span><div className="grow"><b>{linked.counterparty || "Buchung"}</b><small className="muted block">{fmtDate(linked.date)} · {accounts.find((a) => a.id === linked.accountId)?.name || ""}</small></div>
                <b className="neg">{fmtMoney(linked.amount)}</b><button className="iconbtn" title="Verknüpfung lösen" aria-label="Verknüpfung lösen" onClick={() => set({ txId: null })}>✕</button></div>
            ) : (<>
              <div className="seg">{[["none", "Nicht buchen"], ["new", "Neu buchen"], ["link", "Vorhandene Buchung"]].map(([k, l]) => <button key={k} className={x.acct === k ? "on" : ""} onClick={() => set({ acct: k, bookAcc: x.bookAcc || ls.get("expAcc", "") || accounts[0].id })}>{l}</button>)}</div>
              {x.acct === "new" && <PSelect value={x.bookAcc} onChange={(e) => set({ bookAcc: e.target.value })}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.icon && a.icon !== "none" ? a.icon : kindIcon(a.kind)} {a.name}</option>)}</PSelect>}
              {x.acct === "link" && (
                <div className="fbtxpick">
                  <SearchBox value={txQ} placeholder="Buchung suchen – Name oder Betrag" onChange={setTxQ} />
                  {cands.map(({ tx, score }) => (
                    <div key={tx.id} className={"frow click" + (x.txId === tx.id ? " on" : "")} onClick={() => set({ txId: tx.id })}>
                      <span className={"txradio" + (x.txId === tx.id ? " on" : "")} />
                      <div className="grow"><b>{tx.counterparty || "Buchung"}{score >= 9 ? " ⭐" : ""}</b><small className="muted block">{fmtDate(tx.date)} · {accounts.find((a) => a.id === tx.accountId)?.name || ""}{tx.docId ? " · 📎" : ""}</small></div>
                      <b className="neg">{fmtMoney(tx.amount)}</b>
                    </div>))}
                  {!cands.length && <p className="muted small">Keine passenden Buchungen gefunden.</p>}
                </div>
              )}
            </>)}
          </div>
        )}
      </>)}
      <div className="row gap fbbtns">
        <button className="btn primary" disabled={!ok} onClick={save}>Speichern</button>
        {!isNew && <button className="btn danger" onClick={async () => { if ((await uiAsk("Eintrag löschen?"))) onDelete(x.id); }}>Löschen</button>}
      </div>
      {qrOpen && createPortal(<CodeScanWin title="Kassenbon-QR scannen" onClose={() => setQrOpen(false)} onResult={(code) => onQr(code)} />, document.querySelector(".app") || document.body)}
    </Win>
  );
}

function VehIcon({ v }) { return v?.iconImg ? <img className="vehimg" src={v.iconImg} alt="" /> : <>{v?.icon || "🚗"}</>; }
function VehicleWin({ init, onSave, onDelete, onClose }) {
  const [lib, setLib] = useLsState("vehIcons", []);
  const [addOpen, setAddOpen] = useState(false), [txt, setTxt] = useState("");
  const fileRef = useRef();
  const addEmoji = () => { const e2 = txt.trim(); if (!e2) return; if (!lib.some((x) => x.emoji === e2)) setLib((l) => [...l, { id: uid(), emoji: e2 }]); set({ icon: e2, iconImg: undefined }); setTxt(""); setAddOpen(false); };
  const [v, setV] = useState(() => ({ icon: "🚗", fuel: "Super 95", ...init }));
  const set = (p) => setV((o) => ({ ...o, ...p }));
  return (
    <Win id="fb-veh" onClose={onClose} small>
      <div className="panelhead"><b>{init.id ? "Fahrzeug bearbeiten" : "Fahrzeug hinzufügen"}</b><XBtn /></div>
      <div className="fbcats vehicons">
        {VEH_ICONS.map((i) => <button key={i} className={"chip" + (v.icon === i && !v.iconImg ? " on" : "")} onClick={() => set({ icon: i, iconImg: undefined })}>{i}</button>)}
        {lib.map((it) => (
          <span key={it.id} className="libwrap">
            <button className={"chip" + ((it.src ? v.iconImg === it.src : v.icon === it.emoji && !v.iconImg) ? " on" : "")} title="Eigenes Symbol"
              onClick={() => set(it.src ? { iconImg: it.src, icon: undefined } : { icon: it.emoji, iconImg: undefined })}>{it.src ? <img src={it.src} alt="" /> : it.emoji}</button>
            <button className="libdel" title="Aus Sammlung löschen" aria-label="Symbol löschen" onClick={() => setLib((l) => l.filter((x) => x.id !== it.id))}>×</button>
          </span>))}
        <button className={"chip" + (addOpen ? " on" : "")} title="Eigenes Symbol hinzufügen" aria-label="Eigenes Symbol hinzufügen" onClick={() => setAddOpen(!addOpen)}>＋</button>
      </div>
      {addOpen && (
        <div className="libadd vehadd">
          <input value={txt} maxLength={4} placeholder="Emoji, z. B. 🚜 🏎️ 🚲" onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addEmoji()} />
          <button className="btn sm" disabled={!txt.trim()} onClick={addEmoji}>Hinzufügen</button>
          <button className="btn sm" onClick={() => fileRef.current.click()}>🖼 Bild</button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files[0]; e.target.value = ""; if (!f) return;
            try { const src = await iconFromFile(f); if (!src) return; setLib((l) => [...l, { id: uid(), src }]); set({ iconImg: src, icon: undefined }); setAddOpen(false); } catch { uiAlert("Bild konnte nicht gelesen werden"); }
          }} />
        </div>
      )}
      <label>Name<input value={v.name || ""} autoFocus placeholder="z. B. Golf, Firmenauto" onChange={(e) => set({ name: e.target.value })} /></label>
      <div className="grid2">
        <label>Marke & Modell<input value={v.model || ""} placeholder="VW Golf 8" onChange={(e) => set({ model: e.target.value })} /></label>
        <label>Kennzeichen<input value={v.plate || ""} placeholder="L-12345X" onChange={(e) => set({ plate: e.target.value.toUpperCase() })} /></label>
        <label>Kilometerstand jetzt<input inputMode="numeric" value={v.startKm ?? ""} onChange={(e) => set({ startKm: e.target.value })} /></label>
        <label>Nutzung<PSelect value={v.use || "privat"} onChange={(e) => set({ use: e.target.value })}><option value="privat">Privat</option><option value="firma">Firma</option><option value="beides">Privat & Firma</option></PSelect></label>
      </div>
      <label>Antrieb<PSelect value={v.fuel} onChange={(e) => set({ fuel: e.target.value })}>{FUELS.map((f) => <option key={f}>{f}</option>)}</PSelect></label>
      <div className="grid2">
        {vehHasFuel(v) && <label>Tankvolumen (l)<input inputMode="decimal" value={v.tank ?? ""} placeholder="z. B. 45" onChange={(e) => set({ tank: e.target.value })} /></label>}
        {vehHasPlug(v) && <label>Akku nutzbar (kWh)<input inputMode="decimal" value={v.battery ?? ""} placeholder="z. B. 13,8" onChange={(e) => set({ battery: e.target.value })} /></label>}
        {vehHasPlug(v) && <label>Ladeleistung AC (kW)<input inputMode="decimal" value={v.acKw ?? ""} placeholder="z. B. 3,7 / 11" onChange={(e) => set({ acKw: e.target.value })} /></label>}
        {vehHasPlug(v) && <label>Ladeleistung DC (kW)<input inputMode="decimal" value={v.dcKw ?? ""} placeholder="leer = kein Schnellladen" onChange={(e) => set({ dcKw: e.target.value })} /></label>}
      </div>
      <div className="row gap fbbtns">
        <button className="btn primary" disabled={!(v.name || "").trim()} onClick={() => { const num = (k) => { const z = parseAmt(v[k]); return z > 0 ? z : null; };
          onSave({ ...v, id: v.id || uid(), name: v.name.trim(), startKm: Math.round(parseAmt(v.startKm) || 0), tank: num("tank"), battery: num("battery"), acKw: num("acKw"), dcKw: num("dcKw") }); }}>Speichern</button>
        {init.id && <button className="btn danger" onClick={async () => { if ((await uiAsk("Fahrzeug samt allen Einträgen löschen?"))) onDelete(v.id); }}>Löschen</button>}
      </div>
    </Win>
  );
}
function VehPicker({ vehicles, v, onPick, onEdit, onAdd }) {
  const [open, setOpen] = useState(false), [pos, setPos] = useState(null);
  const ref = useRef(null), t = useRef(null), lastPtr = useRef("mouse");
  const place = () => { const r = ref.current?.getBoundingClientRect(); if (r) setPos({ top: Math.round(r.bottom + 6), left: Math.round(Math.max(12, Math.min(r.left, innerWidth - 292))) }); };
  const show = () => { clearTimeout(t.current); place(); setOpen(true); };
  const hide = (ms = 180) => { clearTimeout(t.current); t.current = setTimeout(() => setOpen(false), ms); };
  useEffect(() => {
    if (!open) return;
    const out = (e) => { if (!ref.current?.contains(e.target) && !e.target.closest?.(".vehmenu")) setOpen(false); };
    const re = () => place();
    const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); e.stopImmediatePropagation?.(); setOpen(false); } };   // Esc schließt nur das Menü, nicht das Fenster
    document.addEventListener("pointerdown", out); addEventListener("resize", re); addEventListener("scroll", re, true); addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("pointerdown", out); removeEventListener("resize", re); removeEventListener("scroll", re, true); removeEventListener("keydown", esc, true); };
  }, [open]);
  const hov = {}; // nur per Klick öffnen
  return (
    <span className="vehpick" ref={ref} {...hov}>
      <button className={"chip on vehpickbtn" + (open ? " open" : "")} aria-haspopup="menu" aria-expanded={open}
        onPointerDown={(e) => { lastPtr.current = e.pointerType; }}
        onClick={() => { open ? setOpen(false) : show(); }}><VehIcon v={v} /> {v.name} <span className="caret">▾</span></button>
      {open && pos && createPortal(
        <div className="moremenu vehmenu" role="menu" style={{ position: "fixed", top: pos.top, left: pos.left, right: "auto" }} {...hov}>
          {vehicles.map((x) => (
            <button key={x.id} role="menuitemradio" aria-checked={x.id === v.id} className={x.id === v.id ? "on" : ""} onClick={() => { onPick(x.id); setOpen(false); }}>
              <span className="vehmi"><VehIcon v={x} /></span><span className="grow"><b>{x.name}</b><small className="muted block">{[x.model, x.plate].filter(Boolean).join(" · ") || x.fuel || ""}</small></span>{x.id === v.id && <span className="ok">✓</span>}
            </button>
          ))}
          <div className="menusep" />
          <button onClick={() => { setOpen(false); onEdit(v); }}>✎ „{v.name}“ bearbeiten</button>
          <button onClick={() => { setOpen(false); onAdd(); }}>＋ Fahrzeug hinzufügen</button>
          <MenuCancel onClick={() => setOpen(false)} />
        </div>, document.querySelector(".app") || document.body)}
    </span>
  );
}

const FB_COLS = { lead: 44, flex: "desc", trail: 190, trailLbl: "Aktionen", cols: [["date", "Datum", 104], ["type", "Art", 100], ["desc", "Beschreibung"], ["km", "Kilometer", 110], ["amt", "Betrag", 120]] };
function Fahrtenbuch({ accounts, onBook, notify, txs = [], docs = [], onScan, onUpload, onOpen, onLink }) {
  const [fbCols, setFbCols] = useCols("fahrtenbuch", FB_COLS);
  const [fb, setFb] = useLsState("fbook", FB_EMPTY);
  const vehicles = fb.vehicles || [], entries = fb.entries || [], reminders = fb.reminders || [];
  const [vid, setVid] = useLsState("fbVid", "");
  const v = vehicles.find((x) => x.id === vid) || vehicles[0];
  const [view, setView] = useState("verlauf");
  const [viewCfg, setViewCfg] = useLsState("fbViews", { order: [], hidden: [] });
  const [edit, setEdit] = useState(null), [vEdit, setVEdit] = useState(null), [remEdit, setRemEdit] = useState(null);
  const upd = (p) => setFb((o) => ({ ...FB_EMPTY, ...o, ...p(o) }));
  // Ablagefeld: Belege ablegen → KI liest aus → Eintrag (Tanken/Laden/Ausgabe) wird angelegt und mit passender Kontobuchung verknüpft
  const [showDrop, setShowDrop] = useLsState("fbDrop", true);
  const [wait, setWait] = useLsState("fbWait", []);
  const [dropBusy, setDropBusy] = useState(null);
  const dropFiles = async (files) => {
    const vId = (vehicles.find((x) => x.id === vid) || vehicles[0])?.id; if (!vId) return notify("Bitte zuerst ein Fahrzeug anlegen");
    for (const [i, f] of files.entries()) {
      setDropBusy({ title: `Beleg ${i + 1} von ${files.length} wird hochgeladen …`, sub: f.name, done: i, total: files.length, n: files.length - i });
      const id = await onUpload(f, {}); if (id) setWait((l) => [...l, { docId: id, vid: vId }]);
    }
    setDropBusy(null);
  };
  useEffect(() => {
    if (!wait.length) return;
    const fin = wait.map((w) => ({ w, d: docs.find((x) => x.id === w.docId) })).filter(({ d }) => !d || d.status !== "processing");
    if (!fin.length) return;
    const add = [], used = new Set((fb.entries || []).map((e) => e.txId).filter(Boolean)), links = [];
    for (const { w, d } of fin) {
      if (!d || d.status === "error" || !d.amount?.total) { if (d) notify(`„${d.fileName || d.title}“: kein Betrag erkannt – bitte manuell erfassen`); continue; }
      const text = norm(`${d.title} ${d.merchant || ""} ${d.sender || ""} ${d.fullText || ""} ${(d.lineItems || []).map((i) => i.name).join(" ")}`);
      const elec = /kwh|ladestation|laden|smatrics|ionity|wallbox|charging/.test(text);
      const isFuel = elec || /super|diesel|benzin|tankstelle|treibstoff|kraftstoff|liter|\bomv\b|\bbp\b|shell|eni|avanti|turmöl|jet\b/.test(text);
      const it = (d.lineItems || []).find((i) => i.qty > 2 && i.unitPrice > 0.15 && i.unitPrice < 4);
      const date = pastOrToday(d.purchaseDate || d.documentDate, todayISO()), total = Math.abs(d.amount.total);
      const cat = [["Service", /service|inspektion|ölwechsel|wartung/], ["Reparatur", /reparatur|werkstatt|ersatzteil/], ["Reifen", /reifen|felge|räder/], ["Versicherung", /versicherung|polizze|prämie/],
        ["Motorbezogene Steuer", /motorbezogene|kfz-steuer/], ["Pickerl (§57a)", /pickerl|57a|begutachtung/], ["Vignette & Maut", /vignette|maut|asfinag/], ["Parken", /park/], ["Autowäsche", /wäsche|waschstraße|waschanlage/], ["Strafe", /strafe|organmandat|anonymverfügung/]]
        .find(([, re]) => re.test(text))?.[0] || "Sonstiges";
      const e = { id: uid(), vid: w.vid, date, total, docId: d.id, station: d.merchant || d.sender || "",
        ...(isFuel ? { type: "fuel", fuel: elec ? "Strom (kWh)" : /diesel/.test(text) ? "Diesel" : "Super 95", liters: it ? it.qty : 0, price: it?.unitPrice ?? null, full: true } : { type: "expense", cat }) };
      const t = txs.filter((x) => x.amount < 0 && !used.has(x.id) && Math.abs(-x.amount - total) < 0.01 && Math.abs(new Date(x.date) - new Date(date)) <= 4 * 864e5)
        .sort((a, b) => Math.abs(new Date(a.date) - new Date(date)) - Math.abs(new Date(b.date) - new Date(date)))[0];
      if (t) { e.txId = t.id; used.add(t.id); links.push([t.id, d.id]); }
      add.push(e);
    }
    const done = new Set(fin.map(({ w }) => w.docId));
    setWait((l) => l.filter((w) => !done.has(w.docId)));
    if (add.length) {
      upd((o) => ({ entries: [...(o.entries || []), ...add] }));
      links.forEach(([a, b]) => onLink(a, b));
      notify(`${add.length} Beleg${add.length === 1 ? "" : "e"} ins Fahrtenbuch übernommen${links.length ? ` · ${links.length} mit Kontobuchung verknüpft` : ""}${add.some((e) => e.type === "fuel" && !e.liters) ? " – bei Tankbelegen ohne Literangabe bitte Liter ergänzen" : ""}`);
    }
  }, [docs, wait.length]);
  const waitN = wait.length;
  // Erinnerungen → Kalender (je Erinnerung, .ics für alle, Kalender-Abo)
  const remIcs = (list) => list.filter((r) => r.date && !r.done).map((r) => { const veh = vehicles.find((x) => x.id === r.vid);
    return [{ id: "fbrem-" + r.id, date: r.date, label: r.title }, { id: "fbrem-" + r.id, title: `${veh?.name || "Fahrzeug"}${veh?.plate ? " (" + veh.plate + ")" : ""}`, summary: [r.km && `bzw. bei ${kmFmt(r.km)}`, r.note].filter(Boolean).join(" · ") }]; });
  const [fbCal, setFbCal] = useLsState("fbCalSync", { on: false, key: "", at: "" });
  const [calOpen, setCalOpen] = useState(false);
  useEffect(() => {
    let top = null, raf = 0;
    const f0 = () => { raf = 0; const el = document.querySelector(".fbseg"); if (!el) return; if (top == null) top = parseFloat(getComputedStyle(el).top) || 0; el.classList.toggle("stuck", scrollY > 0 && el.getBoundingClientRect().top <= top + 0.5); };
    const f = () => { if (!raf) raf = requestAnimationFrame(f0); }, fr = () => { top = null; f(); };
    f(); addEventListener("scroll", f, { passive: true }); addEventListener("resize", fr); return () => { cancelAnimationFrame(raf); removeEventListener("scroll", f); removeEventListener("resize", fr); };
  }, []);
  const remSig = JSON.stringify(reminders.map((r) => [r.id, r.date, r.title, r.done, r.km]));
  useEffect(() => {
    if (!fbCal.on || !fbCal.key) return;
    const t = setTimeout(() => pushCalendar(fbCal.key, remIcs(reminders), ls.get("appToken", ""), "FinDocu – Fahrzeuge").then((at) => setFbCal((c) => ({ ...c, at }))).catch(() => {}), 1500);
    return () => clearTimeout(t);
  }, [remSig]);
  // v1.5.0: Hooks vor dem frühen return (sonst Absturz beim ersten Fahrzeug / beim Löschen des letzten)
  const [fbS, setFbS, fbDir] = useSortState("fahrtenbuch", "datum");
  const [prevId, setPrevId] = useState(null), [winPrev, setWinPrev] = useState(null);   // v0.99.11: keine Sofortvorschau mehr, nur übers Auge
  if (!vehicles.length) return (
    <div className="fbpage">
      <section className="tile fbempty">
        <div className="fbhero">🚗</div>
        <b>Dein Fahrtenbuch</b>
        <p className="muted">Tankfüllungen, Werkstatt & Kosten, Fahrten (geschäftlich/privat) und Erinnerungen wie Pickerl oder Service – mit Verbrauch, Kosten pro km und Kilometergeld.</p>
        <button className="btn primary" onClick={() => setVEdit({})}>＋ Fahrzeug hinzufügen</button>
      </section>
      {vEdit && <VehicleWin init={vEdit} onClose={() => setVEdit(null)} onSave={(nv) => { upd((o) => ({ vehicles: [...(o.vehicles || []), nv] })); setVid(nv.id); setVEdit(null); }} />}
    </div>
  );
  const st = fbStats(v, entries);
  const today = todayISO(), month = today.slice(0, 7), year = today.slice(0, 4);
  const FB_SORTS = { datum: ["Datum", "neueste zuerst", (a, b) => (b.date + (b.time || "")).localeCompare(a.date + (a.time || "")) || ((+b.km || +b.endKm || 0) - (+a.km || +a.endKm || 0))], neu: SORT_NEW, betrag: ["Betrag", "höchster zuerst", (a, b) => (+b.total || 0) - (+a.total || 0)] };
  const mine = sortList(st.e, FB_SORTS, fbS, fbDir);
  const monthCost = st.e.filter((x) => x.type !== "trip" && x.date.startsWith(month)).reduce((s, x) => s + (+x.total || 0), 0);
  const lastFuel = st.e.filter((x) => x.type === "fuel").sort((a, b) => b.date.localeCompare(a.date))[0];
  const myRem = reminders.filter((r) => r.vid === v.id && !r.done);
  const remState = (r) => { const dd = r.date ? daysUntil(r.date) : null, dk = r.km ? r.km - st.odo : null;
    const due = (dd != null && dd <= 0) || (dk != null && dk <= 0), soon = (dd != null && dd <= 30) || (dk != null && dk <= 1000);
    return { dd, dk, cls: due ? "due" : soon ? "soon" : "" }; };
  const dueN = myRem.filter((r) => remState(r).cls).length;
  const saveEntry = async (x) => {
    const { acct, bookAcc, attName, ...e } = x;
    if (e.type !== "trip") {
      if (acct === "new" && !e.txId && bookAcc && e.total > 0) {
        const tx = await onBook({ accountId: bookAcc, date: e.date, amount: -Math.abs(e.total), counterparty: (e.station || "").split(" · ")[0] || (e.type === "fuel" ? (isElec(e.fuel) ? "Ladestation" : "Tankstelle") : e.cat),
          purpose: `${v.name}: ${e.type === "fuel" ? `${isElec(e.fuel) ? "Laden" : "Tanken"} ${amtStr(e.liters)} ${unitOf(e.fuel)}` : e.cat}${e.note ? " · " + e.note : ""}`, category: "Auto & Mobilität" });
        e.txId = tx?.id; ls.set("expAcc", bookAcc);
      }
      if (acct === "none") e.txId = null;
      if (e.txId && e.docId) await onLink(e.txId, e.docId);
    }
    upd((o) => ({ entries: (o.entries || []).some((y) => y.id === e.id) ? o.entries.map((y) => (y.id === e.id ? e : y)) : [...(o.entries || []), e] }));
    notify(e.type === "trip" ? `Fahrt gespeichert · ${kmFmt(e.endKm - e.startKm)}` : `${e.type === "fuel" ? "Tanken" : e.cat} gespeichert · ${fmtMoney(e.total)}`);
    setEdit(null);
  };
  const newEntry = (type) => setEdit({ type, vid: v.id, ...(type === "trip" ? { purpose: ls.get("fbPurpose", "business"), startKm: st.odo || "" } : type === "fuel" ? { fuel: vehDefFuel(v), full: true } : {}) });
  const newCharge = () => setEdit({ type: "fuel", vid: v.id, fuel: "Strom (kWh)", full: true });
  // Berichte
  const months = Array.from({ length: 12 }, (_, i) => addMon(month, i - 11));
  const costChart = months.map((m) => ({ k: m, label: monthLabel(m).split(" ")[0], b: st.e.filter((x) => x.type !== "trip" && x.date.startsWith(m)).reduce((s, x) => s + (+x.total || 0), 0) }));
  const byCat = {}; st.e.filter((x) => x.type !== "trip" && x.date.startsWith(year)).forEach((x) => { const k = x.type === "fuel" ? (isElec(x.fuel) ? "Strom" : "Treibstoff") : x.cat || "Sonstiges"; byCat[k] = (byCat[k] || 0) + (+x.total || 0); });
  const catList = Object.entries(byCat).sort((a, b) => b[1] - a[1]); const catTot = catList.reduce((s, x) => s + x[1], 0);
  const trips = st.e.filter((x) => x.type === "trip");
  const tripKm = (l) => l.reduce((s, x) => s + Math.max(0, x.endKm - x.startKm), 0);
  const yTrips = trips.filter((x) => x.date.startsWith(year));
  const bizKm = tripKm(yTrips.filter((x) => x.purpose === "business")), privKm = tripKm(yTrips.filter((x) => x.purpose === "private")), comKm = tripKm(yTrips.filter((x) => x.purpose === "commute"));
  const kmRate = +(fb.settings?.kmRate ?? 0.5);
  const exportCsv = () => {
    const rows = [["Datum", "Uhrzeit", "Fahrzeug", "Kennzeichen", "Von", "Nach", "Zweck", "Art", "km-Stand Beginn", "km-Stand Ende", "km", "Kilometergeld"]];
    trips.slice().sort((a, b) => a.date.localeCompare(b.date) || a.startKm - b.startKm).forEach((x) => rows.push([x.date, x.time || "", v.name, v.plate || "", x.from || "", x.to || "", x.note || "", { business: "geschäftlich", private: "privat", commute: "Arbeitsweg" }[x.purpose] || "", x.startKm, x.endKm, x.endKm - x.startKm, x.purpose === "business" ? amtStr((x.endKm - x.startKm) * kmRate) : ""]));
    const csv = "﻿" + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = `Fahrtenbuch_${v.name}_${year}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const docOf = (x) => x.docId && docs.find((d) => d.id === x.docId && !d.deletedAt);
  const openEdit = (x) => setEdit({ ...x, liters: amtStr(x.liters), total: amtStr(x.total), price: x.price != null ? String(x.price).replace(".", ",") : "" });
  const delEntry = async (x) => { if ((await uiAsk(`Eintrag „${x.type === "trip" ? `${x.from || "?"} → ${x.to}` : x.type === "fuel" ? (isElec(x.fuel) ? "Laden" : "Tanken") : x.cat}“ vom ${fmtDate(x.date)} löschen?`))) upd((o) => ({ entries: o.entries.filter((y) => y.id !== x.id) })); };
  const FbActs = ({ x }) => { const d = docOf(x); const st = (f) => (e) => { e.stopPropagation(); f(); }; return (
    <div className="dactions txacts" onClick={(e) => e.stopPropagation()}>
      <button title={d ? "Beleg ansehen" : "Kein Beleg angehängt"} aria-label="Vorschau" disabled={!d} onClick={st(() => d && setWinPrev(d))}><IcoEye /></button>
      <button title="Eintrag bearbeiten" aria-label="Bearbeiten" onClick={st(() => openEdit(x))}><IcoEdit /></button>
      <button title={d ? "Beleg drucken" : "Kein Beleg angehängt"} aria-label="Drucken" disabled={!d} onClick={st(() => d && printDoc(d, notify))}><IcoPrint /></button>
      <button title={d ? "Beleg teilen" : "Kein Beleg angehängt"} aria-label="Teilen" disabled={!d} onClick={st(() => d && shareDocs([d]))}><IcoShare /></button>
      <button title="Eintrag löschen" aria-label="Löschen" className="del" onClick={st(() => delEntry(x))}><IcoTrash /></button>
    </div>); };
  const row = (x) => {
    const icon = x.type === "expense" ? (FB_EXP.find((c) => c[0] === x.cat)?.[1] || "🧾") : FB_ICON[x.type];
    return (
      <div key={x.id} className={"fbentry" + (prevId === x.id ? " open" : "")}>
      <div className="frow click fbrow" onClick={() => openEdit(x)}>
        <span className={"fbic " + x.type}>{x.type === "fuel" && isElec(x.fuel) ? "⚡" : icon}</span>
        <div className="grow">
          <b>{x.type === "fuel" ? `${isElec(x.fuel) ? "Laden" : "Tanken"} · ${amtStr(x.liters).replace(",00", "")} ${unitOf(x.fuel)}` : x.type === "trip" ? `${x.from || "?"} → ${x.to}` : x.cat}</b>
          <small className="muted block">{fmtDate(x.date)}{x.time ? " " + x.time : ""} · {x.type === "trip" ? `${kmFmt(x.endKm - x.startKm)} · ${{ business: "geschäftlich", private: "privat", commute: "Arbeitsweg" }[x.purpose] || ""}${x.note ? " · " + x.note : ""}` : `${[x.km ? kmFmt(x.km) : "", x.station].filter(Boolean).join(" · ")}${x.type === "fuel" && x.price ? ` · ${String(x.price).replace(".", ",")} €/${unitOf(x.fuel)}` : ""}${x.txId ? " · 🏦" : ""}${x.docId ? " · 📎" : ""}`}</small>
        </div>
        <div className="right">{x.type === "trip" ? (x.purpose === "business" ? <b className="pos">{fmtMoney((x.endKm - x.startKm) * kmRate)}</b> : <b>{kmFmt(x.endKm - x.startKm)}</b>) : <b className="neg">{fmtMoney(-x.total)}</b>}</div>
        <FbActs x={x} />
      </div>
      {prevId === x.id && docOf(x) && <div className="txprev"><DocPreview d={docOf(x)} onOpen={() => onOpen(docOf(x).id)} /></div>}
      </div>);
  };
  const VIEWS_ALL = [["verlauf", "Verlauf"], ["fuel", "Tanken"], ["trip", "Fahrten"], ["expense", "Ausgaben"], ["rem", `Erinnerungen${dueN ? ` (${dueN})` : ""}`], ["bericht", "Berichte"]];
  const VIEWS = VIEWS_ALL;
  if (viewCfg.hidden.includes(view) && VIEWS_ALL.some(([k]) => !viewCfg.hidden.includes(k))) setTimeout(() => setView(([...viewCfg.order, ...VIEWS_ALL.map(([k]) => k)].find((k) => !viewCfg.hidden.includes(k)))), 0);
  return (
    <div className="fbpage">
      <div className="chips anaaccs">
        <VehPicker vehicles={vehicles} v={v} onPick={setVid} onEdit={setVEdit} onAdd={() => setVEdit({})} />
        <button className={"chip fbdropchip" + (showDrop ? " on" : "")} title="Ablagefeld ein-/ausblenden" onClick={() => setShowDrop(!showDrop)}>📥 Ablagefeld</button>
        <ExportMenu items={[{ head: `${v.name}${v.plate ? " · " + v.plate : ""}` },
          ...[year, String(+year - 1)].map((y) => ({ label: `🖨 Fahrtenbuch ${y} (PDF)`, sub: "alle Fahrten mit km-Ständen, Zweck und Kilometergeld", run: async () => saveBlob(await fbPdf(v, st.e, y, kmRate), `Fahrtenbuch-${fileSafe(v.name)}-${y}.pdf`) })),
          { label: "📊 Excel: Fahrten, Tanken, Kosten", run: () => downloadXlsx(`Fahrtenbuch-${fileSafe(v.name)}.xlsx`, fbSheets(v, st.e, kmRate)) },
          { label: "📄 Tank- & Kostenliste CSV", run: () => { const sh = fbSheets(v, st.e, kmRate)[1]; downloadCsv(`Tank-Kosten-${fileSafe(v.name)}.csv`, sh.head, sh.rows); } }]} />
      </div>
      {showDrop && <DropField onFiles={dropFiles} onHide={() => setShowDrop(false)} busy={!!dropBusy || waitN > 0} title="Tank-, Lade- oder Werkstattbelege hierher ziehen" what={`PDF & Fotos · werden für „${v.name}“ eingetragen`} />}
      {dropBusy ? <ImportBar {...dropBusy} /> : waitN > 0 && <ImportBar title={`KI liest ${waitN} Beleg${waitN === 1 ? "" : "e"} aus …`} sub="Einträge werden danach automatisch angelegt" done={0} total={waitN} n={waitN} />}
      <section className="tile fbcar fbcompact">
        <div className="fbcarhead">
          <span className="fbcaric"><VehIcon v={v} /></span>
          <div className="grow"><b>{v.name}</b><small className="muted block one">{[v.model, v.plate, v.fuel].filter(Boolean).join(" · ")}</small>
            {(v.tank || v.battery) && <div className="fbspecs">
              {vehHasFuel(v) && v.tank && <span>⛽ {String(v.tank).replace(".", ",")} l{st.avg ? ` · ~${Math.round((v.tank / st.avg) * 100)} km` : ""}</span>}
              {vehHasPlug(v) && v.battery && <span>🔋 {String(v.battery).replace(".", ",")} kWh{st.avgE ? ` · ~${Math.round((v.battery / st.avgE) * 100)} km elektrisch` : ""}</span>}
              {vehHasPlug(v) && (v.acKw || v.dcKw) && <span>⚡ {[v.acKw && `${String(v.acKw).replace(".", ",")} kW AC`, v.dcKw && `${String(v.dcKw).replace(".", ",")} kW DC`].filter(Boolean).join(" / ")}</span>}
            </div>}</div>
          <div className="fbodo" title="Kilometerstand"><small className="muted">Kilometerstand</small><b>{kmFmt(st.odo)}</b></div>
          <button className="iconbtn" title="Fahrzeug bearbeiten" aria-label="Fahrzeug bearbeiten" onClick={() => setVEdit(v)}>✎</button>
        </div>
        <div className="fbstats">
          {vehHasFuel(v) && <div><small className="muted">Ø Verbrauch</small><b>{st.avg != null ? st.avg.toFixed(1).replace(".", ",") : "—"}</b><small className="muted">l/100 km{st.last != null ? ` · zuletzt ${st.last.toFixed(1).replace(".", ",")}` : ""}</small></div>}
          {vehHasPlug(v) && <div><small className="muted">Ø Strom</small><b>{st.avgE != null ? st.avgE.toFixed(1).replace(".", ",") : "—"}</b><small className="muted">kWh/100 km{st.lastE != null ? ` · zuletzt ${st.lastE.toFixed(1).replace(".", ",")}` : ""}</small></div>}
          {!(vehHasFuel(v) && vehHasPlug(v)) && <div><small className="muted">Letzte Füllung</small><b>{lastFuel ? fmtMoney(lastFuel.total) : "—"}</b><small className="muted">{lastFuel ? fmtDate(lastFuel.date) : "noch keine"}</small></div>}
          <div><small className="muted">Kosten/km</small><b>{st.perKm != null ? fmtMoney(st.perKm) : "—"}</b><small className="muted">gesamt</small></div>
          <div><small className="muted">{new Date(month + "-15").toLocaleDateString("de-AT", { month: "long" })}</small><b>{fmtMoney(monthCost)}</b><small className="muted">Kosten</small></div>
        </div>
        <div className="fbquick">
          {vehHasFuel(v) && <button onClick={() => newEntry("fuel")}><span><FbIco k="fuel" /></span>Tanken</button>}
          {vehHasPlug(v) && <button onClick={newCharge}><span><FbIco k="elec" /></span>Laden</button>}
          <button onClick={() => newEntry("trip")}><span><FbIco k="trip" /></span>Fahrt</button>
          <button onClick={() => newEntry("expense")}><span><FbIco k="exp" /></span>Ausgabe</button>
          <button onClick={() => setRemEdit({ vid: v.id })}><span><FbIco k="rem" /></span>Erinnerung</button>
        </div>
      </section>
      <ChipBar seg storeKey="fbViews" cfg={viewCfg} setCfg={setViewCfg} className="fbseg" items={VIEWS.map(([k, l]) => ({ k, label: l, el: <button className={view === k ? "on" : ""} onClick={() => setView(k)}>{l}</button> }))} />
      <FitScroll card={view !== "bericht"}>
      {["verlauf", "fuel", "trip", "expense"].includes(view) && (
        <section className="tile">
          {view === "trip" && trips.length > 0 && <div className="tilehead"><b>Fahrten {year}</b><button className="link" onClick={exportCsv}>⬇︎ CSV fürs Finanzamt</button></div>}
          {view === "verlauf" && myRem.length > 0 && <FbRemStrip rems={myRem} remState={remState} onOpen={(r) => setRemEdit(r)} />}
          <div className="fbsort"><SortCtl sorts={FB_SORTS} sortBy={fbS} setSortBy={setFbS} dir={fbDir} /></div>
          <ColTable DEF={FB_COLS} cfg={fbCols} setCfg={setFbCols} list={() => <FbTimeline flat={!(fbS === "datum" && fbDir === 1)} list={mine.filter((x) => view === "verlauf" || x.type === view)} all={st.e} st={st} kmRate={kmRate} prevId={prevId} docOf={docOf}
            onClick={(x) => openEdit(x)} onPrev={setWinPrev} Acts={FbActs}
            preview={(x) => <div className="txprev"><DocPreview d={docOf(x)} onOpen={() => onOpen(docOf(x).id)} /></div>} />}
            table={() => mine.filter((x) => view === "verlauf" || x.type === view).map((x) => { const icon = x.type === "expense" ? (FB_EXP.find((c) => c[0] === x.cat)?.[1] || "🧾") : FB_ICON[x.type]; return (
              <ColRow key={x.id} data-dockid={x.id} DEF={FB_COLS} cfg={fbCols} onClick={() => openEdit(x)} lead={<span className={"fbic " + x.type}>{x.type === "fuel" && isElec(x.fuel) ? "⚡" : icon}</span>}
                cells={{ date: <>{fmtDate(x.date)}{x.time && <small className="muted block">{x.time}</small>}</>, type: x.type === "fuel" ? (isElec(x.fuel) ? "Laden" : "Tanken") : x.type === "trip" ? "Fahrt" : "Ausgabe",
                  desc: <><b className="invname">{x.type === "fuel" ? `${amtStr(x.liters).replace(",00", "")} ${unitOf(x.fuel)}${x.station ? " · " + x.station : ""}` : x.type === "trip" ? `${x.from || "?"} → ${x.to}` : x.cat}</b>
                    <small className="muted block">{x.type === "trip" ? [{ business: "geschäftlich", private: "privat", commute: "Arbeitsweg" }[x.purpose], x.note].filter(Boolean).join(" · ") : [x.type === "fuel" && x.price ? `${String(x.price).replace(".", ",")} €/${unitOf(x.fuel)}` : "", x.note, x.txId && "🏦", x.docId && "📎"].filter(Boolean).join(" · ")}</small></>,
                  km: x.type === "trip" ? kmFmt(x.endKm - x.startKm) : x.km ? kmFmt(x.km) : <span className="muted">–</span>,
                  amt: x.type === "trip" ? (x.purpose === "business" ? <b className="invamt pos">{fmtMoney((x.endKm - x.startKm) * kmRate)}</b> : <span className="muted">–</span>) : <b className="invamt neg">{fmtMoney(-x.total)}</b> }}
                trail={<FbActs x={x} />} />); })} />
          {!mine.filter((x) => view === "verlauf" || x.type === view).length && <p className="muted small">Noch keine Einträge – oben über ⛽ Tanken, 🛣️ Fahrt oder 🧾 Ausgabe erfassen.</p>}
        </section>
      )}
      {view === "rem" && (
        <section className="tile">
          <div className="tilehead"><b>Erinnerungen</b>
            <span className="row1" style={{ gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
              <button className="chip" onClick={() => setCalOpen(true)} title="Erinnerungen aller Fahrzeuge als Kalender-Abo"><IcoCalSync /> Kalender-Abo{fbCal.on ? " ✓" : ""}</button>
              <button className="chip" disabled={!remIcs(reminders).length} title="Alle Erinnerungen mit Datum als .ics herunterladen" onClick={() => downloadIcs(remIcs(reminders), "fahrzeug-erinnerungen.ics")}>⬇︎ .ics</button>
              <button className="link" onClick={() => setRemEdit({ vid: v.id })}>＋ Neu</button>
            </span></div>
          {myRem.map((r) => { const s = remState(r); return (
            <div key={r.id} className={"frow fbrem " + s.cls}>
              <span className="fbic">⏰</span>
              <div className="grow click" onClick={() => setRemEdit(r)}><b>{r.title}</b><small className="muted block">{[r.date && `${fmtDate(r.date)} (${s.dd < 0 ? `seit ${-s.dd} Tagen` : s.dd === 0 ? "heute" : `in ${s.dd} Tagen`})`, r.km && `bei ${kmFmt(r.km)} (${s.dk <= 0 ? "erreicht" : `noch ${kmFmt(s.dk)}`})`].filter(Boolean).join(" · ")}</small></div>
              {r.date ? <button className="iconbtn" title="In den Kalender" aria-label="In den Kalender" onClick={() => downloadIcs(remIcs([r]), "erinnerung.ics")}>📅</button>
                : <span className="iconbtn" title="Nur nach Kilometerstand – kein Datum für den Kalender" style={{ opacity: .35 }}>📅</span>}
              <button className="btn sm" onClick={() => upd((o) => ({ reminders: o.reminders.map((y) => (y.id === r.id ? { ...y, done: true, doneAt: today } : y)) }))}>Erledigt</button>
            </div>); })}
          {!myRem.length && <p className="muted small">Keine offenen Erinnerungen. Tipp: Pickerl (§57a), Service, Reifenwechsel, Vignette, Versicherung.</p>}
          {reminders.some((r) => r.vid === v.id && r.done) && <small className="muted">Erledigt: {reminders.filter((r) => r.vid === v.id && r.done).map((r) => r.title).join(", ")}</small>}
        </section>
      )}
      {calOpen && <CalSyncSheet sync={fbCal} setSync={setFbCal} items={remIcs(reminders)} token={ls.get("appToken", "")} onClose={() => setCalOpen(false)} notify={notify} calName="FinDocu – Fahrzeuge" what="Fahrzeug-Erinnerungen" />}
      {view === "bericht" && (<>
        <div className="anagrid">
          <section className="tile"><div className="tilehead"><b>Kosten pro Monat</b><small>gesamt {fmtMoney(st.costs)}</small></div><MiniBars data={costChart} h={130} /></section>
          <section className="tile"><div className="tilehead"><b>Verbrauch</b><small>{vehHasFuel(v) ? "l/100 km" : "kWh/100 km"}</small></div>
            {st.cons.length >= 2 ? <LineChart points={st.cons.slice(-24).map((c) => ({ m: c.date.slice(0, 7), v: Math.round(c.v * 10) / 10 }))} h={130} fmt={(v) => `${String(Math.round(v * 10) / 10).replace(".", ",")} l/100 km`} /> : st.consE.length >= 2 ? null : <p className="muted small">Ab zwei vollen Tank-/Ladefüllungen wird der Verbrauch berechnet.</p>}
            {st.consE.length >= 2 && <><small className="muted">Strom kWh/100 km</small><LineChart points={st.consE.slice(-24).map((c) => ({ m: c.date.slice(0, 7), v: Math.round(c.v * 10) / 10 }))} h={110} fmt={(v) => `${String(Math.round(v * 10) / 10).replace(".", ",")} kWh/100 km`} /></>}
            {lastFuel?.price && <small className="muted">Letzter Preis: {String(lastFuel.price).replace(".", ",")} €/l ({fmtDate(lastFuel.date)})</small>}
          </section>
          <section className="tile"><div className="tilehead"><b>Kosten {year} nach Art</b></div>
            {catList.map(([k, val], i) => (
              <div key={k} className="frow"><div className="grow"><div className="row1"><span>{k}</span><span><b>{fmtMoney(val)}</b></span></div><Bar value={val} max={catList[0][1]} color={PALETTE[i % PALETTE.length]} /><small className="muted">{pct(val, catTot)} %</small></div></div>))}
            {!catList.length && <p className="muted small">Keine Kosten in {year}.</p>}
          </section>
          <section className="tile"><div className="tilehead"><b>Fahrten {year}</b><button className="link" onClick={exportCsv}>⬇︎ CSV</button></div>
            <div className="minikpis">
              <div><small className="muted">Geschäftlich</small><b>{kmFmt(bizKm)}</b><small className="muted">{fmtMoney(Math.min(bizKm, 30000) * kmRate)}</small></div>
              <div><small className="muted">Privat</small><b>{kmFmt(privKm)}</b><small className="muted">{pct(privKm, bizKm + privKm + comKm)} %</small></div>
              <div><small className="muted">Arbeitsweg</small><b>{kmFmt(comKm)}</b><small className="muted">{yTrips.length} Fahrten</small></div>
            </div>
            <label>Kilometergeld €/km<input inputMode="decimal" value={String(kmRate).replace(".", ",")} onChange={(e) => { const n = parseAmt(e.target.value); if (!isNaN(n)) upd((o) => ({ settings: { ...(o.settings || {}), kmRate: n } })); }} /></label>
            <small className="muted">Amtliches Kilometergeld PKW 2026: 0,50 €/km, max. 30.000 km/Jahr. Geschäftliche Fahrten fließen in die Firmen-Auswertung ein.</small>
          </section>
        </div>
      </>)}
      </FitScroll>
      {winPrev && createPortal(
        <Win id="docprev" onClose={() => setWinPrev(null)} dirty={false} className="docprevwin" fitDoc={winPrev}>
          <div className="panelhead"><b className="clamp">{winPrev.title}</b><button className="iconbtn" title="Drucken" aria-label="Drucken" onClick={() => printDoc(winPrev)}><IcoPrint /></button><XBtn /></div>
          <SidePreview d={winPrev} noPrint />
        </Win>, document.querySelector(".app") || document.body)}
      {edit && <FbEntryWin init={edit} vehicles={vehicles} accounts={accounts} txs={txs} docs={docs} onScan={onScan} onUpload={onUpload} onOpen={onOpen} lastKm={st.odo} fuelPrice={lastFuel?.price} onClose={() => setEdit(null)} onSave={(x) => { if (x.type === "trip") ls.set("fbPurpose", x.purpose); saveEntry(x); }}
        onDelete={(id) => { upd((o) => ({ entries: o.entries.filter((y) => y.id !== id) })); setEdit(null); }} />}
      {vEdit && <VehicleWin init={Object.fromEntries(Object.entries(vEdit).map(([k, val]) => [k, ["tank", "battery", "acKw", "dcKw"].includes(k) && val != null ? String(val).replace(".", ",") : val]))} onClose={() => setVEdit(null)} onSave={(nv) => { upd((o) => ({ vehicles: o.vehicles.some((y) => y.id === nv.id) ? o.vehicles.map((y) => (y.id === nv.id ? nv : y)) : [...o.vehicles, nv] })); setVid(nv.id); setVEdit(null); }}
        onDelete={(id) => { upd((o) => ({ vehicles: o.vehicles.filter((y) => y.id !== id), entries: o.entries.filter((y) => y.vid !== id), reminders: (o.reminders || []).filter((y) => y.vid !== id) })); setVEdit(null); }} />}
      {remEdit && (
        <Win id="fb-rem" onClose={() => setRemEdit(null)} small>
          <div className="panelhead"><b>⏰ Erinnerung</b><XBtn /></div>
          <div className="fbcats">{["Pickerl (§57a)", "Service", "Ölwechsel", "Reifenwechsel", "Vignette", "Versicherung", "Bremsen"].map((t) => <button key={t} className={"chip" + (remEdit.title === t ? " on" : "")} onClick={() => setRemEdit({ ...remEdit, title: t })}>{t}</button>)}</div>
          <label>Bezeichnung<input value={remEdit.title || ""} onChange={(e) => setRemEdit({ ...remEdit, title: e.target.value })} /></label>
          <div className="grid2">
            <label>Fällig am<input type="date" value={remEdit.date || ""} onChange={(e) => setRemEdit({ ...remEdit, date: e.target.value })} /></label>
            <label>oder bei km-Stand<input inputMode="numeric" value={remEdit.km ?? ""} placeholder={String(st.odo + 15000)} onChange={(e) => setRemEdit({ ...remEdit, km: e.target.value })} /></label>
          </div>
          <div className="row gap fbbtns">
            <button className="btn primary" disabled={!(remEdit.title || "").trim() || !(remEdit.date || remEdit.km)} onClick={() => {
              const r = { ...remEdit, id: remEdit.id || uid(), title: remEdit.title.trim(), km: remEdit.km ? Math.round(parseAmt(remEdit.km)) : null };
              upd((o) => ({ reminders: (o.reminders || []).some((y) => y.id === r.id) ? o.reminders.map((y) => (y.id === r.id ? r : y)) : [...(o.reminders || []), r] })); setRemEdit(null); setView("rem");
            }}>Speichern</button>
            {remEdit.id && <button className="btn danger" onClick={() => { upd((o) => ({ reminders: o.reminders.filter((y) => y.id !== remEdit.id) })); setRemEdit(null); }}>Löschen</button>}
          </div>
        </Win>
      )}
    </div>
  );
}
const FBDAY = {}, fbDay = (d) => FBDAY[d] || (FBDAY[d] = new Date(d + "T12:00:00").toLocaleDateString("de-AT", { day: "2-digit", month: "short" }));
function FbRemStrip({ rems, remState, onOpen }) {
  const l = [...rems].map((r) => [r, remState(r)]).sort((a, b) => (a[1].dd ?? 9e9) - (b[1].dd ?? 9e9));
  return (<div className="fbrems"><h4 className="fbtlh">Erinnerungen</h4><div className="fbremrow">
    {l.map(([r, x]) => (<button key={r.id} className={"fbremcard " + x.cls} onClick={() => onOpen(r)}>
      <span className="fbremtop"><span className="fbremic" aria-hidden="true"><FbIco k="rem" /></span><b className="clamp">{r.title}</b></span>
      <small className="muted">{[r.km && kmFmt(r.km), r.date && fmtDate(r.date)].filter(Boolean).join(" · ")}</small>
      <small className="fbremwhen">{[x.dk != null && (x.dk <= 0 ? `${kmFmt(-x.dk)} überzogen` : `in ${kmFmt(x.dk)}`), x.dd != null && (x.dd < 0 ? `seit ${-x.dd} Tagen fällig` : x.dd === 0 ? "heute" : `in ${x.dd} Tagen`)].filter(Boolean).join(" · ")}</small>
    </button>))}</div></div>);
}
function FbTimeline({ list, all, st, kmRate, prevId, docOf, onClick, Acts, preview, onPrev, flat }) {
  const [ics] = useIconStore("fbIcons");
  const consAt = new Map([...(st.cons || []), ...(st.consE || [])].map((c) => [c.date + ":" + c.km, c.v]));
  const kmOf = (x) => +(x.type === "trip" ? x.endKm : x.km) || 0;
  const allSorted = useMemo(() => [...all].sort((a, b) => a.date.localeCompare(b.date) || kmOf(a) - kmOf(b)), [all]);
  const listV = useProgressiveAuto(list, 50);
  const groups = flat ? [["", listV]] : mGroup(listV, (x) => x.date.slice(0, 7));
  const sumMonth = (m) => {
    const inM = all.filter((x) => x.date.startsWith(m)), before = allSorted.filter((x) => x.date < m + "-01" && kmOf(x));
    const kmEnd = Math.max(0, ...inM.map(kmOf)), kmStart = before.length ? Math.max(...before.map(kmOf)) : Math.min(...inM.map(kmOf).filter(Boolean));
    const km = kmEnd && kmStart && kmEnd > kmStart ? kmEnd - kmStart : 0;
    const cost = inM.filter((x) => x.type !== "trip").reduce((s, x) => s + (+x.total || 0), 0);
    const cm = (st.cons || []).filter((c) => c.date.startsWith(m)), ce = (st.consE || []).filter((c) => c.date.startsWith(m));
    const wavg = (l) => { const d = l.reduce((s, c) => s + c.dist, 0); return d ? l.reduce((s, c) => s + c.v * c.dist, 0) / d : null; };
    const fl = inM.filter((x) => x.type === "fuel").sort((a, b) => a.date.localeCompare(b.date));
    let every = null; if (fl.length >= 2) { const days = (new Date(fl[fl.length - 1].date) - new Date(fl[0].date)) / 864e5 / (fl.length - 1), kms = (kmOf(fl[fl.length - 1]) - kmOf(fl[0])) / (fl.length - 1); every = [Math.round(days), kms > 0 ? Math.round(kms) : null]; }
    return { cost, km, l: wavg(cm), e: wavg(ce), every };
  };
  if (!list.length) return null;
  return (<div className="fbtl">{groups.map(([m, l]) => { const sm = m ? sumMonth(m) : null; return (<React.Fragment key={m || "flat"}>
    {m && <div className="fbtlm"><span className="fbtlmark" aria-hidden="true" />
      <div className="fbmcard">
        <b className="fbmtitle">{new Date(m + "-15").toLocaleDateString("de-AT", { month: "long", year: "numeric" })}</b>
        <div className="fbmline">{[sm.cost ? fmtMoney(sm.cost) : null, sm.km ? kmFmt(sm.km) : null, sm.l != null ? `${sm.l.toFixed(2).replace(".", ",")} l/100 km` : null, sm.e != null ? `${sm.e.toFixed(1).replace(".", ",")} kWh/100 km` : null].filter(Boolean).join(" · ") || "keine Kosten"}</div>
        {sm.every && <div className="fbmnote"><span className="muted">Zeit zwischen Tankvorgängen:</span> alle {sm.every[0]} Tage{sm.every[1] ? `, etwa ${kmFmt(sm.every[1])}` : ""}</div>}
      </div></div>}
    {l.map((x) => { const el = x.type === "fuel" && isElec(x.fuel);
      const ik = x.type === "fuel" ? (el ? "elec" : "fuel") : x.type === "trip" ? "trip" : FB_EXP.some((c) => c[0] === x.cat) ? "x:" + x.cat : "exp";
      const col = ics[ik]?.color || (ik.startsWith("x:") && !ics[ik]?.color && ics.exp?.color) || fbSlot(ik)[3], icon = <FbIco k={ik} />;
      const cons = x.type === "fuel" ? consAt.get(x.date + ":" + x.km) : null;
      const title = x.type === "fuel" ? (el ? "Laden" : x.fuel || "Tanken") : x.type === "trip" ? `${x.from || "?"} → ${x.to || "?"}` : x.cat || "Ausgabe";
      const sub = x.type === "fuel" ? [x.km && kmFmt(x.km), cons != null && `${cons.toFixed(2).replace(".", ",")} ${el ? "kWh" : "l"}/100 km`, x.liters && `${amtStr(x.liters).replace(",00", "")} ${unitOf(x.fuel)}`].filter(Boolean)
        : x.type === "trip" ? [kmFmt(Math.max(0, x.endKm - x.startKm)), { business: "geschäftlich", private: "privat", commute: "Arbeitsweg" }[x.purpose], x.note].filter(Boolean)
        : [x.km && kmFmt(x.km), x.station, x.note].filter(Boolean);
      return (<div key={x.id} className={"fbtlrow" + (prevId === x.id ? " open" : "")}>
        <div className="frow click fbtlitem" data-dockid={x.id} onClick={() => onClick(x)}>
          <span className={"fbtldot" + (ics[ik]?.img ? " own" : "")} style={{ background: col, "--c": col }} aria-hidden="true">{icon}</span>
          <div className="grow"><b className="fbtltitle">{title}{docOf(x) && (onPrev ? <button type="button" className="fbclip fbclipbtn" title="Beleg ansehen" aria-label="Beleg ansehen" onClick={(e) => { e.stopPropagation(); onPrev(docOf(x)); }}>📎</button> : <span className="fbclip" title="Beleg angehängt"> 📎</span>)}</b><small className="muted block">{sub.join(" · ")}</small></div>
          <div className="right fbtlright"><b>{x.type === "trip" ? (x.purpose === "business" ? fmtMoney((x.endKm - x.startKm) * kmRate) : kmFmt(x.endKm - x.startKm)) : fmtMoney(+x.total || 0)}</b><small className="muted block">{fbDay(x.date)}</small></div>
          <Acts x={x} />
        </div>
        {prevId === x.id && docOf(x) && preview(x)}
      </div>); })}
  </React.Fragment>); })}</div>);
}

export { Fahrtenbuch };
