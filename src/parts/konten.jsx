// v1.5.0: aus App.jsx ausgelagert – wird erst geladen, wenn dieser Bereich geöffnet wird (schnellerer Start).
// Erzeugt mit dem Aufteil-Werkzeug; der Inhalt ist unverändert aus App.jsx übernommen.
import { createPortal } from "react-dom";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { shrinkPdf } from "../scan.js";
import { parseReceiptQR } from "../receipt.js";
import { saveBlob, downloadCsv, downloadXlsx, tablePdf } from "../exports.js";
import * as NAS from "../nas.js";
import { parseFile, rowsToTransactions, FIELD_LABELS, counterpartyKey } from "../importers.js";
import { Glyph } from "../icons.jsx";
import { AccIcon, AccVisWin, AccountPicker, AccountSheet, AccountTree, CatGlyph, CatIcon, CatPicker, CodeScanWin, ColRow, ColTable, DL_KINDS, DocPreview, DropField, ExportMenu, FK_COLS, FitScroll, IMPORT_ACCEPT, INTERVAL_FACTOR, INTERVAL_SHORT, Ico, IcoEdit, IcoEye, IcoPrint, IcoShare, IcoTrash, ImportBar, KIND_DEFS, KitBar, KitBulk, KitPickBox, KitTags, LOGOS, MEmpty, MenuCancel, MoreMenu, PSelect, PickMenu, SORT_NEW, STMT_COL_DEF, ScopePick, SidePreview, SortCtl, StmtBelegWin, SubSelect, SwipeRow, TX_CATS, Thumb, Win, XBtn, accStyle, accountBalance, activeContracts, balEstimated, belegCands, belegUi, bizAmt, bizPctOf, blobToBase64, blobToImages, cancelLetter, catLabel, catMeta, classifyItems, copy, ctDates, daysUntil, db, dlKindOf, download, downloadIcs, dupCfgGet, dupCtx, exp2pick, fileSafe, findStmtDup, fmtDate, fmtFx, fmtInv, fmtMoney, isDocFile, isStmt, isoToday, kindCol, kindIcon, kitTagPrompt, loadPdfjs, ls, makeThumb, markAllSeen, markSeen, monthLabel, monthlyCost, monthsRange, norm, openPdf, parseAmt, payAmt, pdfSafe, prepareFile, printBlobs, printDoc, r2e, relDay, saveErrText, setLogo, sha256Hex, shareDocs, sharePdf, shrinkLogo, srvWo, stmtMarkedPdf, stmtRows, subInactive, sumBy, tintOf, todayISO, txBelegName, txBelegPdf, txScopeInfo, uiAlert, uiAsk, uiPrompt, uid, useCmp, useCols, useEdgeBack, useFitHeight, useFlag, useListKit, useLsState, useMedia, useMobileBeta, useNewMarks, useScopeOpts, useSortState } from "../App.jsx";


