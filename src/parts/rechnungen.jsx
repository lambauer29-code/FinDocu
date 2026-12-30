// v1.5.0: aus App.jsx ausgelagert – wird erst geladen, wenn dieser Bereich geöffnet wird (schnellerer Start).
// Erzeugt mit dem Aufteil-Werkzeug; der Inhalt ist unverändert aus App.jsx übernommen.
import { createPortal } from "react-dom";
import React, { useEffect, useMemo, useState } from "react";
import * as NAS from "../nas.js";
import { syncCfg } from "../sync.js";
import { saveBlob, downloadCsv, downloadXlsx, zipBlob } from "../exports.js";
import { Glyph } from "../icons.jsx";
import { dupInvoices, lsSetEv, AddressText, CO_DEFAULT, CodeScanWin, ColRow, ColTable, CompanyFields, CurSelect, ExportMenu, FirmaPill, FitScroll, FxRow, INV_HEAD, IcoEye, IcoPrint, IcoShare, KU_LIMIT, KU_NOTE, KitBar, KitBulk, KitPickBox, KitTags, ListBar, MAvatar, MEmpty, MHead, MHero, MIco, MItem, MScroll, MStats, MenuCancel, NO_NAS_MSG, OP_HEAD, PSelect, PickMenu, SORT_NEW, STATE_UI, SearchBox, SortCtl, UnitSelect, UnitsEditor, Win, WinHero, XBtn, addDays, addMonths, artCfg, buildInvoicePdf, custLogo, custOf, daysUntil, download, dunning, exp2pick, fmtDate, fmtInv, fmtMoney, invCur, invDue, invDueEff, invEur, invFileName, invRow, invState, invTotal, isoToday, kindIcon, kitTagPrompt, lastReminder, lookupProduct, ls, mGroup, money, monthLabel, norm, opRow, openItemsPdf, openList, openPdf, parseAmt, printBlobs, r2e, remindName, serverNo, sharePdf, tintOf, toNum, todayISO, uiAlert, uiAsk, uiPrompt, uid, useCols, useListKit, useLsState, useMobileBeta, useProgressiveAuto, useSortState } from "../App.jsx";

const INTERVALS = { monatlich: 1, vierteljährlich: 3, halbjährlich: 6, jährlich: 12 };
function nextInvNumber(list, kind, co, date) {
  const pre = (kind === "angebot" ? co.prefixA || "AN" : co.prefixR || "RE") + "-" + (date || todayISO()).slice(0, 4) + "-";
  const max = list.filter((x) => (x.number || "").startsWith(pre)).reduce((m, x) => Math.max(m, parseInt(x.number.slice(pre.length), 10) || 0), 0);
  return pre + String(max + 1).padStart(3, "0");
}
/* Bereich unterhalb eines festen Kopfes: scrollt für sich, wenn genug Platz ist (sonst normal) */
// Kopfbereich beim Scrollen in der Liste einklappen, damit die Liste mehr Platz bekommt
// Ein-/Ausklappen in einem Schritt: Box wächst bzw. schrumpft oben, der Inhalt bleibt an derselben Stelle stehen (kein Springen)
const fineMouse = typeof matchMedia !== "undefined" && matchMedia("(hover:hover) and (pointer:fine)").matches;
const fileToDataUrl = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
async function downloadEInvoice(inv, co, kind) {
  co = { ...CO_DEFAULT, ...co }; const EI = await import("../einvoice.js");
  const miss = [!(co.uid || co.taxNo) && "UID oder Steuernummer", !(co.street && co.zip && co.city) && "Firmenanschrift", !co.iban && "IBAN", kind !== "ebi" && !co.email && "E-Mail", kind !== "ebi" && !co.phone && "Telefon", kind !== "ebi" && !inv.customer?.email && "E-Mail des Kunden"].filter(Boolean);
  if (miss.length && !(await uiAsk(`Für die E-Rechnung fehlt noch: ${miss.join(", ")} (Firmendaten bzw. Kunde).\nDie E-Rechnung wird trotzdem erstellt, kann aber vom Empfänger abgelehnt werden. Fortfahren?`))) return;
  const xml = kind === "ebi" ? EI.buildEbInterface(inv, co, { kuNote: KU_NOTE }) : EI.buildCII(inv, co, { kuNote: KU_NOTE, xrechnung: true });
  download(new Blob([xml], { type: "application/xml" }), `${invFileName(inv).replace(/\.pdf$/i, "")}_${kind === "ebi" ? "ebInterface" : "XRechnung"}.xml`);
}
function CompanyWin({ co, setCo, onClose }) {
  const [v, setV] = useState({ ...CO_DEFAULT, ...co });
  return (
    <Win id="company" onClose={onClose} dirty={JSON.stringify(v) !== JSON.stringify({ ...CO_DEFAULT, ...co })}>
      <div className="panelhead"><b>Firmendaten für Rechnungen</b><button className="btn primary" onClick={() => { setCo(v); onClose(); }}>Speichern</button><XBtn /></div>
      <p className="muted small">Diese Angaben erscheinen auf jeder Rechnung (Pflichtangaben nach § 11 UStG: Name und Anschrift des Unternehmens). Als Kleinunternehmer wird automatisch der Hinweis „{KU_NOTE}“ gedruckt. Auch unter Einstellungen › Rechnungen.</p>
      <CompanyFields v={v} setV={setV} />
    </Win>
  );
}
function ArticlesEditor({ articles, setArticles }) {
  const [fields] = useLsState("invoiceFields", []);
  const posFields = fields.filter((f) => f.scope === "position");
  const patchA = (id, p) => setArticles((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));
  return (<>
    {!articles.length && <p className="muted small">Noch keine Artikel. Häufige Leistungen hier anlegen oder beim Schreiben einer Rechnung mit ☆ merken.</p>}
    {articles.map((a) => (
      <div key={a.id} className="artrow">
        <input value={a.text} placeholder="Bezeichnung" onChange={(e) => patchA(a.id, { text: e.target.value })} />
        <UnitSelect value={a.unit || "Stk"} onChange={(u) => patchA(a.id, { unit: u })} />
        <input inputMode="decimal" value={String(a.price ?? "").replace(".", ",")} placeholder="Preis €" onChange={(e) => patchA(a.id, { price: e.target.value.replace(",", ".") })} />
        <button className="iconbtn" title="Löschen" onClick={() => setArticles((l) => l.filter((x) => x.id !== a.id))}>✕</button>
        {!!posFields.length && <div className="itemextra artextra">{posFields.map((f) => <input key={f.id} value={a.extra?.[f.id] || ""} placeholder={f.label} onChange={(e) => patchA(a.id, { extra: { ...(a.extra || {}), [f.id]: e.target.value } })} />)}</div>}
      </div>
    ))}
    <button className="btn" onClick={() => setArticles((l) => [...l, { id: uid(), text: "", unit: "Std", price: "" }])}>＋ Artikel / Leistung</button>
    <UnitsEditor />
  </>);
}

/* ---------- Kunden & Artikel ---------- */
function MasterDataWin({ articles, setArticles, onClose }) {
  return (
    <Win id="masterdata" onClose={onClose} dirty={false}>
      <div className="panelhead"><b>Artikel &amp; Leistungen</b><XBtn /></div>
      <ArticlesEditor articles={articles} setArticles={setArticles} />
      <p className="muted small">Kunden verwaltest du im Reiter „Kunden“.</p>
    </Win>
  );
}