/* ---------- Interaktiver Monatskalender ---------- */
const isoWeek = (isoD) => { const d = new Date(isoD + "T12:00:00"); d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7)); const w1 = new Date(d.getFullYear(), 0, 4); return 1 + Math.round(((d - w1) / 864e5 - 3 + ((w1.getDay() + 6) % 7)) / 7); };
function MonthCalendar({ items, onOpen, saveDoc, docs }) {
  const today = todayISO();
  const [cursor, setCursor] = useState(today);          // Bezugsdatum für Woche/Monat/Jahr
  const [view, setView] = useState(() => ls.get("calMode", "monat"));
  useEffect(() => ls.set("calMode", view), [view]);
  const month = cursor.slice(0, 7), setMonth = (m) => setCursor(m + "-01");
  const [selDay, setSelDay] = useState(today);
  const iso = (d) => d.toLocaleDateString("sv-SE");
  const addDays = (isoD, n) => { const d = new Date(isoD + "T12:00:00"); d.setDate(d.getDate() + n); return iso(d); };
  const weekStart = (isoD) => { const d = new Date(isoD + "T12:00:00"); return addDays(isoD, -((d.getDay() + 6) % 7)); };
  const [dragOver, setDragOver] = useState("");
  const first = new Date(month + "-01T12:00:00");
  const start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d.toLocaleDateString("sv-SE"); });
  const weeks = days.slice(35).every((d) => !d.startsWith(month)) ? days.slice(0, 35) : days;
  const byDay = {};
  for (const it of items) (byDay[it[0].date] ||= []).push(it);
  const shift = (n) => {
    if (view === "woche") return setCursor(addDays(cursor, 7 * n));
    const d = new Date(cursor.slice(0, 7) + "-01T12:00:00");
    if (view === "jahr") d.setFullYear(d.getFullYear() + n); else d.setMonth(d.getMonth() + n);
    setCursor(iso(d));
  };
  const pick = (d) => { setSelDay(d); setCursor(d); };
  const moveTo = async (docId, dlId, date) => {
    const doc = docs.find((d) => d.id === docId); if (!doc) return;
    await saveDoc({ ...doc, deadlines: doc.deadlines.map((x) => (x.id === dlId ? { ...x, date } : x)) });
  };
  const toggle = (dl, doc) => saveDoc({ ...doc, deadlines: doc.deadlines.map((x) => (x.id === dl.id ? { ...x, done: !x.done } : x)), paid: /zahl|fällig/i.test(dl.label) && !dl.done ? true : doc.paid });
  const tone = (dl) => (dl.done ? "done" : dl.date < today ? "over" : daysUntil(dl.date) <= 7 ? "soon" : "");
  const sel = byDay[selDay] || [];
  const [upOpen, setUpOpen] = useState(false);
  const open = items.filter(([dl]) => !dl.done);
  const overdue = open.filter(([dl]) => dl.date < today), upcoming = open.filter(([dl]) => dl.date >= today);
  // v1.0.8: „Bevorstehend“ – Schnellfilter (E), Mehrfachauswahl mit Aktionsleiste (A), Abhaken per Klick auf das Datum (B)
  const [upSel, setUpSel] = useState(() => new Set()), [upF, setUpF] = useState("alle"), [upMove, setUpMove] = useState(false), [undo, setUndo] = useState(null);
  const undoT = useRef(0);
  const keyOf = (dl, doc) => doc.id + "|" + dl.id;
  const upAll = [...overdue, ...upcoming], wkEnd = addDays(today, 7);
  const UPF = { alle: () => true, over: ([dl]) => dl.date < today, woche: ([dl]) => dl.date >= today && dl.date <= wkEnd };
  const upList = upAll.filter((it) => (UPF[upF] ? UPF[upF](it) : dlKindOf(it[1]) === upF));
  const upKinds = DL_KINDS.filter(([k]) => upAll.some(([, doc]) => dlKindOf(doc) === k));
  const selItems = upAll.filter(([dl, doc]) => upSel.has(keyOf(dl, doc)));
  const allOn = upList.length > 0 && upList.every(([dl, doc]) => upSel.has(keyOf(dl, doc)));
  const flip = (dl, doc) => setUpSel((s0) => { const s1 = new Set(s0), k = keyOf(dl, doc); s1.has(k) ? s1.delete(k) : s1.add(k); return s1; });
  const applyTo = async (list, fn, text, { paid = false } = {}) => {
    const byDoc = new Map();
    for (const [dl, doc] of list) { if (!byDoc.has(doc.id)) byDoc.set(doc.id, { doc, ids: new Set(), pay: false }); const e = byDoc.get(doc.id); e.ids.add(dl.id); if (/zahl|fällig/i.test(dl.label)) e.pay = true; }
    const snaps = [];
    for (const { doc, ids, pay } of byDoc.values()) {
      snaps.push(doc);
      await saveDoc({ ...doc, deadlines: doc.deadlines.map((x) => (ids.has(x.id) ? fn(x) : x)), ...(paid && pay ? { paid: true } : {}) });
    }
    setUpSel(new Set()); setUpMove(false);
    clearTimeout(undoT.current); setUndo({ text, snaps }); undoT.current = setTimeout(() => setUndo(null), 8000);
  };
  const doUndo = async () => { const u = undo; setUndo(null); clearTimeout(undoT.current); if (u) for (const d of u.snaps) await saveDoc(d); };
  const markDone = (list) => applyTo(list, (x) => ({ ...x, done: true }), list.length === 1 ? `„${list[0][0].label}“ erledigt` : `${list.length} Fristen erledigt`, { paid: true });
  const addMonth = (isoD, n) => { const d = new Date(isoD + "T12:00:00"), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return iso(d); };
  const moveSel = (how, label) => {
    const list = selItems.filter(([, doc]) => !doc.isVirt), skip = selItems.length - list.length;
    if (!list.length) return uiAlert("Diese Fristen ergeben sich automatisch und lassen sich nicht verschieben.");
    const base = (x) => (x.date < today ? today : x.date);   // überfällige ab heute
    applyTo(list, (x) => ({ ...x, date: typeof how === "string" ? how : how(base(x)) }), `${list.length} verschoben ${label}` + (skip ? ` · ${skip} automatische übersprungen` : ""));
  };
  return (
    <div className="cal">
      <div className="calsel top">
        <h3>{new Date(selDay + "T12:00").toLocaleDateString("de-AT", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}{selDay === today ? " · heute" : ""}</h3>
        {!sel.length && <p className="muted small">Keine Fristen an diesem Tag.</p>}
        {sel.map(([dl, doc]) => (
          <div key={dl.id} className={"frow calrow k-" + dlKindOf(doc) + " " + tone(dl)}>
            <input type="checkbox" checked={!!dl.done} onChange={() => toggle(dl, doc)} aria-label="Erledigt" />
            <div className="grow click" onClick={() => onOpen(doc.id)}><b>{dl.label}</b><small className="muted block">{doc.title}</small></div>
            {payAmt(doc) != null && <b>{fmtMoney(payAmt(doc), doc.amount.currency)}</b>}
            <input type="date" value={dl.date} disabled={!!doc.isVirt} title={doc.isVirt ? "Ergibt sich automatisch" : undefined} onChange={(e) => e.target.value && moveTo(doc.id, dl.id, e.target.value)} aria-label="Datum ändern" />
          </div>
        ))}
      </div>
      {upOpen && (
        <Win id="calupc" onClose={() => setUpOpen(false)} dirty={false} small defW={620} className="calupcwin">
          <div className="panelhead"><b>⏰ Bevorstehend</b><small className="muted grow" style={{ marginLeft: 8 }}>{overdue.length ? `${overdue.length} überfällig · ` : ""}{upcoming.length} offen</small><XBtn /></div>
          <div className="upchips">
            {[["alle", "Alle", upAll.length], ["over", "Überfällig", overdue.length], ["woche", "Diese Woche", upAll.filter(UPF.woche).length], ...upKinds.map(([k, i, l]) => [k, i + " " + l, upAll.filter(([, doc]) => dlKindOf(doc) === k).length])]
              .filter(([k, , n]) => k === "alle" || n > 0).map(([k, l, n]) => <button key={k} className={"chip" + (upF === k ? " on" : "") + (k === "over" ? " warn" : "")} onClick={() => setUpF(k)}>{l} <b>{n}</b></button>)}
          </div>
          {upList.length > 0 && <label className="check upall"><input type="checkbox" checked={allOn} onChange={() => setUpSel((s0) => { const s1 = new Set(s0); upList.forEach(([dl, doc]) => (allOn ? s1.delete(keyOf(dl, doc)) : s1.add(keyOf(dl, doc)))); return s1; })} /> {allOn ? "Auswahl aufheben" : `Alle ${upList.length} auswählen`}<small className="muted"> · Tipp: aufs Datum klicken = auswählen</small></label>}
          <div className="calupclist">
            {!upAll.length && <p className="muted small">Keine offenen Fristen 🎉</p>}
            {upAll.length > 0 && !upList.length && <p className="muted small">Keine Fristen für diesen Filter.</p>}
            {upList.map(([dl, doc]) => {
              const n = daysUntil(dl.date), on = upSel.has(keyOf(dl, doc));
              return (
                <div key={dl.id} className={"frow calrow click k-" + dlKindOf(doc) + " " + tone(dl) + (dl.date === selDay ? " cur" : "") + (on ? " sel" : "")} onClick={() => pick(dl.date)}>
                  <button type="button" className={"datebox tick" + (on ? " on" : "") + (n < 0 ? " red" : n <= 7 ? " warn" : "")} title={on ? "Auswahl aufheben" : "Auswählen"} aria-pressed={on} aria-label={(on ? "Ausgewählt: " : "Auswählen: ") + dl.label} onClick={(e) => { e.stopPropagation(); setUndo(null); flip(dl, doc); }}><b>{new Date(dl.date + "T12:00").getDate()}</b><small>{new Date(dl.date + "T12:00").toLocaleDateString("de-AT", { month: "short" })}</small></button>
                  <div className="grow"><b>{dl.label}</b><small className="muted block">{doc.title}</small></div>
                  {payAmt(doc) != null && <b>{fmtMoney(payAmt(doc), doc.amount.currency)}</b>}
                  <small className={"muted nowrap" + (n < 0 ? " red" : "")}>{n === 0 ? "heute" : n < 0 ? `vor ${-n} T.` : `in ${n} T.`}</small>
                  <button className="iconbtn" title="Dokument öffnen" onClick={(e) => { e.stopPropagation(); onOpen(doc.id); }}>›</button>
                </div>
              );
            })}
          </div>
          {selItems.length > 0 && <div className="upbar" role="toolbar" aria-label="Ausgewählte Fristen">
            <b className="grow">{selItems.length} ausgewählt</b>
            <button className="btn primary sm" onClick={() => markDone(selItems)}>✓ Erledigt</button>
            <button className={"btn sm" + (upMove ? " on" : "")} onClick={() => setUpMove(!upMove)} aria-expanded={upMove}>Verschieben ▾</button>
            <button className="btn sm" title="In den Kalender (.ics)" onClick={() => downloadIcs(selItems, "fristen")}>📅 Kalender</button>
            <button className="iconbtn" title="Auswahl aufheben" aria-label="Auswahl aufheben" onClick={() => { setUpSel(new Set()); setUpMove(false); }}>✕</button>
            {upMove && <div className="upmove">
              <button className="btn sm" onClick={() => moveSel((d) => addDays(d, 7), "um 1 Woche")}>+1 Woche</button>
              <button className="btn sm" onClick={() => moveSel((d) => addMonth(d, 1), "um 1 Monat")}>+1 Monat</button>
              <label>auf <input type="date" min={today} onChange={(e) => e.target.value && moveSel(e.target.value, "auf " + fmtDate(e.target.value))} /></label>
              <small className="muted">Überfällige werden ab heute verschoben.</small>
            </div>}
          </div>}
          {undo && <div className="upbar undo" role="status"><span className="grow">✓ {undo.text}</span><button className="btn sm" onClick={doUndo}>↺ Rückgängig</button></div>}
        </Win>
      )}
      <div className="calhead">
        <button className={"chip calupbtn" + (upOpen ? " on" : "") + (overdue.length ? " warn" : "")} onClick={() => setUpOpen(!upOpen)} title="Bevorstehende Fristen">⏰ Bevorstehend <b>{overdue.length + upcoming.length}</b></button>
        <button className="iconbtn calprev" onClick={() => shift(-1)} aria-label="Zurück">‹</button>
        <b className="grow callabel">{view === "jahr" ? cursor.slice(0, 4)
          : view === "woche" ? (() => { const ws = weekStart(cursor), we = addDays(ws, 6); const kw = isoWeek(ws); return <><span className="calfull">KW {kw} · {fmtDate(ws).slice(0, 6)} – {fmtDate(we)}</span><span className="calshort">KW {kw} · {fmtDate(ws).slice(0, 3)}–{fmtDate(we).slice(0, 6)}</span></>; })()
          : first.toLocaleDateString("de-AT", { month: "long", year: "numeric" })}</b>
        <div className="seg calmodes" role="group" aria-label="Ansicht">
          {[["woche", "Woche"], ["monat", "Monat"], ["jahr", "Jahr"], ["kompakt", "Kompakt"]].map(([k, l]) => (
            <button key={k} className={view === k ? "on" : ""} onClick={() => { setView(k); setCursor(selDay); }}>{l}</button>
          ))}
        </div>
        <button className="chip caltoday" onClick={() => pick(today)}>Heute</button>
        <button className="iconbtn calnext" onClick={() => shift(1)} aria-label="Weiter">›</button>
      </div>

      {view === "woche" && (
        <div className="calweek">
          {Array.from({ length: 7 }, (_, i) => addDays(weekStart(cursor), i)).map((d) => {
            const list = byDay[d] || [];
            return (
              <div key={d} className={"wday" + (d === today ? " today" : "") + (d === selDay ? " sel" : "") + (dragOver === d ? " over" : "")}
                onClick={() => setSelDay(d)}
                onDragOver={(e) => { e.preventDefault(); setDragOver(d); }} onDragLeave={() => setDragOver("")}
                onDrop={(e) => { e.preventDefault(); setDragOver(""); const [docId, dlId] = e.dataTransfer.getData("text/plain").split("|"); moveTo(docId, dlId, d); setSelDay(d); }}>
                <div className="wdhead"><small>{new Date(d + "T12:00").toLocaleDateString("de-AT", { weekday: "short" })}</small><span className="calnum">{+d.slice(8)}</span></div>
                {list.map(([dl, doc]) => (
                  <div key={dl.id} className={"wev k-" + dlKindOf(doc) + " " + tone(dl)} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", `${doc.id}|${dl.id}`)}
                    onClick={(e) => { e.stopPropagation(); onOpen(doc.id); }} title="Klicken: Dokument öffnen · Ziehen: verschieben">
                    <b>{dl.label}</b><small>{doc.title}</small>{payAmt(doc) != null && <small className="amt">{fmtMoney(payAmt(doc), doc.amount.currency)}</small>}
                  </div>
                ))}
                {!list.length && <small className="muted wempty">–</small>}
              </div>
            );
          })}
        </div>
      )}

      {view === "jahr" && (
        <div className="calyear">
          {Array.from({ length: 12 }, (_, m) => {
            const ym = `${cursor.slice(0, 4)}-${String(m + 1).padStart(2, "0")}`;
            const f = new Date(ym + "-01T12:00:00"), off = (f.getDay() + 6) % 7, n = new Date(f.getFullYear(), m + 1, 0).getDate();
            const cnt = Object.keys(byDay).filter((k) => k.startsWith(ym)).reduce((t, k) => t + byDay[k].filter(([dl]) => !dl.done).length, 0);
            return (
              <div key={ym} className="ymonth">
                <button className="ymhead" onClick={() => { setView("monat"); setCursor(ym + "-01"); }}>
                  <b>{f.toLocaleDateString("de-AT", { month: "long" })}</b>{cnt > 0 && <small className="pill">{cnt}</small>}
                </button>
                <div className="ygrid">
                  {["M", "D", "M", "D", "F", "S", "S"].map((w, i) => <span key={i} className="ywd">{w}</span>)}
                  {Array.from({ length: off }, (_, i) => <span key={"e" + i} />)}
                  {Array.from({ length: n }, (_, i) => {
                    const d = `${ym}-${String(i + 1).padStart(2, "0")}`, list = byDay[d] || [];
                    const t = list.length ? (list.some(([dl]) => tone(dl) === "over") ? "over" : list.some(([dl]) => tone(dl) === "soon") ? "soon" : list.every(([dl]) => dl.done) ? "done" : "has") : "";
                    return <button key={d} className={"yday " + t + (d === today ? " today" : "") + (d === selDay ? " sel" : "")} onClick={() => pick(d)} title={list.map(([dl, doc]) => `${dl.label}: ${doc.title}`).join("\n") || undefined}>{i + 1}</button>;
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(view === "monat" || view === "kompakt") && <div className={"calgrid" + (view === "kompakt" ? " compact" : "")} role="grid">
        {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((w) => <div key={w} className="calwd">{w}</div>)}
        {weeks.map((d) => {
          const list = byDay[d] || [];
          return (
            <div key={d} role="gridcell" tabIndex={0}
              className={"calday" + (d.startsWith(month) ? "" : " other") + (d === today ? " today" : "") + (d === selDay ? " sel" : "") + (dragOver === d ? " over" : "")}
              onClick={() => setSelDay(d)} onKeyDown={(e) => e.key === "Enter" && setSelDay(d)}
              onDragOver={(e) => { e.preventDefault(); setDragOver(d); }} onDragLeave={() => setDragOver("")}
              onDrop={(e) => { e.preventDefault(); setDragOver(""); const [docId, dlId] = e.dataTransfer.getData("text/plain").split("|"); moveTo(docId, dlId, d); setSelDay(d); }}>
              <span className="calnum">{+d.slice(8)}</span>
              <div className="calev">
                {list.slice(0, 3).map(([dl, doc]) => (
                  <span key={dl.id} className={"calchip k-" + dlKindOf(doc) + " " + tone(dl)} draggable title={`${dl.label}: ${doc.title} – zum Verschieben ziehen`}
                    onDragStart={(e) => e.dataTransfer.setData("text/plain", `${doc.id}|${dl.id}`)}
                    onClick={(e) => { e.stopPropagation(); onOpen(doc.id); }}>{doc.isVirt && doc.dlKind === "rechnung" ? `${/Mahn/.test(dl.label) ? "Mahnung" : "Zahlung"} ${doc.short}` : doc.short || dl.label}</span>
                ))}
                {list.length > 3 && <span className="calmore">+{list.length - 3}</span>}
                {!!list.length && <span className="caldots">{list.slice(0, 4).map(([dl]) => <i key={dl.id} className={tone(dl)} />)}</span>}
              </div>
            </div>
          );
        })}
      </div>}
    </div>
  );
}
/* Buchungen eines Vertrags/Abos – ausklappbar */
function TxFold({ list, accounts }) {
  const [all, setAll] = useState(false);
  const accName = (id) => accounts.find((a) => a.id === id)?.name || "";
  const shown = all ? list : list.slice(0, 12);
  const sum = list.reduce((s, t) => s + t.amount, 0);
  const years = {};
  for (const t of list) years[t.date.slice(0, 4)] = (years[t.date.slice(0, 4)] || 0) + t.amount;
  return (
    <div className="txfold">
      <div className="txfoldsum">
        <span>{list.length} Buchungen · gesamt <b>{fmtMoney(sum)}</b></span>
        <span className="muted">{Object.entries(years).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 4).map(([y, v]) => `${y}: ${fmtMoney(v)}`).join(" · ")}</span>
      </div>
      {shown.map((t) => (
        <div key={t.id} className="txfoldrow">
          <span className="muted">{fmtDate(t.date)}</span>
          <span className="one">{t.purpose || t.bookingText || t.counterparty || "–"}</span>
          <span className="muted one">{accName(t.accountId)}{t.docId ? " · 📎" : ""}</span>
          <b className={"r " + (t.amount > 0 ? "pos" : "")}>{fmtMoney(t.amount, t.currency)}</b>
        </div>
      ))}
      {list.length > shown.length && <button className="link" onClick={() => setAll(true)}>Alle {list.length} Buchungen zeigen</button>}
      {!list.length && <p className="muted small">Keine passenden Buchungen gefunden.</p>}
    </div>
  );
}

function Contracts({ docs, onOpen, me, notify, extra = [], subs, setSubs, txs = [], accounts = [], saveDoc, goTab }) {
  const [fkCols, setFkCols] = useCols("fixkosten", FK_COLS);
  const [fkPrev, setFkPrev] = useState(null);
  const [open, setOpen] = useState({});
  const toggleOpen = (k) => setOpen((o) => ({ ...o, [k]: !o[k] }));
  const txById = useMemo(() => Object.fromEntries(txs.map((t) => [t.id, t])), [txs]);
  // Buchungen zu einem Vertragsdokument: Anbieter im Empfänger/Verwendungszweck
  const txFor = (c) => { const w = norm(c.provider || "").split(" ").filter((x) => x.length > 2)[0]; return !w ? [] : txs.filter((t) => t.kind !== "broker" && norm(`${t.counterparty} ${t.purpose}`).includes(w)).sort((a, b) => b.date.localeCompare(a.date)); };
  const [letterFor, setLetterFor] = useState(null);
  const [showStale, setShowStale] = useState(false);
  const list = activeContracts(docs).sort((a, b) => monthlyCost(b.contract) - monthlyCost(a.contract));
  const ended = docs.filter((d) => d.contract && d.contract.active === false);
  const inactive = (r) => subInactive(r, subs);
  const live = extra.filter((r) => !inactive(r)), stale = extra.filter(inactive);
  const isOk = (r) => (subs?.verified || []).includes(r.key), isEnded = (r) => (subs?.ended || []).includes(r.key);
  const toggleIn = (k, list) => (list || []).includes(k) ? list.filter((x) => x !== k) : [...(list || []), k];
  const verify = (r) => setSubs({ ...subs, verified: toggleIn(r.key, subs.verified), ended: (subs.ended || []).filter((k) => k !== r.key) });
  const endIt = (r) => setSubs({ ...subs, ended: toggleIn(r.key, subs.ended), verified: (subs.verified || []).filter((k) => k !== r.key) });
  const perMonth = (r) => r.amount * (INTERVAL_FACTOR[r.interval] || 0);
  const month = list.reduce((s, d) => s + monthlyCost(d.contract), 0) + live.reduce((s, r) => s + perMonth(r), 0);
  const soon = list.filter((d) => d.contract.cancelBy && daysUntil(d.contract.cancelBy) >= 0 && daysUntil(d.contract.cancelBy) <= 60);
  const letter = letterFor ? cancelLetter(letterFor.contract, me) : "";
  const remove = (r) => setSubs?.({ ...subs, confirmed: subs.confirmed.filter((k) => k !== r.key), dismissed: [...subs.dismissed, r.key] });
  // v0.99.54: Darstellung des Abo-Status (Einstellungen → Design)
  const [aboStyle] = useLsState("aboStyle", "pill");
  const stKey = (x) => (isEnded(x.r) ? "end" : x.stale ? "inaktiv" : isOk(x.r) ? "ok" : "chk");
  const ST_META = { ok: ["✓", "Bestätigt", "st-paid"], chk: ["?", "Prüfen", "st-open"], end: ["✕", "Beendet", "st-void"], inaktiv: ["–", "Inaktiv", "st-void"] };
  const stItems = (x) => { const k = stKey(x); return [
    { k: "ok", title: "✓ Bestätigt", sub: "läuft noch, zählt zu den Fixkosten", on: k === "ok", run: () => k !== "ok" && verify(x.r) },
    { k: "chk", title: "? Prüfen", sub: "erkannt, noch nicht bestätigt", on: k === "chk" || k === "inaktiv", run: () => (k === "ok" ? verify(x.r) : k === "end" ? endIt(x.r) : null) },
    { k: "end", title: "✕ Beendet", sub: "Vertrag beendet, zählt nicht mehr", on: k === "end", run: () => k !== "end" && endIt(x.r) },
    setSubs && { k: "rm", title: "Kein Abo", sub: "aus der Liste entfernen", run: async () => (await uiAsk(`„${x.name}“ aus der Liste entfernen?`)) && remove(x.r) }].filter(Boolean); };
  const stCtl = (x) => { const k = stKey(x), [ic, lab, cls] = ST_META[k];
    if (aboStyle === "haken") return <button className={"abock " + k} title={k === "ok" ? "Bestätigt – tippen hebt die Bestätigung auf" : k === "end" ? "Beendet – tippen aktiviert wieder" : "Noch nicht bestätigt – tippen zum Bestätigen"} aria-pressed={k === "ok"} onClick={() => (k === "end" ? endIt(x.r) : verify(x.r))}>{ic}</button>;
    if (aboStyle === "hakendd") return <PickMenu btnClass={"abodd " + k} label={<span className="abock in">{ic}</span>} title={"Status: " + lab} items={stItems(x)} />;
    if (aboStyle === "dropdown") return <PickMenu btnClass={"stpill invst abosel " + cls} label={lab} title="Status ändern" items={stItems(x)} />;
    return null; };
  // Eine Liste für Vertragsdokumente und erkannte Abos (Aufbau wie Rechnungen)
  const [cq, setCq] = useState(""), [cf, setCf] = useState("alle");
  const IV = (k) => (INTERVAL_SHORT[k] || "").replace("/ ", "") || k || "";
  const items = [
    ...list.map((d) => { const c = d.contract, n = c.cancelBy ? daysUntil(c.cancelBy) : null;
      const [label, cls] = c.cancelBy ? (n < 0 ? ["Frist verpasst", "st-over"] : n <= 60 ? [`kündbar bis ${fmtDate(c.cancelBy)}`, "st-open"] : ["Vertrag", "st-paid"]) : ["Vertrag", "st-paid"];
      return { key: d.id, doc: d, name: c.provider, category: d.category, amount: c.amount, int: IV(c.interval), month: monthlyCost(c), last: "", soon: n != null && n >= 0 && n <= 60, ok: true, stale: false, label, cls,
        sub: [c.name, c.customerNumber && "Nr. " + c.customerNumber, c.cancelBy ? `Kündigung bis ${fmtDate(c.cancelBy)}` : c.noticePeriod ? "Frist: " + c.noticePeriod : ""].filter(Boolean).join(" · ") || d.category, txs: txFor(c) }; }),
    ...extra.map((r) => { const st = inactive(r);
      const [label, cls] = isEnded(r) ? ["Beendet", "st-void"] : st ? ["Inaktiv", "st-void"] : isOk(r) ? ["Bestätigt", "st-paid"] : ["Erkannt", "st-draft"];
      return { key: r.key, r, name: r.name, category: r.category, amount: r.amount, int: IV(r.interval), month: perMonth(r), last: r.last || "", soon: false, ok: isOk(r), stale: st, label, cls,
        sub: [r.category, `${fmtMoney(perMonth(r))} / Monat`, r.last && "zuletzt " + fmtDate(r.last)].filter(Boolean).join(" · "), txs: (r.txIds || []).map((id) => txById[id]).filter(Boolean) }; }),
  ];
  const ctF = { alle: (x) => !x.stale, vertraege: (x) => !!x.doc, umsaetze: (x) => !x.doc && !x.stale, kuendbar: (x) => x.soon, bestaetigt: (x) => !x.doc && x.ok && !x.stale, inaktiv: (x) => x.stale };
  const CT_FILTERS = [["alle", "Alle"], ["vertraege", "Verträge"], ["umsaetze", "Aus Umsätzen"], ["kuendbar", "Bald kündbar"], ["bestaetigt", "Bestätigt"], ["inaktiv", "Inaktiv"]];
  const nq = norm(cq.trim());
  const fkTags = (x) => subs?.tags?.[x.key] || [];
  const kit = useListKit("fixkosten", { def: "monat", dateOf: (x) => x.last, tagsOf: fkTags, sorts: {
    monat: ["Kosten", "höchste pro Monat zuerst", (a, b) => b.month - a.month], name: ["Name", "A–Z", (a, b) => a.name.localeCompare(b.name, "de")], zuletzt: ["Zuletzt", "letzte Zahlung zuerst", (a, b) => (b.last || "").localeCompare(a.last || "")] } });
  const { pick, setPick, togglePick } = kit;
  const shown = kit.apply(items.filter(ctF[cf] || ctF.alle).filter((x) => !nq || norm(`${x.name} ${x.sub} ${x.category || ""} ${fkTags(x).join(" ")}`).includes(nq)));
  const tagFk = async (xs) => { if (!setSubs) return; const f = await kitTagPrompt(xs, fkTags); if (!f) return; const t = { ...(subs?.tags || {}) }; xs.forEach((x) => { t[x.key] = f(x); }); setSubs({ ...subs, tags: t }); };
  const fkHead = ["Name", "Art", "Kategorie", "Betrag €", "Intervall", "pro Monat €", "Zuletzt", "Status", "Tags"];
  const fkRow = (x) => [x.name, x.doc ? "Vertrag" : "aus Umsätzen", x.category || "", r2e(x.amount), x.int, r2e(x.month), x.last || "", x.label, fkTags(x).join(", ")];
  const fkExp = [{ label: "📊 Excel (.xlsx)", sub: `${shown.length} Einträge im aktuellen Filter`, run: () => downloadXlsx(`Fixkosten-${isoToday()}.xlsx`, [{ name: "Fixkosten", head: fkHead, rows: shown.map(fkRow) }]) },
    { label: "📄 CSV", run: () => downloadCsv(`Fixkosten-${isoToday()}.csv`, fkHead, shown.map(fkRow)) }];

  return (
    <div className="cdash">
      <div className="hero">
        <small>Fixkosten pro Monat</small>
        <div className="hero-v">{fmtMoney(month)}</div>
        <div className="hero-row four">
          <div><small>Pro Jahr</small><b>{fmtMoney(month * 12)}</b></div>
          <div><small>Verträge & Abos</small><b>{list.length + live.length}</b></div>
          <div><small>Bald kündbar</small><b>{soon.length}</b></div>
          <div><small>Beendet / inaktiv</small><b>{stale.length}</b></div>
        </div>
      </div>

      <KitBar kit={kit} all={items} filters={CT_FILTERS.map(([k, l]) => [k, l, items.filter(ctF[k]).length])} filter={cf} setFilter={setCf} q={cq} setQ={setCq}
        placeholder="Anbieter, Kategorie, Kundennummer suchen" hits={shown.length} actions={[{ head: "Export" }, ...exp2pick(fkExp)]} />

      <FitScroll card>
        <section className="tile invlist ctlist ltlist">
          {!shown.length && <p className="muted small">{items.length ? "Keine Einträge für diesen Filter." : "Noch keine Verträge oder Abos. Lade einen Vertrag, eine Polizze oder eine Abo-Rechnung hoch – oder importiere Kontoumsätze, dann werden wiederkehrende Zahlungen erkannt."}</p>}
          <ColTable DEF={pick ? { ...FK_COLS, lead: 76 } : FK_COLS} cfg={fkCols} setCfg={setFkCols} list={() => <>
          {shown.map((x) => (
            <React.Fragment key={x.key}>
              <div className={"invrow" + (x.stale ? " stale" : "") + (open[x.key] ? " prevopen" : "") + (pick?.has(x.key) ? " picked" : "")} onClick={() => (pick ? togglePick(x.key) : x.doc ? onOpen(x.doc.id) : toggleOpen(x.key))}>
                {pick && <KitPickBox on={pick.has(x.key)} />}
                <span className="abodotwrap"><CatIcon c={x.category || "Sonstiges"} size={36} />{aboStyle === "punkt" && <span className={"abodot " + (x.doc ? (x.cls === "st-paid" ? "ok" : x.cls === "st-over" ? "over" : "chk") : stKey(x))} title={x.label} />}</span>
                <div className="invmain">
                  <div className="row1"><b className="invname">{x.name}</b><KitTags tags={fkTags(x)} /></div>
                  <small className="muted block">{x.sub}</small>
                </div>
                <b className="invamt">{x.amount ? fmtMoney(x.amount) : "–"}<small className="muted block ctint">{x.int}</small></b>
                <div className="invacts" onClick={(e) => e.stopPropagation()}>
                  {(aboStyle === "pill" || (x.doc && aboStyle !== "punkt" && x.cls !== "st-paid")) && <span className={"stpill invst " + x.cls}>{x.label}</span>}
                  {!x.doc && aboStyle !== "pill" && stCtl(x)}
                  {x.doc ? <button className="iconbtn" title="Vertrag ansehen" onClick={() => setFkPrev(x.doc)}><IcoEye /></button>
                    : aboStyle === "pill" && <button className={"iconbtn ok" + (isOk(x.r) ? " on" : "")} title={isOk(x.r) ? "Bestätigung aufheben" : "Bestätigen: läuft noch, zählt zu den Fixkosten"} aria-pressed={isOk(x.r)} onClick={() => verify(x.r)}>✓</button>}
                  {x.doc ? <button className="iconbtn" title="Kündigungsschreiben" onClick={() => setLetterFor(x.doc)}>✉︎</button>
                    : aboStyle === "pill" && <button className={"iconbtn no" + (isEnded(x.r) ? " on" : "")} title={isEnded(x.r) ? "Wieder aktivieren" : "Deaktivieren: Vertrag beendet, zählt nicht mehr"} aria-pressed={isEnded(x.r)} onClick={() => endIt(x.r)}>✕</button>}
                  <details className="more"><summary className="iconbtn morebtn" title="Mehr"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg></summary>
                    <div className="moremenu">{(() => {   // v1.0.9: ein Menü für Verträge und Abos – feste Reihenfolge, nicht Verfügbares ausgegraut
                      const mi = (k, label, on, why, run, cls = "") => <button key={k} className={"fkmi " + cls} disabled={!on} title={on ? undefined : why} onClick={(e) => { e.currentTarget.closest("details").open = false; run(); }}>{label}{!on && why && <small className="muted block">{why}</small>}</button>;
                      return [
                        mi("tx", open[x.key] ? "Buchungen ausblenden" : `Buchungen anzeigen (${x.txs.length})`, true, "", () => toggleOpen(x.key)),
                        mi("view", "👁 Vertrag ansehen", !!x.doc, "kein Dokument – „Als Vertrag anlegen“", () => setFkPrev(x.doc)),
                        mi("ok", !x.doc && isOk(x.r) ? "Bestätigung aufheben" : "✓ Bestätigen", !x.doc, "Vertrag gilt immer als bestätigt", () => verify(x.r)),
                        mi("end", !x.doc && isEnded(x.r) ? "Wieder aktivieren" : "✕ Als beendet markieren", x.doc ? !!saveDoc : true, "hier nicht möglich", async () => x.doc ? (await uiAsk(`Vertrag „${x.name}“ als beendet markieren? Er zählt dann nicht mehr zu den Fixkosten.`)) && saveDoc({ ...x.doc, contract: { ...x.doc.contract, active: false } }) : endIt(x.r)),
                        mi("letter", "✉︎ Kündigungsschreiben", true, "", () => setLetterFor(x.doc || { contract: { provider: x.name } })),
                        mi("print", "🖨 Vertrag drucken", !!x.doc, "kein Dokument vorhanden", () => printDoc(x.doc)),
                        setSubs && mi("tags", "# Tags bearbeiten", true, "", () => tagFk([x])),
                        mi("asct", "📄 Als Vertrag anlegen", !x.doc && !!goTab, "ist schon ein Vertrag", () => { ls.set("pendingContractNew", { name: x.name, provider: x.name, amount: x.amount || "", interval: x.r?.interval || "monatlich" }); goTab("vertraege"); }),
                        setSubs && mi("rm", "Aus der Liste entfernen", !x.doc, "Vertrag löschen im Dokument", async () => (await uiAsk(`„${x.name}“ aus der Liste entfernen?`)) && remove(x.r), "red")
                      ];
                    })()}
                    <MenuCancel /></div>
                  </details>
                </div>
              </div>
              {open[x.key] && <TxFold list={x.txs} accounts={accounts} />}
            </React.Fragment>
          ))}
          </>} table={() => shown.map((x) => (
            <React.Fragment key={x.key}>
              <ColRow DEF={pick ? { ...FK_COLS, lead: 76 } : FK_COLS} cfg={fkCols} className={(x.stale ? "stale" : "") + (open[x.key] ? " prevopen" : "") + (pick?.has(x.key) ? " picked" : "")} onClick={() => (pick ? togglePick(x.key) : x.doc ? onOpen(x.doc.id) : toggleOpen(x.key))}
                lead={<>{pick && <KitPickBox on={pick.has(x.key)} />}<span className="abodotwrap"><CatIcon c={x.category || "Sonstiges"} size={34} />{aboStyle === "punkt" && <span className={"abodot " + (x.doc ? (x.cls === "st-paid" ? "ok" : x.cls === "st-over" ? "over" : "chk") : stKey(x))} title={x.label} />}</span></>}
                cells={{ name: <><b className="invname">{x.name}</b>{fkTags(x)?.length > 0 && <small className="muted block">{fkTags(x).map((t) => "#" + t).join(" ")}</small>}</>, cat: x.category || "Sonstiges", sub: <span className="muted" title={x.sub}>{x.sub}</span>,
                  iv: x.int || <span className="muted">–</span>, amt: <b className="invamt">{x.amount ? fmtMoney(x.amount) : "–"}</b>, stat: <span className={"stpill invst " + x.cls}>{x.label}</span> }}
                trail={<span className="invacts">
                  {!x.doc && aboStyle !== "pill" && stCtl(x)}
                  {x.doc ? <button className="iconbtn" title="Vertrag ansehen" onClick={() => setFkPrev(x.doc)}><IcoEye /></button>
                    : aboStyle === "pill" && <button className={"iconbtn ok" + (isOk(x.r) ? " on" : "")} title={isOk(x.r) ? "Bestätigung aufheben" : "Bestätigen: läuft noch, zählt zu den Fixkosten"} aria-pressed={isOk(x.r)} onClick={() => verify(x.r)}>✓</button>}
                  {x.doc ? <button className="iconbtn" title="Kündigungsschreiben" onClick={() => setLetterFor(x.doc)}>✉︎</button>
                    : aboStyle === "pill" && <button className={"iconbtn no" + (isEnded(x.r) ? " on" : "")} title={isEnded(x.r) ? "Wieder aktivieren" : "Deaktivieren: Vertrag beendet, zählt nicht mehr"} aria-pressed={isEnded(x.r)} onClick={() => endIt(x.r)}>✕</button>}
                  <details className="more"><summary className="iconbtn morebtn" title="Mehr"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg></summary>
                    <div className="moremenu">{(() => {   // v1.0.9: ein Menü für Verträge und Abos – feste Reihenfolge, nicht Verfügbares ausgegraut
                      const mi = (k, label, on, why, run, cls = "") => <button key={k} className={"fkmi " + cls} disabled={!on} title={on ? undefined : why} onClick={(e) => { e.currentTarget.closest("details").open = false; run(); }}>{label}{!on && why && <small className="muted block">{why}</small>}</button>;
                      return [
                        mi("tx", open[x.key] ? "Buchungen ausblenden" : `Buchungen anzeigen (${x.txs.length})`, true, "", () => toggleOpen(x.key)),
                        mi("view", "👁 Vertrag ansehen", !!x.doc, "kein Dokument – „Als Vertrag anlegen“", () => setFkPrev(x.doc)),
                        mi("ok", !x.doc && isOk(x.r) ? "Bestätigung aufheben" : "✓ Bestätigen", !x.doc, "Vertrag gilt immer als bestätigt", () => verify(x.r)),
                        mi("end", !x.doc && isEnded(x.r) ? "Wieder aktivieren" : "✕ Als beendet markieren", x.doc ? !!saveDoc : true, "hier nicht möglich", async () => x.doc ? (await uiAsk(`Vertrag „${x.name}“ als beendet markieren? Er zählt dann nicht mehr zu den Fixkosten.`)) && saveDoc({ ...x.doc, contract: { ...x.doc.contract, active: false } }) : endIt(x.r)),
                        mi("letter", "✉︎ Kündigungsschreiben", true, "", () => setLetterFor(x.doc || { contract: { provider: x.name } })),
                        mi("print", "🖨 Vertrag drucken", !!x.doc, "kein Dokument vorhanden", () => printDoc(x.doc)),
                        setSubs && mi("tags", "# Tags bearbeiten", true, "", () => tagFk([x])),
                        mi("asct", "📄 Als Vertrag anlegen", !x.doc && !!goTab, "ist schon ein Vertrag", () => { ls.set("pendingContractNew", { name: x.name, provider: x.name, amount: x.amount || "", interval: x.r?.interval || "monatlich" }); goTab("vertraege"); }),
                        setSubs && mi("rm", "Aus der Liste entfernen", !x.doc, "Vertrag löschen im Dokument", async () => (await uiAsk(`„${x.name}“ aus der Liste entfernen?`)) && remove(x.r), "red")
                      ];
                    })()}
                    <MenuCancel /></div>
                  </details>
                </span>} />
              {open[x.key] && <TxFold list={x.txs} accounts={accounts} />}
            </React.Fragment>
          ))} />
          {!!ended.length && cf === "alle" && <p className="muted small" style={{ padding: "10px 16px" }}>{ended.length} beendete Verträge (im Dokument unter „Vertrag / Abo“ abgewählt)</p>}
        </section>
      </FitScroll>
      <KitBulk kit={kit} shown={shown} idOf={(x) => x.key} actions={[
        { icon: "⬇", label: "Excel", run: (sel) => downloadXlsx(`Fixkosten-Auswahl-${isoToday()}.xlsx`, [{ name: "Auswahl", head: fkHead, rows: sel.map(fkRow) }]) },
        setSubs && { icon: "#", label: "Tag", run: tagFk },
        setSubs && { icon: "✓", label: "Bestätigen", run: (sel) => { const k = sel.filter((x) => !x.doc).map((x) => x.key); setSubs({ ...subs, verified: [...new Set([...(subs.verified || []), ...k])], ended: (subs.ended || []).filter((y) => !k.includes(y)) }); } },
        setSubs && { icon: "✕", label: "Beenden", run: (sel) => { const k = sel.filter((x) => !x.doc).map((x) => x.key); setSubs({ ...subs, ended: [...new Set([...(subs.ended || []), ...k])], verified: (subs.verified || []).filter((y) => !k.includes(y)) }); } }]} />

      {fkPrev && createPortal(
        <Win id="docprev" onClose={() => setFkPrev(null)} dirty={false} className="docprevwin" fitDoc={fkPrev}>
          <div className="panelhead"><b className="clamp">{fkPrev.title}</b><button className="iconbtn" title="Bearbeiten" aria-label="Bearbeiten" onClick={() => { const id = fkPrev.id; setFkPrev(null); onOpen(id); }}><IcoEdit /></button><button className="iconbtn" title="Drucken" aria-label="Drucken" onClick={() => printDoc(fkPrev)}><IcoPrint /></button><XBtn /></div>
          <SidePreview d={fkPrev} noPrint />
        </Win>, document.querySelector(".app") || document.body)}
      {letterFor && (
        <Win id="letter" onClose={() => setLetterFor(null)} dirty={false}>
            <div className="panelhead"><b>Kündigung</b><XBtn /></div>
            {!me.name && <p className="warn small">Tipp: Name und Adresse unter „Einstellungen“ eintragen, dann ist das Schreiben komplett.</p>}
            <pre className="fulltext letter">{letter}</pre>
            <div className="actions">
              <button className="btn primary" onClick={() => copy(letter, notify)}>Kopieren</button>
              <a className="btn" href={`mailto:?subject=${encodeURIComponent("Kündigung " + (letterFor.contract.customerNumber || letterFor.contract.provider))}&body=${encodeURIComponent(letter)}`}>Als E-Mail</a>
              <button className="btn" onClick={() => download(new Blob([letter], { type: "text/plain" }), `Kuendigung-${letterFor.contract.provider}.txt`)}>⬇︎ .txt</button>
            </div>
            <p className="muted small">Kündigungen am besten nachweisbar schicken (Einschreiben, E-Mail mit Bestätigung oder Kundenportal). Keine Rechtsberatung.</p>
        </Win>
      )}
    </div>
  );
}

/* ---------- Konten, Umsätze & Depot ---------- */
const shortD = (iso) => (iso ? new Date(iso + "T12:00").toLocaleDateString("de-AT", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "");

/* v0.99.83: Spalten der Kontobuchungen – Breite am Rand ziehen, Reihenfolge per Überschrift ziehen (gilt für alle Konten) */
// v1.0.11: „Bereich“ (Privat/Firma/eigene Bereiche) ist eine eigene Spalte – verschiebbar und in der Breite änderbar wie alle anderen
const TX_COL_DEF = { order: ["date", "desc", "cat", "acc", "sc", "amt"], w: { date: 92, cat: 190, acc: 150, sc: 96, amt: 130 } };
const TX_COL_LBL = { date: "Datum", desc: "Empfänger", cat: "Kategorie", acc: "Konto", sc: "Bereich", amt: "Betrag" };
const txColNorm = (c) => { const o = (c?.order || []).filter((k) => TX_COL_LBL[k]), D = TX_COL_DEF.order;
  // fehlende Spalte (z. B. neue „Bereich“) vor ihren Nachfolger aus der Standard-Reihenfolge setzen
  for (const k of D) if (!o.includes(k)) { const nx = D.slice(D.indexOf(k) + 1).find((x) => o.includes(x)); o.splice(nx ? o.indexOf(nx) : o.length, 0, k); }
  return { order: [...new Set(o)], w: { ...TX_COL_DEF.w, ...(c?.w || {}) } }; };
const txColKeys = (c, withAcc) => c.order.filter((k) => k !== "acc" || withAcc);
const txColTpl = (c, withAcc) => txColKeys(c, withAcc).map((k) => (k === "desc" ? "minmax(160px,1fr)" : Math.round(c.w[k]) + "px")).join(" ") + " 184px";
// schmale Liste (z. B. neben der Spalte rechts): nur Datum, Empfänger, Bereich und Betrag – in der eigenen Reihenfolge
const TX_COL_MID = { date: "100px", desc: "minmax(0,1fr)", sc: "84px", amt: "110px" }, TX_COL_NARROW = { date: "96px", desc: "minmax(0,1fr)", sc: "74px", amt: "100px" };
const txColTplM = (c) => c.order.filter((k) => TX_COL_MID[k]).map((k) => TX_COL_MID[k]).join(" ") + " 150px";
const txColTplN = (c) => c.order.filter((k) => TX_COL_NARROW[k]).map((k) => TX_COL_NARROW[k]).join(" ");
function TxHead({ cfg, setCfg, withAcc }) {
  const keys = txColKeys(cfg, withAcc), ref = useRef(null), [drag, setDrag] = useState(null);
  const changed = JSON.stringify(cfg) !== JSON.stringify(txColNorm(TX_COL_DEF));
  const leftOf = (k) => keys.indexOf(k) > keys.indexOf("desc");   // rechts von „Empfänger“: Griff am linken Rand, Ziehen nach links macht breiter
  const startResize = (e, k) => { e.preventDefault(); e.stopPropagation(); const x0 = e.clientX, w0 = cfg.w[k], dir = leftOf(k) ? -1 : 1;
    const mv = (ev) => setCfg({ ...cfg, w: { ...cfg.w, [k]: Math.max(56, Math.min(520, w0 + (ev.clientX - x0) * dir)) } });
    const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); document.documentElement.classList.remove("colresizing"); };
    document.documentElement.classList.add("colresizing"); addEventListener("pointermove", mv); addEventListener("pointerup", up); };
  const startMove = (e, k) => { if (e.button) return; const x0 = e.clientX; let on = false, over = k;
    const cells = () => [...(ref.current?.querySelectorAll("[data-col]") || [])].map((el) => ({ k: el.dataset.col, r: el.getBoundingClientRect() }));
    const mv = (ev) => { if (!on && Math.abs(ev.clientX - x0) < 6) return; on = true; const c = cells().find((x) => ev.clientX >= x.r.left && ev.clientX <= x.r.right); if (c) over = c.k; setDrag({ k, over, side: c && ev.clientX > c.r.left + c.r.width / 2 ? "r" : "l" }); };
    const up = (ev) => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); setDrag(null); if (!on || over === k) return;
      const c = cells().find((x) => x.k === over), right = c && ev.clientX > c.r.left + c.r.width / 2;
      const o = cfg.order.filter((x) => x !== k); let i = o.indexOf(over) + (right ? 1 : 0); o.splice(i, 0, k); setCfg({ ...cfg, order: o }); };
    addEventListener("pointermove", mv); addEventListener("pointerup", up); };
  return (<div className="txhead" ref={ref}>
    {keys.map((k) => <span key={k} data-col={k} className={"txcolh c-" + k + (drag?.k === k ? " dragging" : "") + (drag && drag.over === k && drag.k !== k ? " over-" + drag.side : "")}
      onPointerDown={(e) => startMove(e, k)} title="Ziehen zum Verschieben · Rand ziehen für die Breite">{TX_COL_LBL[k]}
      {k !== "desc" && <i className={"colgrip" + (leftOf(k) ? " lft" : "")} onPointerDown={(e) => startResize(e, k)} onDoubleClick={(e) => { e.stopPropagation(); setCfg({ ...cfg, w: { ...cfg.w, [k]: TX_COL_DEF.w[k] } }); }} title="Breite ändern (Doppelklick = Standard)" />}</span>)}
    <span className="txcolreset">{changed && <button type="button" className="link small" onClick={() => setCfg(TX_COL_DEF)} title="Spaltenbreite und Reihenfolge zurücksetzen">↺ Spalten</button>}</span>
  </div>);
}

function Accounts({ goTab, resetCp, scanReceiptFor, receiptFor, busy, setBusy = () => {}, addCategory, linkTx, attachNew, txs, accounts, setAccounts, importTxs, updateTx, deleteAccount, categories, docs, onOpen, token, notify, recurring, subs, setSubs, onManual, deleteTx, acc: accProp, setAcc, sel: selProp = [], allSel = true, setSel, accActions = {}, hiddenAccs = [], visAccounts = [], groups, toggleGroup, newAccReq, clearNewAccReq }) {
  const [txColsRaw, setTxCols] = useLsState("txCols", TX_COL_DEF), txColCfg = useMemo(() => txColNorm(txColsRaw), [txColsRaw]);
  const [accVis, setAccVis] = useState(false);
  const [pick, setPick] = useState(false);
  // Maus auf einer Konto-Karte = Vorschau nur dieses Kontos (alles andere ausgeblendet)
  const [peek, setPeek] = useState("");
  const peekT = useRef(null), lastPtr = useRef("mouse");
  const sel = peek ? [peek] : selProp, acc = peek || accProp;
  const cardAccounts = visAccounts.filter((a) => selProp.includes(a.id));
  const [newAcc, setNewAcc] = useState(false);
  useEffect(() => { if (newAccReq) { setNewAcc(true); clearNewAccReq(); } }, [newAccReq]);
  const cashAccs = accounts.filter((a) => a.kind === "cash");
  const [q, setQ] = useState("");
  const [month, setMonth] = useState("");
  const [imp, setImp] = useState(null);
  const [txOpen, setTxOpen] = useState(null);
  useEffect(() => { const id = ls.get("txOpenReq", null); if (!id) return; ls.set("txOpenReq", null); const t = txs.find((x) => x.id === id); if (t) setTxOpen(t); }, []);
  const [coll, setColl] = useState("");
  const [logoOpen, setLogoOpen] = useState(false);
  useEffect(() => { const t = setTimeout(() => autoLogos(txs), 1500); return () => clearTimeout(t); }, [txs.length]);
  const [limit, setLimit] = useState(150);
  // Kopfbereich bleibt stehen, nur die Umsatzliste scrollt (wenn genug Platz ist)
  const scrollRef = useRef(null);
  const wideFit = useMedia("(min-width:701px)");
  const fitH = useFitHeight(scrollRef, 200, false, false, 0, wideFit, 10, true); // Mac/iPad: Box reicht bis 10 px über den Fensterrand
  const onListScroll = (e) => { const el = e.currentTarget; if (el.scrollTop + el.clientHeight > el.scrollHeight - 400 && list.length > limit) setLimit((n) => n + 300); };
  const fileRef = useRef();

  const selKey = sel.join(",");
  const scoped = useMemo(() => { const set = new Set(sel); return txs.filter((t) => set.has(t.accountId) || (!t.accountId && allSel)); }, [txs, selKey, allSel]);
  const months = useMemo(() => [...new Set(scoped.map((t) => t.date.slice(0, 7)))].sort().reverse(), [scoped]);
  const [txS, setTxS, txDir] = useSortState("konten", "datum");
  const TX_SORTS = { datum: ["Datum", "neueste zuerst", (a, b) => b.date.localeCompare(a.date)], neu: SORT_NEW, betrag: ["Betrag", "größter zuerst", (a, b) => Math.abs(b.amount) - Math.abs(a.amount)], name: ["Empfänger", "A–Z", (a, b) => (a.counterparty || "~").localeCompare(b.counterparty || "~", "de")] };
  const txSort = <SortCtl sorts={TX_SORTS} sortBy={txS} setSortBy={setTxS} dir={txDir} />;
  const list = useMemo(() => {
    const terms = norm(q).split(/\s+/).filter(Boolean);
    return scoped.filter((t) => (!month || t.date.startsWith(month)) && (!coll || (t.colls || []).includes(coll)) &&
      (!terms.length || terms.every((w) => norm(`${t.counterparty} ${t.purpose} ${t.category} ${t.subcategory || ""} ${t.security || ""} ${t.isin || ""} ${String(t.amount).replace(".", ",")}`).includes(w))))
      .sort((a, b) => txDir * (TX_SORTS[txS] || TX_SORTS.datum)[2](a, b));
  }, [scoped, q, month, coll, txS, txDir]);
  const txFlat = !(txS === "datum" && txDir === 1);
  const isNewTx = useNewMarks("tx"), newTxN = useMemo(() => list.filter(isNewTx).length, [list, isNewTx]);
  useEffect(() => { if (txOpen?.id) markSeen(txOpen.id); }, [txOpen?.id]);
  // v1.0.13: Kontowechsel – war die Spalte rechts offen, bleibt sie offen und zeigt die neueste Buchung des neuen Kontos
  const txOpenRef = useRef(null); txOpenRef.current = txOpen;
  const prevSelKey = useRef(selKey);
  useEffect(() => { if (prevSelKey.current === selKey) return; prevSelKey.current = selKey; const o = txOpenRef.current; if (!o) return;
    if (!list.some((x) => x.id === o.id)) setTxOpen(list[0] || null); }, [selKey]);
  const bank = list.filter((t) => t.kind !== "broker" && t.category !== "Umbuchung" && !(cashAccs.length && t.category === "Bargeld"));
  const inc = bank.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
  const out = bank.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0);
  const pending = recurring.filter((r) => !subs.confirmed.includes(r.key) && !subs.dismissed.includes(r.key));
  const accName = (id) => accounts.find((a) => a.id === id)?.name || "Konto";
  const [editAcc, setEditAcc] = useState(null);
  const wideTx = useMedia("(min-width:1024px)");
  const selA = accounts.find((a) => a.id === acc);
  const selBal = selA ? accountBalance(selA, txs) : null;
  const selAccounts = visAccounts.filter((a) => sel.includes(a.id));
  const knownBal = selAccounts.map((a) => accountBalance(a, txs)).filter((x) => x != null);
  const plusBal = knownBal.filter((x) => x > 0).reduce((t, x) => t + x, 0), minusBal = knownBal.filter((x) => x < 0).reduce((t, x) => t + x, 0);
  const multi = !acc;

  // Buchung mit Beleg: Beleg-Vorschau unter der Zeile auf-/zuklappen (wie bei Dokumente), sonst Bearbeiten-Fenster
  const [prevTx, setPrevTx] = useState(null);
  const docOf = (t) => (t.docId ? docs.find((x) => x.id === t.docId) : null);
  function openTx(t) { setTxOpen(t); }
  const txSwipe = (t) => ({
    left: [{ icon: "✎", label: "Details", bg: "#3b82f6", run: () => setTxOpen(t) }],
    right: [
      { icon: "🗑", label: "Löschen", bg: "#ef4444", run: async () => (await uiAsk(`Buchung „${t.counterparty || t.purpose || "Buchung"}“ (${fmtMoney(t.amount, t.currency)}) löschen?`)) && deleteTx(t) },
      t.docId ? { icon: "📎", label: "Beleg", bg: "#0ea5e9", run: () => onOpen(t.docId) } : t.kind !== "broker" && { icon: "📷", label: "Beleg", bg: "#0ea5e9", run: () => (scanReceiptFor ? scanReceiptFor(t.id) : attachNew(t.id, "scan")) }
    ]
  });
  const txScOf = (t) => (t.kind === "broker" || t.category === "Umbuchung" ? null : txScopeInfo(t, accounts.find((a) => a.id === t.accountId)).scope);
  const scOpts = useScopeOpts();
  const txPill = (t) => { const sc = txScOf(t); if (!sc) return <span className="txscp none" />;
    const o = (t.scopeX && scOpts.find((x) => x.id === t.scopeX)) || (sc === "unklar" ? { label: "Unklar", color: { ...STMT_COL_DEF, ...ls.get("stmtColors", {}) }.unklar } : scOpts.find((x) => x.id === sc));
    return <span className={"txscp sc-" + sc} style={{ "--scc": o?.color }} title={sc === "unklar" ? "Privat oder Firma unklar" : o?.label}>{o?.label}</span>; };
  const TxActs = ({ t, marks = false }) => { const d = docOf(t); const st = (f) => (e) => { e.stopPropagation(); f(); }; const sc = marks ? txScOf(t) : null; return (
    <div className="dactions txacts" onClick={(e) => e.stopPropagation()}>
      {marks && <span className="txmarks">
        {d ? <button className="txmark m-doc" title={`Beleg: ${d.title || "öffnen"}`} aria-label="Beleg öffnen" onClick={st(() => onOpen(d.id))}>📎</button> : <span className="txmark" />}
      </span>}
      <button title="Buchung bearbeiten" aria-label="Bearbeiten" onClick={st(() => setTxOpen(t))}><IcoEdit /></button>
      <button title={d ? "Beleg drucken" : "Buchungsbeleg drucken (kein Beleg angehängt)"} aria-label="Drucken" onClick={st(async () => d ? printDoc(d) : printBlobs([await txBelegPdf(t, accounts)], txBelegName(t)))}><IcoPrint /></button>
      <button title={d ? "Beleg teilen" : "Buchungsbeleg teilen (kein Beleg angehängt)"} aria-label="Teilen" onClick={st(async () => d ? shareDocs([d]) : sharePdf(await txBelegPdf(t, accounts), txBelegName(t) + ".pdf", txBelegName(t)))}><IcoShare /></button>
      <button title="Buchung löschen" aria-label="Löschen" className="del" onClick={st(async () => (await uiAsk(`Buchung „${t.counterparty || t.purpose || "Buchung"}“ (${fmtMoney(t.amount, t.currency)}) löschen?`)) && deleteTx(t))}><IcoTrash /></button>
    </div>); };
  async function onPick(file) {
    if (!file) return;
    try { setImp({ file, result: await parseFile(file, ls.get("mappings", {})) }); }
    catch (e) { notify("Datei nicht lesbar: " + e.message); nextImp(); }
  }
  const [showDrop, setShowDrop] = useLsState("accDrop", true);
  const impQ = useRef({ files: [], i: 0 });
  const report = () => { const q = impQ.current; setBusy(q.i <= q.files.length && q.files.length ? { title: `Kontoauszug ${q.i} von ${q.files.length} wird importiert …`, sub: q.files[q.i - 1]?.name, done: q.i - 1, total: q.files.length, n: q.files.length - q.i + 1 } : null); };
  const nextImp = () => { const q = impQ.current; if (q.i < q.files.length) { q.i++; report(); onPick(q.files[q.i - 1]); } else { impQ.current = { files: [], i: 0 }; setBusy(null); } };
  const dropFiles = (files) => { impQ.current = { files, i: 0 }; nextImp(); };

  const dayGroups = [];
  for (const t of list.slice(0, limit)) { const g = dayGroups[dayGroups.length - 1], dk = txFlat ? "" : t.date; if (g && g.date === dk) g.items.push(t); else dayGroups.push({ date: dk, items: [t] }); }

  const modals = (<>
      {editAcc && <AccountSheet init={editAcc} txs={txs} hasAtmAccount={cashAccs.some((a) => a.atm && a.id !== editAcc.id)} onClose={() => setEditAcc(null)}
        onSave={(a) => { setAccounts((l) => l.map((x) => (x.id === a.id ? a : x))); setEditAcc(null); notify("Konto gespeichert"); }} />}
      {newAcc && <AccountSheet txs={txs} hasAtmAccount={cashAccs.some((a) => a.atm)} onClose={() => setNewAcc(false)} onSave={(a) => { setAccounts((l) => [...l, a]); setNewAcc(false); setAcc(a.id); notify(`Konto „${a.name}“ angelegt`); }} />}
      {imp && <ImportSheet imp={imp} accounts={accounts} setAccounts={setAccounts} importTxs={importTxs} token={token} notify={notify} onClose={() => { setImp(null); if (impQ.current.files.length) setTimeout(nextImp, 50); }} />}
      {logoOpen && <LogoWin txs={txs} onClose={() => setLogoOpen(false)} />}
      {accVis && <AccVisWin accounts={accounts} txs={txs} onHide={accActions.onHide} onUnhide={accActions.onUnhide} onClose={() => setAccVis(false)} />}
      {txOpen && <TxSheet key={txOpen.id} onSwitch={(x) => setTxOpen(x)} scanReceiptFor={scanReceiptFor} receiptFor={receiptFor} txs={txs} recurring={recurring} subs={subs} goTab={goTab} resetCp={resetCp} onSearch={(v) => { setQ(v); setMonth(""); }} onAccount={(id) => setAcc?.(id)} onColl={(id) => { setColl(id); setSel?.([]); }} addCategory={addCategory} accounts={accounts} linkTx={linkTx} attachNew={attachNew} deleteTx={deleteTx} t={txs.find((x) => x.id === txOpen.id) || txOpen} categories={TX_CATS(categories)} docs={docs} onOpen={(id) => { setTxOpen(null); onOpen(id); }} updateTx={updateTx} onClose={() => setTxOpen(null)} accName={accName} />}
  </>);
  // ---------- Handy: Kontenliste → Kontodetail (Finanzguru-Stil) ----------
  const mobile = useMobileBeta();
  const [mView, setMView] = useState(null);           // null = Übersicht, "all" = alle Buchungen, sonst Konto-ID
  const [mSearch, setMSearch] = useState(false);
  const [mFold, setMFold] = useLsState("mAccFold", {});
  const sentinel = useRef(null);
  useEffect(() => {
    if (!mobile || !mView || !sentinel.current) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) setLimit((n) => n + 200); }, { rootMargin: "800px" });
    io.observe(sentinel.current); return () => io.disconnect();
  }, [mobile, mView, list.length]);
  const ctNames = useMemo(() => ls.get("contractList", []).filter((c) => !c.cancelledAt).flatMap((c) => [c.provider, c.name]).filter(Boolean).map(norm).filter((x) => x.length > 2), [txs.length]);
  const recIds = useMemo(() => new Set(recurring.filter((r) => subs.confirmed.includes(r.key)).flatMap((r) => r.txIds || [])), [recurring, subs]);
  const isContract = (t) => recIds.has(t.id) || (t.counterparty && ctNames.some((n) => norm(t.counterparty).includes(n) || n.includes(norm(t.counterparty))));
  const openAcc = (id) => { setQ(""); setMonth(""); setColl(""); setMSearch(false); setLimit(150); if (id === "all") { setSel([]); setAcc?.(""); } else { setSel([id]); setAcc?.(id); } setMView(id); scrollTo(0, 0); };
  useEdgeBack(() => backAcc(), mobile && !!mView && !txOpen);
  const fromReq = useRef(false);
  useEffect(() => { const id = ls.get("accOpenReq", null); if (!id) return; ls.set("accOpenReq", null); if (mobile && accounts.some((a) => a.id === id)) { openAcc(id); fromReq.current = true; } }, []);
  const backAcc = () => {
    // aus einem anderen Reiter direkt ins Konto gesprungen → Zurück führt dorthin zurück
    if (fromReq.current) { fromReq.current = false; const hb = document.querySelector("header.top [data-fback]"); if (hb) { setSel([]); setAcc?.(""); hb.click(); return; } }
    setMView(null); setSel([]); setAcc?.(""); setQ(""); setMonth(""); setColl(""); scrollTo(0, 0); };
  if (mobile) {
    const mon = todayISO().slice(0, 7);
    const visIds = new Set(visAccounts.map((a) => a.id));
    const monTx = txs.filter((t) => visIds.has(t.accountId) && t.date.startsWith(mon) && t.kind !== "broker" && t.category !== "Umbuchung" && !(cashAccs.length && t.category === "Bargeld"));
    const mInc = monTx.filter((t) => t.amount > 0).reduce((x, t) => x + t.amount, 0), mOut = monTx.filter((t) => t.amount < 0).reduce((x, t) => x - t.amount, 0);
    const now = new Date(), daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate();
    const balOf = (a) => accountBalance(a, txs);
    const allBal = visAccounts.map(balOf).filter((x) => x != null).reduce((x, y) => x + y, 0);
    const Money = ({ v, cls = "" }) => <b className={"mmoney " + cls + (v > 0 ? " pos" : "")}>{v == null ? "–" : fmtMoney(v)}</b>;
    const shownGroups = groups.filter((g) => g.accounts.some((a) => visIds.has(a.id)));
    if (!mView) return (
      <div className="mkonten">
        {!!txs.length && (
          <section className="tile mstat" onClick={() => goTab?.("analyse")}>
            <div className="mstathead"><b>Statistik</b><span className="muted">{daysLeft} Tag{daysLeft === 1 ? "" : "e"} bis Monatsende</span><span className="muted">›</span></div>
            <div className="mstatval"><b className={mInc - mOut < 0 ? "neg" : ""}>{fmtMoney(mInc - mOut).replace(",00", "")}</b><span className="muted">{mInc - mOut < 0 ? "mehr ausgegeben als eingenommen" : "Einnahmen verfügbar"}</span></div>
            <div className="mstatbar"><i style={{ width: `${mInc ? Math.min(100, (mOut / mInc) * 100) : mOut ? 100 : 0}%` }} /></div>
            <small className="muted">Eingänge {fmtMoney(mInc)} · Ausgaben {fmtMoney(mOut)} im {monthLabel(mon)}</small>
          </section>
        )}
        <section className="tile mlist"><div className="mrow" onClick={() => openAcc("all")}><span className="maccico">📥</span><div className="grow"><span>Alle Buchungen</span><Money v={allBal} /></div><span className="muted">›</span></div></section>
        {shownGroups.map((g, gi) => {
          const accs = g.accounts.filter((a) => visIds.has(a.id)), folded = mFold[g.id];
          return (
            <div key={g.id} className="mgroup">
              <button className="mgrouphead" onClick={() => setMFold({ ...mFold, [g.id]: !folded })}><h2>{g.title?.trim() || "Konten"}</h2><span className={"chev" + (folded ? "" : " open")}>⌄</span></button>
              {!folded && (
                <section className="tile mlist">
                  {accs.map((a) => (
                    <div key={a.id} className="mrow" onClick={() => openAcc(a.id)}>
                      <span className="maccico">{KIND_DEFS[a.kind || "bank"]?.[0] || "🏦"}</span>
                      <div className="grow"><span>{a.name}</span><Money v={balOf(a)} /></div><span className="muted">›</span>
                    </div>
                  ))}
                </section>
              )}
            </div>
          );
        })}
        {!!pending.length && <section className="tile mlist"><div className="mrow" onClick={() => goTab?.("contracts")}><span className="maccico">🔁</span><div className="grow"><span>{pending.length} erkannte Abos & Fixkosten</span><small className="muted">prüfen und übernehmen</small></div><span className="muted">›</span></div></section>}
        <div className="mactions">
          <button className="btn" onClick={() => setNewAcc(true)}>＋ Konto</button>
          <button className="btn" onClick={() => fileRef.current?.click()}>📄 Kontoauszug importieren</button>
          {!!txs.length && <button className="btn" onClick={() => setLogoOpen(true)}>✨ Logos</button>}
        </div>
        <input ref={fileRef} type="file" hidden multiple accept=".csv,.txt,.xml,.sta,.mt940,.940,.ofx,.qif,.pdf,.xlsx,.xls,.json" onChange={(e) => { const f = [...e.target.files]; e.target.value = ""; if (f.length) dropFiles(f); }} />
        {modals}
      </div>
    );
    const a = mView === "all" ? null : accounts.find((x) => x.id === mView);
    const bal = a ? balOf(a) : allBal;
    const groupsD = [];
    for (const t of list.slice(0, limit)) { const g = groupsD[groupsD.length - 1], dk = txFlat ? "" : t.date; if (g && g.date === dk) g.items.push(t); else groupsD.push({ date: dk, items: [t] }); }
    const dayLabel = (iso) => { const d = new Date(iso + "T12:00"); const r = relDay(iso); return r === "Heute" || r === "Gestern" ? r : `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}. ${["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][d.getDay()]}`; };
    const cl = ls.get("txColls", []);
    return (
      <div className="mkonten macc">
        <div className="mtopbar">
          <button className="link mback" data-fback="1" onClick={backAcc}>‹ Zurück</button>
          <b className="mtitle">{a ? a.name : "Alle Buchungen"}</b>
          <button className={"iconbtn" + (mSearch ? " on" : "")} aria-label="Suchen" onClick={() => { setMSearch(!mSearch); if (mSearch) setQ(""); }}>🔍</button>
          <details className="more mmore">
            <summary className="iconbtn" aria-label="Mehr">⋯</summary>
            <div className="moremenu">
              {a && <button onClick={(e) => { e.currentTarget.closest("details").open = false; setEditAcc(a); }}>✎ Konto bearbeiten</button>}
              <button onClick={(e) => { e.currentTarget.closest("details").open = false; fileRef.current?.click(); }}>📄 Kontoauszug importieren</button>
              <button onClick={(e) => { e.currentTarget.closest("details").open = false; setLogoOpen(true); }}>✨ Firmenlogos</button>
              {a && <button className="red" onClick={async () => (await uiAsk(`Konto „${a.name}“ samt Umsätzen löschen?`)) && (deleteAccount(a.id), backAcc())}>🗑 Konto löschen</button>}
            <MenuCancel /></div>
          </details>
        </div>
        <input ref={fileRef} type="file" hidden multiple accept=".csv,.txt,.xml,.sta,.mt940,.940,.ofx,.qif,.pdf,.xlsx,.xls,.json" onChange={(e) => { const f = [...e.target.files]; e.target.value = ""; if (f.length) dropFiles(f); }} />
        {mSearch && <SearchBox autoFocus placeholder="Buchungen durchsuchen" value={q} onChange={setQ} />}
        <div className="mtxsort">{txSort}</div>
        <div className="mbalrow">
          <PSelect className="mmonth" value={month} onChange={(e) => setMonth(e.target.value)}><option value="">Heute</option>{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</PSelect>
          <Money v={month ? list.reduce((x, t) => x + t.amount, 0) : bal} cls="big" />
          {cl.length ? <PSelect className="mmonth r" value={coll} onChange={(e) => setColl(e.target.value)}><option value="">📁 Alle</option>{cl.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</PSelect> : <span />}
        </div>
        {month && <small className="muted center-text block">Summe der Buchungen im {monthLabel(month)}</small>}
        <div className="mtxlist">
          {groupsD.map((g, gi) => (
            <React.Fragment key={g.date || "flat"}>
              {g.date && (gi > 0 || dayLabel(g.date) !== "Heute") && <div className="mday">{dayLabel(g.date)}</div>}
              {g.items.map((t) => (
                <SwipeRow key={t.id} {...txSwipe(t)}><div className="mtx" onClick={() => openTx(t)}>
                  <TxIcon t={t} size={46} />
                  <div className="grow">
                    <b className="one">{t.kind === "broker" ? (t.security || t.type) : t.counterparty || t.purpose || "Buchung"}</b>
                    <div className="msub">{isContract(t) && <span className="mtag">Vertrag</span>}<span className="one">{t.kind === "broker" ? t.type : catLabel(t.category, t.subcategory)}</span>{t.docId && <span title="Beleg">📎</span>}</div>
                  </div>
                  <span className={"mamt" + (t.amount > 0 ? " in" : "")}>{fmtMoney(t.amount, t.currency)}</span>
                  {recIds.has(t.id) && <span className="mrec" title="Wiederkehrend">↻</span>}
                </div></SwipeRow>
              ))}
            </React.Fragment>
          ))}
          {!list.length && <p className="muted center-text" style={{ padding: 30 }}>{q ? "Keine Treffer." : "Keine Buchungen."}</p>}
          <div ref={sentinel} />
        </div>
        {modals}
      </div>
    );
  }
  return (
    <div className={"split" + (!pending.length ? " noside" : "")}>
      <aside className="side">

      {!!pending.length && (
        <section className="tile">
          <div className="tilehead"><b>Erkannte Abos & Fixkosten</b><small>aus Umsätzen</small></div>
          {pending.slice(0, 6).map((r) => (
            <div key={r.key} className="frow">
              <CatIcon c={r.category || "Sonstiges"} />
              <div className="grow"><b>{r.name}</b><small className="muted block">{fmtMoney(r.amount)} {INTERVAL_SHORT[r.interval]} · {r.count}× gebucht</small></div>
              <button className="iconbtn ok" title="Als Fixkosten übernehmen" onClick={() => setSubs({ ...subs, confirmed: [...subs.confirmed, r.key] })}>✓</button>
              <button className="iconbtn" title="Ignorieren" onClick={() => setSubs({ ...subs, dismissed: [...subs.dismissed, r.key] })}>✕</button>
            </div>
          ))}
        </section>
      )}


      </aside>
      <div className="maincol">
      {/* gleicher Aufbau für ein Konto und mehrere – damit beim Wechseln (z. B. Maus über Karte) nichts springt */}
      <div className="hero hero-stable">
        <small>{selA ? `Kontostand · ${selA.name}` : allSel ? `Gesamtstand · alle ${visAccounts.length} Konten` : `Zusammenfassung · ${sel.length} von ${visAccounts.length} Konten`}</small>
        <div className="hero-v">{selA ? (selBal != null ? fmtMoney(selBal) : "—") : knownBal.length ? fmtMoney(knownBal.reduce((s, x) => s + x, 0)) : "—"}</div>
        <div className="hsub">
          {selA ? (balEstimated(selA)
            ? <button className="herolink" onClick={() => setEditAcc(selA)}>{selBal != null ? "aus Umsätzen berechnet · Kontostand eintragen ›" : "Kontostand eintragen ›"}</button>
            : <span>Stand {selA.openingDate ? fmtDate(selA.openingDate) : ""} + neuere Buchungen</span>)
            : !allSel ? <span>{selAccounts.map((a) => a.name).join(" · ")}</span> : <span>&nbsp;</span>}
        </div>
        <div className="hero-row four">
          {selA ? <>
            <div><small>Eingänge{month ? " " + monthLabel(month) : ""}</small><b>↑ {fmtMoney(inc)}</b></div>
            <div><small>Ausgänge{month ? " " + monthLabel(month) : ""}</small><b>↓ {fmtMoney(out)}</b></div>
            <div><small>Saldo{month ? " " + monthLabel(month) : ""}</small><b>{(inc - out >= 0 ? "+" : "") + fmtMoney(inc - out)}</b></div>
            <div><small>Buchungen</small><b>{list.length}</b></div>
          </> : <>
            <div><small>Guthaben</small><b>{fmtMoney(plusBal)}</b></div>
            <div><small>Schulden</small><b>{fmtMoney(minusBal)}</b></div>
            <div><small>Eingänge{month ? " " + monthLabel(month) : ""}</small><b>↑ {fmtMoney(inc)}</b></div>
            <div><small>Ausgänge{month ? " " + monthLabel(month) : ""}</small><b>↓ {fmtMoney(out)}</b></div>
          </>}
        </div>
      </div>
      {!!accounts.length && (
        <div className="tile mobile-only accphone">
          <AccountTree groups={groups} txs={txs} sel={sel} onToggleGroup={toggleGroup} hidden={hiddenAccs} {...accActions} variant="card" />
        </div>
      )}
      {!!accounts.length && (
        <div className="chips">
          {onManual && <span className="splitbtn">
            <button className="chip splitmain" title={`Ausgabe erfassen${selA ? " – " + selA.name : ""}`} onClick={() => onManual({ accountId: selA?.id, dir: "out" })}>＋ Buchung</button>
            <PickMenu click btnClass="chip splitarrow" title="Buchung hinzufügen" label="" items={[
              { k: "out", icon: "↓", title: "Ausgabe", sub: selA ? selA.name : "Konto im Formular wählen", run: () => onManual({ accountId: selA?.id, dir: "out" }) },
              { k: "in", icon: "↑", title: "Einnahme", sub: selA ? selA.name : "", run: () => onManual({ accountId: selA?.id, dir: "in" }) },
              { k: "tr", icon: "⇄", title: "Umbuchung zu anderem Konto", sub: "z. B. Kreditrate, Rückzahlung", run: () => onManual({ accountId: selA?.id, transfer: true }) },
              { k: "scan", icon: "📷", title: "Beleg scannen", sub: "KI liest Betrag & Händler", run: () => onManual({ accountId: selA?.id, dir: "out", scan: true }) }]} />
          </span>}
          <button className={showDrop ? "chip on" : "chip"} title="Ablagefeld ein-/ausblenden" onClick={() => setShowDrop(!showDrop)}>📥 Ablagefeld</button>
          {!allSel && <button className="chip" onClick={() => setSel([])}>✕ Alle anzeigen</button>}
          {selA && !peek && <button className="chip" onClick={() => setEditAcc(selA)}>✎ Konto bearbeiten</button>}
          <button className={"chip desktop-only" + (hiddenAccs.length ? " on" : "")} title="Konten aktivieren / deaktivieren" onClick={() => setAccVis(true)}><IcoEye /> Konten ein/aus{hiddenAccs.length ? ` (${hiddenAccs.length} aus)` : ""}</button>
          <PSelect className="chip" value={month} onChange={(e) => setMonth(e.target.value)}><option value="">Alle Monate</option>{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</PSelect>
          {(() => { const cl = ls.get("txColls", []); if (!cl.length) return null;
            return coll ? <button className="chip on" onClick={() => setColl("")} title="Sammlungsfilter aufheben">📁 {cl.find((c) => c.id === coll)?.name || "Sammlung"} · {fmtMoney(list.reduce((a, t) => a + t.amount, 0))} ✕</button>
              : <PSelect className="chip" value="" onChange={(e) => { setColl(e.target.value); setSel?.([]); }}><option value="">📁 Sammlungen</option>{cl.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</PSelect>; })()}
          {!!txs.length && <button className="chip" onClick={() => setLogoOpen(true)} title="Firmenlogos für Empfänger laden">✨ Logos</button>}
          {(() => {
            const scopeName = allSel ? "alle-konten" : sel.length === 1 ? fileSafe(accName(sel[0])) : `${sel.length}-konten`;
            const fn = (ext) => `umsaetze-${scopeName}-${month || "gesamt"}.${ext}`;
            const head = ["Datum", "Konto", "Gegenpartei", "Verwendungszweck", "Kategorie", "Betrag", "Währung", "Beleg", "Positionen"];
            const rows = () => list.map((t) => [t.date, accName(t.accountId), t.counterparty || "", t.purpose || t.security || "", t.category || "", t.amount, t.currency || "EUR", t.docId ? "ja" : "", (t.items || []).map((i) => `${i.qty}× ${i.name} ${String(i.total).replace(".", ",")}`).join(" | ")]);
            return <ExportMenu items={[
              { head: `${list.length} Umsätze · ${allSel ? "alle Konten" : sel.length === 1 ? accName(sel[0]) : sel.length + " Konten"} · ${month ? monthLabel(month) : "alle Monate"}` },
              { label: "📊 Excel (.xlsx)", disabled: !list.length, run: () => downloadXlsx(fn("xlsx"), [{ name: "Umsätze", head, rows: rows() }, { name: "Kategorien", head: ["Kategorie", "Einnahmen", "Ausgaben", "Anzahl"],
                rows: Object.entries(list.reduce((m, t) => { const k = t.category || "Sonstiges"; const o = m[k] || (m[k] = [0, 0, 0]); if (t.amount > 0) o[0] += t.amount; else o[1] += -t.amount; o[2]++; return m; }, {})).sort((a, b) => b[1][1] - a[1][1]).map(([k, [i, o, n]]) => [k, Math.round(i * 100) / 100, Math.round(o * 100) / 100, n]) }]) },
              { label: "📄 CSV", disabled: !list.length, run: () => downloadCsv(fn("csv"), head, rows()) },
              { label: "🖨 PDF", sub: "Kontoauszug-Liste je Konto mit Summen", disabled: !list.length, run: async () => {
                const byAcc = {}; list.forEach((t) => (byAcc[t.accountId] = byAcc[t.accountId] || []).push(t));
                saveBlob(await tablePdf({ title: "Umsätze", subtitle: `${allSel ? "Alle Konten" : Object.keys(byAcc).map(accName).join(", ")} · ${month ? monthLabel(month) : "gesamter Zeitraum"}`,
                  kpis: [["Einnahmen", fmtMoney(inc)], ["Ausgaben", fmtMoney(out)], ["Saldo", fmtMoney(inc - out)], ["Buchungen", String(list.length)]],
                  columns: [{ label: "Datum", w: 1.1 }, { label: "Gegenpartei", w: 3 }, { label: "Verwendungszweck", w: 3.6 }, { label: "Kategorie", w: 2 }, { label: "Betrag €", w: 1.4, align: "right" }],
                  sections: Object.entries(byAcc).map(([id, l]) => ({ heading: accName(id), rows: l.map((t) => [t.date, t.counterparty || "", t.purpose || t.security || "", t.category || "", t.amount]), totals: ["", "Summe", `${l.length} Buchungen`, "", Math.round(sumBy(l, (t) => t.amount) * 100) / 100] })),
                  note: "Umbuchungen zwischen eigenen Konten und Bankomat-Behebungen sind in Einnahmen/Ausgaben nicht enthalten." }), fn("pdf"));
              } }]} />;
          })()}
        </div>
      )}
      {showDrop ? <DropField onFiles={dropFiles} onHide={() => setShowDrop(false)} busy={!!busy} title="Kontoauszüge oder Ordner hierher ziehen" what="CSV, PDF, CAMT, MT940, Excel …"
        accept={IMPORT_ACCEPT} isOk={(f) => /\.(csv|txt|tsv|xml|sta|mt940|940|ofx|qfx|qif|json|xlsx|xlsm|xls|pdf|jpe?g|png|heic|webp)$/i.test(f.name) || /^image\//.test(f.type)} emptyMsg="Keine Kontoauszug-Dateien gefunden." />
        : !accounts.length && <button className="chip ddshow" onClick={() => setShowDrop(true)}>📥 Ablagefeld einblenden</button>}
      {busy && <ImportBar {...busy} />}
      {selProp.length > 1 && (
        <div className={"selcards" + (peek ? " peeking" : "")}>
          {cardAccounts.map((a) => { const b = accountBalance(a, txs); return (
            <div key={a.id} className={"selcard" + (peek === a.id ? " peek" : "")} title="Maus darauf = Vorschau nur dieses Kontos · Klick = Konto auswählen"
              onPointerEnter={(e) => { if (e.pointerType !== "mouse") return; clearTimeout(peekT.current); peekT.current = setTimeout(() => setPeek(a.id), 250); }}
              onPointerLeave={(e) => { if (e.pointerType !== "mouse") return; clearTimeout(peekT.current); setPeek(""); }}
              onPointerDown={(e) => { lastPtr.current = e.pointerType; }}
              onClick={() => {
                // Touch: 1. Tippen = Vorschau, 2. Tippen = fest auswählen · Maus: Klick = fest auswählen
                if (lastPtr.current !== "mouse" && peek !== a.id) return setPeek(a.id);
                clearTimeout(peekT.current); setPeek(""); setAcc(a.id);
              }}>
              <div className="row1"><small className="muted"><AccIcon a={a} className="acci" /> {groups.find((g) => g.accounts.some((x) => x.id === a.id))?.title || ""}</small>
                <button className="x" title="Aus Auswahl entfernen" onClick={(e) => { e.stopPropagation(); accActions.onToggle(a.id); }}>×</button></div>
              <b className="one" style={accStyle(a)}>{a.name}</b>
              <b className={"big " + (b == null ? "" : b < 0 ? "neg" : "pos")}>{b != null ? fmtMoney(b) : "—"}</b>
            </div>); })}
        </div>
      )}
      {pick && <AccountPicker groups={groups} txs={txs} sel={allSel ? [] : sel} onClose={() => setPick(false)} onApply={(l) => { setSel(l); setPick(false); }} />}
      {!txs.length && (
        <div className="empty"><div style={{ fontSize: 48 }}>🏦</div>
          <p>Noch keine Umsätze.<br />Exportiere deine Umsätze im Online-Banking oder beim Broker (CSV, CAMT, MT940 …) oder nimm einfach den PDF-Kontoauszug – und importiere die Datei hier. Für Bargeld legst du ein Konto „Geldbörse“ an.</p></div>
      )}

      {!!txs.length && <div className="row expsearch"><span className="grow"><SearchBox placeholder="Umsätze durchsuchen" value={q} onChange={setQ} /></span>{txSort}</div>}
      {newTxN > 0 && <div className="newbar"><i className="newdot" /><span className="grow">{newTxN === 1 ? "1 neue Buchung" : newTxN + " neue Buchungen"}</span><button type="button" className="btn sm" onClick={() => markAllSeen("tx")}>✓ Alle als gesehen markieren</button></div>}

      {wideTx ? (
        <div className={"txtable txcustom" + (!acc && sel.length > 1 ? " withacc" : "")} style={{ "--txcols": txColTpl(txColCfg, !acc && sel.length > 1), "--txcolsm": txColTplM(txColCfg), "--txcolsn": txColTplN(txColCfg) }}>
          <div className={"txscroll" + (fitH ? " fit" : "")} ref={scrollRef} style={fitH ? { maxHeight: fitH } : undefined} onScroll={onListScroll}>
          <TxHead cfg={txColCfg} setCfg={setTxCols} withAcc={!acc && sel.length > 1} />
          {list.slice(0, limit).map((t) => (
            <React.Fragment key={t.id}>
            <SwipeRow {...txSwipe(t)}><div className={"txrow" + (prevTx === t.id ? " open" : "") + (txOpen?.id === t.id ? " cur" : "") + (isNewTx(t) ? " isnew" : "") + (txScOf(t) === "firma" ? " sc-firma" : txScOf(t) === "unklar" ? " sc-unklar" : "")} onClick={() => openTx(t)}>
              {isNewTx(t) && <i className="newdot abs" aria-label="neu" />}
              {txColKeys(txColCfg, !acc && sel.length > 1).map((k) => k === "date" ? <span key={k} className="muted c-date">{fmtDate(t.date)}</span>
              : k === "desc" ? <span key={k} className="txdesc c-desc">
                <TxIcon t={t} size={30} />
                <span className="grow"><b className="one">{t.kind === "broker" ? (t.isin ? `${t.type} · ${t.security || t.isin}` : t.type) : t.counterparty || t.purpose || t.bookingText || "Buchung"}{isNewTx(t) && <span className="newpill">NEU</span>}</b>
                  {t.kind !== "broker" && t.counterparty && t.purpose && <small className="muted one block">{t.purpose}</small>}</span>
              </span>
              : k === "cat" ? <span key={k} className="one muted c-cat" title={catLabel(t.category, t.subcategory)}>{t.kind === "broker" ? (t.shares ? `${Math.abs(t.shares).toLocaleString("de-AT")} Stk.` : "Depot") : <>{t.category}{t.subcategory && <small className="block subcl">{t.subcategory}</small>}</>}</span>
              : k === "acc" ? <span key={k} className="one muted c-acc">{accName(t.accountId)}</span>
              : k === "sc" ? <span key={k} className="c-sc">{txPill(t)}</span>
              : <b key={k} className={"r amt c-amt " + (t.amount > 0 ? "pos" : "out")}>{t.amount > 0 ? "+" : ""}{fmtMoney(t.amount, t.currency)}</b>)}
              <TxActs t={t} marks />
            </div></SwipeRow>
            {prevTx === t.id && docOf(t) && <div className="txprev"><DocPreview d={docOf(t)} onOpen={() => onOpen(docOf(t).id)} /></div>}
            </React.Fragment>
          ))}
          {!list.length && <p className="muted small" style={{ padding: 16 }}>Keine Buchungen.</p>}
          {list.length > limit && <button className="btn txmore" onClick={() => setLimit(limit + 300)}>Mehr laden ({list.length - limit})</button>}
          </div>
        </div>
      ) : <div className={"txscroll" + (fitH ? " fit" : "")} ref={scrollRef} style={fitH ? { maxHeight: fitH } : undefined} onScroll={onListScroll}>{dayGroups.map((g) => (
        <section key={g.date || "flat"}>
          {g.date && <h3>{new Date(g.date + "T12:00").toLocaleDateString("de-AT", { weekday: "short", day: "numeric", month: "long", year: "numeric" })}</h3>}
          <div className="dlist">
            {g.items.map((t) => (
              <React.Fragment key={t.id}>
              <SwipeRow {...txSwipe(t)}><div className={"ditem center" + (prevTx === t.id ? " open" : "") + (isNewTx(t) ? " isnew" : "")} onClick={() => openTx(t)}>
                {isNewTx(t) && <i className="newdot abs" aria-label="neu" />}
                <TxIcon t={t} />
                <div className="grow">
                  <b className="clamp">{t.kind === "broker" ? (t.isin ? `${t.type} · ${t.security || t.isin}` : t.type) : t.counterparty || t.purpose || t.bookingText || "Buchung"}{isNewTx(t) && <span className="newpill">NEU</span>}</b>
                  <small className="muted block one">{t.kind === "broker" ? (t.shares ? `${Math.abs(t.shares).toLocaleString("de-AT")} Stk.` : "Depot") : catLabel(t.category, t.subcategory)}{t.docId ? " · 📎 Beleg" : ""}{!acc && sel.length > 1 ? " · " + accName(t.accountId) : ""}</small>
                </div>
                <b className={"amt " + (t.amount > 0 ? "pos" : "out")}>{t.amount > 0 ? "+" : ""}{fmtMoney(t.amount, t.currency)}</b>
                <TxActs t={t} />
              </div></SwipeRow>
              {prevTx === t.id && docOf(t) && <DocPreview d={docOf(t)} onOpen={() => onOpen(docOf(t).id)} />}
              </React.Fragment>
            ))}
          </div>
        </section>
      ))}
      {list.length > limit && <button className="btn txmore" onClick={() => setLimit(limit + 300)}>Mehr laden ({list.length - limit})</button>}
      </div>}

      </div>
      {modals}
    </div>
  );
}

function ImportSheet({ imp, accounts, setAccounts, importTxs, token, notify, onClose }) {
  const [res, setRes] = useState(imp.result);
  const [busy, setBusy] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const metaIban = (res.meta?.iban || "").replace(/\s/g, "");
  const isBroker = res.transactions.some((t) => t.kind === "broker");
  const [accountId, setAccountId] = useState(() => accounts.find((a) => metaIban && a.iban === metaIban)?.id || accounts[0]?.id || "new");
  const [newName, setNewName] = useState(() => res.meta?.institution || imp.file.name.replace(/\.[^.]+$/, "").slice(0, 30));
  const txs = res.transactions;
  const dates = txs.map((t) => t.date).sort();

  function remap(field, idx) {
    const map = { ...res.mapping.map };
    if (idx === "") delete map[field]; else map[field] = Number(idx);
    const mapping = { ...res.mapping, map };
    setRes({ ...res, mapping, transactions: rowsToTransactions(res.rows, mapping) });
  }
  async function viaClaude() {
    setBusy(true);
    try {
      let body;
      if (res.format === "PDF" || res.format === "Bild" || /xls/i.test(res.format)) {
        let blob = res.format === "Bild" ? await prepareFile(imp.file) : imp.file;
        if (blob.type === "application/pdf" && blob.size > 3.6 * 1024 * 1024) blob = await shrinkPdf(blob, 3.6 * 1024 * 1024, 25);
        body = { data: await blobToBase64(blob), mediaType: blob.type || "application/pdf" };
      } else body = { text: res.text || (await imp.file.text()) };
      const r = await fetch("/api/statement", { method: "POST", headers: { "content-type": "application/json", "x-app-token": token }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({ error: "HTTP " + r.status }));
      if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
      const list = (j.transactions || []).filter((t) => /^\d{4}-\d{2}-\d{2}$/.test(t.date) && typeof t.amount === "number").map((t) => ({
        date: t.date, valueDate: t.value_date || null, amount: Math.round(t.amount * 100) / 100, currency: t.currency || "EUR",
        counterparty: t.counterparty || "", iban: (t.iban || "").replace(/\s/g, ""), purpose: t.purpose || "", bookingText: "", kind: t.kind === "broker" ? "broker" : "bank",
        ...(t.kind === "broker" ? { type: t.type || "Sonstiges", isin: t.isin || "", security: t.security || "", shares: t.shares, price: t.price, fee: t.fee || 0, tax: t.tax || 0 } : {})
      }));
      setRes({ ...res, format: res.format + " (Claude)", transactions: list, needsAI: false, meta: { iban: j.account_iban || "", institution: j.institution || "" } });
      if (j.institution) setNewName(j.institution);
    } catch (e) { notify("Claude-Import fehlgeschlagen: " + e.message); }
    finally { setBusy(false); }
  }
  useEffect(() => { if (imp.autoAi && !res.transactions.length) viaClaude(); }, []);

  const fileAccounts = [...new Set(txs.map((t) => t.accountName).filter(Boolean))];
  async function doImport() {
    setBusy(true);
    try {
      if (fileAccounts.length) {
        // Jedes Konto aus der Datei einem bestehenden (Name/IBAN) oder neuen Konto zuordnen
        const known = [...accounts]; let added = 0, dupes = 0, matched = 0; const plan = [];
        for (const name of fileAccounts) {
          const part = txs.filter((t) => t.accountName === name);
          const iban = part.find((t) => t.ownIban)?.ownIban || "";
          let a = known.find((x) => (iban && x.iban === iban) || x.name === name);
          if (!a) { a = { id: uid(), name, iban, kind: /kredit|card|visa|master/i.test(name) ? "card" : /spar/i.test(name) ? "savings" : /paypal/i.test(name) ? "wallet" : "bank" }; known.push(a); }
          plan.push([a, part]);
        }
        setAccounts(known);
        for (const [a, part] of plan) {
          const r = await importTxs(a.id, part, known.map((x) => x.iban).filter(Boolean));
          added += r.added; dupes += r.dupes; matched += r.matched;
        }
        if (res.signature && res.mapping) ls.set("mappings", { ...ls.get("mappings", {}), [res.signature]: res.mapping.map });
        notify(`${added} neu in ${fileAccounts.length} Konten${dupes ? `, ${dupes} bereits vorhanden` : ""}${matched ? `, ${matched} Rechnung(en) bezahlt` : ""}`);
        return onClose();
      }
      let id = accountId;
      if (id === "new") {
        id = uid();
        setAccounts((a) => [...a, { id, name: newName || "Konto", iban: metaIban, kind: isBroker ? "broker" : "bank" }]);
      }
      if (res.signature && res.mapping) ls.set("mappings", { ...ls.get("mappings", {}), [res.signature]: res.mapping.map });
      const r = await importTxs(id, txs, undefined, res.meta);
      notify(`${r.added} neu importiert${r.dupes ? `, ${r.dupes} bereits vorhanden` : ""}${r.matched ? `, ${r.matched} Rechnung(en) als bezahlt erkannt` : ""}`);
      onClose();
    } catch (e) { uiAlert("Der Import konnte nicht gespeichert werden – " + saveErrText(e) + ".\nEs wurde nichts oder nur ein Teil übernommen; beim nächsten Versuch werden schon vorhandene Buchungen erkannt."); }
    finally { setBusy(false); }
  }

  return (
    <Win id="import" onClose={onClose} dirty={!busy && txs.length > 0} saveLabel="Importieren">
        <div className="panelhead"><b>Import</b>
          <button className="btn primary" disabled={busy || !txs.length} onClick={doImport}>Importieren</button>
          <XBtn />
        </div>

        <div className="tile">
          <div className="frow">
            <span className="caticon" style={{ width: 44, height: 44, "--c": "#0b63f6", fontSize: 20 }}><Glyph e="📄" /></span>
            <div className="grow"><b className="clamp">{imp.file.name}</b><small className="muted block">Erkannt: {res.mapping?.headers?.some((h) => /analyse-hauptkategorie/i.test(h)) ? "Finanzguru-Export" : res.format}{metaIban ? ` · ${metaIban}` : ""}</small></div>
          </div>
          {!!txs.length && (
            <div className="stats">
              <div><small>Buchungen</small><b>{txs.length}</b></div>
              <div><small>Zeitraum</small><b className="small">{shortD(dates[0])}–{shortD(dates[dates.length - 1])}</b></div>
              <div><small>Saldo</small><b>{fmtMoney(txs.reduce((s, t) => s + t.amount, 0))}</b></div>
            </div>
          )}
          {res.error && <p className="warn small">{res.error}</p>}
          {(res.needsAI || !txs.length) && (
            <>
              <p className="muted small">{res.format === "PDF" || res.format === "Bild" ? "Kontoauszüge als PDF/Foto liest Claude aus." : "Keine Buchungen automatisch erkannt – Spalten unten zuordnen oder Claude lesen lassen."}</p>
              <button className="btn primary" disabled={busy} onClick={viaClaude}>{busy ? "Claude liest …" : "✨ Mit Claude auslesen"}</button>
            </>
          )}
        </div>

        {res.mapping && (
          <fieldset>
            <legend onClick={() => setShowMap(!showMap)} style={{ cursor: "pointer" }}>Spaltenzuordnung {showMap ? "▴" : "▾"}</legend>
            {!showMap && <p className="muted small">{Object.keys(res.mapping.map).map((f) => `${FIELD_LABELS[f]} → ${res.mapping.headers[res.mapping.map[f]]}`).join(" · ")}</p>}
            {showMap && (
              <div className="grid2">
                {Object.entries(FIELD_LABELS).map(([f, l]) => (
                  <label key={f}>{l}
                    <PSelect value={res.mapping.map[f] ?? ""} onChange={(e) => remap(f, e.target.value)}>
                      <option value="">–</option>
                      {res.mapping.headers.map((h, i) => <option key={i} value={i}>{h || `Spalte ${i + 1}`}</option>)}
                    </PSelect>
                  </label>
                ))}
              </div>
            )}
            <p className="muted small">Die Zuordnung wird für Dateien mit gleichem Aufbau gemerkt.</p>
          </fieldset>
        )}

        {!!fileAccounts.length && (
          <fieldset>
            <legend>Konten aus der Datei</legend>
            {fileAccounts.map((n) => <div key={n} className="kv"><span>🏦 {n}</span><small className="muted">{txs.filter((t) => t.accountName === n).length} Buchungen</small></div>)}
            <p className="muted small">Werden automatisch bestehenden Konten zugeordnet (gleicher Name/IBAN) oder neu angelegt. Umbuchungen zwischen deinen Konten zählen nicht als Ausgaben.</p>
          </fieldset>
        )}
        {!!txs.length && !fileAccounts.length && (
          <fieldset>
            <legend>Konto</legend>
            <PSelect value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              <option value="new">＋ Neues Konto anlegen</option>
            </PSelect>
            {accountId === "new" && <label>Name<input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="z. B. BAWAG Giro, Scalable Depot" /></label>}
            <p className="muted small">Doppelte Buchungen werden beim Import automatisch übersprungen.</p>
          </fieldset>
        )}

        {!!txs.length && (
          <fieldset>
            <legend>Vorschau</legend>
            {txs.slice(0, 8).map((t, i) => (
              <div key={i} className="frow">
                <div className="grow"><b className="clamp small">{t.kind === "broker" ? (t.isin ? `${t.type} · ${t.security || t.isin}` : t.type) : t.counterparty || t.purpose || "–"}</b>
                  <small className="muted block one">{fmtDate(t.date)}{t.kind !== "broker" && t.counterparty && t.purpose ? " · " + t.purpose : ""}</small></div>
                <b className={"amt " + (t.amount > 0 ? "pos" : "out")}>{fmtMoney(t.amount, t.currency)}</b>
              </div>
            ))}
            {txs.length > 8 && <p className="muted small">… und {txs.length - 8} weitere</p>}
          </fieldset>
        )}
    </Win>
  );
}
function KitFilters({ kit, all, filters, filter, setFilter, q = "", setQ, noYear, noTags, children }) {
  const { yr, setYr, sortBy, setSortBy, dir, tagF, setTagF, views, setViews, sorts, dateOf, tagsOf } = kit;
  const years = noYear ? [] : [...new Set(all.map((x) => String(dateOf(x) || "").slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))].sort().reverse();
  const tags = noTags ? [] : [...new Set(all.flatMap(tagsOf))].sort((a, b) => a.localeCompare(b, "de"));
  const fl = filters?.find(([k]) => k === filter)?.[1];
  const save = async () => { const n = (await uiPrompt("Name der Ansicht:", [fl !== "Alle" && fl, yr, tagF && "#" + tagF, q && "„" + q + "“"].filter(Boolean).join(" "))); if (!n) return; setViews((v) => [...v, { id: uid(), n, filter, q, yr, tagF, sortBy }]); };
  const on = (v) => (v.filter ?? filter) === filter && (v.q || "") === q && (v.yr || "") === yr && (v.tagF || "") === tagF;
  const applyV = (v) => { if (setFilter && v.filter != null) setFilter(v.filter); setQ?.(v.q || ""); setYr(v.yr || ""); setTagF(v.tagF || ""); setSortBy(v.sortBy || sortBy, true); };
  return (<>
    {views.map((v) => <span key={v.id} className="ltview"><button className={"chip" + (on(v) ? " on" : "")} onClick={() => applyV(v)}>☆ {v.n}</button><button className="ltx" title="Ansicht löschen" aria-label="Ansicht löschen" onClick={async () => (await uiAsk(`Ansicht „${v.n}“ löschen?`)) && setViews((l) => l.filter((y) => y.id !== v.id))}>✕</button></span>)}
    {filters?.map(([k, l, n]) => <button key={k} className={"chip" + (filter === k ? " on" : "")} onClick={() => setFilter(k)}>{l}{n != null && <small> ({n})</small>}</button>)}
    {children}
    <span className="grow" />
    {!noYear && years.length > 0 && <PickMenu icon="📅" label={yr || "Alle Jahre"} title="Jahr" items={[{ k: "", title: "Alle Jahre", on: !yr, run: () => setYr("") }, ...years.map((y) => ({ k: y, title: y, on: yr === y, run: () => setYr(y) }))]} />}
    <SortCtl sorts={sorts} sortBy={sortBy} setSortBy={setSortBy} dir={dir} />
    {!noTags && <PickMenu icon="#" label={tagF || "Tags"} title="Tags" items={[{ k: "", title: "Alle Tags", on: !tagF, run: () => setTagF("") }, ...tags.map((t) => ({ k: t, title: "#" + t, sub: `${all.filter((x) => tagsOf(x).includes(t)).length} Einträge`, on: tagF === t, run: () => setTagF(t) }))]}
      extra={[{ label: "Tags vergeben: ⋯ in einer Zeile oder „Auswählen“", run: () => {} }]} />}
    {((filter && filters && filter !== filters[0][0]) || q || yr || tagF) && <button className="chip" onClick={save}>☆ Ansicht merken</button>}
  </>);
}
/* ---------- Suchfeld mit Vorschlägen (v0.82) ----------
   Vorschläge aus den sichtbaren Listeneinträgen + zuletzt gesucht. Ab 2 Zeichen Treffer, leeres Feld zeigt den Verlauf.
   Max. 8 Einträge am Handy, 10 am Desktop, nie hinter der Tastatur. Tastatur: ↑ ↓ Enter Esc. */
const SUG_SKIP = "button,nav,.sbx,.pickmenu,.sugmenu,.mchips,.chip,.pill,.stpill,.mstats,.mstatc,.stats,.kpis,.cmpnum,.mactions,.cmpbar,select,option,textarea,.calhead,.toast,.pickbar,.topbar,.hdr,.tabs,.settabs,.mhead,.mday,.mempty,.hint,h1,h2,h3";
const sugVocab = {};
function sugCollect(el, key) {
  const root = el.closest(".win,.sheet,.linkpick,.pickdocs,.txpicker") || document.querySelector("main") || document.body;
  const set = sugVocab[key] || (sugVocab[key] = new Map());
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n, c = 0;
  while ((n = w.nextNode()) && c++ < 6000) {
    const p = n.parentElement; if (!p || p.closest(SUG_SKIP)) continue;
    for (let t of n.nodeValue.split(/\s+[·•|–]\s+|,\s+|\n/)) {
      t = t.replace(/\s+/g, " ").trim().replace(/^[^\p{L}\p{N}]+/u, "");
      if (t.length < 2 || t.length > 60 || !/[A-Za-zÄÖÜäöüß]{2}/.test(t) || /^\d/.test(t)) continue;
      const k = t.toLowerCase(); if (!set.has(k)) set.set(k, t);
    }
  }
}
function SearchBox({ value, onChange, placeholder, id, words, className = "searchbar", icon = true, autoFocus, children, lead = null, smart = null, onBackEmpty }) {
  const ref = useRef(null), inp = useRef(null), [open, setOpen] = useState(false), [act, setAct] = useState(-1), [pos, setPos] = useState(null), [, bump] = useState(0);
  const key = "srch:" + (id || placeholder || "x"), lid = useMemo(() => "sug" + Math.random().toString(36).slice(2, 8), []);
  const phone = useMedia("(max-width:700px)");
  const q = String(value || "").trim(), ql = q.toLowerCase(), recent = ls.get(key, []);
  let mode = "", list = [];
  if (open) {
    if (q.length < 2) { mode = "recent"; list = recent.filter((r) => { const l = r.toLowerCase(); return !ql || (l.startsWith(ql) && l !== ql); }); }
    else { mode = "sug"; const pool = new Map(sugVocab[key] || []); for (const w of [...(words || []), ...recent]) if (w) pool.set(String(w).toLowerCase(), String(w));
      const out = []; for (const [l, w] of pool) { if (l === ql) continue; const i = l.indexOf(ql); if (i < 0) continue; out.push([i === 0 ? 0 : /[\s\-/(.,#]/.test(l[i - 1]) ? 1 : 2, recent.includes(w) ? 0 : 1, w.length, w]); }
      out.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]); list = out.map((x) => x[3]); }
  }
  // Filter-Vorschläge zum zuletzt getippten Wort („firma“, „2026“, „#tag“ …)
  const lastW = String(value || "").split(/\s+/).pop().toLowerCase();
  const smartL = open && smart && lastW ? smart.filter((x) => x.label && String(x.label).toLowerCase().replace(/^[^\p{L}\p{N}#]+/u, "").split(/[\s·&/,-]+/).concat([String(x.label).toLowerCase()], (x.words || [])).some((w) => w && w.startsWith(lastW))).slice(0, 5) : [];
  list = list.slice(0, Math.max(0, Math.min(phone ? 8 : 10, pos?.fit ?? 10) - smartL.length));
  const show = open && (list.length > 0 || smartL.length > 0);
  const nAll = smartL.length + list.length;
  const takeSmart = (x) => { x.run(); const w = String(value || "").split(/\s+/); w.pop(); const v = w.join(" ").trim(); onChange(v ? v + " " : ""); setOpen(false); setAct(-1); inp.current?.focus(); };
  const place = () => { const el = ref.current; if (!el) return; const r0 = el.getBoundingClientRect(), row = phone && el.closest(".cmprow"), r = row ? row.getBoundingClientRect() : r0; const vv = window.visualViewport, bottom = vv ? vv.offsetTop + vv.height : innerHeight;
    setPos({ top: r0.bottom + 4, left: r.left, width: Math.max(r.width, 220), fit: Math.max(3, Math.floor((bottom - r0.bottom - 40) / 44)) }); };
  useEffect(() => { if (!open) return;
    const re = () => place(), out = (e) => { if (!ref.current?.contains(e.target) && !e.target.closest?.(".sugmenu")) setOpen(false); };
    addEventListener("resize", re); addEventListener("scroll", re, true); visualViewport?.addEventListener("resize", re); visualViewport?.addEventListener("scroll", re); document.addEventListener("pointerdown", out, true);
    return () => { removeEventListener("resize", re); removeEventListener("scroll", re, true); visualViewport?.removeEventListener("resize", re); visualViewport?.removeEventListener("scroll", re); document.removeEventListener("pointerdown", out, true); };
  }, [open]);
  const remember = (t) => { t = String(t || "").trim(); if (t.length < 2) return; ls.set(key, [t, ...recent.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 6)); };
  // Beim Tippen nicht nach oben springen: Liste behält ihre Höhe, Treffer beginnen direkt unter der fixierten Suchleiste
  const keepView = (v) => { const el = ref.current; if (!el) return;
    const st = el.closest(".msticky"), pg = el.closest(".mpage,.ctpage,.invpage,.fbpage,.cdash,main"), lst = st && pg?.querySelector(".mtxlist.mnative");
    if (lst) { const sh = st.getBoundingClientRect().height, stTop = parseFloat(getComputedStyle(st).top) || 0;
      lst.style.minHeight = v ? Math.max(0, innerHeight - sh - stTop) + "px" : "";
      requestAnimationFrame(() => { const top = Math.round(lst.getBoundingClientRect().top + scrollY - sh - stTop); if (v && scrollY > top + 1) scrollTo({ top: Math.max(0, top) }); }); return; }
    const fs = pg?.querySelector(".fitscroll"); if (fs) requestAnimationFrame(() => { if (fs.scrollTop) fs.scrollTop = 0; }); };
  const pick = (w) => { keepView(w); onChange(w); remember(w); setOpen(false); setAct(-1); if (phone) setTimeout(() => inp.current?.blur(), 0); };
  const hl = (w) => { const i = ql ? w.toLowerCase().indexOf(ql) : -1; return i < 0 ? w : <>{w.slice(0, i)}<mark>{w.slice(i, i + ql.length)}</mark>{w.slice(i + ql.length)}</>; };
  const key2 = (e) => {
    if (e.key === "Backspace" && !value && onBackEmpty) { onBackEmpty(); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (!open) { place(); setOpen(true); return; } const n = nAll; if (!n) return; setAct((a) => e.key === "ArrowDown" ? (a + 1) % n : (a <= 0 ? n - 1 : a - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); if (show && act >= 0 && act < smartL.length) takeSmart(smartL[act]); else if (show && act >= 0 && list[act - smartL.length]) pick(list[act - smartL.length]); else { remember(q); setOpen(false); if (phone) inp.current?.blur(); } }
    else if (e.key === "Escape") { if (show) { e.preventDefault(); e.stopPropagation(); setOpen(false); setAct(-1); } else if (value) { e.preventDefault(); e.stopPropagation(); onChange(""); } }
  };
  return (<div ref={ref} className={className + " sbx" + (lead ? " sbtoks" : "")}>
    {icon && <span>🔍</span>}
    {lead}
    <input ref={inp} type="search" role="combobox" aria-expanded={show} aria-controls={lid} aria-autocomplete="list" aria-activedescendant={show && act >= 0 ? lid + "-" + act : undefined}
      enterKeyHint="search" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} autoFocus={autoFocus}
      placeholder={placeholder} value={value ?? ""}
      onFocus={(e) => { sugCollect(e.target, key); place(); setOpen(true); setAct(-1); }}
      onChange={(e) => { const v = e.target.value; keepView(v); onChange(v); if (!open) place(); setOpen(true); setAct(-1); }}
      onBlur={(e) => { remember(e.target.value); setOpen(false); }} onKeyDown={key2} />
    {!!value && <button type="button" className="sbclear" aria-label="Eingabe löschen" title="Eingabe löschen" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(""); setAct(-1); inp.current?.focus(); }}>✕</button>}
    {children}
    {show && pos && createPortal(<ul id={lid} role="listbox" aria-label={mode === "recent" ? "Zuletzt gesucht" : "Vorschläge"} className="sugmenu" style={{ top: pos.top, left: pos.left, width: pos.width }}
      onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); }} onMouseDown={(e) => e.preventDefault()} onClick={(e) => e.stopPropagation()}>
      {!!smartL.length && <li className="sughead" role="presentation">Als Filter übernehmen</li>}
      {smartL.map((x, i) => <li key={"s" + i} id={lid + "-" + i} role="option" aria-selected={i === act} className={"sugsmart" + (i === act ? " on" : "")} onClick={() => takeSmart(x)} onMouseEnter={() => setAct(i)}>
        <span className="sugico" aria-hidden="true">⚑</span><span className="sugt">{x.label}</span><small className="sugkind">{x.kind}</small></li>)}
      {mode === "recent" && !!list.length && <li className="sughead" role="presentation">Zuletzt gesucht</li>}
      {!!smartL.length && mode === "sug" && !!list.length && <li className="sughead" role="presentation">Im Text suchen</li>}
      {list.map((w, j) => { const i = j + smartL.length; return <li key={w} id={lid + "-" + i} role="option" aria-selected={i === act} className={i === act ? "on" : ""} onClick={() => pick(w)} onMouseEnter={() => setAct(i)}>
        <span className="sugico" aria-hidden="true">{mode === "recent" ? "🕘" : "🔍"}</span><span className="sugt">{hl(w)}</span>
        {mode === "recent" && <button type="button" className="sugx" aria-label={"„" + w + "“ aus dem Verlauf entfernen"} onClick={(e) => { e.stopPropagation(); ls.set(key, recent.filter((x) => x !== w)); bump((x) => x + 1); }}>✕</button>}
      </li>; })}
    </ul>, document.body)}
  </div>);
} // Handy-Ansichten sind Standard
function MobileBetaSetting() {
  const [on, set] = useFlag("mobileBeta", true);
  return <label className="switchrow"><span><b>Neue Handy-Ansichten (Test)</b><small className="muted block">Konten, Rechnungen, Mahnungen, Kunden, Artikel und Verträge im neuen Listen-Design (nur am Handy)</small></span>
    <input type="checkbox" className="switch" checked={on} onChange={(e) => set(e.target.checked)} /></label>;
}
const MBarOld = ({ q, setQ, placeholder, chips, children, inline }) => { const cm = useCmp(), cl = (chips || []).filter(Boolean);
  if (cm !== "aus") { const on = cl.find((c) => c[3]) || cl[0], inl = inline ?? cl.length > 0;
    return (<div className={"msticky cmpbar" + (inl && children ? " cmpone" : "")}><div className="cmprow">
      {!!cl.length && <PickMenu label={on ? `${on[1]}${on[2] != null ? " " + on[2] : ""}` : "Filter"} title="Filter" items={cl.map(([k, l, n, o, click]) => ({ k, title: l, right: n != null ? String(n) : undefined, on: !!o, run: click }))} />}
      {setQ && <SearchBox placeholder={placeholder} value={q} onChange={setQ} />}
      {inl && children}
    </div>{!inl && children && <div className="mchips cmpextra">{children}</div>}</div>); }
  return (
  <div className="msticky">
    {setQ && <SearchBox placeholder={placeholder} value={q} onChange={setQ} />}
    {chips && <div className="mchips">{chips.filter(Boolean).map(([k, l, n, on, click]) => <button key={k} className={"chip" + (on ? " on" : "")} onClick={click}>{l}{n != null && <small> {n}</small>}</button>)}{children}</div>}
  </div>
); };

/* ---------- Buchungsdetail (Finanzguru-Stil) ---------- */
let CP_ICONS = ls.get("cpIcons", {});
const cpKey = (t) => counterpartyKey(t) || norm(t.counterparty || t.purpose || "");
const setCpIcon = (key, ico) => { CP_ICONS = { ...CP_ICONS }; if (ico) CP_ICONS[key] = ico; else delete CP_ICONS[key]; ls.set("cpIcons", CP_ICONS); };
function useLogoVer() { const [v, setV] = useState(0); useEffect(() => { const f = () => setV((n) => n + 1); window.addEventListener("findocu-logos", f); return () => window.removeEventListener("findocu-logos", f); }, []); return v; }
// items: [{ key, name, purpose }] → lädt in Paketen; Rückgabe { found, miss, err }
async function fetchLogos(items, onProgress = () => {}) {
  const miss = ls.get("logoMiss", {}); let found = 0, nf = 0, err = "";
  for (let i = 0; i < items.length; i += 20) {
    const part = items.slice(i, i + 20);
    onProgress(i, items.length);
    try {
      const r = await fetch("/api/logo", { method: "POST", headers: { "content-type": "application/json", "x-app-token": ls.get("appToken", "") }, body: JSON.stringify({ items: part }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { err = j.error || "HTTP " + r.status; break; }
      for (const x of j.results || []) {
        const img = x.logo && await shrinkLogo(x.logo);
        if (img) { await setLogo(x.key, img); delete miss[x.key]; found++; } else { miss[x.key] = todayISO(); nf++; }
      }
    } catch (e) { err = e.message; break; }
    ls.set("logoMiss", miss);
  }
  onProgress(items.length, items.length);
  return { found, miss: nf, err };
}
// Empfänger für den Logo-Abruf sammeln (häufigste zuerst)
function logoCandidates(txs) {
  const m = new Map();
  for (const t of txs) {
    if (t.kind === "broker" || t.category === "Umbuchung" || !(t.counterparty || "").trim()) continue;
    const k = cpKey(t); if (!k || k.length < 3) continue;
    const e = m.get(k) || { key: k, name: t.counterparty, purpose: t.purpose || "", n: 0 }; e.n++; m.set(k, e);
  }
  return [...m.values()].sort((a, b) => b.n - a.n);
}
let logoAutoRunning = false;
async function autoLogos(txs) {
  if (logoAutoRunning || !ls.get("autoLogos", false)) return;
  const miss = ls.get("logoMiss", {});
  const todo = logoCandidates(txs).filter((x) => !LOGOS[x.key] && !miss[x.key] && !CP_ICONS[x.key]).slice(0, 40);
  if (!todo.length) return;
  logoAutoRunning = true; try { await fetchLogos(todo.map(({ key, name, purpose }) => ({ key, name, purpose }))); } finally { logoAutoRunning = false; }
}
function LogoWin({ txs, onClose }) {
  useLogoVer();
  const cands = useMemo(() => logoCandidates(txs), [txs]);
  const [auto, setAuto] = useState(() => ls.get("autoLogos", false));
  const [prog, setProg] = useState(null), [res, setRes] = useState(null);
  const miss = ls.get("logoMiss", {});
  const have = cands.filter((x) => LOGOS[x.key]).length, missed = cands.filter((x) => !LOGOS[x.key] && miss[x.key]).length;
  const open = cands.filter((x) => !LOGOS[x.key] && !miss[x.key]);
  const run = async (list) => { setRes(null); setProg({ i: 0, n: list.length }); const r = await fetchLogos(list.map(({ key, name, purpose }) => ({ key, name, purpose })), (i, n) => setProg({ i, n })); setProg(null); setRes(r); };
  return (
    <Win id="logos" onClose={onClose} dirty={!!prog} small defW={480}>
      <div className="panelhead"><b>✨ Firmenlogos</b><XBtn /></div>
      <p className="muted small">Die KI ordnet jedem Empfänger die offizielle Website zu (z. B. BILLA → billa.at), danach wird deren öffentliches Website-Symbol geladen. Privatpersonen und Unklares bekommen kein Logo. Gesendet werden nur Empfängername und Verwendungszweck.</p>
      <div className="invstats" style={{ gridTemplateColumns: "repeat(3,1fr)" }}>
        <div className="tile kpi"><small className="muted">Empfänger</small><b>{cands.length}</b></div>
        <div className="tile kpi"><small className="muted">mit Logo</small><b className="pos">{have}</b></div>
        <div className="tile kpi"><small className="muted">nicht gefunden</small><b>{missed}</b></div>
      </div>
      {prog && <div className="lookbox"><b>Logos werden geladen … {Math.min(prog.i, prog.n)} / {prog.n}</b><div className="bar"><div style={{ width: `${prog.n ? (prog.i / prog.n) * 100 : 0}%`, background: "var(--acc)" }} /></div></div>}
      {res && <div className={"lookbox" + (res.err ? " warn" : " ok")}>{res.err ? `Abbruch: ${res.err}` : `${res.found} Logo${res.found === 1 ? "" : "s"} gefunden · ${res.miss} ohne Treffer`}</div>}
      <div className="col" style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
        <button className="btn primary" disabled={!!prog || !open.length} onClick={() => run(open.slice(0, 300))}>Fehlende Logos laden ({Math.min(open.length, 300)}{open.length > 300 ? " von " + open.length : ""})</button>
        <button className="btn" disabled={!!prog || !missed} onClick={() => run(cands.filter((x) => !LOGOS[x.key] && miss[x.key]).slice(0, 300))}>Nicht gefundene erneut versuchen ({missed})</button>
        <button className="btn" disabled={!!prog || !cands.length} onClick={async () => (await uiAsk(`Alle ${Math.min(cands.length, 300)} Logos neu laden?`)) && run(cands.slice(0, 300))}>Alle neu laden</button>
        <label className="check"><input type="checkbox" checked={auto} onChange={(e) => { setAuto(e.target.checked); ls.set("autoLogos", e.target.checked); }} /> Für neue Empfänger automatisch laden (z. B. nach einem Kontoauszug-Import)</label>
        {have > 0 && <button className="link red" disabled={!!prog} onClick={async () => { if (!(await uiAsk("Alle geladenen Firmenlogos entfernen?"))) return; for (const k of Object.keys(LOGOS)) await setLogo(k, null); ls.set("logoMiss", {}); }}>Alle Logos entfernen</button>}
      </div>
    </Win>
  );
}
function TxIcon({ t, size = 40 }) {
  useLogoVer();
  if (t.kind === "broker") return <span className="caticon" style={{ width: size, height: size, "--c": "#14b8a6", fontSize: size * 0.45 }}><Glyph e="📈" /></span>;
  const ico = CP_ICONS[cpKey(t)];
  if (ico) return <span className="caticon" style={{ width: size, height: size, "--c": catMeta(t.category).color, fontSize: size * 0.5 }}><Glyph e={ico} /></span>;
  const lg = LOGOS[cpKey(t)];
  if (lg) return <span className="caticon logo" style={{ width: size, height: size }}><img src={lg} alt="" /></span>;
  return <CatIcon c={t.category} size={size} />;
}
const TX_EMOJIS = ["🏠", "🔥", "💡", "💧", "📱", "🌐", "📺", "🎵", "🛒", "🍞", "☕", "🍽️", "⛽", "🚗", "🚆", "✈️", "🏥", "💊", "🐶", "👕", "🎁", "📚", "🎓", "🏋️", "💼", "🏦", "💳", "🛡️", "🧾", "🔧", "👶", "🎮", "🏖️", "💰", "📈", "❤️"];
const fmtIban = (s) => (s || "").replace(/\s/g, "").replace(/(.{4})/g, "$1 ").trim();
function sepaInfo(t) {
  const s = `${t.purpose || ""} ${t.bookingText || ""}`;
  const cred = t.creditorId || (s.match(/\b([A-Z]{2}\d{2}ZZZ[0-9A-Z]{6,28})\b/) || [])[1] || "";
  const mref = t.mandateRef || (s.match(/(?:MREF|Mandat(?:sreferenz|sref|s-?Ref)?\.?)[:\s]+([0-9A-Za-z][\w\-/.]{3,34})/i) || [])[1] || "";
  const typ = t.bookingText || (cred || mref ? "SEPA-Lastschrift" : "");
  return { cred, mref, typ };
}
function txColls() { return ls.get("txColls", []); }

function TxSheet({ onSwitch, scanReceiptFor, receiptFor, t, txs = [], categories, docs, onOpen, updateTx, updateTxs, resetCp, onClose, accName, deleteTx, linkTx, attachNew, addCategory, accounts = [], recurring = [], subs, goTab, onSearch, onAccount, onColl }) {
  const linkedInv = (t.invoiceId && ls.get("invoices", []).find((i) => i.id === t.invoiceId)) || ls.get("invoices", []).find((i) => i.paidTx === t.id) || null;
  const doc = t.docId && docs.find((d) => d.id === t.docId);
  const key = cpKey(t), acc = accounts.find((a) => a.id === t.accountId);
  const si = txScopeInfo(t, acc, doc), pctBiz = bizPctOf(t, si.scope);
  const [prevDoc, setPrevDoc] = useState(null), [ctPrev, setCtPrev] = useState(false), [histOpen, setHistOpen] = useLsState("txHistOpen", false), [histN, setHistN] = useState(15), [swap, setSwap] = useState(false), [splitOpen, setSplitOpen] = useState(false), [split, setSplit] = useState(pctBiz);
  const [askOpen, setAskOpen] = useState(false), [askQ, setAskQ] = useState(t.ask?.q || ""), [askA, setAskA] = useState(t.ask?.a || "");
  const unlinkInv = async () => {
    if (!(await uiAsk(`Verknüpfung zu Rechnung ${linkedInv.number} lösen?`))) return;
    if (linkedInv.paidTx === t.id) { const reopen = (await uiAsk(`Rechnung ${linkedInv.number} wieder auf „offen“ setzen?`));
      ls.set("invoices", ls.get("invoices", []).map((x) => (x.id === linkedInv.id ? { ...x, paidTx: undefined, paidTxCreated: undefined, ...(reopen ? { status: "offen", paidAt: undefined, paidAccount: undefined, payMethod: undefined } : {}) } : x))); }
    save({ ...t, invoiceId: undefined });
  };
  const [edit, setEdit] = useState(null);           // Bearbeiten-Formular
  const [catOpen, setCatOpen] = useState(false), [cat, setCat0] = useState(t.category), [sub, setSub] = useState(t.subcategory || null), [rule, setRule] = useState(false), [extraCats, setExtraCats] = useState([]);
  const setCat = (c) => { setCat0(c); if (c !== cat) setSub(c === t.category ? t.subcategory || null : null); };
  const catBtn = useRef(null);
  const [icoOpen, setIcoOpen] = useState(false), [, bump] = useState(0), [logoBusy, setLogoBusy] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false), [note, setNote] = useState(t.note || "");
  const [collOpen, setCollOpen] = useState(false), [colls, setColls] = useState(txColls), [newColl, setNewColl] = useState("");
  const [pickDoc, setPickDoc] = useState(false), [dq, setDq] = useState("");
  const [qrOpen, setQrOpen] = useState(false); const fileRef = useRef();
  const onQr = (text) => {
    setQrOpen(false);
    const q = parseReceiptQR(text);
    if (!q) return uiAlert("Kein Kassenbon-QR erkannt (RKSV/TSE). Tipp: Beleg stattdessen scannen – die KI liest ihn aus.");
    const diff = q.total != null && Math.abs(Math.abs(t.amount) - q.total) > 0.01;
    save({ ...t, receiptQr: q });
    if (diff) uiAlert(`QR-Code gespeichert.\nAchtung: Kassenbon ${fmtMoney(q.total)} ≠ Buchung ${fmtMoney(Math.abs(t.amount))}`);
  };
  const withOrig = (n) => ({ ...n, orig: t.orig || { category: t.category, counterparty: t.counterparty, purpose: t.purpose, date: t.date, amount: t.amount, accountId: t.accountId } });
  const save = (n, applyRule = false) => updateTx(n, applyRule);
  const isTransfer = t.category === "Umbuchung";
  // Vertrag: eigener Vertrag (Name/Anbieter) oder erkannte Fixkosten
  const ct = ls.get("contractList", []).find((c) => !c.cancelledAt && [c.provider, c.name].filter(Boolean).some((n) => { const a = norm(n), b = norm(t.counterparty || ""); return a.length > 2 && b && (b.includes(a) || a.includes(b)); }));
  const rec = !ct && recurring.find((r) => r.txIds?.includes(t.id) && !(subs?.dismissed || []).includes(r.key));
  // Verlauf: letzte 13 Monate bei diesem Empfänger
  const same = useMemo(() => txs.filter((x) => x.kind !== "broker" && cpKey(x) === key), [txs, key]);
  const months = useMemo(() => { const out = []; const d = new Date(); d.setDate(1); for (let i = 12; i >= 0; i--) { const m = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push(`${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`); } return out; }, []);
  const income = t.amount > 0;
  const vals = months.map((m) => Math.abs(same.filter((x) => x.date.startsWith(m) && (income ? x.amount > 0 : x.amount < 0)).reduce((s, x) => s + x.amount, 0)));
  const avg = vals.reduce((a, b) => a + b, 0) / months.length;
  const max = Math.max(...vals, 1);
  const sepa = sepaInfo(t);
  const inColls = colls.filter((c) => (t.colls || []).includes(c.id));
  const setTxColls = (ids) => save({ ...t, colls: ids });
  const ICO = CP_ICONS[key];
  const title = t.kind === "broker" ? (t.isin ? `${t.type} · ${t.security || t.isin}` : t.type) : t.counterparty || t.purpose || "Buchung";
  const belegOpts = (<>
            <div className="expscan">
              <button className="expbig" onClick={() => { scanReceiptFor ? scanReceiptFor(t.id) : attachNew(t.id, "scan"); onClose(); }}>
                <span className="expico">📷</span><b>Beleg scannen</b><small>KI liest Firma, Datum, Betrag & Steuern</small>
              </button>
              <button className="expbig" onClick={() => setQrOpen(true)}>
                <span className="expico">▦</span><b>QR-Code</b><small>Registrierkassen-QR (RKSV)</small>
              </button>
              <button className="expbig" onClick={() => fileRef.current.click()}>
                <span className="expico">🖼</span><b>Foto / PDF</b><small>aus Galerie oder Dateien</small>
              </button>
              <input ref={fileRef} type="file" accept="image/*,application/pdf" hidden onChange={(e) => { const x = e.target.files[0]; e.target.value = ""; if (x) { receiptFor ? receiptFor(t.id, x) : attachNew(t.id, "file"); onClose(); } }} />
            </div>
            <button className="link txadd" onClick={() => setPickDoc(!pickDoc)}>🗂 Vorhandenes Dokument zuordnen</button>
            {pickDoc && (() => {
              const qn = norm(dq), amtAbs = Math.abs(t.amount);
              const cand = docs.filter((d) => d.id !== t.docId && !isStmt(d) && (!qn || norm(`${d.title} ${d.sender}`).includes(qn)))
                .map((d) => ({ d, s: (Math.abs((d.amount?.total || 0) - amtAbs) < 0.01 ? 2 : 0) + (norm(d.sender || "").includes(norm(t.counterparty || "").split(" ")[0] || "#") ? 1 : 0) }))
                .sort((a, b) => b.s - a.s || (b.d.documentDate || "").localeCompare(a.d.documentDate || "")).slice(0, 8);
              return <div className="pickdocs"><SearchBox className="sbplain" icon={false} placeholder="Dokument suchen" value={dq} onChange={setDq} />
                {cand.map(({ d }) => <div key={d.id} className="frow click" onClick={() => { linkTx(t.id, d.id); setSwap(false); setPickDoc(false); }}><Thumb d={d} /><div className="grow"><b className="clamp small">{d.title}</b><small className="muted block">{d.sender} · {d.documentDate && fmtDate(d.documentDate)}{d.amount?.total ? " · " + fmtMoney(d.amount.total) : ""}</small></div></div>)}
              </div>;
            })()}
  </>);

  if (edit) return (
    <Win dock="tx" tint={tintOf(t)} id="tx" onClose={() => setEdit(null)} dirty small defW={520}>
      <div className="panelhead"><b>Buchung bearbeiten</b>
        <button className="btn primary" onClick={() => {
          const amt = parseAmt(edit.amount);
          save(withOrig({ ...t, counterparty: edit.counterparty.trim(), purpose: edit.purpose, date: edit.date || t.date, accountId: edit.accountId, ...(t.manual && isFinite(amt) && amt ? { amount: amt } : {}) }));
          setEdit(null); // v0.99.9: nur das Bearbeiten schließen, die Buchung bleibt offen
        }}>Speichern</button><XBtn /></div>
      <label>Empfänger / Name<input value={edit.counterparty} onChange={(e) => setEdit({ ...edit, counterparty: e.target.value })} /></label>
      <div className="grid2">
        <label>Buchungsdatum<input type="date" value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} /></label>
        <label>Betrag{!t.manual && <small className="muted"> (aus Bankimport)</small>}<input inputMode="decimal" disabled={!t.manual} value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} /></label>
      </div>
      {accounts.length > 1 && <label>Konto<PSelect value={edit.accountId} onChange={(e) => setEdit({ ...edit, accountId: e.target.value })}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</PSelect></label>}
      <label>Zweck<textarea rows={4} value={edit.purpose} onChange={(e) => setEdit({ ...edit, purpose: e.target.value })} /></label>
    </Win>
  );

  return (
    <Win dock="tx" tint={tintOf(t.scopeX ? t : si.scope)} id="tx" onClose={onClose} dirty={false} small defW={520} className="txdetail">
      <div className="panelhead"><span className="grow" /><button className="link" onClick={() => setEdit({ counterparty: t.counterparty || "", purpose: t.purpose || "", date: t.date, amount: String(t.amount).replace(".", ","), accountId: t.accountId })}>Bearbeiten</button><XBtn /></div>
      <div className="txhero">
        <div className="txheroico" onClick={() => setIcoOpen(!icoOpen)} title="Symbol ändern"><TxIcon t={t} size={84} /><span className="txpen">✎</span></div>
        <h2>{title}</h2>
        {t.kind !== "broker" && <button className="txcat" ref={catBtn} onClick={() => setCatOpen(!catOpen)}><CatGlyph c={t.category} /> {catLabel(t.category, t.subcategory)} <span>✎</span></button>}
        {catOpen && <CatPicker anchor={catBtn.current} categories={[...new Set([...categories, ...extraCats, t.category])]} cat={t.category} sub={t.subcategory || null} goTab={goTab}
          ruleLabel={t.counterparty ? `Immer so für „${t.counterparty}“` : null} onAddCategory={(n) => { addCategory?.(n); setExtraCats((x) => [...x, n]); }}
          onClose={() => setCatOpen(false)} onPick={(c, sb, rl) => { if (c !== t.category || (sb || null) !== (t.subcategory || null) || rl) save(withOrig({ ...t, category: c, subcategory: sb || null }), rl); }} />}
        {t.kind !== "broker" && !isTransfer && (
          <div className="txscope">
            <ScopePick scope={si.scope} onPick={(k) => save({ ...t, scope: k, scopeSrc: undefined, ...(k !== "firma" ? { bizPct: undefined } : {}) })} />
            <small className="muted">{si.set ? (si.src ? si.src : "selbst zugeordnet") : "Vorschlag: " + si.src}{t.scopeWhy ? " · " + t.scopeWhy : ""}{si.scope === "firma" && pctBiz < 100 ? ` · ${pctBiz} % Firma` : ""}</small>
          </div>
        )}
      </div>
      {icoOpen && (
        <div className="tile txpick">
          <div className="emojigrid">{TX_EMOJIS.map((e) => <button key={e} className={ICO === e ? "on" : ""} onClick={() => { setCpIcon(key, e); bump((n) => n + 1); setIcoOpen(false); }}>{e}</button>)}</div>
          <div className="row"><input placeholder="Eigenes Emoji" maxLength={4} onKeyDown={(e) => { if (e.key === "Enter" && e.target.value.trim()) { setCpIcon(key, e.target.value.trim()); bump((n) => n + 1); setIcoOpen(false); } }} />
            {ICO && <button className="link" onClick={() => { setCpIcon(key, null); bump((n) => n + 1); setIcoOpen(false); }}>{LOGOS[key] ? "Logo statt Emoji" : "Standard-Symbol"}</button>}</div>
          <div className="row">
            <button className="btn sm" disabled={logoBusy} onClick={async () => { setLogoBusy(true); const r = await fetchLogos([{ key, name: t.counterparty || title, purpose: t.purpose }]); setLogoBusy(false);
              if (r.err) uiAlert("Logo konnte nicht geladen werden: " + r.err); else if (!r.found) uiAlert(`Für „${t.counterparty || title}“ wurde kein Firmenlogo gefunden.`); else { setCpIcon(key, null); bump((n) => n + 1); setIcoOpen(false); } }}>
              {logoBusy ? "Suche …" : "✨ Firmenlogo suchen (KI)"}</button>
            {LOGOS[key] && <button className="link red" onClick={async () => { await setLogo(key, null); bump((n) => n + 1); }}>Logo entfernen</button>}
          </div>
          <small className="muted">Gilt für alle Buchungen von „{t.counterparty || title}“. Ein gewähltes Emoji hat Vorrang vor dem Logo.</small>
        </div>
      )}
      {false && (
        <div className="tile txpick">
          <PSelect value={cat} onChange={async (e) => {
            if (e.target.value !== "__new") return setCat(e.target.value);
            const n = ((await uiPrompt("Name der neuen Kategorie:")) || "").trim(); if (!n) return;
            addCategory?.(n); setExtraCats((x) => [...x, n]); setCat(n);
          }}>
            {[...new Set([...categories, ...extraCats, t.category])].map((c) => <option key={c}>{c}</option>)}
            <option value="__new">＋ Neue Kategorie …</option>
          </PSelect>
          <SubSelect cat={cat} value={sub} onChange={setSub} />
          {t.counterparty && <label className="check"><input type="checkbox" checked={rule} onChange={(e) => setRule(e.target.checked)} /> Immer so für „{t.counterparty}“</label>}
          <button className="btn primary" disabled={cat === t.category && (sub || null) === (t.subcategory || null) && !rule} onClick={() => { save(withOrig({ ...t, category: cat, subcategory: sub || null }), rule); setCatOpen(false); }}>Übernehmen</button>
        </div>
      )}
      {linkedInv && <div className="lookbox ok txinv">
        <span className="grow click" onClick={() => { ls.set("invOpenReq", linkedInv.id); goTab?.("invoices"); onClose(); }}>🧾 Zahlungseingang zu Rechnung <b>{linkedInv.number}</b> · {linkedInv.customer?.name} · {fmtInv(linkedInv)} <span className="muted">›</span></span>
        <button className="link red small" onClick={unlinkInv}>Lösen</button></div>}

      <section className="tile txcard">
        <div className="txkv"><span>Betrag</span><b className={income ? "pos" : ""}>{income ? "+" : ""}{fmtMoney(t.amount, t.currency)}</b></div>
        {t.fxCur && t.fxAmount != null && <div className="txkv"><span>Originalbetrag</span><b>{fmtMoney(t.fxAmount, t.fxCur)}<small className="muted"> · 1 EUR = {fmtFx(t.fxRate)} {t.fxCur}</small></b></div>}
        {t.kind !== "broker" && si.scope === "firma" && !isTransfer && (
          <div className="txkv col"><span>✂️ Aufteilen Firma / Privat</span>
            <div className="txlink plain" onClick={() => { setSplit(pctBiz); setSplitOpen(!splitOpen); }}>
              <div className="grow"><b>{pctBiz < 100 ? `${pctBiz} % Firma · ${100 - pctBiz} % Privat` : "Ganz Firma"}</b><small className="muted block">{pctBiz < 100 ? `Firma ${fmtMoney(bizAmt(t, "firma"))} · Privat ${fmtMoney(t.amount - bizAmt(t, "firma"))}` : "z. B. Handy oder Auto teilweise privat genutzt"}</small></div>
              <span className="link">{splitOpen ? "Schließen" : "Ändern"}</span>
            </div>
            {splitOpen && <div className="txpick txsplit">
              <div className="row"><input type="range" min="0" max="100" step="5" value={split} onChange={(e) => setSplit(+e.target.value)} /><input className="pctin" inputMode="numeric" value={split} onChange={(e) => setSplit(Math.max(0, Math.min(100, +e.target.value.replace(/\D/g, "") || 0)))} /> %</div>
              <div className="chips">{[100, 80, 70, 60, 50, 40, 30].map((v) => <button key={v} className={"chip" + (split === v ? " on" : "")} onClick={() => setSplit(v)}>{v} %</button>)}</div>
              <small className="muted">Firma {fmtMoney(Math.round(t.amount * split) / 100)} · Privat {fmtMoney(t.amount - Math.round(t.amount * split) / 100)}</small>
              <div className="row"><button className="btn sm primary" onClick={() => { save({ ...t, scope: "firma", scopeSrc: undefined, bizPct: split >= 100 ? undefined : split }); setSplitOpen(false); }}>Übernehmen</button><button className="link" onClick={() => setSplitOpen(false)}>Abbrechen</button></div>
            </div>}
          </div>
        )}
        <div className="txkv"><span>Buchungsdatum</span><b>{relDay(t.date)}</b></div>
        {t.valueDate && t.valueDate !== t.date && <div className="txkv"><span>Valuta</span><b>{fmtDate(t.valueDate)}</b></div>}
        {t.purpose && <div className="txkv col"><span>Zweck</span><p>{t.purpose}</p></div>}
        {t.kind === "broker" && [["ISIN", t.isin], ["Wertpapier", t.security], ["Stück", t.shares], ["Kurs", t.price != null && fmtMoney(t.price, t.currency)], ["Gebühren", t.fee ? fmtMoney(t.fee) : ""], ["Steuern", t.tax ? fmtMoney(t.tax) : ""]]
          .filter(([, v]) => v != null && v !== "" && v !== false).map(([k, v]) => <div key={k} className="txkv"><span>{k}</span><b>{String(v)}</b></div>)}
        {t.kind !== "broker" && (
          <div className="txkv"><span>🔁 Umbuchung <small className="muted block">zählt nicht als Einnahme/Ausgabe</small></span>
            <input type="checkbox" className="switch" aria-label="Umbuchung" checked={isTransfer}
              onChange={() => save(isTransfer ? { ...t, category: t.preTransferCat || t.orig?.category || (income ? "Einnahmen" : "Sonstiges"), preTransferCat: undefined } : withOrig({ ...t, category: "Umbuchung", preTransferCat: t.category }))} /></div>
        )}
        {(ct || rec) && (
          <div className="txkv col"><span>Zugehöriger Vertrag</span>
            <div className="txlink" onClick={() => { if (ct) setCtPrev(true); else { goTab?.("contracts"); onClose(); } }}>
              <TxIcon t={t} size={44} />
              <div className="grow"><b>{ct ? ct.name || ct.provider : rec.name}</b><small className="muted block">{ct ? (ct.interval || "monatlich").replace(/^./, (c) => c.toUpperCase()) : rec.interval}{!ct && !(subs?.confirmed || []).includes(rec.key) ? " · erkannt" : ""}</small></div>
              <b>{ct ? fmtMoney(-(Number(ct.amount) || 0), ct.currency || "EUR") : fmtMoney(-rec.amount)}</b><span className="muted">›</span>
            </div>
          </div>
        )}
        {/* Beleg */}
        {doc ? (
          <div className="txkv col"><span>Beleg</span>
            <div className="txlink" onClick={() => setPrevDoc(doc)}>
              <Thumb d={doc} /><div className="grow"><b>📎 {doc.title}</b><small className="muted block">{doc.sender ? doc.sender + " · " : ""}{doc.amount?.total ? fmtMoney(doc.amount.total) + " · " : ""}Antippen für Vorschau</small></div>
            </div>
            <div className="row txbelacts">
              <button className="btn sm detprevbtn" onClick={() => setPrevDoc(doc)}><IcoEye /> <span>Vorschau</span></button>
              <button className={"btn sm" + (swap ? " on" : "")} onClick={() => setSwap(!swap)}>⇄ Tauschen</button>
              <button className="btn sm" onClick={() => onOpen(doc.id)}>Öffnen</button>
              <button className="btn sm red" onClick={async () => (await uiAsk(`Beleg „${doc.title}“ von der Buchung lösen?\nDer Beleg bleibt unter Dokumente erhalten.`)) && linkTx(t.id, null)}>✕ Lösen</button>
            </div>
            {swap && <div className="txswap"><small className="muted block">Neuen Beleg wählen – er ersetzt „{doc.title}“ (der alte bleibt unter Dokumente):</small>{belegOpts}</div>}
          </div>
        ) : t.kind !== "broker" && (
          <div className="txkv col"><span>Beleg / Rechnung</span>{belegOpts}</div>
        )}
        {!!t.items?.length && (
          <div className="txkv col"><span>Positionen ({t.items.length})</span>
            <div className="txitems">{t.items.map((it, i) => <div key={i} className="txitem"><CatIcon c={it.category} size={26} /><div className="grow"><b className="one">{it.name}</b><small className="muted">{it.qty !== 1 ? String(it.qty).replace(".", ",") + " × · " : ""}{it.category}</small></div><b>{fmtMoney(it.total)}</b></div>)}</div>
          </div>
        )}
        {t.receiptQr && <div className="txkv"><span>Kassenbon-QR</span><b className="small">{t.receiptQr.total != null ? fmtMoney(t.receiptQr.total) : "gespeichert"}{t.receiptQr.date ? " · " + fmtDate(t.receiptQr.date) : ""}</b></div>}
        {/* Sammlungen */}
        <div className="txkv col"><span>{inColls.length ? "Sammlungen" : ""}</span>
          {!!inColls.length && <div className="chips">{inColls.map((c) => <button key={c.id} className="chip" onClick={() => { onColl?.(c.id); onClose(); }}>📁 {c.name} <span className="muted" onClick={(e) => { e.stopPropagation(); setTxColls((t.colls || []).filter((x) => x !== c.id)); }}>✕</span></button>)}</div>}
          <button className="link txadd" onClick={() => setCollOpen(!collOpen)}>Zu Sammlung hinzufügen</button>
          {collOpen && (
            <div className="txpick">
              {colls.filter((c) => !(t.colls || []).includes(c.id)).map((c) => <button key={c.id} className="chip" onClick={() => { setTxColls([...(t.colls || []), c.id]); setCollOpen(false); }}>📁 {c.name}</button>)}
              <div className="row"><input placeholder="Neue Sammlung, z. B. Urlaub Kroatien" value={newColl} onChange={(e) => setNewColl(e.target.value)} />
                <button className="btn sm primary" disabled={!newColl.trim()} onClick={() => { const c = { id: uid(), name: newColl.trim() }; const l = [...colls, c]; ls.set("txColls", l); setColls(l); setTxColls([...(t.colls || []), c.id]); setNewColl(""); setCollOpen(false); }}>Anlegen</button></div>
            </div>
          )}
        </div>
        {/* Frage an den Steuerberater */}
        {t.kind !== "broker" && <div className="txkv col"><span>{t.ask && !askOpen ? "Frage an den Steuerberater" : ""}</span>
          {t.ask && !askOpen && <p className="txask" onClick={() => setAskOpen(true)}>❓ {t.ask.q} <span className={"stpill " + (t.ask.state === "geklärt" ? "st-paid" : "st-open")}>{t.ask.state}</span>{t.ask.a && <small className="block">💬 {t.ask.a}</small>}</p>}
          {!askOpen && <button className="link txadd" onClick={() => { setAskQ(t.ask?.q || ""); setAskA(t.ask?.a || ""); setAskOpen(true); }}>{t.ask ? "Frage bearbeiten" : "❓ Frage an den Steuerberater"}</button>}
          {askOpen && <div className="txpick">
            <textarea rows={2} autoFocus value={askQ} onChange={(e) => setAskQ(e.target.value)} placeholder="z. B. Ist das eine Firmenausgabe?" />
            {t.ask && <textarea rows={2} value={askA} onChange={(e) => setAskA(e.target.value)} placeholder="Antwort vom Steuerberater" />}
            <div className="row">
              <button className="btn sm primary" disabled={!askQ.trim()} onClick={() => { save({ ...t, ask: { ...(t.ask || { state: "offen", at: todayISO() }), q: askQ.trim(), a: askA.trim() } }); setAskOpen(false); }}>Speichern</button>
              {t.ask && t.ask.state !== "geklärt" && <button className="btn sm" onClick={() => { save({ ...t, ask: { ...t.ask, q: askQ.trim() || t.ask.q, a: askA.trim(), state: "geklärt", doneAt: todayISO() } }); setAskOpen(false); }}>✓ Geklärt</button>}
              {t.ask && <button className="link red" onClick={() => { save({ ...t, ask: undefined }); setAskOpen(false); }}>Entfernen</button>}
              <button className="link" onClick={() => setAskOpen(false)}>Abbrechen</button>
            </div></div>}
        </div>}
        {/* Notiz */}
        <div className="txkv col"><span>{t.note && !noteOpen ? "Notiz" : ""}</span>
          {t.note && !noteOpen && <p onClick={() => setNoteOpen(true)}>{t.note}</p>}
          {!noteOpen && <button className="link txadd" onClick={() => setNoteOpen(true)}>{t.note ? "Notiz bearbeiten" : "Notiz hinzufügen"}</button>}
          {noteOpen && <div className="txpick"><textarea rows={3} autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder="Notiz zur Buchung" />
            <div className="row"><button className="btn sm primary" onClick={() => { save({ ...t, note: note.trim() || undefined }); setNoteOpen(false); }}>Speichern</button><button className="link" onClick={() => { setNote(t.note || ""); setNoteOpen(false); }}>Abbrechen</button></div></div>}
        </div>
      </section>

      {t.kind !== "broker" && same.length > 0 && (
        <section className="tile txcard">
          <b className="txh">{income ? "Einnahmen von" : "Ausgaben bei"} {t.counterparty || title}</b>
          <svg className="txbars" viewBox="0 0 390 150" role="img" aria-label="Verlauf der letzten 13 Monate">
            {[0, 0.25, 0.5, 0.75, 1].map((f) => <line key={f} x1="0" x2="330" y1={10 + 110 * (1 - f)} y2={10 + 110 * (1 - f)} className="grid" />)}
            {[0, 0.5, 1].map((f) => <text key={f} x="386" y={14 + 110 * (1 - f)} textAnchor="end" className="ax">{fmtMoney(max * f).replace(/,00/, "")}</text>)}
            {vals.map((v, i) => { const h = (v / max) * 110; return <g key={i}><rect x={i * 25.4 + 4} y={120 - h} width="17" height={Math.max(h, v ? 2 : 0)} rx="3" className={months[i] === t.date.slice(0, 7) ? "cur" : ""}><title>{monthLabel(months[i])}: {fmtMoney(v)}</title></rect>
              <text x={i * 25.4 + 12.5} y="138" textAnchor="middle" className="ax">{"JFMAMJJASOND"[+months[i].slice(5) - 1]}</text></g>; })}
            <line x1="0" x2="330" y1={120 - (avg / max) * 110} y2={120 - (avg / max) * 110} className="avg" />
          </svg>
          <div className="txavg">Ø {fmtMoney(avg)} <small>/ Monat</small></div>
          <button className={"txlinkrow txhisttog" + (histOpen ? " open" : "")} aria-expanded={histOpen} onClick={() => setHistOpen(!histOpen)}>{histOpen ? "Buchungen ausblenden" : `Letzte Buchungen anzeigen (${same.length})`} <span className="chev">⌄</span></button>
          {histOpen && (() => { const hl = [...same].sort((a, b) => b.date.localeCompare(a.date) || (b.id > a.id ? 1 : -1)); return (
            <div className="txhist">
              {hl.slice(0, histN).map((x) => { const xd = x.docId && docs.find((d) => d.id === x.docId); return (
                <div key={x.id} className={"txhrow" + (x.id === t.id ? " cur" : "")} onClick={() => x.id !== t.id && onSwitch?.(x)}>
                  <span className="txhdate">{fmtDate(x.date)}</span>
                  <span className="grow one muted">{x.id === t.id ? "diese Buchung" : x.purpose || x.category}</span>
                  {xd ? <button className="txhdoc" title={`Beleg: ${xd.title}`} aria-label="Beleg ansehen" onClick={(e) => { e.stopPropagation(); setPrevDoc(xd); }}>📎</button> : <span className="txhdoc none" />}
                  <b className={x.amount > 0 ? "pos" : ""}>{fmtMoney(x.amount, x.currency)}</b>
                </div>); })}
              <div className="txhfoot">
                {hl.length > histN && <button className="link small" onClick={() => setHistN(histN + 15)}>15 weitere ({hl.length - histN})</button>}
                <span className="grow" />
                <button className="link small" onClick={() => { onSearch?.(t.counterparty || title); onClose(); }}>In der Liste anzeigen ›</button>
              </div>
            </div>); })()}
        </section>
      )}

      {qrOpen && createPortal(<CodeScanWin title="Kassenbon-QR scannen" onClose={() => setQrOpen(false)} onResult={(code) => onQr(code)} />, document.querySelector(".app") || document.body)}
      {ctPrev && ct && (() => { const cd = ctDates(ct), cdocs = (ct.docIds || []).map((id) => docs.find((d) => d.id === id)).filter(Boolean); return createPortal(
        <Win id="ctprev" onClose={() => setCtPrev(false)} dirty={false} small defW={560} className="txctprev">
          <div className="panelhead"><b className="clamp">📑 {ct.name || ct.provider}</b>
            <button className="iconbtn" title="Vertrag bearbeiten" aria-label="Vertrag bearbeiten" onClick={() => { ls.set("ctOpenReq", ct.id); goTab?.("vertraege"); setCtPrev(false); onClose(); }}><IcoEdit /></button><XBtn /></div>
          <section className="tile txcard">
            {[["Anbieter", ct.provider], ["Betrag", ct.amount ? `${fmtMoney(Number(ct.amount), ct.currency || "EUR")} · ${ct.interval || "monatlich"}` : ""], ["Kategorie", ct.cat], ["Kundennummer", ct.customerNo], ["Vertragsnummer", ct.contractNo],
              ["Beginn", ct.start && fmtDate(ct.start)], ["Läuft bis", cd.end && (cd.open ? "unbefristet" : fmtDate(cd.end))], ["Kündigen bis", cd.cancelBy && fmtDate(cd.cancelBy)], ["Bereich", ct.scope === "firma" ? "🏢 Firma" : "👤 Privat"], ["Status", ct.cancelledAt ? "gekündigt" : ct.inactive ? "inaktiv" : "aktiv"]]
              .filter(([, v]) => v).map(([k, v]) => <div key={k} className="txkv"><span>{k}</span><b>{v}</b></div>)}
            {ct.note && <div className="txkv col"><span>Notiz</span><p>{ct.note}</p></div>}
          </section>
          <h3 className="txsec">Dokumente zum Vertrag ({cdocs.length})</h3>
          {cdocs.length ? <div className="txctdocs">{cdocs.map((d) => (
            <div key={d.id} className="txlink" onClick={() => setPrevDoc(d)}><Thumb d={d} /><div className="grow"><b className="one">{d.title}</b><small className="muted block">{d.documentDate ? fmtDate(d.documentDate) : ""}{d.docType ? " · " + d.docType : ""}</small></div><span className="link detprevlink"><IcoEye /> Vorschau</span></div>))}</div>
            : <p className="muted small">Noch keine Dokumente mit diesem Vertrag verknüpft. Unter Verträge → Bearbeiten kannst du welche zuordnen.</p>}
          <button className="btn" style={{ marginTop: 12 }} onClick={() => { ls.set("ctOpenReq", ct.id); goTab?.("vertraege"); setCtPrev(false); onClose(); }}>In Verträgen öffnen ›</button>
        </Win>, document.querySelector(".app") || document.body); })()}
      {prevDoc && createPortal(
        <Win id="docprev" onClose={() => setPrevDoc(null)} dirty={false} className="docprevwin" fitDoc={prevDoc}>
          <div className="panelhead"><b className="clamp">{prevDoc.title}</b>
            <button className="iconbtn" title="Drucken" aria-label="Drucken" onClick={() => printDoc(prevDoc)}><IcoPrint /></button>
            <button className="iconbtn" title="Bearbeiten" aria-label="Bearbeiten" onClick={() => { const id = prevDoc.id; setPrevDoc(null); onOpen(id); }}><IcoEdit /></button>
            <XBtn /></div>
          <SidePreview key={prevDoc.id} d={prevDoc} noPrint />
        </Win>, document.querySelector(".app") || document.body)}
      <h3 className="txsec">Sonstiges</h3>
      <section className="tile txcard">
        <div className="txkv col"><span>Von</span>
          <div className="txlink" onClick={() => { onAccount?.(t.accountId); onClose(); }}>
            <span className="caticon" style={{ width: 40, height: 40, "--c": kindCol(acc?.kind || "bank") }}><Glyph e={kindIcon(acc?.kind || "bank")} /></span>
            <div className="grow"><b>{income ? (t.counterparty || "Absender") : accName(t.accountId)}</b><small className="muted block">{income ? fmtIban(t.iban) : fmtIban(acc?.iban)}</small></div>{!income && <span className="muted">›</span>}
          </div>
        </div>
        <div className="txkv col"><span>An</span>
          <div className="txlink plain" onClick={income ? () => { onAccount?.(t.accountId); onClose(); } : undefined}>
            {income ? <span className="caticon" style={{ width: 40, height: 40, "--c": kindCol(acc?.kind || "bank") }}><Glyph e={kindIcon(acc?.kind || "bank")} /></span> : <TxIcon t={t} size={40} />}
            <div className="grow"><b>{income ? accName(t.accountId) : t.counterparty || "–"}</b><small className="muted block">{income ? fmtIban(acc?.iban) : fmtIban(t.iban)}</small></div>
          </div>
        </div>
        {sepa.typ && <div className="txkv col"><span>Typ</span><b>{sepa.typ}</b></div>}
        {sepa.cred && <div className="txkv col"><span>Gläubiger-ID</span><b className="mono">{sepa.cred}</b></div>}
        {sepa.mref && <div className="txkv col"><span>Mandatsreferenz</span><b className="mono">{sepa.mref}</b></div>}
        {t.receiptQr?.register && <div className="txkv col"><span>Registrierkasse</span><b className="mono small">{t.receiptQr.register}{t.receiptQr.receiptNo ? " · Beleg " + t.receiptQr.receiptNo : ""}</b></div>}
      </section>

      <section className="tile txcard">
        <button className="txlinkrow red" onClick={async () => {
          if (!(await uiAsk(`Alle manuellen Änderungen an Buchungen von „${t.counterparty || title}“ zurücksetzen?\n\nKategorie, Name, Zweck, Datum, Symbol und die Regel „Immer so“ werden auf den Bankimport zurückgesetzt.`))) return;
          setCpIcon(key, null); resetCp?.(key, t.counterparty); onClose();
        }}>Manuelle Änderungen zurücksetzen</button>
        <small className="muted block" style={{ padding: "0 4px 6px" }}>Entfernt alle manuellen Änderungen an den Buchungen dieses Empfängers.</small>
        <button className="txlinkrow red" onClick={async () => (await uiAsk(t.manual ? "Buchung löschen?" : "Diese Buchung stammt aus einem Bankimport. Trotzdem löschen?\n(Beim nächsten Import desselben Zeitraums kann sie wieder erscheinen.)")) && (deleteTx(t), onClose())}>🗑 Buchung löschen</button>
      </section>
    </Win>
  );
}
const SCOPE_COL = { firma: [245, 158, 11], privat: [100, 181, 246], unklar: [229, 115, 115] };
const dayDiff = (a, b) => Math.round((new Date(a) - new Date(b)) / 864e5);
const stmtTitle = (accName, from, to) => `Kontoauszug ${accName} ${from && to ? (from.slice(0, 7) === to.slice(0, 7) ? monthLabel(from.slice(0, 7)) : fmtDate(from) + " – " + fmtDate(to)) : ""}`.trim();
const monthsBetween = (from, to) => (from && to ? monthsRange(from.slice(0, 7), to.slice(0, 7)) : []);
// Auszugszeilen den Buchungen der App zuordnen (gleicher Betrag, Datum ± 4 Tage)
function matchStmtLines(lines, txs, accountId) {
  const used = new Set(), pool = txs.filter((t) => t.kind !== "broker" && (!accountId || t.accountId === accountId));
  return lines.map((l) => {
    const c = pool.filter((t) => !used.has(t.id) && Math.abs(t.amount - l.amount) < 0.005 && Math.abs(dayDiff(t.date, l.date)) <= 4)
      .sort((a, b) => Math.abs(dayDiff(a.date, l.date)) - Math.abs(dayDiff(b.date, l.date)))[0];
    if (c) used.add(c.id);
    return { ...l, txId: c?.id || null };
  });
}
// Position jeder Zeile im PDF suchen (nur PDFs mit Textebene) → box in Seitenanteilen
async function stmtLayout(blob, lines) {
  if (blob.type !== "application/pdf") return lines;
  try {
    const pdf = await (await loadPdfjs()).getDocument({ data: await blob.arrayBuffer() }).promise;
    const pages = [];
    for (let p = 1; p <= Math.min(pdf.numPages, 40); p++) {
      const pg = await pdf.getPage(p), vp = pg.getViewport({ scale: 1 }), tc = await pg.getTextContent();
      const its = tc.items.filter((i) => i.str && i.str.trim()).map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], h: Math.abs(i.transform[3]) || 9, w: i.width || 0 }));
      const rows = [];
      for (const it of its.sort((a, b) => b.y - a.y || a.x - b.x)) {
        const r = rows.find((r) => Math.abs(r.y - it.y) < Math.max(2.5, it.h * 0.35));
        if (r) { r.items.push(it); r.h = Math.max(r.h, it.h); } else rows.push({ y: it.y, h: it.h, items: [it] });
      }
      rows.forEach((r) => { r.items.sort((a, b) => a.x - b.x); r.text = r.items.map((i) => i.s).join(" ").replace(/\s+/g, " "); r.x0 = Math.min(...r.items.map((i) => i.x)); r.x1 = Math.max(...r.items.map((i) => i.x + i.w)); });
      rows.sort((a, b) => b.y - a.y);
      pages.push({ W: vp.width, H: vp.height, rows });
    }
    const AMT = /\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+,\d{2}/;
    const taken = new Set();
    return lines.map((l) => {
      const a = Math.abs(l.amount), v1 = a.toLocaleString("de-AT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), v2 = v1.replace(/[.\s ]/g, "");
      const [y, m, d] = (l.date || "").split("-"), dts = [`${d}.${m}.`, `${d}.${m}`, `${d}${m}`, `${d}/${m}`];
      let best = null;
      pages.forEach((pg, pi) => pg.rows.forEach((r, ri) => {
        if (taken.has(pi + ":" + ri)) return;
        const tx = r.text, flat = tx.replace(/[.\s ]/g, "");
        if (!(tx.includes(v1) || flat.includes(v2))) return;
        const s = 1 + (dts.some((x) => tx.includes(x)) ? 2 : 0) + (l.counterparty && norm(tx).includes(norm(l.counterparty).split(" ")[0] || "#") ? 1 : 0);
        if (!best || s > best.s) best = { s, pi, ri };
      }));
      if (!best) return l;
      taken.add(best.pi + ":" + best.ri);
      const pg = pages[best.pi], r0 = pg.rows[best.ri];
      let last = r0, x0 = r0.x0, x1 = r0.x1;
      // Folgezeilen (Verwendungszweck) dazunehmen, bis zur nächsten Buchung
      for (let k = best.ri + 1; k < Math.min(pg.rows.length, best.ri + 4); k++) {
        const r = pg.rows[k];
        if (AMT.test(r.text) || /^\s*\d{2}\.\d{2}/.test(r.text) || last.y - r.y > last.h * 2.4) break;
        last = r; x0 = Math.min(x0, r.x0); x1 = Math.max(x1, r.x1);
      }
      const top = r0.y + r0.h * 1.05, bot = last.y - last.h * 0.35;
      const margin = Math.min(...pg.rows.map((r) => r.x0)), right = Math.max(...pg.rows.map((r) => r.x1));
      return { ...l, box: { p: best.pi, t: Math.max(0, 1 - top / pg.H), b: Math.min(1, 1 - bot / pg.H), l: Math.max(0, (Math.min(x0, margin) - 3) / pg.W), r: Math.min(1, (right + 3) / pg.W) } };
    });
  } catch { return lines; }
}
async function stmtAutoBelege(rows, docs, txs, onlyFirma = true) {
  let done = 0, sugg = 0; const used = new Set(txs.filter((x) => x.docId).map((x) => x.docId));
  for (const r of rows) {
    if (!r.t || r.beleg || r.amount >= 0 || (onlyFirma && r.scope !== "firma")) continue;
    const c = belegCands(r.t, docs, txs).filter((x) => !used.has(x.d.id));
    if (!c.length) continue;
    if (c[0].sc >= 80 && (!c[1] || c[1].sc <= c[0].sc - 20)) { await belegUi?.link(r.t.id, c[0].d.id); used.add(c[0].d.id); done++; } else if (c[0].sc >= 40) sugg++;
  }
  return { done, sugg };
}
// markierter Auszug + alle zugeordneten Belege als ein PDF (für den Steuerberater-Ordner)
async function stmtWithBelege(doc, blob, txs, accounts, docs) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const out = await PDFDocument.create(), font = await out.embedFont(StandardFonts.Helvetica), bold = await out.embedFont(StandardFonts.HelveticaBold);
  const add = async (b) => { const src = await PDFDocument.load(await b.arrayBuffer(), { ignoreEncryption: true }); (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p)); };
  await add(await stmtMarkedPdf(doc, blob, txs, accounts, docs));
  const rows = stmtRows(doc, txs, accounts, docs).filter((r) => r.t?.docId);
  let n = 0;
  for (const r of rows) {
    const d = docs.find((x) => x.id === r.t.docId); const f = d && await db.getFile(d.id).catch(() => null); if (!f) continue;
    n++; const label = pdfSafe(`Beleg ${n} zu ${fmtDate(r.date)} · ${r.cp || r.purpose || ""} · ${fmtMoney(r.amount)}${r.scope === "firma" ? " · Firma" : ""}`).slice(0, 120);
    const first = out.getPageCount();
    try {
      if (f.type === "application/pdf") await add(f);
      else { const img = f.type === "image/png" ? await out.embedPng(await f.arrayBuffer()) : await out.embedJpg(await f.arrayBuffer()); const sc = Math.min(535 / img.width, 760 / img.height), pg = out.addPage([595, 842]); pg.drawImage(img, { x: (595 - img.width * sc) / 2, y: 40 + (760 - img.height * sc) / 2, width: img.width * sc, height: img.height * sc }); }
    } catch { continue; }
    const pg = out.getPage(first), { width: W, height: H } = pg.getSize();
    pg.drawRectangle({ x: 0, y: H - 16, width: W, height: 16, color: rgb(1, 1, 1), opacity: 0.9 });
    pg.drawText(label, { x: 10, y: H - 11.5, size: 7.5, font: bold, color: rgb(0.2, 0.2, 0.25) });
  }
  return { blob: new Blob([await out.save()], { type: "application/pdf" }), n };
}
function StmtWin({ doc, txs, accounts, docs, saveDoc, updateTx, updateTxs, openTx, notify, token, onClose, onOpenDoc }) {
  const [belegRow, setBelegRow] = useState(null), [dropRow, setDropRow] = useState(null);
  const [pages, setPages] = useState(null), [view, setView] = useState("beides"), [hi, setHi] = useState(null), [busy, setBusy] = useState(false);
  const mob = useMobileBeta();
  const blobRef = useRef(null);
  // v0.99.26: Zoom im PDF (Variante aus den Einstellungen) + Lupe
  const [zui] = useFlag("stmtZoomUi", "leiste");
  const [zoom, setZoom0] = useLsState("stmtZoom", 1), [lupeOn, setLupeOn] = useLsState("stmtLupe2", false), [lens, setLens] = useState(null);
  const paneRef = useRef(null);
  const canHover = typeof matchMedia !== "undefined" && matchMedia("(hover:hover) and (pointer:fine)").matches;
  const setZoom = (z, at) => {
    const el = paneRef.current, nz = Math.round(Math.max(0.5, Math.min(4, z)) * 100) / 100;
    if (el) { const r = el.getBoundingClientRect(), ax = at ? at.x - r.left : el.clientWidth / 2, ay = at ? at.y - r.top : el.clientHeight / 2;
      const fx = (el.scrollLeft + ax) / el.scrollWidth, fy = (el.scrollTop + ay) / el.scrollHeight;
      requestAnimationFrame(() => { el.scrollLeft = fx * el.scrollWidth - ax; el.scrollTop = fy * el.scrollHeight - ay; }); }
    setZoom0(nz);
  };
  const zRef = useRef(zoom); zRef.current = zoom;
  const setZoomRef = useRef(setZoom); setZoomRef.current = setZoom;
  useEffect(() => { const el = paneRef.current; if (!el) return;
    const w = (e) => {
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); setZoomRef.current(zRef.current * (e.deltaY < 0 ? 1.1 : 1 / 1.1), { x: e.clientX, y: e.clientY }); return; }
      // Shift + Mausrad = seitlich scrollen (auch wo der Browser das nicht selbst macht)
      if (e.shiftKey && !e.deltaX && el.scrollWidth > el.clientWidth) { e.preventDefault(); el.scrollLeft += e.deltaY; }
    };
    // v0.99.27: mit gedrückter Maus ziehen = verschieben (wenn gezoomt)
    let pan = null;
    const down = (e) => { if (e.pointerType !== "mouse" || e.button !== 0 || el.scrollWidth <= el.clientWidth + 2 && el.scrollHeight <= el.clientHeight + 2) return;
      pan = { x: e.clientX, y: e.clientY, l: el.scrollLeft, t: el.scrollTop, moved: false }; };
    const move = (e) => { if (!pan) return; const dx = e.clientX - pan.x, dy = e.clientY - pan.y;
      if (!pan.moved && Math.hypot(dx, dy) < 5) return; if (!pan.moved) { pan.moved = true; el.classList.add("panning"); setLens(null); }
      el.scrollLeft = pan.l - dx; el.scrollTop = pan.t - dy; e.preventDefault(); };
    const up = () => { if (!pan) return; const m = pan.moved; pan = null; el.classList.remove("panning");
      if (m) { const eat = (ev) => { ev.stopPropagation(); ev.preventDefault(); }; el.addEventListener("click", eat, { capture: true, once: true }); setTimeout(() => el.removeEventListener("click", eat, { capture: true }), 50); } };
    el.addEventListener("wheel", w, { passive: false }); el.addEventListener("pointerdown", down); addEventListener("pointermove", move); addEventListener("pointerup", up);
    return () => { el.removeEventListener("wheel", w); el.removeEventListener("pointerdown", down); removeEventListener("pointermove", move); removeEventListener("pointerup", up); }; }, [view, mob, !!pages]);
  const zctl = (cls) => (<div className={"stmtzoom " + cls} onClick={(e) => e.stopPropagation()}>
    <button type="button" title="Verkleinern" aria-label="Verkleinern" onClick={() => setZoom(zoom - 0.25)}>−</button>
    <button type="button" className="zval" title="Auf Breite" onClick={() => setZoom(1)}>{Math.round(zoom * 100)} %</button>
    <button type="button" title="Vergrößern" aria-label="Vergrößern" onClick={() => setZoom(zoom + 0.25)}>＋</button>
    {cls === "inbar" && <button type="button" className="zfit" title="An Breite anpassen" onClick={() => setZoom(1)}>Breite</button>}
    {false && <button type="button" className={"zlupe" + (lupeOn ? " on" : "")} title={lupeOn ? "Lupe aus" : "Lupe ein"} aria-label="Lupe" onClick={() => { setLupeOn(!lupeOn); setLens(null); }}>🔍</button>}
  </div>);
  const lensMove = (e, p, src) => { if (!lupeOn || !canHover || e.buttons) return; const img = e.currentTarget.querySelector("img"); if (!img) return; const r = img.getBoundingClientRect();
    setLens({ p, src, x: e.clientX, y: e.clientY, rx: (e.clientX - r.left) / r.width, ry: (e.clientY - r.top) / r.height, w: r.width, h: r.height }); };
  useEffect(() => { let dead = false; db.getFile(doc.id).then(async (b) => { blobRef.current = b; if (!b) return setPages([]); const p = await blobToImages(b, Math.min(2400, Math.round(1000 * (window.devicePixelRatio || 1)))); if (!dead) setPages(p); }).catch(() => setPages([])); return () => { dead = true; }; }, [doc.id]);
  const rows = stmtRows(doc, txs, accounts, docs);
  const acc = accounts.find((a) => a.id === doc.stmt.accountId);
  const setScope = async (r, scope) => {
    if (r.t) await updateTx({ ...r.t, scope, scopeSrc: undefined });
    else await saveDoc({ ...doc, stmt: { ...doc.stmt, lines: doc.stmt.lines.map((l, i) => (i === r.i ? { ...l, scope, scopeSrc: undefined } : l)) } });
  };
  const cycle = (r) => setScope(r, r.scope === "firma" ? "privat" : r.scope === "privat" ? "unklar" : "firma");
  const cnt = (sc) => rows.filter((r) => r.scope === sc).length;
  const noBeleg = rows.filter((r) => r.scope === "firma" && r.amount < 0 && !r.beleg).length, noTx = rows.filter((r) => !r.t).length;
  async function reMatch() {
    setBusy(true);
    try {
      let lines = matchStmtLines(doc.stmt.lines.map(({ txId, ...l }) => l), txs, doc.stmt.accountId);
      if (blobRef.current && !lines.some((l) => l.box)) lines = await stmtLayout(blobRef.current, lines);
      await saveDoc({ ...doc, stmt: { ...doc.stmt, lines } }); notify?.(`${lines.filter((l) => l.txId).length} von ${lines.length} Zeilen einer Buchung zugeordnet`);
    } finally { setBusy(false); }
  }
  async function reAi() {
    setBusy(true);
    try {
      const open = rows.filter((r) => !(r.t?.scope && !r.t.scopeSrc));
      const res = await classifyItems(open.map((r) => ({ i: r.i, date: r.date, amount: r.amount, counterparty: r.cp, purpose: r.purpose, category: r.t?.category || "", account: acc?.name || "", accountUse: acc?.use || "" })), token);
      const upd = open.filter((r) => r.t && res[r.i]).map((r) => ({ ...r.t, scope: res[r.i].scope, scopeSrc: "ki", scopeWhy: res[r.i].reason || undefined }));
      if (upd.length) await updateTxs(upd);
      const n = open.filter((r) => res[r.i]).length;
      const lines = doc.stmt.lines.map((l, i) => (res[i] && !l.txId ? { ...l, scope: res[i].scope, scopeSrc: "ki", reason: res[i].reason || "" } : l));
      await saveDoc({ ...doc, stmt: { ...doc.stmt, lines, aiAt: new Date().toISOString() } });
      notify?.(`KI hat ${n} Zeilen eingeschätzt – manuell gesetzte bleiben unverändert`);
    } catch (e) { notify?.("KI-Zuordnung nicht möglich: " + e.message); }
    finally { setBusy(false); }
  }
  async function exportPdf(share) {
    setBusy(true);
    try { const b = await stmtMarkedPdf(doc, blobRef.current, txs, accounts, docs); const name = (doc.title || "Kontoauszug").replace(/[\\/:*?"<>|]/g, "-") + " markiert.pdf";
      if (share === "print") { notify?.("Druck wird vorbereitet …"); await printBlobs([b], doc.title); } else share ? sharePdf(b, name, doc.title) : saveBlob(b, name); }
    catch (e) { notify?.("Export fehlgeschlagen: " + e.message); } finally { setBusy(false); }
  }
  async function withBelege() {
    setBusy(true);
    try { const { blob, n } = await stmtWithBelege(doc, blobRef.current, txs, accounts, docs); const name = (doc.title || "Kontoauszug").replace(/[\\/:*?"<>|]/g, "-") + " mit Belegen.pdf";
      notify?.(`${n} Beleg${n === 1 ? "" : "e"} angehängt`); await openPdf(blob, name, (doc.title || "Kontoauszug") + " · mit Belegen", "", { stay: true }); }
    catch (e) { notify?.("Fehlgeschlagen: " + e.message); } finally { setBusy(false); }
  }
  async function autoBelege() {
    setBusy(true);
    try { const { done, sugg } = await stmtAutoBelege(rows, docs, txs); notify?.(done ? `${done} Beleg${done === 1 ? "" : "e"} automatisch zugeordnet${sugg ? ` · bei ${sugg} weiteren gibt es Vorschläge („Beleg fehlt“ antippen)` : ""}` : sugg ? `Keine eindeutigen Treffer – bei ${sugg} Zeilen gibt es Vorschläge („Beleg fehlt“ antippen)` : "Keine passenden Belege gefunden"); }
    finally { setBusy(false); }
  }
  const showPdf = view !== "liste", showList = view !== "pdf";
  // v0.99.57: PDF und Liste gekoppelt scrollen + Liste folgt der Markierung im PDF (Schalter „Gekoppelt“)
  const [linkOn, setLinkOn] = useLsState("stmtLink", true), listRef = useRef(null), syncLock = useRef({ src: null, t: 0 });
  const twoPane = showPdf && showList && !mob;
  const anchors = () => { const pane = paneRef.current, lst = listRef.current; if (!pane || !lst) return null;
    const pr = pane.getBoundingClientRect(), lr = lst.getBoundingClientRect(), a = [];
    for (const r of rows) { if (!r.box) continue; const b = document.getElementById(`stmtbox-${doc.id}-${r.i}`), w = document.getElementById(`stmtrow-${doc.id}-${r.i}`); if (!b || !w) continue;
      a.push([b.getBoundingClientRect().top - pr.top + pane.scrollTop, w.getBoundingClientRect().top - lr.top + lst.scrollTop]); }
    return a.sort((x, y) => x[0] - y[0]); };
  const mapPos = (a, v, from) => { const to = 1 - from; if (!a.length) return null; if (v <= a[0][from]) return Math.max(0, a[0][to] - (a[0][from] - v) * (a[0][to] / Math.max(1, a[0][from])));
    for (let k = 0; k < a.length - 1; k++) if (v < a[k + 1][from]) { const f = (v - a[k][from]) / Math.max(1, a[k + 1][from] - a[k][from]); return a[k][to] + f * (a[k + 1][to] - a[k][to]); }
    return a[a.length - 1][to] + (v - a[a.length - 1][from]); };
  const syncFrom = (src) => { if (!linkOn || !twoPane) return; const L = syncLock.current, now = performance.now(); if (L.src && L.src !== src && now - L.t < 150) return;
    const pane = paneRef.current, lst = listRef.current, a = anchors(); if (!a?.length) return;
    const fromEl = src === "pdf" ? pane : lst, toEl = src === "pdf" ? lst : pane;
    // Bezugslinie wandert mit dem Fortschritt von oben (0 %) nach unten (100 %) – so erreichen beide Seiten gemeinsam Anfang und Ende
    const prog = Math.min(1, Math.max(0, fromEl.scrollTop / Math.max(1, fromEl.scrollHeight - fromEl.clientHeight)));
    const v = mapPos(a, fromEl.scrollTop + 8 + prog * (fromEl.clientHeight - 16), src === "pdf" ? 0 : 1); if (v == null) return;
    syncLock.current = { src, t: now }; toEl.scrollTop = Math.max(0, v - 8 - prog * (toEl.clientHeight - 16)); };
  const followHi = (r) => { if (!linkOn || !twoPane) return; const w = document.getElementById(`stmtrow-${doc.id}-${r.i}`), lst = listRef.current; if (!w || !lst) return;
    const wr = w.getBoundingClientRect(), lr = lst.getBoundingClientRect(); if (wr.top >= lr.top && wr.bottom <= lr.bottom) return;
    syncLock.current = { src: "pdf", t: performance.now() + 400 }; lst.scrollTo({ top: lst.scrollTop + wr.top - lr.top - (lr.height - wr.height) / 2, behavior: "smooth" }); };

  const list = (
    <div className="stmtlist" ref={listRef} onScroll={() => syncFrom("list")}>
      {rows.map((r) => (
        <div key={r.i} id={`stmtrow-${doc.id}-${r.i}`} className={"stmtrow sc-" + r.scope + (hi === r.i ? " hi" : "") + (dropRow === r.i ? " sbdrop" : "")} onMouseEnter={() => setHi(r.i)} onMouseLeave={() => setHi(null)}
          onDragOver={(e) => { if (!r.t || !e.dataTransfer?.types?.includes("Files")) return; e.preventDefault(); setDropRow(r.i); }} onDragLeave={() => setDropRow((x) => (x === r.i ? null : x))}
          onDrop={(e) => { if (!r.t) return; e.preventDefault(); setDropRow(null); const f = [...(e.dataTransfer?.files || [])].find((x) => isDocFile(x)); if (f) { belegUi?.upload(r.t.id, f); notify?.("Beleg wird hochgeladen und zugeordnet …"); } }}
          onClick={() => { setHi(r.i); if (r.box && showPdf) document.getElementById(`stmtbox-${doc.id}-${r.i}`)?.scrollIntoView({ block: "center", behavior: "smooth" }); }}>
          <div className="grow">
            <b className="one">{r.cp || r.purpose || "Buchung"}</b>
            <small className="muted block one">{fmtDate(r.date)}{r.purpose && r.cp ? " · " + r.purpose : ""}</small>
            <div className="stmtflags">
              {r.t ? <span className="stpill st-paid" title="In den Konten vorhanden">✓ Buchung</span> : <span className="stpill st-draft">keine Buchung</span>}
              {r.beleg ? <button type="button" className="stpill st-paid sbpill" title={"Beleg ansehen: " + r.belegTitle} onClick={(e) => { e.stopPropagation(); onOpenDoc?.(r.t.docId); }}>📎 {r.belegTitle ? r.belegTitle.slice(0, 26) : "Beleg"}</button>
                : r.t && r.amount < 0 ? <button type="button" className={"stpill sbpill " + (r.scope === "firma" ? "st-over" : "st-draft")} title="Beleg zuordnen oder hochladen" onClick={(e) => { e.stopPropagation(); setBelegRow({ ...r, _k: Date.now() }); }}>{r.scope === "firma" ? "Beleg fehlt · zuordnen" : "📎 Beleg zuordnen"}</button> : null}
              {r.t?.ask && <span className={"stpill " + (r.t.ask.state === "geklärt" ? "st-paid" : "st-open")}>❓ Frage</span>}
              {r.src && <small className="muted">{r.src}</small>}
              {r.reason && <small className="muted one">· {r.reason}</small>}
            </div>
          </div>
          <div className="stmtright">
            <b className={r.amount > 0 ? "pos" : ""}>{fmtMoney(r.amount)}</b>
            <div className="row stmtctl"><ScopePick scope={r.scope} onPick={(k) => setScope(r, k)} onSplit={r.t ? () => openTx(r.t) : null} />
              <MoreMenu items={[r.t && r.amount < 0 && { icon: "📎", title: r.beleg ? "Beleg ändern" : "Beleg zuordnen", run: () => setBelegRow({ ...r, _k: Date.now() }) }, r.t && { icon: "↗", title: "Buchung öffnen", run: () => openTx(r.t) }, r.box && { icon: "📍", title: "Im PDF zeigen", run: () => { setHi(r.i); document.getElementById(`stmtbox-${doc.id}-${r.i}`)?.scrollIntoView({ block: "center", behavior: "smooth" }); } }]} /></div>
          </div>
        </div>
      ))}
      {!rows.length && <MEmpty>Keine Zeilen erkannt.</MEmpty>}
    </div>
  );
  return createPortal(<>
    <Win id="stmt" onClose={onClose} dirty={false} defW={1100} className="stmtwin" stay>
      <div className="stmtsticky">
      <div className="panelhead"><b className="clamp">{doc.title}</b>
        <div className="dactions stmtheadacts">
          <button type="button" title="Markierten Auszug drucken" aria-label="Drucken" disabled={busy} onClick={() => exportPdf("print")}><IcoPrint /></button>
          <button type="button" title="Markierten Auszug teilen" aria-label="Teilen" disabled={busy} onClick={() => exportPdf(true)}><IcoShare /></button>
          <button type="button" title="Markierten Auszug speichern (PDF)" aria-label="Speichern" disabled={busy} onClick={() => exportPdf(false)}><Ico d={<><path d="M12 3v12" /><path d="M7 10l5 5 5-5" /><path d="M5 21h14" /></>} /></button>
          <button type="button" title="Auszug + alle zugeordneten Belege als ein PDF" aria-label="Auszug mit Belegen" disabled={busy} onClick={withBelege}><Ico d={<><path d="M21.4 11.6 12.5 20.5a5 5 0 0 1-7-7l9-9a3.3 3.3 0 0 1 4.7 4.7l-9 9a1.7 1.7 0 0 1-2.4-2.4l8.3-8.3" /></>} /></button>
        </div>
        <XBtn /></div>
      <div className="stmtbar">
        <span className="stpill sc-firma">🏢 {cnt("firma")} Firma</span><span className="stpill sc-privat">👤 {cnt("privat")} Privat</span><span className="stpill sc-unklar">❓ {cnt("unklar")} unklar</span>
        {noBeleg > 0 && <span className="stpill st-over">{noBeleg} Beleg fehlt</span>}
        {noTx > 0 && <span className="stpill st-draft">{noTx} ohne Buchung</span>}
        <span className="grow" />
        <div className="seg">{[["pdf", "PDF"], ["beides", "Beides"], ["liste", "Liste"]].filter(([k]) => !mob || k !== "beides").map(([k, l]) => <button key={k} className={(mob && view === "beides" ? k === "liste" : view === k) ? "on" : ""} onClick={() => setView(k)}>{l}</button>)}</div>
        {twoPane && <button type="button" className={"btn sm stmtlink" + (linkOn ? " on" : "")} aria-pressed={linkOn} title={linkOn ? "PDF und Liste scrollen gemeinsam – tippen zum Entkoppeln" : "PDF und Liste gemeinsam scrollen"} onClick={() => setLinkOn(!linkOn)}>🔗 {linkOn ? "Gekoppelt" : "Entkoppelt"}</button>}
        <button className="btn sm" disabled={busy} onClick={reAi}>{busy ? "…" : "✨ KI neu prüfen"}</button>
        {zui !== "schwebend" && showPdf && !(mob && view === "beides") && zctl("inbar")}
        {canHover && <button type="button" className={"btn sm lupetog" + (lupeOn && showPdf ? " on" : "")} aria-pressed={lupeOn} disabled={!showPdf} title={!showPdf ? "Lupe nur in der Ansicht PDF oder Beides" : lupeOn ? "Lupe ausschalten" : "Lupe einschalten"} onClick={() => { setLupeOn(!lupeOn); setLens(null); }}>🔍 Lupe {lupeOn ? "ein" : "aus"}</button>}
        {noBeleg > 0 && <button className="btn sm" disabled={busy} onClick={autoBelege} title="Passende Dokumente automatisch den Buchungen zuordnen">📎 Belege zuordnen</button>}
        <button className="btn sm" disabled={busy} onClick={reMatch} title="Zeilen erneut mit den Buchungen abgleichen">⇄ Abgleichen</button>
      </div>
      </div>
      <div className={"stmtbody" + (showPdf && showList && !mob ? " two" : "")}>
        {showPdf && !(mob && view === "beides") && (
          <div className="stmtpdfwrap">
          <div className={"stmtpdf" + (zoom > 1 ? " zoomed" : "")} ref={paneRef} onMouseLeave={() => setLens(null)} onScroll={() => syncFrom("pdf")}>
            <div className="stmtzoomin" style={{ width: zoom * 100 + "%" }}>
            {!pages && <div className="dpload">Auszug wird geladen …</div>}
            {pages?.map((src, p) => (
              <div key={p} className="stmtpage" onMouseMove={(e) => lensMove(e, p, src)}>
                <img src={src} alt={`Seite ${p + 1}`} draggable={false} />
                {rows.filter((r) => r.box?.p === p).map((r) => (
                  <button key={r.i} id={`stmtbox-${doc.id}-${r.i}`} className={"stmtbox sc-" + r.scope + (hi === r.i ? " hi" : "")} title={`${r.cp} ${fmtMoney(r.amount)} – ${r.label} (antippen zum Wechseln)`}
                    style={{ top: r.box.t * 100 + "%", height: (r.box.b - r.box.t) * 100 + "%", left: r.box.l * 100 + "%", width: (r.box.r - r.box.l) * 100 + "%" }}
                    onMouseEnter={() => { setHi(r.i); followHi(r); }} onMouseLeave={() => setHi(null)} onClick={() => { cycle(r); followHi(r); }} />
                ))}
              </div>
            ))}
            {pages && !rows.some((r) => r.box) && <p className="muted small center-text">Die Zeilen konnten im PDF nicht gefunden werden (z. B. eingescannter Auszug). Die Liste und der Export funktionieren trotzdem.</p>}
            </div>
          </div>
          {zui === "schwebend" && zctl("float")}
          {lens && <div className="stmtlens" style={{ left: lens.x - 160, top: lens.y - 120, backgroundImage: `url(${lens.src})`, backgroundSize: `${lens.w * 2.4}px ${lens.h * 2.4}px`,
            backgroundPosition: `${-(lens.rx * lens.w * 2.4 - 160)}px ${-(lens.ry * lens.h * 2.4 - 45)}px` }} />}
          </div>
        )}
        {(showList || (mob && view === "beides")) && list}
      </div>
      <small className="muted stmtfoot">Farbe antippen wechselt Firma → Privat → Unklar. Änderungen gelten auch für die Buchung in den Konten.</small>
    </Win>
    {belegRow && <StmtBelegWin key={belegRow._k} r={belegRow} docs={docs} txs={txs} onClose={() => setBelegRow(null)} onOpenDoc={onOpenDoc} />}
    </>, document.querySelector(".app") || document.body);
}
function StmtImportWin({ file, accounts, txs, getTxs, importTxs, saveDoc, updateTxs, categories, token, notify, onDone, onClose, existing, left }) {
  const [st, setSt] = useState({ step: "read" }), [accId, setAccId] = useState(""), [addMissing, setAddMissing] = useState(true), [useAi, setUseAi] = useState(true);
  const bankAccs = accounts.filter((a) => !["cash", "broker"].includes(a.kind));
  const blobRef = useRef(null);
  useEffect(() => { (async () => {
    try {
      let blob = file.type === "application/pdf" ? file : await prepareFile(file);
      blobRef.current = blob;
      let send = blob;
      if (send.type === "application/pdf" && send.size > 3.6 * 1024 * 1024) send = await shrinkPdf(send, 3.6 * 1024 * 1024, 25);
      const r = await fetch("/api/statement", { method: "POST", headers: { "content-type": "application/json", "x-app-token": token || "" }, body: JSON.stringify({ data: await blobToBase64(send), mediaType: send.type || "application/pdf" }) });
      const j = await r.json().catch(() => ({ error: "HTTP " + r.status }));
      if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
      const lines = (j.transactions || []).filter((t) => t.kind !== "broker" && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && typeof t.amount === "number")
        .map((t) => ({ date: t.date, amount: Math.round(t.amount * 100) / 100, counterparty: t.counterparty || "", purpose: t.purpose || "", iban: (t.iban || "").replace(/\s/g, "") }))
        .sort((a, b) => a.date.localeCompare(b.date));
      if (!lines.length) throw new Error("Im Auszug wurden keine Buchungen gefunden");
      const iban = (j.account_iban || "").replace(/\s/g, "");
      const guess = bankAccs.find((a) => iban && a.iban && a.iban === iban) || bankAccs.find((a) => j.institution && norm(a.name).includes(norm(j.institution).split(" ")[0]))
        || [...bankAccs].map((a) => ({ a, n: matchStmtLines(lines, txs, a.id).filter((l) => l.txId).length })).sort((x, y) => y.n - x.n)[0]?.a;
      setAccId(guess?.id || bankAccs[0]?.id || "");
      setSt({ step: "review", lines, inst: j.institution || "", iban });
    } catch (e) { setSt({ step: "error", err: e.message }); }
  })(); }, []);
  const matched = st.lines && accId ? matchStmtLines(st.lines, txs, accId) : [];
  const missing = matched.filter((l) => !l.txId);
  async function run() {
    setSt((s) => ({ ...s, step: "work", msg: "Gleiche mit den Konten ab …" }));
    try {
      const acc = accounts.find((a) => a.id === accId);
      if (addMissing && missing.length) await importTxs(accId, missing.map(({ txId, ...l }) => ({ ...l, currency: "EUR", kind: "bank", bookingText: "", fromStmt: true })));
      await new Promise((r) => setTimeout(r, 60));
      const all = getTxs();
      let lines = matchStmtLines(st.lines, all, accId);
      setSt((s) => ({ ...s, msg: "Suche die Zeilen im PDF …" }));
      lines = await stmtLayout(blobRef.current, lines);
      const tm = new Map(all.map((t) => [t.id, t]));
      if (useAi) {
        setSt((s) => ({ ...s, msg: "KI markiert Firmenausgaben …" }));
        try {
          const res = await classifyItems(lines.map((l, i) => ({ i, date: l.date, amount: l.amount, counterparty: l.counterparty, purpose: l.purpose, category: tm.get(l.txId)?.category || "", account: acc?.name || "", accountUse: acc?.use || "" })), token);
          lines = lines.map((l, i) => (res[i] ? { ...l, scope: res[i].scope, scopeSrc: "ki", reason: res[i].reason || "" } : l));
        } catch (e) { notify?.("KI-Zuordnung nicht möglich (" + e.message + ") – Zuordnung nach Konto-Verwendung"); }
      }
      // KI-Ergebnis auf Buchungen übertragen, die noch nicht selbst zugeordnet sind
      const upd = lines.filter((l) => l.txId && l.scope && !(tm.get(l.txId)?.scope && !tm.get(l.txId)?.scopeSrc)).map((l) => ({ ...tm.get(l.txId), scope: l.scope, scopeSrc: "ki", scopeWhy: l.reason || undefined }));
      if (upd.length) await updateTxs(upd);
      const from = lines[0].date, to = lines[lines.length - 1].date, blob = blobRef.current, id = existing?.id || uid();
      const cat = categories.find((c) => /kontoausz/i.test(c)) || categories.find((c) => /bank|konto/i.test(c)) || "Sonstiges";
      const doc = { id, createdAt: new Date().toISOString(), fileName: file.name, mimeType: blob.type, size: blob.size, title: stmtTitle(acc?.name || st.inst || "Konto", from, to), category: cat, docType: "Kontoauszug",
        tags: ["kontoauszug"], deadlines: [], sender: st.inst || acc?.name || "", documentDate: to, amount: null, direction: "keine", paid: false, notes: "", status: "done", scope: acc?.use === "firma" ? "firma" : "privat",
        summary: `Kontoauszug ${acc?.name || ""} mit ${lines.length} Buchungen`, stmt: { accountId: accId, from, to, months: monthsBetween(from, to), lines, at: new Date().toISOString() } };
      if (existing) {   // v1.0.28: das vorhandene Dokument wird zum Kontoauszug – Datei, Notizen, eigene Angaben bleiben
        Object.assign(doc, { ...existing, title: doc.title, docType: "Kontoauszug", category: existing.category || doc.category, tags: [...new Set([...(existing.tags || []), "kontoauszug"])],
          sender: existing.sender || doc.sender, documentDate: to, amount: null, direction: "keine", scope: doc.scope, summary: existing.summary || doc.summary, stmt: doc.stmt, status: "done" });
      } else {
        try { doc.thumb = await makeThumb(blob); } catch {}
        doc.fileHash = file.__hash || (await sha256Hex(file)); doc.blobHash = blob === file ? doc.fileHash : await sha256Hex(blob);
      }
      // v0.99.49: gleiches Konto + gleicher Zeitraum schon abgelegt?
      const sd = dupCfgGet().stmtMode !== "keep" ? findStmtDup(accId, from, to, existing?.id) : null;
      if (sd) {
        const act = dupCfgGet().stmtMode === "skip" ? "skip" : (await dupCtx.ask({ kind: "stmtPeriod", existing: sd, acc: acc?.name || "Konto", from, to })).act;
        if (act === "skip") {
          if (existing) { await saveDoc({ ...existing, deletedAt: new Date().toISOString() }); notify?.("Diesen Auszug gab es schon – Buchungen abgeglichen, doppelte Datei in den Papierkorb"); }
          else notify?.("Buchungen abgeglichen – PDF nicht nochmal abgelegt");
          onDone(sd); return; }
        if (act === "replace") await saveDoc({ ...sd, deletedAt: new Date().toISOString() });
      }
      if (!existing) await db.putFile(id, blob);
      await saveDoc(doc);
      notify?.(`Auszug gespeichert · ${lines.filter((l) => l.txId).length}/${lines.length} Zeilen zugeordnet${lines.some((l) => l.box) ? "" : " · keine Positionen im PDF gefunden"}`);
      onDone(doc);
    } catch (e) { setSt((s) => ({ ...s, step: "error", err: e.message })); }
  }
  return createPortal(
    <Win id="stmtimp" onClose={onClose} dirty={false} small defW={560} stay>
      <div className="panelhead"><b>{existing ? "Kontoauszug auswerten" : "Kontoauszug hinzufügen"}{left > 1 ? <small className="muted"> · noch {left}</small> : null}</b><XBtn /></div>
      <p className="muted small one">📄 {file.name}</p>
      {st.step === "read" && <div className="dpload">Claude liest den Auszug aus …</div>}
      {st.step === "work" && <div className="dpload">{st.msg}</div>}
      {st.step === "error" && <div className="lookbox err">Fehler: {st.err}<br /><small className="muted">Für das Auslesen braucht es den Claude-Schlüssel {srvWo()}{NAS.nasApiOn() ? "" : " und den App-Token"}.</small></div>}
      {st.step === "review" && (<>
        <div className="lookbox ok">{st.lines.length} Buchungen erkannt · {fmtDate(st.lines[0].date)} – {fmtDate(st.lines[st.lines.length - 1].date)}{st.inst ? " · " + st.inst : ""}</div>
        <label>Konto<PSelect value={accId} onChange={(e) => setAccId(e.target.value)}>{bankAccs.map((a) => <option key={a.id} value={a.id}>{a.name}{a.use ? ` (${a.use === "firma" ? "Firma" : a.use === "gemischt" ? "privat & Firma" : "privat"})` : ""}</option>)}</PSelect></label>
        <p className="small">{matched.length - missing.length} Zeilen passen zu vorhandenen Buchungen{missing.length ? `, ${missing.length} fehlen in der App` : " ✓"}.</p>
        {missing.length > 0 && <label className="check"><input type="checkbox" checked={addMissing} onChange={(e) => setAddMissing(e.target.checked)} /> Fehlende {missing.length} Buchungen ins Konto übernehmen</label>}
        <label className="check"><input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} /> ✨ Firmenausgaben mit KI markieren</label>
        <small className="muted block">Schon selbst zugeordnete Buchungen bleiben unverändert. {existing ? "Das Dokument bleibt, wo es ist, und erscheint zusätzlich unter Kontoauszüge." : "Das Original-PDF wird unter Dokumente abgelegt."}</small>
        <div className="actions"><button className="btn primary" disabled={!accId} onClick={run}>Übernehmen</button><button className="btn" onClick={onClose}>Abbrechen</button></div>
      </>)}
    </Win>, document.querySelector(".app") || document.body);
}

export { Accounts, Contracts, ImportSheet, MonthCalendar, SearchBox, StmtImportWin, StmtWin, TxSheet };