/* ---------- Editor ---------- */
const PAY_METHODS = ["Überweisung", "Bar", "Bankomat/Karte", "PayPal", "Sonstiges"];
function InvoiceEditor({ inv: init, co, customers, articles, onSave, onClose, onFinalize, setArticles, onPatch, onPayWin, accounts = [], txs = [], book }) {
  const [inv, setInv] = useState(init);
  const [fields] = useLsState("invoiceFields", []);
  const invFields = fields.filter((f) => f.scope === "rechnung"), posFields = fields.filter((f) => f.scope === "position");
  const setEx = (p) => setInv((x) => ({ ...x, extra: { ...(x.extra || {}), ...p } }));
  const [scanPos, setScanPos] = useState(false), [scanMsg, setScanMsg] = useState("");
  const addPos = (it) => setInv((x) => { const items = x.items.filter((i) => i.text || i.price); const same = items.findIndex((i) => it.artNo && i.artNo === it.artNo || it.ean && i.ean === it.ean);
    if (same >= 0) return { ...x, items: items.map((i, k) => (k === same ? { ...i, qty: (Number(i.qty) || 0) + 1 } : i)) };
    return { ...x, items: [...items, it] }; });
  const onScanPos = async (code, fmt) => {
    setScanPos(false);
    const a = articles.find((x) => x.ean && x.ean === code);
    if (a) { addPos({ text: a.text, qty: 1, unit: a.unit, price: a.price, artNo: a.number || "", ean: code, ...(a.extra ? { extra: { ...a.extra } } : {}) }); setScanMsg(`✓ ${a.text} hinzugefügt`); return; }
    setScanMsg(`🔎 Suche ${code} …`);
    try { const d = await lookupProduct(code, fmt); addPos({ text: d.found ? d.name : `Artikel ${code}`, qty: 1, unit: d.unit || "Stk", price: d.price_eur ?? "", ean: code });
      setScanMsg(d.found ? `✓ ${d.name} hinzugefügt – Preis prüfen; mit ☆ als Artikel merken` : `Keine Daten zu ${code} – Bezeichnung und Preis bitte ergänzen`);
    } catch (e) { addPos({ text: `Artikel ${code}`, qty: 1, unit: "Stk", price: "", ean: code }); setScanMsg("Suche nicht möglich: " + e.message); }
  };
  const setItEx = (i, p) => setInv((x) => ({ ...x, items: x.items.map((it, k) => (k === i ? { ...it, extra: { ...(it.extra || {}), ...p } } : it)) }));
  const [saveCust, setSaveCust] = useState(!customers.some((c) => c.name === init.customer?.name));
  const locked = init.status !== "entwurf";
  const set = (p) => setInv((x) => ({ ...x, ...p }));
  const setC = (p) => setInv((x) => ({ ...x, customer: { ...(x.customer || {}), ...p } }));
  const setIt = (i, p) => setInv((x) => ({ ...x, items: x.items.map((it, k) => (k === i ? { ...it, ...p } : it)) }));
  const total = invTotal(inv);
  const warn = [];
  if (!co.name || !co.street || !co.city) warn.push("Firmendaten unvollständig (Name/Anschrift)");
  if (!inv.customer?.name) warn.push("Kunde fehlt");
  if (invEur(inv) > 400 && !(inv.customer?.address || "").trim()) warn.push("Über € 400: Anschrift des Kunden ist Pflicht");
  if (invEur(inv) > 10000 && !inv.customer?.uid) warn.push("Über € 10.000: UID des Kunden ist Pflicht (falls Unternehmer)");
  if (!(inv.items || []).some((it) => it.text && Number(it.price))) warn.push("Mindestens eine Position mit Preis");
  if (inv.kind !== "angebot" && !co.iban) warn.push("IBAN fehlt in den Firmendaten (kein Zahlen-QR-Code)");
  const blocking = warn.filter((w) => !/IBAN|UID/.test(w));
  const isA = inv.kind === "angebot";
  const pick = (name) => { const c = customers.find((x) => x.name === name); if (c) { setC({ id: c.id, name: c.name, address: c.address, uid: c.uid, email: c.email, number: c.number }); if (c.currency && c.currency !== invCur(inv)) set({ currency: c.currency, fx: null, fxDate: null, fxSrc: null }); setSaveCust(false); } else setC({ name, id: undefined }); };
  const pickArt = (i, text) => { const a = articles.find((x) => x.text === text); setIt(i, a ? { text, unit: a.unit, price: a.price, artNo: a.number || "", ...(a.extra ? { extra: { ...a.extra } } : {}) } : { text, artNo: "" }); };
  const doSave = (final) => {
    const out = { ...inv, items: inv.items.filter((it) => it.text || it.price), updatedAt: new Date().toISOString() };
    onSave(out, saveCust);
    if (final) onFinalize(out);
    onClose();
  };
  return (
    <Win dock="inv" tint={tintOf("firma")} id="invedit" defW={760} onClose={onClose} dirty={!locked && JSON.stringify(inv) !== JSON.stringify(init)}>
      <div className="panelhead"><b>{isA ? "Angebot" : "Rechnung"} {inv.number || "(Entwurf)"}</b>
        <button className="btn" onClick={async () => openPdf(await buildInvoicePdf(inv, co), invFileName(inv), "", inv.customer?.email)}>Vorschau</button>
        {!locked && <button className="btn primary" onClick={() => doSave(false)}>Speichern</button>}
        <XBtn /></div>
      {(inv.customer?.name || (inv.items || []).length > 0) && <MHero icon={isA ? "📝" : "🧾"} sub={`${isA ? "Angebot" : "Rechnung"} ${inv.number || "Entwurf"}${inv.date ? " · " + fmtDate(inv.date) : ""}`} title={inv.customer?.name || "Ohne Kunde"} value={fmtInv(inv)}
        pills={[{ label: invState(inv), cls: { bezahlt: "st-paid", "überfällig": "st-over", offen: "st-open" }[invState(inv)] || "st-draft" }]} />}
      <WinHero icon={isA ? "📝" : "🧾"} title={(isA ? "Angebot " : "Rechnung ") + (inv.number || "(Entwurf)")} scope={<FirmaPill />}
        chip={(STATE_UI[invState(inv)]?.[0] || invState(inv)) + (!isA && invState(inv) !== "bezahlt" && invState(inv) !== "entwurf" && invDueEff(inv) ? " · fällig " + fmtDate(invDueEff(inv)) : "") + " · " + fmtInv(inv)}
        hint={[inv.customer?.name, inv.date && "erstellt " + fmtDate(inv.date)].filter(Boolean).join(" · ") || null} />
      {locked && <p className="warn small">Diese {isA ? "Angebot" : "Rechnung"} ist ausgestellt und kann nicht mehr geändert werden (Rechnungen dürfen nachträglich nicht verändert werden – bei Fehlern stornieren und neu ausstellen).</p>}
      <fieldset disabled={locked}>
        <legend>Kunde</legend>
        <label>Name / Firma<input list="custlist" value={inv.customer?.name || ""} onChange={(e) => pick(e.target.value)} placeholder="Name oder gespeicherten Kunden wählen" /></label>
        <datalist id="custlist">{customers.map((c) => <option key={c.id} value={c.name} />)}</datalist>
        <AddressText value={inv.customer?.address || ""} onChange={(a) => setC({ address: a })} />
        <div className="grid2">
          <label>E-Mail<input value={inv.customer?.email || ""} onChange={(e) => setC({ email: e.target.value })} /></label>
          <label>UID (bei Firmenkunden)<input value={inv.customer?.uid || ""} onChange={(e) => setC({ uid: e.target.value })} /></label>
        </div>
        <label className="check"><input type="checkbox" checked={saveCust} onChange={(e) => setSaveCust(e.target.checked)} /> Kunde merken</label>
      </fieldset>
      <fieldset disabled={locked}>
        <legend>Daten</legend>
        <div className="grid2">
          <label>{isA ? "Angebotsdatum" : "Rechnungsdatum"}<input type="date" value={inv.date} onChange={(e) => set({ date: e.target.value })} /></label>
          {isA ? <label>Gültig (Tage)<input type="number" inputMode="numeric" value={inv.validDays ?? co.validDays} onChange={(e) => set({ validDays: Number(e.target.value) })} /></label>
            : <label>Zahlungsziel (Tage)<input type="number" inputMode="numeric" value={inv.dueDays ?? co.dueDays} onChange={(e) => set({ dueDays: Number(e.target.value) })} /></label>}
        </div>
        <div className="grid2"><label>Währung<CurSelect value={invCur(inv)} onChange={(c) => set({ currency: c, fx: null, fxDate: null, fxSrc: null })} /></label>
          {invCur(inv) !== "EUR" && <small className="muted fxnote">Rechnung, E-Rechnung und Mahnungen in {invCur(inv)}. Kein Zahlen-QR-Code (nur für Euro). Für Summen und Steuer wird in Euro umgerechnet.</small>}</div>
        {invCur(inv) !== "EUR" && <FxRow cur={invCur(inv)} date={inv.date} amount={total} fx={inv.fx} fxDate={inv.fxDate} fxSrc={inv.fxSrc} eur={null} onPatch={(x) => set({ fx: x.eur && total ? total / x.eur : x.fx ?? inv.fx, fxDate: x.eur ? null : x.fxDate ?? inv.fxDate, fxSrc: x.eur ? "aus Euro-Betrag" : x.fxSrc ?? inv.fxSrc })} />}
        {!isA && <div className="grid2">
          <label>Leistung am / ab<input type="date" value={inv.serviceFrom || ""} onChange={(e) => set({ serviceFrom: e.target.value })} /></label>
          <label>Leistung bis (optional)<input type="date" value={inv.serviceTo || ""} onChange={(e) => set({ serviceTo: e.target.value })} /></label>
        </div>}
        {!!invFields.length && <div className="grid2">{invFields.map((f) => <label key={f.id}>{f.label}<input value={inv.extra?.[f.id] || ""} onChange={(e) => setEx({ [f.id]: e.target.value })} /></label>)}</div>}
      </fieldset>
      <fieldset disabled={locked} className="itemsfs">
        <legend>Positionen</legend>
        <datalist id="artlist">{articles.filter((a) => !a.inactive && a.text).map((a) => <option key={a.id} value={a.text}>{[a.number, a.price ? "€ " + money(a.price) + " / " + (a.unit || "") : ""].filter(Boolean).join(" · ")}</option>)}</datalist>
        {inv.items.map((it, i) => (
          <div key={i} className="itemwrap">
          <div className="itemrow">
            <input className="itxt" list="artlist" value={it.text} placeholder="Leistung / Artikel" onChange={(e) => pickArt(i, e.target.value)} />
            <input className="iqty" inputMode="decimal" value={String(it.qty ?? "").replace(".", ",")} onChange={(e) => setIt(i, { qty: e.target.value.replace(",", ".") })} aria-label="Menge" />
            <UnitSelect className="iunit" value={it.unit || "Stk"} onChange={(u) => setIt(i, { unit: u })} />
            <input className="iprice" inputMode="decimal" value={String(it.price ?? "").replace(".", ",")} placeholder={"Preis " + (invCur(inv) === "EUR" ? "€" : invCur(inv))} onChange={(e) => setIt(i, { price: e.target.value.replace(",", ".") })} aria-label="Einzelpreis" />
            <b className="isum">{fmtMoney((Number(it.qty) || 0) * (Number(it.price) || 0), invCur(inv))}</b>
            <span className="iact">
              {it.text && !articles.some((a) => a.text === it.text) && <button type="button" className="iconbtn" title="Als Artikel merken" onClick={() => { const C = artCfg(); const no = C.autoNo ? C.prefix + String(articles.reduce((m, a) => Math.max(m, String(a.number || "").startsWith(C.prefix) ? parseInt(a.number.slice(C.prefix.length), 10) || 0 : 0), 0) + 1).padStart(3, "0") : ""; setArticles((l) => [...l, { id: uid(), text: it.text, unit: it.unit, price: it.price, extra: it.extra, number: no, ean: it.ean || "" }]); setIt(i, { artNo: no }); }}>☆</button>}
              <button type="button" className="iconbtn" title="Position löschen" onClick={() => set({ items: inv.items.filter((_, k) => k !== i) })}>✕</button>
            </span>
          </div>
          {!!posFields.length && <div className="itemextra">{posFields.map((f) => <input key={f.id} value={it.extra?.[f.id] || ""} placeholder={f.label} aria-label={f.label} onChange={(e) => setItEx(i, { [f.id]: e.target.value })} />)}</div>}
          </div>
        ))}
        <div className="posbtns">
          <button type="button" className="btn sm" onClick={() => set({ items: [...inv.items, { text: "", qty: 1, unit: "Stk", price: "" }] })}>＋ Position</button>
          <button type="button" className="btn sm" onClick={() => setScanPos(true)}>📷 Artikel scannen</button>
        </div>
        {scanMsg && <small className="muted block" style={{ marginTop: 6 }}>{scanMsg}</small>}
        <div className="invtotal"><span>Gesamt</span><b>{fmtMoney(total, invCur(inv))}{invCur(inv) !== "EUR" && inv.fx > 0 && <small className="muted block">≈ {fmtMoney(invEur(inv))}</small>}</b></div>
        <small className="muted">{KU_NOTE}</small>
      </fieldset>
      <fieldset disabled={locked}>
        <legend>Texte</legend>
        <label>Einleitung<textarea rows={2} value={inv.intro ?? (isA ? co.introA : co.intro)} onChange={(e) => set({ intro: e.target.value })} /></label>
        <label>Schlusstext<textarea rows={2} value={inv.outro ?? co.outro} onChange={(e) => set({ outro: e.target.value })} /></label>
      </fieldset>
      {!isA && init.status !== "storniert" && (() => {
        const paid = locked ? inv.status === "bezahlt" : !!inv.prePaid;
        const setPay = (p) => {
          const next = { paidAt: p.paidAt ?? inv.paidAt ?? todayISO(), payMethod: p.payMethod ?? inv.payMethod ?? "Überweisung" };
          const isPaid = p.paid ?? paid;
          if (locked && isPaid && !paid && onPayWin) { onPayWin(inv); return; }
          if (locked) { const q = { status: isPaid ? "bezahlt" : "offen", paidAt: isPaid ? next.paidAt : null, payMethod: isPaid ? next.payMethod : null }; setInv((x) => ({ ...x, ...q })); onPatch?.(inv.id, q); }
          else set({ prePaid: isPaid, paidAt: isPaid ? next.paidAt : null, payMethod: isPaid ? next.payMethod : null });
        };
        return (
          <fieldset className="payfs">
            <legend>Zahlung</legend>
            <div className="seg">
              <button className={!paid ? "on" : ""} onClick={() => setPay({ paid: false })}>⏳ Offen</button>
              <button className={paid ? "on" : ""} onClick={() => setPay({ paid: true })}>✓ Bezahlt</button>
            </div>
            {paid && <div className="grid2">
              <label>Bezahlt am<input type="date" value={inv.paidAt || todayISO()} onChange={(e) => setPay({ paidAt: e.target.value })} /></label>
              <label>Zahlungsart<PSelect value={inv.payMethod || "Überweisung"} onChange={(e) => setPay({ payMethod: e.target.value })}>{PAY_METHODS.map((m) => <option key={m}>{m}</option>)}</PSelect></label>
            </div>}
            {paid && !locked && accounts.length > 0 && (
              <label>Auf Konto buchen<PSelect value={inv.prePaidAccount ?? (ls.get("payAccount", "") || accounts.find((x) => x.kind === "bank")?.id || "")} onChange={(e) => {
                const a = accounts.find((x) => x.id === e.target.value);
                set({ prePaidAccount: e.target.value, ...(a?.kind === "cash" ? { payMethod: "Bar" } : inv.payMethod === "Bar" ? { payMethod: "Überweisung" } : {}) });
              }}>
                <option value="">– ohne Buchung –</option>
                {accounts.filter((a) => a.kind !== "broker").map((a) => <option key={a.id} value={a.id}>{a.icon && a.icon !== "none" ? a.icon : kindIcon(a.kind)} {a.name}</option>)}
              </PSelect></label>)}
            {paid && !locked && (inv.prePaidAccount ?? (ls.get("payAccount", "") || accounts.find((x) => x.kind === "bank")?.id || "")) && (() => {
              const accId = inv.prePaidAccount ?? (ls.get("payAccount", "") || accounts.find((x) => x.kind === "bank")?.id || "");
              return (<>
                <div className="seg" style={{ marginTop: 10 }}>
                  <button className={!inv.prePaidTx ? "on" : ""} onClick={() => set({ prePaidTx: null })}>＋ Neue Buchung</button>
                  <button className={inv.prePaidTx ? "on" : ""} onClick={() => set({ prePaidTx: inv.prePaidTx || "pick" })}>🔗 Vorhandene Buchung</button>
                </div>
                {inv.prePaidTx && <TxPicker txs={txs} accountId={accId} amount={invEur(inv)} number={inv.number} customer={inv.customer?.name} fromDate=""
                  value={inv.prePaidTx === "pick" ? "" : inv.prePaidTx} onChange={(id) => { const t = txs.find((x) => x.id === id); set({ prePaidTx: id, paidAt: t?.date || inv.paidAt }); }} />}
              </>);
            })()}
            {locked && paid && !inv.paidTx && onPayWin && accounts.length > 0 && <button className="btn" style={{ margin: "4px 0 8px" }} onClick={() => onPayWin(inv)}>🔗 Kontobuchung nachträglich zuordnen</button>}
            {locked && paid && inv.paidAccount && <small className="block" style={{ marginBottom: 4 }}>🔗 Gebucht auf „{accounts.find((a) => a.id === inv.paidAccount)?.name || "Konto"}“{inv.paidAmount ? " · " + fmtMoney(inv.paidAmount) : ""}</small>}
            {locked && paid && inv.paidTx && book && (() => { const bd = book.belegOf?.(inv.id); return bd
              ? <div className="belegchip" role="button" tabIndex={0} onClick={() => book.viewBeleg(bd)} title="Rechnung (PDF) ansehen">{bd.thumb ? <img src={bd.thumb} alt="" /> : <span>📄</span>}<span className="grow"><b>📎 Beleg angehängt</b><small className="muted block">{bd.fileName || bd.title}</small></span>
                  <button className="btn sm" onClick={(e) => { e.stopPropagation(); book.viewBeleg(bd); }}>Ansehen</button>
                  <button className="btn sm" onClick={(e) => { e.stopPropagation(); book.openDoc(bd.id); }} title="In Dokumente öffnen">Dokument</button></div>
              : <button className="btn" style={{ margin: "4px 0 8px" }} onClick={() => book.attach(inv.id, inv.paidTx)}>📎 Rechnung als Beleg an die Buchung hängen</button>; })()}
            <small className="muted">{locked ? (paid ? "Wird sofort gespeichert." : "„Bezahlt“ öffnet das Buchen des Zahlungseingangs.") : paid ? "Beim Ausstellen wird die Rechnung als bezahlt geführt und – falls ein Konto gewählt ist – der Zahlungseingang dort als Einnahme gebucht. Auf dem PDF steht „Betrag dankend erhalten“." : "Zahlungsaufforderung mit Frist und QR-Code wird gedruckt."}</small>
          </fieldset>
        );
      })()}
      {!isA && !locked && (
        <fieldset>
          <legend>Wiederkehrend</legend>
          <label className="check"><input type="checkbox" checked={!!inv.repeat} onChange={(e) => set({ repeat: e.target.checked ? { interval: "monatlich" } : null })} /> Diese Rechnung regelmäßig neu als Entwurf vorbereiten</label>
          {inv.repeat && <label>Intervall<PSelect value={inv.repeat.interval} onChange={(e) => set({ repeat: { interval: e.target.value } })}>{Object.keys(INTERVALS).map((k) => <option key={k}>{k}</option>)}</PSelect></label>}
        </fieldset>
      )}
      {!!warn.length && !locked && <div className="invwarn">{warn.map((w) => <div key={w}>⚠︎ {w}</div>)}</div>}
      {scanPos && createPortal(<CodeScanWin title="Artikel scannen" onClose={() => setScanPos(false)} onResult={onScanPos} />, document.querySelector(".app") || document.body)}
      {!locked && <button className="btn primary wide" disabled={!!blocking.length} onClick={() => doSave(true)}>{isA ? "Angebot ausstellen" : "Rechnung ausstellen"} – Nummer vergeben</button>}
    </Win>
  );
}

/* ---------- Mahnung ---------- */
function RemindWin({ inv, co, onDone, onClose }) {
  const level = Math.min((inv.reminders || []).length, dunning().levels.length - 1);
  const lv = dunning().levels[level] || {};
  const [days, setDays] = useState(Number(lv.days) || 7), [fee, setFee] = useState(Number(lv.fee) ? String(lv.fee) : "");
  const r = { level, date: todayISO(), due: addDays(todayISO(), days), fee: toNum(fee) };
  const next = { ...inv, reminders: [...(inv.reminders || []), r] };
  return (
    <Win id="remind" onClose={onClose} small center dirty={false}>
      <div className="panelhead"><b>{remindName(level)}</b><XBtn /></div>
      <p className="small">Rechnung <b>{inv.number}</b> an {inv.customer?.name} über <b>{fmtMoney(invTotal({ ...inv, fee: 0 }), invCur(inv))}</b>, fällig seit {fmtDate(invDueEff(inv))} ({-daysUntil(invDueEff(inv))} Tage).</p>
      <div className="grid2">
        <label>Neue Frist (Tage)<input type="number" inputMode="numeric" value={days} onChange={(e) => setDays(Number(e.target.value))} /></label>
        <label>Mahnspesen € (optional)<input inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="0" /></label>
      </div>
      <div className="actions">
        <button className="btn" onClick={async () => openPdf(await buildInvoicePdf(next, co, r), invFileName(inv, r))}>Vorschau</button>
        <button className="btn primary" onClick={async () => { const pdf = await buildInvoicePdf(next, co, r); onDone(next); onClose(); sharePdf(pdf, invFileName(inv, r), remindName(level) + " " + inv.number, inv.customer?.email); }}>Erstellen & senden</button>
      </div>
      <p className="muted small">Wird im Verlauf der Rechnung vermerkt. Das PDF kannst du per Mail, WhatsApp usw. teilen.</p>
    </Win>
  );
}

/* ---------- Buchung eines Kontos suchen (Betrag automatisch vorgefiltert) ---------- */
function TxPicker({ txs = [], accountId, amount, number = "", customer = "", fromDate = "", value, onChange, onConfirm }) {
  const [q, setQ] = useState("");
  const [onlyAmt, setOnlyAmt] = useState(true);
  const [older, setOlder] = useState(false);
  const num = norm(number).replace(/\s/g, ""), cust = norm(customer).split(" ")[0] || "§";
  const base = txs.filter((t) => t.amount > 0 && (!t.invoiceId || t.id === value) && (!accountId || t.accountId === accountId));
  const amtHits = base.filter((t) => Math.abs(t.amount - amount) < 0.01).length;
  const useAmt = onlyAmt && amtHits > 0 && !q;
  const qNum = Number(q.replace(/[€\s.]/g, "").replace(",", "."));
  const list = base
    .filter((t) => older || q || !fromDate || t.date >= addDays(fromDate, -7))
    .filter((t) => !useAmt || Math.abs(t.amount - amount) < 0.01)
    .filter((t) => !q || (qNum && /^[\d.,€\s]+$/.test(q) ? Math.abs(t.amount - qNum) < 0.01 || String(t.amount).startsWith(String(qNum)) : norm(`${t.counterparty} ${t.purpose} ${t.bookingText || ""}`).includes(norm(q))))
    .map((t) => ({ t, score: (Math.abs(t.amount - amount) < 0.01 ? 4 : 0) + (norm(`${t.purpose} ${t.counterparty}`).replace(/\s/g, "").includes(num) && num ? 5 : 0) + (norm(t.counterparty).includes(cust) ? 2 : 0) }))
    .sort((a, b) => b.score - a.score || b.t.date.localeCompare(a.t.date)).slice(0, 40);
  return (
    <div className="txpicker">
      <SearchBox value={q} placeholder="Buchung suchen – Name, Text oder Betrag" onChange={setQ} />
      <div className="txpfilter">
        {amtHits > 0 && !q && <button className={"chip" + (onlyAmt ? " on" : "")} onClick={() => setOnlyAmt(!onlyAmt)}>Betrag {fmtMoney(amount)} ({amtHits})</button>}
        {fromDate && !q && <button className={"chip" + (older ? " on" : "")} onClick={() => setOlder(!older)}>auch vor {fmtDate(addDays(fromDate, -7))}</button>}
        <small className="muted">{list.length} Eingang{list.length === 1 ? "" : "e"}</small>
      </div>
      <div className="paycands">
        {list.map(({ t, score }) => (
          <div key={t.id} role="radio" aria-checked={value === t.id} tabIndex={0} className={"frow click" + (value === t.id ? " on" : "")}
            onClick={() => onChange(t.id)} onDoubleClick={() => { onChange(t.id); onConfirm?.(t.id); }} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); onChange(t.id); } }}>
            <span className={"txradio" + (value === t.id ? " on" : "")} />
            <div className="grow"><b>{t.counterparty || "Eingang"}{score >= 9 ? " ⭐" : ""}</b><small className="muted block">{fmtDate(t.date)} · {(t.purpose || "").slice(0, 80)}</small></div>
            <b className="pos">{fmtMoney(t.amount)}</b>
          </div>))}
        {!list.length && <p className="small muted">Keine passenden Eingänge{accountId ? " auf diesem Konto" : ""}. Suchbegriff ändern, „auch vor …“ antippen oder Umsätze importieren.</p>}
      </div>
    </div>
  );
}

/* ---------- Zahlungseingang verbuchen ---------- */
function PayWin({ inv, book, onDone, onClose }) {
  const accs = (book?.accounts || []).filter((a) => a.kind !== "broker");
  const total = invTotal(inv);
  const lastAcc = ls.get("payAccount", "");
  const [accountId, setAcc] = useState(() => (accs.find((a) => a.id === lastAcc) || accs.find((a) => a.kind === "bank") || accs[0] || {}).id || "");
  const [date, setDate] = useState(inv.paidAt || todayISO()), [amount, setAmount] = useState(String(total).replace(".", ","));
  const [method, setMethod] = useState("Überweisung");
  const acc = accs.find((a) => a.id === accountId);
  useEffect(() => { if (acc?.kind === "cash") setMethod("Bar"); else if (method === "Bar") setMethod("Überweisung"); }, [accountId]);
  const num = (inv.number || "").toLowerCase().replace(/\s/g, "");
  const val = parseAmt(amount) || 0;
  // passende Eingänge: gleicher Betrag oder Rechnungsnummer im Text, ab Rechnungsdatum, noch nicht verknüpft
  const cands = (book?.txs || []).filter((t) => t.amount > 0 && !t.invoiceId && t.date >= (inv.date || "") && (!accountId || t.accountId === accountId))
    .map((t) => ({ t, score: (Math.abs(t.amount - total) < 0.01 ? 2 : 0) + (`${t.purpose} ${t.counterparty}`.toLowerCase().replace(/\s/g, "").includes(num) ? 3 : 0) + (norm(t.counterparty).includes(norm(inv.customer?.name || "").split(" ")[0] || "§") ? 1 : 0) }))
    .filter((x) => x.score > 0).sort((a, b) => b.score - a.score || b.t.date.localeCompare(a.t.date)).slice(0, 6);
  const [mode, setMode] = useState("link");
  let [txId, setTxId] = useState(cands[0]?.t.id || "");
  useEffect(() => { if (!(book?.txs || []).some((t) => t.id === txId && t.accountId === accountId)) setTxId(""); }, [accountId]);
  const done = async (pick) => {
    if (typeof pick === "string") { txId = pick; }
    ls.set("payAccount", accountId);
    let paidTx = null, created = false;
    if (accountId && mode === "create" && val > 0) { paidTx = await book.create({ inv, accountId, date, amount: val, method }); created = true; }
    if (mode === "link" && txId) { paidTx = await book.link(txId, inv); const t = book.txs.find((x) => x.id === txId); if (t) { setDate(t.date); } }
    const t = mode === "link" ? book.txs.find((x) => x.id === txId) : null;
    onDone({ status: "bezahlt", paidAt: t ? t.date : date, payMethod: method, paidAccount: t ? t.accountId : accountId || null, paidTx, paidTxCreated: created, paidAmount: t ? t.amount : val });
    onClose();
  };
  return (
    <Win id="paywin" onClose={onClose} small center dirty={false}>
      <div className="panelhead"><b>Zahlungseingang {inv.number}</b><button className="btn primary" disabled={mode === "link" && accountId ? !txId : false} onClick={() => done()}>{inv.status === "bezahlt" ? "Zuordnen" : "Als bezahlt buchen"}</button><XBtn /></div>
      <p className="small muted">{inv.customer?.name} · Rechnungsbetrag <b>{fmtMoney(total, invCur(inv))}</b></p>
      {!accs.length ? <p className="small warn">Noch kein Konto angelegt – die Rechnung wird nur als bezahlt markiert. Konten legst du im Reiter „Konten“ an.</p> : <>
        <label>Konto<PSelect value={accountId} onChange={(e) => setAcc(e.target.value)}>
          {accs.map((a) => <option key={a.id} value={a.id}>{a.icon && a.icon !== "none" ? a.icon : kindIcon(a.kind)} {a.name}</option>)}
          <option value="">– ohne Buchung (nur als bezahlt markieren) –</option>
        </PSelect></label>
        {accountId && <div className="seg" style={{ marginTop: 10 }}>
          <button className={mode === "link" ? "on" : ""} onClick={() => setMode("link")}>🔗 Vorhandene Buchung{cands.length ? ` (${cands.length} passend)` : ""}</button>
          <button className={mode === "create" ? "on" : ""} onClick={() => setMode("create")}>＋ Neue Buchung</button>
        </div>}
        {accountId && mode === "link" && <TxPicker txs={book?.txs} accountId={accountId} amount={total} number={inv.number} customer={inv.customer?.name} fromDate={inv.date} value={txId} onChange={setTxId} onConfirm={done} />}
        {accountId && mode === "create" && <div className="grid2">
          <label>Datum<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label>Betrag €<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        </div>}
      </>}
      {(mode === "create" || !accountId || !accs.length) && <label>Zahlungsart<PSelect value={method} onChange={(e) => setMethod(e.target.value)}>{PAY_METHODS.map((m) => <option key={m}>{m}</option>)}</PSelect></label>}
      {(() => { const st = mode === "link" && accountId ? (book?.txs || []).find((x) => x.id === txId) : null; return (
        <div className="payfoot">
          {mode === "link" && accountId ? (st ? <span className="small"><b>✓ {st.counterparty || "Eingang"}</b> · {fmtDate(st.date)} · <b className="pos">{fmtMoney(st.amount)}</b></span> : <span className="small muted">Buchung oben antippen (Doppelklick bucht sofort)</span>) : <span />}
          <button className="btn primary" disabled={mode === "link" && accountId ? !txId : false} onClick={() => done()}>{mode === "link" && accountId ? (inv.status === "bezahlt" ? "🔗 Buchung verknüpfen" : "🔗 Verknüpfen & als bezahlt buchen") : "✓ Als bezahlt buchen"}</button>
        </div>); })()}
      <p className="muted small">{accountId && mode === "create" ? `Legt auf „${acc?.name}“ eine Einnahme mit Verwendungszweck ${inv.number} an.` : accountId && mode === "link" ? "Die gewählte Buchung wird mit der Rechnung verknüpft (Kategorie Einnahmen)." : ""}</p>
    </Win>
  );
}

/* ---------- Status-Pill mit Menü (Rechnungen + Mahnungen) ---------- */
function StatusMenu({ x, s, book, onPay, onUnpay, onPatch }) {
  const [label, cls] = STATE_UI[s] || [s, ""];
  return (
    <details className="more stmenu" onClick={(e) => e.stopPropagation()}>
      <summary className={"stpill " + cls} title="Status ändern">{label} <span className="stcaret">▾</span></summary>
      <div className="moremenu" onClick={(e) => { if (e.target.closest("button")) e.currentTarget.closest("details").open = false; }}>
        <button className={s === "bezahlt" ? "cur" : ""} onClick={() => s !== "bezahlt" && onPay(x)}>Bezahlt</button>
        <button className={s === "offen" ? "cur" : ""} onClick={async () => { if (s === "bezahlt") await onUnpay(x); onPatch(x.id, { status: "offen", overdue: false }); }}>Offen</button>
        <button className={s === "überfällig" ? "cur" : ""} onClick={async () => { if (s === "bezahlt") await onUnpay(x); onPatch(x.id, { status: "offen", overdue: true }); }}>Überfällig</button>
        {s === "bezahlt" && !x.paidTx && book?.accounts?.length > 0 && <button onClick={() => onPay(x)}>🔗 Buchung zuordnen</button>}
        {s !== "storniert" ? <button className="red" onClick={async () => (await uiAsk(`Rechnung ${x.number} stornieren? Sie bleibt im Verlauf, zählt aber nicht mehr zum Umsatz.`)) && onPatch(x.id, { status: "storniert" })}>Stornieren</button>
          : <button className="cur">Storniert</button>}
      <MenuCancel /></div>
    </details>
  );
}
const unpayInv = async (x, book, patch) => {
  if (x.paidTx && book) { const created = x.paidTxCreated; await book.unlink(x.paidTx, created ? (await uiAsk("Die dabei angelegte Buchung ebenfalls löschen?")) : false); }
  patch(x.id, { status: "offen", paidAt: null, paidTx: null, paidTxCreated: false, paidAccount: null, payMethod: null });
};

/* ---------- Seite ---------- */
function InvoicesPage({ me, txs = [], notify, onArchive, setTab, req = 0, book }) {
  const mob = useMobileBeta();
  const [list, setList] = useLsState("invoices", []);
  const [templates, setTemplates] = useLsState("invoiceTemplates", []);
  const [customers, setCustomers] = useLsState("customers", []);
  const [articles, setArticles] = useLsState("articles", []);
  const [co, setCo] = useLsState("company", { ...CO_DEFAULT, name: me?.company || "", owner: me?.name || "" });
  const [edit, setEdit] = useState(null), [coOpen, setCoOpen] = useState(false), [mdOpen, setMdOpen] = useState(false), [remind, setRemind] = useState(null);
  useEffect(() => { const id = ls.get("invOpenReq", null); if (!id) return; ls.set("invOpenReq", null); const x = list.find((i) => i.id === id); if (x) setEdit(x); }, []);
  const [payFor2, setPayFor2] = useState(null);
  const unpay = async (x) => {
    if (x.paidTx && book) { const created = x.paidTxCreated; if (created ? (await uiAsk("Die dabei angelegte Buchung ebenfalls löschen?")) : true) await book.unlink(x.paidTx, created); else await book.unlink(x.paidTx, false); }
    patch(x.id, { status: "offen", paidAt: null, paidTx: null, paidTxCreated: false, paidAccount: null, payMethod: null });
  };
  const [filter, setFilter] = useState("alle"), [q, setQ] = useState("");
  // Test „Neue Listen“: Jahr, Sortierung, Tags, gespeicherte Ansichten, Mehrfachauswahl
  const lt = true; // „Neue Listen“ fix übernommen (v0.82)
  const [yr, setYr] = useState(""), [tagF, setTagF] = useState(""), [pick, setPick] = useState(null);
  const [sortBy, setSortBy, sortDir] = useSortState("invoices", "datum");
  const [views, setViews] = useLsState("views:invoices", []);
  const togglePick = (id) => setPick((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const coOk = co.name && co.street && co.city;

  // wiederkehrende Rechnungen: fällige Entwürfe anlegen
  useEffect(() => {
    const today = todayISO(); let made = 0; const add = [];
    const tpl = templates.map((t) => {
      if (!t.active) return t; let next = t.next;
      while (next && next <= today && made < 24) {
        const from = next, to = addDays(addMonths(next, INTERVALS[t.interval] || 1), -1);
        add.push({ ...t.inv, id: uid(), kind: "rechnung", status: "entwurf", number: "", date: from, serviceFrom: from, serviceTo: to, fromTemplate: t.id, reminders: [], createdAt: new Date().toISOString() });
        next = addMonths(next, INTERVALS[t.interval] || 1); made++;
      }
      return { ...t, next };
    });
    if (add.length) { setList((l) => [...add, ...l]); setTemplates(tpl); notify?.(`${add.length} wiederkehrende Rechnung${add.length > 1 ? "en" : ""} als Entwurf vorbereitet`); }
  }, []);

  useEffect(() => {
    const pc = ls.get("pendingInvoice", null); if (!pc) return; ls.set("pendingInvoice", null);
    newDoc(pc.kind || "rechnung", pc.customer);
  }, [req]);
  const newDoc = (kind, cust) => setEdit({ id: uid(), kind, status: "entwurf", number: "", date: todayISO(), serviceFrom: todayISO(), dueDays: co.dueDays, validDays: co.validDays,
    customer: cust ? { id: cust.id, name: cust.name, address: cust.address || "", uid: cust.uid || "", email: cust.email || "", number: cust.number || "", contact: cust.contact || "" } : { name: "", address: "" }, items: [{ text: "", qty: 1, unit: kind === "angebot" ? "Pausch." : "Std", price: "" }], reminders: [], createdAt: new Date().toISOString(), ...(cust?.currency && cust.currency !== "EUR" ? { currency: cust.currency } : {}) });
  const save = (inv0, saveCust) => {
    // Kunde fest verknüpfen (Kunden-ID in der Rechnung) – neu angelegte Kunden bekommen sofort eine ID
    let inv = inv0;
    if (inv.customer?.name && !inv.customer.id) { const ex = custOf(inv, customers); const cid = ex?.id || (saveCust ? uid() : null); if (cid) inv = { ...inv, customer: { ...inv.customer, id: cid } }; }
    setList((l) => (l.some((x) => x.id === inv.id) ? l.map((x) => (x.id === inv.id ? inv : x)) : [inv, ...l]));
    if (saveCust && inv.customer?.name) setCustomers((l) => (l.some((c) => c.id === inv.customer.id || c.name === inv.customer.name) ? l : [...l, { ...inv.customer, id: inv.customer.id || uid() }]));
    if (inv.repeat && !inv.fromTemplate) {
      const t = { id: uid(), name: inv.customer?.name || "Wiederkehrend", interval: inv.repeat.interval, next: addMonths(inv.serviceFrom || inv.date, INTERVALS[inv.repeat.interval]), active: true,
        inv: { ...inv, repeat: null, number: "", status: "entwurf", reminders: [] } };
      setTemplates((l) => [...l, t]); setList((l) => l.map((x) => (x.id === inv.id ? { ...x, repeat: null, fromTemplate: t.id } : x)));
      notify?.(`Wiederkehrend: nächster Entwurf am ${fmtDate(t.next)}`);
    }
  };
  const [dupTick, setDupTick] = useState(0), dups = useMemo(() => dupInvoices(list), [list, dupTick]);
  const finalize = async (inv) => {
    const accId = inv.prePaid ? (inv.prePaidAccount ?? (ls.get("payAccount", "") || book?.accounts.find((x) => x.kind === "bank")?.id || "")) : "";
    const number = await finalizeList(inv); if (!number) return;
    if (accId && book && inv.kind === "rechnung" && book.accounts.some((a) => a.id === accId)) {
      setTimeout(async () => {
        // v1.5.0: Nummer wird direkt weitergereicht (vorher aus dem gespeicherten Stand gelesen – auf langsamen Geräten noch ohne Nummer)
        const cur = { ...inv, ...(ls.get("invoices", []).find((x) => x.id === inv.id) || {}), number };
        ls.set("payAccount", accId);
        if (cur.prePaidTx === "pick") return;
        if (cur.prePaidTx) {
          const t = book.txs.find((x) => x.id === cur.prePaidTx); await book.link(cur.prePaidTx, cur);
          patch(inv.id, { paidTx: cur.prePaidTx, paidTxCreated: false, paidAccount: t?.accountId || accId, paidAmount: t?.amount, paidAt: t?.date || cur.paidAt });
        } else {
          const txId = await book.create({ inv: cur, accountId: accId, date: cur.paidAt || cur.date, amount: invEur(cur), method: cur.payMethod });
          patch(inv.id, { paidTx: txId, paidTxCreated: true, paidAccount: accId, paidAmount: invEur(cur) });
        }
      }, 50);
    }
  };
  const finalizeList = async (inv) => {
    // v1.6.0: ohne NAS kann ein anderes Gerät dieselbe Nummer schon vergeben haben – liegt dort Neues bereit, zuerst holen
    if (!NAS.nasOn() && (syncCfg().pending || 0) > 0 && (await uiAsk("Auf einem anderen Gerät wurde etwas geändert. Vielleicht wurde dort schon eine Rechnung mit der nächsten Nummer ausgestellt.\n\nZuerst den neuen Stand laden? Diese Rechnung bleibt als Entwurf gespeichert.", { ok: "Zuerst laden", cancel: "Trotzdem ausstellen" }))) { setTimeout(() => location.reload(), 400); return null; }
    const known = [...list, ...ls.get("invoices", [])];
    const local = nextInvNumber(known, inv.kind, co, inv.date), pre = local.slice(0, local.lastIndexOf("-") + 1);
    let n; try { n = await serverNo("inv:" + pre, parseInt(local.slice(pre.length), 10) || 1); } catch { uiAlert(NO_NAS_MSG + "\nDie Rechnung bleibt als Entwurf gespeichert."); return null; }
    const number = pre + String(n).padStart(3, "0");
    setList((l) => l.map((x) => (x.id === inv.id ? { ...x, number, status: x.prePaid && x.kind === "rechnung" ? "bezahlt" : "offen", paidAt: x.prePaid ? x.paidAt || x.date : x.paidAt, issuedAt: new Date().toISOString() } : x)));
    notify?.(`${inv.kind === "angebot" ? "Angebot" : "Rechnung"} ${number} ausgestellt`);
    return number;
  };
  const patch = (id, p) => setList((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const toInvoice = (a) => { patch(a.id, { status: "angenommen" }); setEdit({ ...a, id: uid(), kind: "rechnung", status: "entwurf", number: "", date: todayISO(), serviceFrom: todayISO(), fromOffer: a.number, intro: undefined, dueDays: co.dueDays, reminders: [] }); };
  const copyAsNew = (x) => setEdit({ ...x, id: uid(), status: "entwurf", number: "", date: todayISO(), reminders: [], paidAt: null, fromOffer: null });

  // Zahlungseingang in Kontobuchungen erkennen (Betrag gleich + Nummer im Verwendungszweck)
  const payFor = (inv) => {
    if (inv.kind !== "rechnung" || !inv.number || invState(inv) === "bezahlt" || invState(inv) === "entwurf") return null;
    const tot = invEur({ ...inv, fee: 0 }), num = inv.number.toLowerCase().replace(/\s/g, "");
    return txs.find((t) => t.amount > 0 && t.date >= inv.date && (Math.abs(t.amount - tot) < (invCur(inv) === "EUR" ? 0.01 : Math.max(1, tot * 0.03)) || Math.abs(t.amount - invEur(inv)) < (invCur(inv) === "EUR" ? 0.01 : Math.max(1, tot * 0.03))) && `${t.purpose} ${t.counterparty}`.toLowerCase().replace(/\s/g, "").includes(num));
  };

  const year = todayISO().slice(0, 4);
  const inv = list.filter((x) => x.kind === "rechnung");
  const st = (x) => invState(x);
  const sumOf = (l) => l.reduce((s, x) => s + invEur(x), 0);
  const openL = inv.filter((x) => ["offen", "überfällig"].includes(st(x))), overL = inv.filter((x) => st(x) === "überfällig");
  const yearRev = sumOf(inv.filter((x) => !["entwurf", "storniert"].includes(st(x)) && (x.date || "").startsWith(year)));
  const paidYear = sumOf(inv.filter((x) => st(x) === "bezahlt" && (x.paidAt || x.date || "").startsWith(year)));
  const FILTERS = [["alle", "Alle"], ["entwurf", "Entwürfe"], ["offen", "Offen"], ["überfällig", "Überfällig"], ["bezahlt", "Bezahlt"], ["angebote", "Angebote"], ["wiederkehrend", "Wiederkehrend"]];
  const cnt = (k) => (k === "alle" ? list.length : k === "angebote" ? list.filter((x) => x.kind === "angebot").length : k === "wiederkehrend" ? templates.length : inv.filter((x) => st(x) === k).length);
  const allTags = [...new Set(list.flatMap((x) => x.tags || []))].sort((a, b) => a.localeCompare(b, "de"));
  const years = [...new Set(list.map((x) => (x.date || "").slice(0, 4)).filter(Boolean))].sort().reverse();
  const INV_SORTS = { datum: ["Datum", "neueste zuerst", (a, b) => (b.date || "").localeCompare(a.date || "") || (b.number || "").localeCompare(a.number || "")], neu: SORT_NEW, betrag: ["Betrag", "höchste zuerst", (a, b) => invEur(b) - invEur(a)], kunde: ["Kunde", "A–Z", (a, b) => (a.customer?.name || "").localeCompare(b.customer?.name || "", "de")], faellig: ["Fälligkeit", "früheste zuerst", (a, b) => (invDueEff(a) || "9").localeCompare(invDueEff(b) || "9")] };
  const SORTS = Object.fromEntries(Object.entries(INV_SORTS).map(([k, v]) => [k, (a, b) => sortDir * v[2](a, b)]));
  const shown = list.filter((x) => (filter === "alle" ? true : filter === "angebote" ? x.kind === "angebot" : x.kind === "rechnung" && st(x) === filter))
    .filter((x) => !q || norm(`${x.number} ${x.customer?.name} ${(x.items || []).map((i) => i.text).join(" ")} ${(x.tags || []).join(" ")}`).includes(norm(q)))
    .filter((x) => !lt || ((!yr || (x.date || "").startsWith(yr)) && (!tagF || (x.tags || []).includes(tagF))))
    .sort(lt ? SORTS[sortBy] || SORTS.datum : SORTS.datum);
  const shownV = useProgressiveAuto(shown);
  const [invCols, setInvCols] = useCols("rechnungen", INV_COLS), invDef = pick ? { ...INV_COLS, lead: 30 } : INV_COLS;
  const expItems = [
          { head: `${inv.length} Rechnungen · ${list.length - inv.length} Angebote` },
          { label: "📒 Rechnungsausgangsbuch Excel", sub: "alle Rechnungen und Angebote mit Status", run: () => downloadXlsx(`Rechnungsausgangsbuch-${isoToday()}.xlsx`, [{ name: "Rechnungen", head: INV_HEAD, rows: list.filter((x) => x.kind === "rechnung").map(invRow) }, { name: "Angebote", head: INV_HEAD, rows: list.filter((x) => x.kind === "angebot").map(invRow) }]) },
          { label: "📄 Rechnungsausgangsbuch CSV", run: () => downloadCsv(`Rechnungsausgangsbuch-${isoToday()}.csv`, INV_HEAD, list.filter((x) => x.kind === "rechnung").map(invRow)) },
          { label: "📮 Offene Posten PDF", run: async () => saveBlob(await openItemsPdf(list), `Offene-Posten-${isoToday()}.pdf`) },
          { label: "📮 Offene Posten CSV", run: () => downloadCsv(`Offene-Posten-${isoToday()}.csv`, OP_HEAD, openList(list).map(opRow)) },
          { label: `🗂 Rechnungen ${year} als PDF (ZIP)`, run: async () => { const l = list.filter((x) => x.kind === "rechnung" && x.number && invState(x) !== "entwurf" && (x.date || "").startsWith(year)); const files = []; for (const x of l) files.push({ name: invFileName(x), data: await buildInvoicePdf(x, co) }); saveBlob(await zipBlob(files), `Rechnungen-${year}.zip`); } }];
  const editTags = async (ids) => { const one = ids.length === 1 ? list.find((x) => x.id === ids[0]) : null;
    const v = (await uiPrompt(one ? "Tags (mit Komma getrennt):" : `Tag zu ${ids.length} Einträgen hinzufügen:`, one ? (one.tags || []).join(", ") : "")); if (v == null) return;
    const t = v.split(",").map((x) => x.trim()).filter(Boolean);
    setList((l) => l.map((x) => (ids.includes(x.id) ? { ...x, tags: one ? t : [...new Set([...(x.tags || []), ...t])] } : x))); };
  const printInv = async (xs) => { notify?.("Druck wird vorbereitet …"); const bl = []; for (const x of xs) bl.push(await buildInvoicePdf(x, co)); await printBlobs(bl, xs.length === 1 ? invFileName(xs[0]) : `${xs.length} Rechnungen`); };
  const picked = () => list.filter((x) => pick?.has(x.id));
  const saveView = async () => { const n = (await uiPrompt("Name der Ansicht:", [FILTERS.find(([k]) => k === filter)?.[1], yr, tagF && "#" + tagF, q && "„" + q + "“"].filter((x) => x && x !== "Alle").join(" "))); if (!n) return; setViews((v) => [...v, { id: uid(), n, filter, q, yr, tagF, sortBy }]); };
  const applyView = (v) => { setFilter(v.filter); setQ(v.q || ""); setYr(v.yr || ""); setTagF(v.tagF || ""); setSortBy(v.sortBy || "datum", true); };
  const viewOn = (v) => v.filter === filter && (v.q || "") === q && (v.yr || "") === yr && (v.tagF || "") === tagF;
  const ltMore = [{ head: "Bereiche" }, setTab && { k: "kunden", icon: "👥", title: "Kunden", run: () => setTab("kunden") }, { k: "artikel", icon: "📦", title: "Artikel", run: () => (setTab ? setTab("artikel") : setMdOpen(true)) }, setTab && { k: "mahn", icon: "📮", title: "Mahnungen", run: () => setTab("mahnungen") }, { k: "firma", icon: "🏢", title: "Firmendaten", run: () => setCoOpen(true) },
    { head: "Export" }, ...expItems.filter((e) => !e.head).map((e, i) => ({ k: "e" + i, title: e.label, sub: e.sub, run: e.run }))].filter(Boolean);
  const ltFilterRow = (<>
    {views.map((v) => <span key={v.id} className="ltview"><button className={"chip" + (viewOn(v) ? " on" : "")} onClick={() => applyView(v)}>☆ {v.n}</button><button className="ltx" title="Ansicht löschen" aria-label="Ansicht löschen" onClick={async () => (await uiAsk(`Ansicht „${v.n}“ löschen?`)) && setViews((l) => l.filter((y) => y.id !== v.id))}>✕</button></span>)}
    {FILTERS.map(([k, l]) => <button key={k} className={"chip" + (filter === k ? " on" : "")} onClick={() => setFilter(k)}>{l} <small>({cnt(k)})</small></button>)}
    <span className="grow" />
    <PickMenu icon="📅" label={yr || "Alle Jahre"} title="Jahr" items={[{ k: "", title: "Alle Jahre", on: !yr, run: () => setYr("") }, ...years.map((y) => ({ k: y, title: y, on: yr === y, run: () => setYr(y) }))]} />
    <SortCtl sorts={INV_SORTS} sortBy={sortBy} setSortBy={setSortBy} dir={sortDir} />
    <PickMenu icon="#" label={tagF || "Tags"} title="Tags" items={[{ k: "", title: "Alle Tags", on: !tagF, run: () => setTagF("") }, ...allTags.map((t) => ({ k: t, title: "#" + t, sub: `${list.filter((x) => (x.tags || []).includes(t)).length} Einträge`, on: tagF === t, run: () => setTagF(t) }))]}
      extra={[{ label: "Tags vergeben: ⋯ in einer Zeile oder „Auswählen“", run: () => {} }]} />
    {(filter !== "alle" || q || yr || tagF) && <button className="chip" onClick={saveView}>☆ Ansicht merken</button>}
  </>);
  const invBar = <ListBar q={q} setQ={setQ} placeholder="Nummer, Kunde, Leistung suchen" id="kit:invoices" tabs={FILTERS.map(([k, l]) => [k, l, cnt(k)])} tab={filter} setTab={setFilter} hits={shown.length}
    lk={{ yr, setYr, years, sortBy, setSortBy, dir: sortDir, sorts: INV_SORTS, tagF, setTagF, tags: allTags, views, setViews }}
    actions={[{ k: "newr", icon: "＋", title: "Neue Rechnung", run: () => newDoc("rechnung") }, { k: "newa", icon: "📝", title: "Neues Angebot", run: () => newDoc("angebot") },
      { k: "pick", icon: "☑", title: pick ? "Auswahl beenden" : "Auswählen", sub: "mehrere drucken, exportieren, taggen", run: () => setPick(pick ? null : new Set()) }, ...ltMore]} />;
  const bulkBar = pick && (
    <div className="pickbar ltbulk">
      <b>{pick.size} ausgewählt</b>
      <button className="link" onClick={() => setPick(pick.size === shown.length ? new Set() : new Set(shown.map((x) => x.id)))}>{pick.size === shown.length ? "Keine" : "Alle"}</button>
      <span className="grow" />
      <button className="btn" disabled={!pick.size} onClick={() => printInv(picked().filter((x) => x.number))}><IcoPrint /><span className="ltl"> Drucken</span></button>
      <button className="btn" disabled={!pick.size} onClick={() => downloadXlsx(`Auswahl-${isoToday()}.xlsx`, [{ name: "Auswahl", head: INV_HEAD, rows: picked().map(invRow) }])}>⬇<span className="ltl"> Excel</span></button>
      <button className="btn" disabled={!pick.size} onClick={() => editTags([...pick])}>#<span className="ltl"> Tag</span></button>
      <button className="btn primary" onClick={() => setPick(null)}>Fertig</button>
    </div>);

  return (
    <div className="invpage">
      {dups.length > 0 && <div className="dupbox"><b>⚠️ Doppelte {dups.length === 1 ? "Rechnungsnummer" : "Rechnungsnummern"}</b>
        <ul>{dups.map(([n, l]) => <li key={n}><button type="button" className="link" onClick={() => { setFilter("alle"); setYr(""); setTagF(""); setQ(n); }}>{n}</button><small className="muted">{l.map((x) => `${x.customer?.name || "Ohne Kunde"} (${fmtDate(x.date)})`).join(" · ")}</small>
          <button type="button" className="btn small" onClick={async () => { if (await uiAsk(`Hinweis zu ${n} ausblenden? Die Nummern bleiben unverändert.`, { ok: "Ausblenden" })) lsSetEv("invDupOk", [...new Set([...ls.get("invDupOk", []), n + ":" + l.length])]); setDupTick((t) => t + 1); }}>Ausblenden</button></li>)}</ul>
        <small className="muted block">Das passiert, wenn zwei Geräte vor dem Abgleich je eine Rechnung ausstellen. FinDocu ändert ausgestellte Nummern nicht selbst. Frag im Zweifel deinen Steuerberater, wie du das richtigstellst (üblich: eine der Rechnungen stornieren und mit neuer Nummer ausstellen).</small></div>}
      {mob ? (
      <div className="mpage">
        {!coOk && <div className="healthbox"><b>Zuerst Firmendaten eintragen</b><button className="btn primary" onClick={() => setCoOpen(true)}>Firmendaten</button></div>}
        <MStats items={[{ label: "Offen", value: fmtMoney(sumOf(openL)), sub: `${openL.length} Rechnung${openL.length === 1 ? "" : "en"}`, onClick: () => setFilter("offen") },
          { label: "Überfällig", value: fmtMoney(sumOf(overL)), vcls: overL.length ? "neg" : "", alert: !!overL.length, sub: `${overL.length} Rechnung${overL.length === 1 ? "" : "en"}`, onClick: () => setFilter("überfällig") },
          { label: `Bezahlt ${year}`, value: fmtMoney(paidYear), vcls: "pos", onClick: () => setFilter("bezahlt") }, { label: `Umsatz ${year}`, value: fmtMoney(yearRev) }]} />
        {invBar}
        <MScroll>
          {filter === "wiederkehrend" ? (<>
            {!templates.length && <MEmpty>Keine wiederkehrenden Rechnungen. Beim Erstellen einer Rechnung „wiederkehrend“ wählen.</MEmpty>}
            {templates.map((t) => <MItem key={t.id} icon={<MIco e="🔁" />} title={t.name} sub={`${t.interval} · nächster Entwurf ${fmtDate(t.next)}`} amount={fmtInv(t.inv || {})} dim={!t.active}
              pill={<button className={"stpill " + (t.active ? "st-paid" : "st-draft")} onClick={(e) => { e.stopPropagation(); setTemplates((l) => l.map((y) => (y.id === t.id ? { ...y, active: !y.active } : y))); }}>{t.active ? "aktiv" : "pausiert"}</button>} />)}
          </>) : (<>
            {!shown.length && <MEmpty>{list.length ? "Keine Treffer." : "Noch keine Rechnungen – mit „＋ Rechnung“ starten."}</MEmpty>}
            {mGroup(shownV, (x) => (x.date || "").slice(0, 7)).map(([m, l]) => (
              <React.Fragment key={m}>
                <MHead right={fmtMoney(sumOf(l))}>{m ? monthLabel(m) : "Ohne Datum"}</MHead>
                {l.map((x) => { const sx = x.kind === "angebot" ? (x.status || "offen") : st(x), ui = STATE_UI[sx] || [sx, ""]; const payable = x.kind === "rechnung" && ["offen", "überfällig"].includes(sx); return (
                  <MItem key={x.id} icon={x.kind === "angebot" ? <MIco e="📝" /> : <MAvatar text={x.customer?.name} logo={custLogo(x.customer)} />} title={x.customer?.name || "Ohne Kunde"}
                    tags={[pick && (pick.has(x.id) ? "☑ gewählt" : "☐"), x.kind === "angebot" && "Angebot", ...(lt ? (x.tags || []).map((t) => "#" + t) : [])]} sub={`${x.number || "Entwurf"} · ${fmtDate(x.date)}${payable ? " · fällig " + fmtDate(invDueEff(x)) : ""}`}
                    amount={fmtInv(x)} amountCls={sx === "bezahlt" ? "in" : sx === "überfällig" ? "neg" : ""} pill={<span className="mpillrow"><span className={"stpill " + ui[1]}>{ui[0]}</span>{!pick && x.number && <button className="mieye" title="Vorschau" aria-label="Vorschau" onClick={async (e) => { e.stopPropagation(); openPdf(await buildInvoicePdf(x, co), invFileName(x), "", x.customer?.email); }}><IcoEye /></button>}</span>}
                    onClick={() => (pick ? togglePick(x.id) : setEdit(x))}
                    swipe={pick ? null : { left: [x.number && { icon: <IcoEye />, label: "Vorschau", bg: "#0ea5e9", run: () => (async () => openPdf(await buildInvoicePdf(x, co), invFileName(x), "", x.customer?.email))() }, lt && x.number && { icon: <IcoPrint />, label: "Drucken", bg: "#0f766e", run: () => printInv([x]) }, { icon: "⧉", label: "Kopie", bg: "#8b5cf6", run: () => copyAsNew(x) }],
                      right: [payable && { icon: "✓", label: "Bezahlt", bg: "#16a34a", run: () => setPayFor2(x) }, sx === "überfällig" && { icon: "📮", label: "Mahnen", bg: "#ef4444", run: () => setRemind(x) }] }} />); })}
              </React.Fragment>
            ))}
          </>)}
        </MScroll>
        {bulkBar}
      </div>
      ) : (<>
      {!coOk && <div className="healthbox"><b>Zuerst Firmendaten eintragen</b><p className="small muted">Name, Anschrift, Bankverbindung und Logo erscheinen auf jeder Rechnung.</p><button className="btn primary" onClick={() => setCoOpen(true)}>Firmendaten eintragen</button></div>}
      <div className="invstats">
        <div className="tile"><small className="muted">Offen</small><b>{fmtMoney(sumOf(openL))}</b><small className="muted">{openL.length} Rechnung{openL.length === 1 ? "" : "en"} (inkl. überfällig)</small></div>
        <div className={"tile" + (overL.length ? " alert" : "")}><small className="muted">Überfällig</small><b className={overL.length ? "neg" : ""}>{fmtMoney(sumOf(overL))}</b><small className="muted">{overL.length} Rechnung{overL.length === 1 ? "" : "en"}</small></div>
        <div className="tile"><small className="muted">Bezahlt {year}</small><b className="pos">{fmtMoney(paidYear)}</b><small className="muted">eingegangen</small></div>
        <div className="tile"><small className="muted">Umsatz {year} · Kleinunternehmergrenze</small><b>{fmtMoney(yearRev)}</b>
          <div className="kubar"><i style={{ width: Math.min(100, (yearRev / KU_LIMIT) * 100) + "%", background: yearRev > KU_LIMIT * 0.9 ? "var(--red)" : yearRev > KU_LIMIT * 0.75 ? "#f59e0b" : "var(--acc)" }} /></div>
          <small className="muted">{Math.round((yearRev / KU_LIMIT) * 100)} % von € 55.000 (netto/Jahr)</small></div>
      </div>
      {lt ? (<>
      {invBar}
      </>) : (<>
      <div className="invbar">
        <button className="btn primary" onClick={() => newDoc("rechnung")}>＋ Rechnung</button>
        <button className="btn" onClick={() => newDoc("angebot")}>＋ Angebot</button>
        <span className="grow" />
        <button className="btn" onClick={() => setTab?.("kunden")}>👥 Kunden</button>
        <button className="btn" onClick={() => (setTab ? setTab("artikel") : setMdOpen(true))}>📦 Artikel</button>
        <button className="btn" onClick={() => setTab?.("mahnungen")}>📮 Mahnungen</button>
        <button className="btn" onClick={() => setCoOpen(true)}>🏢 Firmendaten</button>
        <ExportMenu className="btn" items={expItems} />
      </div>
      <SearchBox placeholder="Nummer, Kunde, Leistung suchen" value={q} onChange={setQ} />
      <div className="chips invfilter">{FILTERS.map(([k, l]) => <button key={k} className={"chip" + (filter === k ? " on" : "")} onClick={() => setFilter(k)}>{l} <small>({cnt(k)})</small></button>)}</div>
      </>)}

      <FitScroll card className="kinv" cols={["Kunde", "Nummer · Datum", "Betrag · Status"]}>
      {filter === "wiederkehrend" ? (
        <section className="tile">
          {!templates.length && <p className="muted small">Noch keine wiederkehrenden Rechnungen. Beim Erstellen einer Rechnung „Wiederkehrend“ anhaken – FinDocu legt dann zum Termin automatisch einen Entwurf an, den du nur noch prüfst und ausstellst.</p>}
          {templates.map((t) => (
            <div key={t.id} className="frow">
              <span className="caticon" style={{ width: 40, height: 40, "--c": "#0b63f6" }}><Glyph e="🔁" /></span>
              <div className="grow"><b>{t.name}</b><small className="muted block">{t.interval} · {fmtInv(t.inv)} · nächster Entwurf {fmtDate(t.next)}{t.active ? "" : " · pausiert"}</small></div>
              <PSelect className="chip" value={t.interval} onChange={(e) => setTemplates((l) => l.map((x) => (x.id === t.id ? { ...x, interval: e.target.value } : x)))}>{Object.keys(INTERVALS).map((k) => <option key={k}>{k}</option>)}</PSelect>
              <button className="btn sm" onClick={() => setTemplates((l) => l.map((x) => (x.id === t.id ? { ...x, active: !x.active } : x)))}>{t.active ? "Pausieren" : "Fortsetzen"}</button>
              <button className="iconbtn" title="Löschen" onClick={async () => (await uiAsk("Wiederkehrende Rechnung löschen? Bereits erstellte Rechnungen bleiben.")) && setTemplates((l) => l.filter((x) => x.id !== t.id))}>🗑</button>
            </div>
          ))}
        </section>
      ) : (
        <section className={"tile invlist" + (lt ? " ltlist" : "")}>
          {!shown.length && <p className="muted small">{list.length ? "Keine Einträge für diesen Filter." : "Noch keine Rechnungen. Mit „＋ Rechnung“ legst du die erste an – die Nummer wird beim Ausstellen fortlaufend vergeben."}</p>}
          <ColTable DEF={invDef} cfg={invCols} setCfg={setInvCols} list={() => <>
          {lt && !!shown.length && <div className={"lthead" + (pick ? " pk" : "")}>{pick && <span />}<span>Kunde · Nummer · Datum</span><span className="r">Betrag</span><span className="c">Status · Aktionen</span></div>}
            {shownV.map((x) => {
              const s = st(x), [label, cls] = STATE_UI[s] || [s, ""], pay = payFor(x);
              return (<React.Fragment key={x.id}>
                <div className={"invrow" + (pick?.has(x.id) ? " picked" : "")} onClick={() => (pick ? togglePick(x.id) : setEdit(x))}>
                  {pick && <span className={"pickbox inline" + (pick.has(x.id) ? " on" : "")}>✓</span>}
                  <div className="invmain">
                    <div className="row1"><b className="invname">{x.customer?.name || "Ohne Kunde"}</b>{lt && (x.tags || []).map((t) => <span key={t} className="label tag lttag">#{t}</span>)}</div>
                    <small className="muted block">
                      {x.kind === "angebot" ? "Angebot " : ""}{x.number || "Entwurf"} · {fmtDate(x.date)}
                      {x.kind === "rechnung" && !["entwurf", "bezahlt", "storniert"].includes(s) && ` · fällig ${fmtDate(invDueEff(x))}`}
                      {s === "bezahlt" && x.paidAt && ` · bezahlt ${fmtDate(x.paidAt)}${x.payMethod ? " (" + x.payMethod + ")" : ""}${x.paidAccount && book ? " → " + (book.accounts.find((a) => a.id === x.paidAccount)?.name || "Konto") : ""}`}
                      {(x.reminders || []).length > 0 && ` · ${remindName(lastReminder(x).level)} ${fmtDate(lastReminder(x).date)}`}
                      {x.fromOffer && ` · aus ${x.fromOffer}`}{x.fromTemplate && " · 🔁"}
                    </small>
                    {pay && <button className="link pos small" onClick={async (e) => { e.stopPropagation(); if (book) await book.link(pay.id, x); patch(x.id, { status: "bezahlt", paidAt: pay.date, paidTx: pay.id, paidAccount: pay.accountId, payMethod: "Überweisung" }); }}>💡 Zahlungseingang vom {fmtDate(pay.date)} gefunden – als bezahlt markieren</button>}
                  </div>
                  <b className="invamt">{fmtInv(x)}</b>
                  <div className="invacts" onClick={(e) => e.stopPropagation()}>
                    {s === "überfällig" && (lt ? <button className="iconbtn ltremind" title={remindName((x.reminders || []).length)} aria-label={remindName((x.reminders || []).length)} onClick={() => setRemind(x)}>📮</button> : <button className="btn sm danger" onClick={() => setRemind(x)}>{remindName((x.reminders || []).length)}</button>)}
                    {x.kind === "angebot" && s === "offen" && <button className="btn sm" onClick={() => toInvoice(x)}>→ Rechnung</button>}
                    {x.kind === "rechnung" && s !== "entwurf" ? <StatusMenu x={x} s={s} book={book} onPay={setPayFor2} onUnpay={unpay} onPatch={patch} /> : <span className={"stpill invst " + cls}>{label}</span>}
                    {s !== "entwurf" ? <button className="iconbtn" title="PDF ansehen / drucken" onClick={async () => openPdf(await buildInvoicePdf(x, co), invFileName(x), "", x.customer?.email)}><IcoEye /></button> : <span className="iconbtn invph" aria-hidden="true" />}
                    {lt && (s !== "entwurf" ? <button className="iconbtn" title="Drucken" aria-label="Drucken" onClick={() => printInv([x])}><IcoPrint /></button> : <span className="iconbtn invph" aria-hidden="true" />)}
                    {s !== "entwurf" ? <button className="iconbtn" title="Teilen (Mail, WhatsApp …)" onClick={async () => sharePdf(await buildInvoicePdf(x, co), invFileName(x), `${x.kind === "angebot" ? "Angebot" : "Rechnung"} ${x.number}`, x.customer?.email)}><IcoShare /></button> : <span className="iconbtn invph" aria-hidden="true" />}
                    <details className="more"><summary className="iconbtn morebtn" title="Mehr"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg></summary>
                      <div className="moremenu">
                        {x.kind === "angebot" && s === "offen" && <button onClick={(e) => { e.currentTarget.closest("details").open = false; patch(x.id, { status: "abgelehnt" }); }}>✕ Als abgelehnt markieren</button>}
                        {lt && <button onClick={(e) => { e.currentTarget.closest("details").open = false; editTags([x.id]); }}># Tags bearbeiten</button>}
                        <button onClick={() => copyAsNew(x)}>Als neue {x.kind === "angebot" ? "Angebot" : "Rechnung"} kopieren</button>
                        {s !== "entwurf" && onArchive && <button onClick={async () => { await onArchive(await buildInvoicePdf(x, co), invFileName(x), x); }}>In Dokumente ablegen</button>}
                        {s !== "entwurf" && x.kind === "rechnung" && x.number && <button onClick={(e) => { e.currentTarget.closest("details").open = false; downloadEInvoice(x, co, "xr"); }}>⬇︎ E-Rechnung XRechnung (XML)</button>}
                        {s !== "entwurf" && x.kind === "rechnung" && x.number && <button onClick={(e) => { e.currentTarget.closest("details").open = false; downloadEInvoice(x, co, "ebi"); }}>⬇︎ E-Rechnung ebInterface (XML)</button>}
                        {s === "entwurf" && <button className="red" onClick={async () => (await uiAsk("Entwurf löschen?")) && setList((l) => l.filter((y) => y.id !== x.id))}>Entwurf löschen</button>}
                      <MenuCancel /></div>
                    </details>
                  </div>
                </div>
              </React.Fragment>);
            })}
            </>} table={() => shownV.map((x) => {
            const s = st(x), [label, cls] = STATE_UI[s] || [s, ""], pay = payFor(x);
            return <ColRow key={x.id} DEF={invDef} cfg={invCols} className={pick?.has(x.id) ? "picked" : ""} onClick={() => (pick ? togglePick(x.id) : setEdit(x))}
              lead={pick && <span className={"pickbox inline" + (pick.has(x.id) ? " on" : "")}>✓</span>}
              cells={{ cust: <><b className="invname">{x.customer?.name || "Ohne Kunde"}</b>{(x.tags || []).length > 0 && <small className="muted block">{x.tags.map((t) => "#" + t).join(" ")}</small>}
                  {pay && <button className="link pos small" onClick={async (e) => { e.stopPropagation(); if (book) await book.link(pay.id, x); patch(x.id, { status: "bezahlt", paidAt: pay.date, paidTx: pay.id, paidAccount: pay.accountId, payMethod: "Überweisung" }); }}>💡 Zahlung vom {fmtDate(pay.date)} gefunden – als bezahlt markieren</button>}</>,
                nr: <>{x.kind === "angebot" ? "Angebot " : ""}{x.number || <span className="muted">Entwurf</span>}{x.fromTemplate && " 🔁"}</>,
                date: fmtDate(x.date),
                due: x.kind === "rechnung" && !["entwurf", "bezahlt", "storniert"].includes(s) ? fmtDate(invDueEff(x)) : s === "bezahlt" && x.paidAt ? <span className="muted" title={"bezahlt am " + fmtDate(x.paidAt)}>✓ {fmtDate(x.paidAt)}</span> : <span className="muted">–</span>,
                amt: <b className="invamt">{fmtInv(x)}</b>,
                stat: <span className="invstcell" onClick={(e) => e.stopPropagation()}>{s === "überfällig" && <button className="iconbtn ltremind" title={remindName((x.reminders || []).length)} aria-label={remindName((x.reminders || []).length)} onClick={() => setRemind(x)}>📮</button>}
                  {x.kind === "angebot" && s === "offen" && <button className="btn sm" onClick={() => toInvoice(x)}>→ Rechnung</button>}
                  {x.kind === "rechnung" && s !== "entwurf" ? <StatusMenu x={x} s={s} book={book} onPay={setPayFor2} onUnpay={unpay} onPatch={patch} /> : <span className={"stpill invst " + cls}>{label}</span>}</span> }}
              trail={<span className="invacts">
                {s !== "entwurf" ? <button className="iconbtn" title="PDF ansehen / drucken" onClick={async () => openPdf(await buildInvoicePdf(x, co), invFileName(x), "", x.customer?.email)}><IcoEye /></button> : <span className="iconbtn invph" aria-hidden="true" />}
                {s !== "entwurf" ? <button className="iconbtn" title="Drucken" aria-label="Drucken" onClick={() => printInv([x])}><IcoPrint /></button> : <span className="iconbtn invph" aria-hidden="true" />}
                {s !== "entwurf" ? <button className="iconbtn" title="Teilen (Mail, WhatsApp …)" onClick={async () => sharePdf(await buildInvoicePdf(x, co), invFileName(x), `${x.kind === "angebot" ? "Angebot" : "Rechnung"} ${x.number}`, x.customer?.email)}><IcoShare /></button> : <span className="iconbtn invph" aria-hidden="true" />}
                <details className="more"><summary className="iconbtn morebtn" title="Mehr"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg></summary>
                  <div className="moremenu">
                    {x.kind === "angebot" && s === "offen" && <button onClick={(e) => { e.currentTarget.closest("details").open = false; patch(x.id, { status: "abgelehnt" }); }}>✕ Als abgelehnt markieren</button>}
                    {lt && <button onClick={(e) => { e.currentTarget.closest("details").open = false; editTags([x.id]); }}># Tags bearbeiten</button>}
                    <button onClick={() => copyAsNew(x)}>Als neue {x.kind === "angebot" ? "Angebot" : "Rechnung"} kopieren</button>
                    {s !== "entwurf" && onArchive && <button onClick={async () => { await onArchive(await buildInvoicePdf(x, co), invFileName(x), x); }}>In Dokumente ablegen</button>}
                    {s !== "entwurf" && x.kind === "rechnung" && x.number && <button onClick={(e) => { e.currentTarget.closest("details").open = false; downloadEInvoice(x, co, "xr"); }}>⬇︎ E-Rechnung XRechnung (XML)</button>}
                    {s !== "entwurf" && x.kind === "rechnung" && x.number && <button onClick={(e) => { e.currentTarget.closest("details").open = false; downloadEInvoice(x, co, "ebi"); }}>⬇︎ E-Rechnung ebInterface (XML)</button>}
                    {s === "entwurf" && <button className="red" onClick={async () => (await uiAsk("Entwurf löschen?")) && setList((l) => l.filter((y) => y.id !== x.id))}>Entwurf löschen</button>}
                  <MenuCancel /></div>
                </details>
              </span>} />;
          })} />
        </section>
      )}
      </FitScroll>
      {bulkBar}
      </>)}
      {edit && <InvoiceEditor key={edit.id || "neu"} book={book} accounts={book?.accounts || []} txs={book?.txs || []} onPayWin={book ? (x) => { setEdit(null); setPayFor2(x); } : null} onPatch={(id, p) => { patch(id, p); setEdit((e) => (e ? { ...e, ...p } : e)); }} inv={edit} co={co} customers={customers} articles={articles} setArticles={setArticles} onSave={save} onFinalize={finalize} onClose={() => setEdit(null)} />}
      {coOpen && <CompanyWin co={co} setCo={setCo} onClose={() => setCoOpen(false)} />}
      {mdOpen && <MasterDataWin articles={articles} setArticles={setArticles} onClose={() => setMdOpen(false)} />}
      {remind && <RemindWin inv={remind} co={co} onClose={() => setRemind(null)} onDone={(n) => patch(n.id, { reminders: n.reminders })} />}
      {payFor2 && <PayWin inv={payFor2} book={book} onClose={() => setPayFor2(null)} onDone={(p) => patch(payFor2.id, p)} />}
    </div>
  );
}

const INV_COLS = { flex: "cust", trail: 150, trailLbl: "Aktionen", cols: [["cust", "Kunde"], ["nr", "Nummer", 130], ["date", "Datum", 104], ["due", "Fällig", 130], ["amt", "Betrag", 120], ["stat", "Status", 170]] };
/* ======================= Mahnungen (Reiter) ======================= */
function DunningPage({ setTab, book }) {
  const mob = useMobileBeta();
  const [pickOpen, setPickOpen] = useState(false);
  const [list, setList] = useLsState("invoices", []);
  const co = { ...CO_DEFAULT, ...ls.get("company", {}) };
  const dn = dunning();
  const [remind, setRemind] = useState(null), [other, setOther] = useState(""), [payX, setPayX] = useState(null);
  const [mq, setMq] = useState("");
  const mqHit = (x, r) => !mq || norm(`${x.customer?.name || ""} ${x.number || ""} ${r ? remindName(r.level) : ""} ${invTotal(x)}`).includes(norm(mq));
  const patch = (id, p) => setList((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const inv = list.filter((x) => x.kind === "rechnung");
  const over = inv.filter((x) => invState(x) === "überfällig").map((x) => {
    const last = lastReminder(x), since = last ? -daysUntil(last.due) : -daysUntil(invDue(x));
    return { x, last, since, ready: !last || since >= (dn.waitDays || 0), next: Math.min((x.reminders || []).length, dn.levels.length - 1) };
  }).sort((a, b) => b.since - a.since);
  const openNotOver = inv.filter((x) => invState(x) === "offen");
  const history = inv.flatMap((x) => (x.reminders || []).map((r, i) => ({ x, r, i }))).sort((a, b) => (b.r.date || "").localeCompare(a.r.date || "") || b.i - a.i);
  const year = todayISO().slice(0, 4);
  const pdfOf = (x, i) => buildInvoicePdf({ ...x, reminders: (x.reminders || []).slice(0, i + 1) }, co, x.reminders[i]);
  // Listen-Aufbau wie Rechnungen
  const kit = useListKit("mahnungen", { def: "tage", dateOf: (o) => (o.r ? o.r.date : o.x.date), tagsOf: (o) => o.x.tags || [], sorts: {
    tage: ["Überfällig", "am längsten zuerst", (a, b) => (b.since ?? 0) - (a.since ?? 0) || (b.r?.date || "").localeCompare(a.r?.date || "")],
    betrag: ["Betrag", "höchster zuerst", (a, b) => invEur(b.x) - invEur(a.x)],
    kunde: ["Kunde", "A–Z", (a, b) => (a.x.customer?.name || "").localeCompare(b.x.customer?.name || "", "de")] } });
  const { pick, setPick, togglePick } = kit;
  const [mf, setMf] = useState("alle");
  const MF = [["alle", "Alle", over.length + history.length], ["jetzt", "Jetzt mahnen", over.filter((o) => o.ready).length], ["warten", "Wartezeit", over.filter((o) => !o.ready).length], ["verlauf", "Verlauf", history.length]];
  const overS = mf === "verlauf" ? [] : kit.apply(over.filter((o) => mqHit(o.x) && (mf === "jetzt" ? o.ready : mf === "warten" ? !o.ready : true)));
  const histS = mf === "alle" || mf === "verlauf" ? kit.apply(history.filter(({ x, r }) => mqHit(x, r))) : [];
  const overV = useProgressiveAuto(overS.map((o) => ({ ...o, id: o.x.id }))), histV = useProgressiveAuto(histS.map((h) => ({ ...h, id: h.x.id + ":" + h.i })));
  const [dunCols, setDunCols] = useCols("mahnungen", DUN_COLS), dunDef = pick ? { ...DUN_COLS, lead: 30 } : DUN_COLS, [dunhCols, setDunhCols] = useCols("mahnverlauf", DUNH_COLS);
  const tagInv = async (xs) => { const f = await kitTagPrompt(xs); if (!f) return; const ids = new Set(xs.map((x) => x.id)); setList((l) => l.map((y) => (ids.has(y.id) ? { ...y, tags: f(y) } : y))); };
  const printInvs = async (items) => { const bl = []; for (const [x, i] of items) bl.push(await (i == null ? buildInvoicePdf(x, co) : pdfOf(x, i))); if (bl.length) await printBlobs(bl, items.length === 1 ? invFileName(items[0][0], items[0][1] == null ? undefined : items[0][0].reminders[items[0][1]]) : `${items.length} Belege`); };
  const mnHead = ["Kunde", "Rechnung", "Fällig", "Tage überfällig", "Letzte Stufe", "Betrag €", "Tags"];
  const mnRow = ({ x, last, since }) => [x.customer?.name || "", x.number, invDueEff(x), since, last ? remindName(last.level) : "", r2e(invEur(x)), (x.tags || []).join(", ")];
  const mnExp = [{ label: "📮 Offene Posten PDF", run: async () => saveBlob(await openItemsPdf(list), `Offene-Posten-${isoToday()}.pdf`) },
    { label: "📄 Offene Posten CSV", run: () => downloadCsv(`Offene-Posten-${isoToday()}.csv`, OP_HEAD, openList(list).map(opRow)) },
    { label: "📒 Mahnverlauf CSV", run: () => downloadCsv(`Mahnverlauf-${isoToday()}.csv`, ["Datum", "Stufe", "Rechnung", "Kunde", "Frist", "Gebühr €", "Rechnungsbetrag €"], history.map(({ x, r }) => [r.date, remindName(r.level), x.number, x.customer?.name || "", r.due, r2e(r.fee), r2e(invEur({ ...x, fee: 0 }))])) }];
  const mnMore = [setTab && { k: "inv", icon: "🧾", title: "Rechnungen", run: () => setTab("invoices") }, setTab && { k: "set", icon: "⚙︎", title: "Mahnwesen einstellen", run: () => { ls.set("openSettingsSec", "mahnwesen"); setTab("settings"); } }, { head: "Export" }, ...exp2pick(mnExp)].filter(Boolean);
  const mnBar = <KitBar kit={kit} all={[...over, ...history]} filters={MF} filter={mf} setFilter={setMf} q={mq} setQ={setMq} placeholder="Kunde, Rechnungsnummer, Mahnstufe suchen"
    actions={[{ k: "newdun", icon: "📮", title: "Mahnung erstellen", run: () => setPickOpen(true) }, ...mnMore.filter(Boolean)]} />;
  const mnBulk = <KitBulk kit={kit} shown={overS} idOf={(o) => o.x.id} actions={[
    { icon: <IcoPrint />, label: "Drucken", run: (sel) => printInvs(sel.map((o) => [o.x, null])) },
    { icon: "⬇", label: "Excel", run: (sel) => downloadXlsx(`Mahnungen-Auswahl-${isoToday()}.xlsx`, [{ name: "Auswahl", head: mnHead, rows: sel.map(mnRow) }]) },
    { icon: "#", label: "Tag", run: (sel) => tagInv(sel.map((o) => o.x)) }]} />;
  return (
    <div className="invpage">
      {mob ? (
      <div className="mpage">
        <MStats items={[{ label: "Überfällig", value: fmtMoney(over.reduce((s, o) => s + invEur(o.x), 0)), vcls: over.length ? "neg" : "", alert: !!over.length, sub: `${over.length} Rechnung${over.length === 1 ? "" : "en"}` },
          { label: "Jetzt mahnen", value: over.filter((o) => o.ready).length, sub: `Wartezeit ${dn.waitDays} Tage` },
          { label: `Mahnungen ${year}`, value: history.filter((h) => (h.r.date || "").startsWith(year)).length, sub: "versendet" }]} />
        {mnBar}
        <MScroll>
          {mf !== "verlauf" && <MHead right={overS.length}>Zu mahnen</MHead>}
          {mf !== "verlauf" && !overS.length && <MEmpty>{over.length ? "Keine Treffer." : "Keine überfälligen Rechnungen 🎉"}</MEmpty>}
          {overV.map(({ x, last, since, ready, next }) => (
            <MItem key={x.id} icon={<MAvatar text={x.customer?.name} color="#ef4444" logo={custLogo(x.customer)} />} title={x.customer?.name || "Ohne Kunde"} tags={[pick && (pick.has(x.id) ? "☑ gewählt" : "☐"), ...(x.tags || []).map((t) => "#" + t)]}
              sub={`${x.number} · ${since} T. überfällig${last ? " · zuletzt " + remindName(last.level) : ""}`} amount={fmtInv(x)} amountCls="neg"
              pill={<span className="mpillrow"><span className={"stpill " + (ready ? "st-over" : "st-draft")}>{ready ? remindName(next) : `in ${(dn.waitDays || 0) - since} T.`}</span>{!pick && <button className="mieye" title="Rechnung ansehen" aria-label="Vorschau" onClick={async (e) => { e.stopPropagation(); openPdf(await buildInvoicePdf({ ...x, reminders: [] }, co), invFileName(x)); }}><IcoEye /></button>}</span>}
              onClick={() => (pick ? togglePick(x.id) : setRemind(x))}
              swipe={pick ? null : { left: [{ icon: <IcoEye />, label: "Vorschau", bg: "#0ea5e9", run: () => (async () => openPdf(await buildInvoicePdf(x, co), invFileName(x), "", x.customer?.email))() }, { icon: <IcoPrint />, label: "Drucken", bg: "#0f766e", run: () => printInvs([[x, null]]) }],
                right: [{ icon: "📮", label: "Mahnen", bg: "#ef4444", run: () => setRemind(x) }, { icon: "✓", label: "Bezahlt", bg: "#16a34a", run: () => setPayX(x) }] }} />
          ))}
          {(mf === "alle" || mf === "verlauf") && <MHead right={histS.length}>Mahnverlauf</MHead>}
          {(mf === "alle" || mf === "verlauf") && !histS.length && <MEmpty>{history.length ? "Keine Treffer." : "Noch keine Mahnungen erstellt."}</MEmpty>}
          {histV.map(({ x, r, i }) => { const s = invState(x); return (
            <MItem key={x.id + i} icon={<MIco e="📮" />} title={`${remindName(r.level)} · ${x.customer?.name || ""}`} sub={`${fmtDate(r.date)} · ${x.number} · Frist ${fmtDate(r.due)}`}
              amount={fmtMoney(invTotal({ ...x, reminders: x.reminders.slice(0, i + 1) }), invCur(x))} amountCls={s === "bezahlt" ? "in" : ""}
              pill={<span className="mpillrow">{i === x.reminders.length - 1 && <span className={"stpill " + (STATE_UI[s]?.[1] || "")}>{STATE_UI[s]?.[0] || s}</span>}<button className="mieye" title="Vorschau" aria-label="Vorschau" onClick={async (e) => { e.stopPropagation(); openPdf(await pdfOf(x, i), invFileName(x, r)); }}><IcoEye /></button></span>}
              swipe={{ left: [{ icon: <IcoEye />, label: "Vorschau", bg: "#0ea5e9", run: () => (async () => openPdf(await pdfOf(x, i), invFileName(x, r)))() }, { icon: <IcoPrint />, label: "Drucken", bg: "#0f766e", run: () => printInvs([[x, i]]) }],
                right: [{ icon: "📤", label: "Teilen", bg: "#8b5cf6", run: async () => sharePdf(await pdfOf(x, i), invFileName(x, r), remindName(r.level) + " " + x.number, x.customer?.email) }] }} />); })}
        </MScroll>
        {pickOpen && (
          <Win id="dunpick" onClose={() => setPickOpen(false)} dirty={false} small>
            <div className="panelhead"><b>Mahnung für …</b><XBtn /></div>
            {(() => { const cand = [...over.map((o) => o.x), ...openNotOver]; return !cand.length ? <p className="muted">Keine offenen Rechnungen – alles bezahlt 🎉</p>
              : cand.map((x) => <div key={x.id} className="frow click" onClick={() => { setPickOpen(false); setRemind(x); }}><MAvatar text={x.customer?.name} /><div className="grow"><b>{x.customer?.name || "Ohne Kunde"}</b><small className="muted block">{x.number} · {fmtInv(x)}{invState(x) === "überfällig" ? " · überfällig" : ""}</small></div><span className="muted">›</span></div>); })()}
          </Win>
        )}
      </div>
      ) : (<>
      <div className="invstats">
        <div className={"tile" + (over.length ? " alert" : "")}><small className="muted">Überfällig</small><b className={over.length ? "neg" : ""}>{fmtMoney(over.reduce((s, o) => s + invEur(o.x), 0))}</b><small className="muted">{over.length} Rechnung{over.length === 1 ? "" : "en"}</small></div>
        <div className="tile"><small className="muted">Jetzt mahnen</small><b>{over.filter((o) => o.ready).length}</b><small className="muted">Wartezeit {dn.waitDays} Tage je Stufe</small></div>
        <div className="tile"><small className="muted">Mahnungen {year}</small><b>{history.filter((h) => (h.r.date || "").startsWith(year)).length}</b><small className="muted">versendet</small></div>
        <div className="tile"><small className="muted">Mahnspesen {year}</small><b>{fmtMoney(history.filter((h) => (h.r.date || "").startsWith(year)).reduce((s, h) => s + (Number(h.r.fee) || 0), 0))}</b><small className="muted">verrechnet</small></div>
      </div>
      {mnBar}
      {pickOpen && (
          <Win id="dunpick" onClose={() => setPickOpen(false)} dirty={false} small>
            <div className="panelhead"><b>Mahnung für …</b><XBtn /></div>
            {(() => { const cand = [...over.map((o) => o.x), ...openNotOver]; return !cand.length ? <p className="muted">Keine offenen Rechnungen – alles bezahlt 🎉</p>
              : cand.map((x) => <div key={x.id} className="frow click" onClick={() => { setPickOpen(false); setRemind(x); }}><MAvatar text={x.customer?.name} /><div className="grow"><b>{x.customer?.name || "Ohne Kunde"}</b><small className="muted block">{x.number} · {fmtInv(x)}{invState(x) === "überfällig" ? " · überfällig" : ""}</small></div><span className="muted">›</span></div>); })()}
          </Win>
        )}

      <FitScroll card className="kinv" cols={["Kunde", "Rechnung · Fälligkeit", "Betrag · Stufe"]}>
      {mf !== "verlauf" && <section className="tile invlist ltlist">
        <div className="tilehead" style={{ padding: "8px 14px 0" }}><b>Zu mahnen</b><small>{overS.length}</small></div>
        {!overS.length && <p className="muted small" style={{ padding: "0 14px" }}>{over.length ? "Keine Treffer." : "Keine überfälligen Rechnungen 🎉"}</p>}
        <ColTable DEF={dunDef} cfg={dunCols} setCfg={setDunCols} list={() => <>
        {overV.map(({ x, last, since, ready, next }) => (<React.Fragment key={x.id}>
            <div className={"invrow" + (pick?.has(x.id) ? " picked" : "")} onClick={() => (pick ? togglePick(x.id) : setRemind(x))}>
              {pick && <KitPickBox on={pick.has(x.id)} />}
              <div className="invmain">
                <div className="row1"><b className="invname">{x.customer?.name || "Ohne Kunde"}</b><KitTags tags={x.tags} /></div>
                <small className="muted block">{x.number} · fällig {fmtDate(invDueEff(x))} · {since} Tage überfällig{last ? ` · zuletzt ${remindName(last.level)} am ${fmtDate(last.date)}` : " · noch nicht gemahnt"}</small>
              </div>
              <b className="invamt neg">{fmtInv(x)}</b>
              <span className={"stpill " + (ready ? "st-over" : "st-draft")}>{ready ? "fällig" : `in ${(dn.waitDays || 0) - since} T.`}</span>
              <div className="invacts" onClick={(e) => e.stopPropagation()}>
                <button className={"btn sm" + (ready ? " danger" : "")} onClick={() => setRemind(x)}>{remindName(next)} erstellen</button>
                <StatusMenu x={x} s={invState(x)} book={book} onPay={setPayX} onUnpay={(y) => unpayInv(y, book, patch)} onPatch={patch} />
                <button className="iconbtn" title="Rechnung ansehen" aria-label="Vorschau" onClick={async () => openPdf(await buildInvoicePdf({ ...x, reminders: [] }, co), invFileName(x))}><IcoEye /></button>
                <button className="iconbtn" title="Rechnung drucken" aria-label="Drucken" onClick={() => printInvs([[x, null]])}><IcoPrint /></button>
                <button className="iconbtn" title="Tags bearbeiten" aria-label="Tags bearbeiten" onClick={() => tagInv([x])}>#</button>
              </div>
            </div>
          </React.Fragment>))}
          </>} table={() => overV.map(({ x, last, since, ready, next }) => (
          <ColRow key={x.id} DEF={dunDef} cfg={dunCols} className={pick?.has(x.id) ? "picked" : ""} onClick={() => (pick ? togglePick(x.id) : setRemind(x))} lead={pick && <KitPickBox on={pick.has(x.id)} />}
            cells={{ cust: <><b className="invname">{x.customer?.name || "Ohne Kunde"}</b>{(x.tags || []).length > 0 && <small className="muted block">{x.tags.map((t) => "#" + t).join(" ")}</small>}</>,
              nr: x.number, due: fmtDate(invDueEff(x)), since: <span className="neg">{since} Tage</span>,
              last: last ? <>{remindName(last.level)}<small className="muted block">{fmtDate(last.date)}</small></> : <span className="muted">noch nicht</span>,
              amt: <b className="invamt neg">{fmtInv(x)}</b>, stage: <span className={"stpill " + (ready ? "st-over" : "st-draft")}>{ready ? "fällig" : `in ${(dn.waitDays || 0) - since} T.`}</span>,
              make: <span onClick={(e) => e.stopPropagation()}><button className={"btn sm" + (ready ? " danger" : "")} title={remindName(next) + " erstellen"} onClick={() => setRemind(x)}>{remindName(next)}</button></span>,
              st: <span onClick={(e) => e.stopPropagation()}><StatusMenu x={x} s={invState(x)} book={book} onPay={setPayX} onUnpay={(y) => unpayInv(y, book, patch)} onPatch={patch} /></span>,
              acts: <span className="invacts cacts" onClick={(e) => e.stopPropagation()}>
                <button className="iconbtn" title="Rechnung ansehen" aria-label="Vorschau" onClick={async () => openPdf(await buildInvoicePdf({ ...x, reminders: [] }, co), invFileName(x))}><IcoEye /></button>
                <button className="iconbtn" title="Rechnung drucken" aria-label="Drucken" onClick={() => printInvs([[x, null]])}><IcoPrint /></button>
                <button className="iconbtn" title="Tags bearbeiten" aria-label="Tags bearbeiten" onClick={() => tagInv([x])}>#</button>
              </span> }} />))} />
      </section>}
      {(mf === "alle" || mf === "verlauf") && <section className="tile invlist">
        <div className="tilehead" style={{ padding: "8px 14px 0" }}><b>Mahnverlauf</b><small>{histS.length}</small></div>
        {!histS.length && <p className="muted small" style={{ padding: "0 14px" }}>{history.length ? "Keine Treffer." : "Noch keine Mahnungen erstellt."}</p>}
        <ColTable DEF={DUNH_COLS} cfg={dunhCols} setCfg={setDunhCols} list={() => <>
        {histV.map(({ x, r, i }) => { const s = invState(x); return (
            <React.Fragment key={x.id + i}>
            <div className={"invrow"}>
              <div className="invmain">
                <div className="row1"><b className="invname">{remindName(r.level)} · {x.customer?.name}</b></div>
                <small className="muted block">{fmtDate(r.date)} · {x.number} · Frist {fmtDate(r.due)}{Number(r.fee) ? ` · Spesen ${fmtMoney(Number(r.fee))}` : ""}</small>
              </div>
              <b className="invamt">{fmtMoney(invTotal({ ...x, reminders: x.reminders.slice(0, i + 1) }), invCur(x))}</b>
              {i !== x.reminders.length - 1 && <span className={"stpill " + (STATE_UI[s]?.[1] || "")}>{STATE_UI[s]?.[0] || s}</span>}
              <div className="invacts" onClick={(e) => e.stopPropagation()}>
                <button className="iconbtn" title="PDF ansehen / drucken" onClick={async () => openPdf(await pdfOf(x, i), invFileName(x, r))}><IcoEye /></button>
                <button className="iconbtn" title="Drucken" aria-label="Drucken" onClick={() => printInvs([[x, i]])}><IcoPrint /></button>
                <button className="iconbtn" title="Teilen" onClick={async () => sharePdf(await pdfOf(x, i), invFileName(x, r), remindName(r.level) + " " + x.number, x.customer?.email)}><IcoShare /></button>
                {i === x.reminders.length - 1 && s !== "bezahlt" && <button className="link small red" onClick={async () => (await uiAsk("Diese Mahnung aus dem Verlauf entfernen?")) && patch(x.id, { reminders: x.reminders.slice(0, -1) })}>Zurücknehmen</button>}
                {i === x.reminders.length - 1 && <StatusMenu x={x} s={s} book={book} onPay={setPayX} onUnpay={(y) => unpayInv(y, book, patch)} onPatch={patch} />}
              </div>
            </div>
            </React.Fragment>); })}
          </>} table={() => histV.map(({ x, r, i }) => { const s = invState(x); return (
          <ColRow key={x.id + i} DEF={DUNH_COLS} cfg={dunhCols} onClick={async () => openPdf(await pdfOf(x, i), invFileName(x, r))}
            cells={{ cust: <b className="invname">{x.customer?.name || "Ohne Kunde"}</b>, stage: remindName(r.level), nr: x.number, date: fmtDate(r.date), due: fmtDate(r.due),
              fee: Number(r.fee) ? fmtMoney(Number(r.fee)) : <span className="muted">–</span>, amt: <b className="invamt">{fmtMoney(invTotal({ ...x, reminders: x.reminders.slice(0, i + 1) }), invCur(x))}</b>,
              stat: i === x.reminders.length - 1 ? <span onClick={(e) => e.stopPropagation()}><StatusMenu x={x} s={s} book={book} onPay={setPayX} onUnpay={(y) => unpayInv(y, book, patch)} onPatch={patch} /></span> : <span className={"stpill " + (STATE_UI[s]?.[1] || "")}>{STATE_UI[s]?.[0] || s}</span> }}
            trail={<span className="invacts">
              <button className="iconbtn" title="PDF ansehen / drucken" onClick={async () => openPdf(await pdfOf(x, i), invFileName(x, r))}><IcoEye /></button>
              <button className="iconbtn" title="Drucken" aria-label="Drucken" onClick={() => printInvs([[x, i]])}><IcoPrint /></button>
              <button className="iconbtn" title="Teilen" onClick={async () => sharePdf(await pdfOf(x, i), invFileName(x, r), remindName(r.level) + " " + x.number, x.customer?.email)}><IcoShare /></button>
              {i === x.reminders.length - 1 && s !== "bezahlt" && <button className="link small red" onClick={async () => (await uiAsk("Diese Mahnung aus dem Verlauf entfernen?")) && patch(x.id, { reminders: x.reminders.slice(0, -1) })}>Zurücknehmen</button>}
            </span>} />); })} />
      </section>}
      </FitScroll>
      </>)}
      {mnBulk}
      {remind && <RemindWin inv={remind} co={co} onClose={() => setRemind(null)} onDone={(n) => patch(n.id, { reminders: n.reminders })} />}
      {payX && <PayWin inv={payX} book={book} onClose={() => setPayX(null)} onDone={(p) => patch(payX.id, p)} />}
    </div>
  );
}

const DUN_COLS = { flex: "cust", trail: 40, cols: [["cust", "Kunde"], ["nr", "Rechnung", 104], ["due", "Fällig", 92], ["since", "Überfällig", 84], ["last", "Gemahnt", 96], ["amt", "Betrag", 96], ["stage", "Frist", 70], ["make", "Erstellen", 170], ["st", "Status", 116], ["acts", "Aktionen", 110]] };
const DUNH_COLS = { flex: "cust", trail: 190, trailLbl: "Aktionen", cols: [["cust", "Kunde"], ["stage", "Stufe", 130], ["nr", "Rechnung", 120], ["date", "Datum", 104], ["due", "Frist", 104], ["fee", "Spesen", 90], ["amt", "Betrag", 110], ["stat", "Status", 120]] };

export { DunningPage, InvoicesPage };
