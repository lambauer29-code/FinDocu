// v1.5.0: aus App.jsx ausgelagert – wird erst geladen, wenn dieser Bereich geöffnet wird (schnellerer Start).
// Erzeugt mit dem Aufteil-Werkzeug; der Inhalt ist unverändert aus App.jsx übernommen.
import { createPortal } from "react-dom";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { pastOrToday } from "../receipt.js";
import { saveBlob, downloadCsv, downloadXlsx, tablePdf, vcardText } from "../exports.js";
import { kvGet, readCloudContacts, contactsAvailable, logoutContacts } from "../sync.js";
import { native, isMacApp } from "../platform.js";
import { Glyph } from "../icons.jsx";
import { ASSET_CATS, AddressText, CO_DEFAULT, CT_COLS, CUST_COLS, CalSyncSheet, ColRow, ColTable, CurSelect, DocPreview, DropField, ExportMenu, FirmaPill, FitScroll, FxRow, IS_TABLET, IcoCalSync, IcoClip, IcoEdit, IcoEye, IcoEyeOff, IcoPrint, IcoShare, ImportBar, KitBar, KitBulk, KitPickBox, KitTags, ListBar, MActs, MAvatar, MBar, MEmpty, MHead, MHero, MIco, MItem, MScroll, MStats, MonthCalendar, MoreMenu, PSelect, PickMenu, SCOPES, SORT_NEW, STATE_UI, ScopeSelect, SearchBox, SidePreview, Thumb, TypeGlyph, Win, WinHero, XBtn, assetDlDocs, astEmo, astEndAll, astEur, astExtra, astOut, astWarr, buildInvoicePdf, cancelLetter, ctDates, ctEur, custOf, daysUntil, docScope, downloadFiles, downloadIcs, exp2pick, fmtDate, fmtInv, fmtMoney, icsEvent, initials, invDueEff, invEur, invFileName, invState, isoToday, kitTagPrompt, ls, mGroup, norm, numLoose, openItemsPdf, openOriginal, openPdf, parseVcf, printDoc, r2, r2e, remindName, resizeImg, safeName, scopeBits, scopeMatch, scopeOpts, serverRecNo, shareDocs, shrinkLogo, srvWo, sumBy, tintOf, toNum, todayISO, uiAlert, uiAsk, uiPrompt, uid, useCols, useContactTypes, useDocked, useEdgeBack, useListKit, useLsState, useMedia, useMobileBeta, useProgressiveAuto, useSortState } from "../App.jsx";

/* ======================= Verträge (hinterlegt, Privat & Firma) ======================= */
const CT_CATS = { Internet: "🌐", Handy: "📱", "Strom & Gas": "⚡", Versicherung: "🛡️", Miete: "🏠", "Leasing & Kredit": "🚗", "Streaming & Abos": "🎬", Software: "💻", Fitness: "🏋️", Sonstiges: "📄" };
const ctCats = () => ({ ...CT_CATS, ...ls.get("ctCats", {}) });
const CT_FACTOR = { monatlich: 1, vierteljährlich: 1 / 3, halbjährlich: 1 / 6, jährlich: 1 / 12 };

function ContractEditor({ c: init, docs, onSave, onDelete, onClose, me }) {
  const [c, setC] = useState(init);
  const set = (p) => setC((x) => ({ ...x, ...p }));
  const d = ctDates(c);
  const [letter, setLetter] = useState(false);
  const linked = docs.filter((x) => (c.docIds || []).includes(x.id));
  const [prevOpen, setPrevOpen] = useState(false);
  // v1.0.22: Vorschau wie bei Dokumenten – am Computer rechts an die Details angehängt (Zustand gemerkt), mehrere Dokumente als Reiter
  const wideDet = useMedia("(min-width:1000px)") && !IS_TABLET;
  const [sideOpen, setSideOpen] = useState(() => !!ls.get("ctSidePrev", false));
  const dockedCt = useDocked("vertrag");
  const side = wideDet && sideOpen && linked.length > 0 && !dockedCt;
  const toggleSide = () => setSideOpen((v) => { ls.set("ctSidePrev", !v); return !v; });
  const [sideW, setSideW] = useState(() => ls.get("ctSidePrevW", 560));
  useEffect(() => { const t = setTimeout(() => ls.set("ctSidePrevW", sideW), 200); return () => clearTimeout(t); }, [sideW]);
  const [pvIdx, setPvIdx] = useState(0);
  const pvDoc = linked[Math.min(pvIdx, linked.length - 1)] || null;
  const pvTabs = linked.length > 1 && <div className="ctpvtabs">{linked.map((x, i) => <button key={x.id} className={"chip" + (x === pvDoc ? " on" : "")} title={x.title} onClick={() => setPvIdx(i)}>{x.fileName || x.title}</button>)}</div>;
  const cand = docs.filter((x) => !(c.docIds || []).includes(x.id)).slice(0, 300);
  return (
    <Win dock="vertrag" tint={tintOf(c)} id="ctedit" onClose={onClose} dirty={JSON.stringify(c) !== JSON.stringify(init)} className={side ? "detsplit" : ""} extraW={side ? sideW : 0} onExtraW={setSideW}>
      <div className="detbody"><div className="detcol">
      <div className="panelhead"><b>{init.name ? c.name || "Vertrag" : "Neuer Vertrag"}</b>
        {linked.length > 0 && (wideDet && !dockedCt
          ? <button className={"btn detprevbtn" + (side ? " on" : "")} title={side ? "Vorschau ausblenden" : "Vorschau daneben anzeigen"} aria-pressed={side} onClick={toggleSide}><IcoEye /> <span>Vorschau</span></button>
          : <button className="btn detprevbtn" title="Dokumente ansehen" onClick={() => setPrevOpen(true)}><IcoEye /> <span>Vorschau</span></button>)}
        <button className="btn primary" disabled={!c.name} onClick={() => { onSave(c); onClose(); }}>Speichern</button><XBtn /></div>
      <div className="detform">
      {!side && prevOpen && pvDoc && createPortal(
        <Win id="ctprev" onClose={() => setPrevOpen(false)} dirty={false} className="docprevwin" fitDoc={pvDoc}>
          <div className="panelhead"><b className="clamp">{c.name}{linked.length > 1 ? ` · ${linked.length} Dokumente` : ""}</b><XBtn /></div>
          <SidePreview key={pvDoc.id} d={pvDoc} noPrint tabs={pvTabs} />
        </Win>, document.querySelector(".app") || document.body)}
      {init.name && (() => { const cd = ctDates(c); return <MHero icon="📑" sub={c.provider || "Vertrag"} title={c.name || "Vertrag"} value={c.amount ? fmtMoney(toNum(c.amount), c.currency || "EUR") : null}
        pills={[c.interval || "monatlich", cd.cancelBy && { label: "kündbar bis " + fmtDate(cd.cancelBy), cls: "st-open" }, c.cancelledAt && { label: "gekündigt", cls: "st-over" }]} />; })()}
      {(() => { const cd = ctDates(c); return <WinHero icon="📑" title={c.name || "Neuer Vertrag"} scope={<ScopeSelect obj={c} onPick={(p) => set(p)} />}
        chip={[c.cat, c.interval || (c.amount ? "monatlich" : ""), c.amount && fmtMoney(toNum(c.amount), c.currency || "EUR")].filter(Boolean).join(" · ") || null}
        hint={[c.provider, c.cancelledAt ? "gekündigt" : cd.cancelBy && "kündbar bis " + fmtDate(cd.cancelBy)].filter(Boolean).join(" · ") || null} />; })()}
      <fieldset><legend>Vertrag</legend>
        <div className="grid2">
          <label>Bezeichnung<input value={c.name || ""} placeholder="z. B. Internet Zuhause" onChange={(e) => set({ name: e.target.value })} /></label>
          <label>Anbieter<input value={c.provider || ""} placeholder="z. B. Magenta, A1, Drei" onChange={(e) => set({ provider: e.target.value })} /></label>
        </div>
        <label>Art<PSelect value={c.cat || "Sonstiges"} onChange={async (e) => {
          if (e.target.value !== "__new") return set({ cat: e.target.value });
          const n = ((await uiPrompt("Neue Vertragsart, z. B. „Strom PV“, „Kfz-Versicherung“:")) || "").trim(); if (!n) return;
          const em = ((await uiPrompt("Symbol (Emoji) für „" + n + "“:", "📄")) || "📄").trim().slice(0, 4);
          ls.set("ctCats", { ...ls.get("ctCats", {}), [n]: em }); set({ cat: n });
        }}>{Object.entries(ctCats()).map(([k, i]) => <option key={k} value={k}>{i} {k}</option>)}<option value="__new">＋ Neue Art …</option></PSelect></label>
        <div className="grid2">
          <label>Betrag<span className="row expcur"><input inputMode="decimal" value={c.amount ?? ""} onChange={(e) => set({ amount: e.target.value.replace(",", ".") })} /><CurSelect value={c.currency || "EUR"} onChange={(v) => set({ currency: v === "EUR" ? undefined : v, fx: null, fxDate: null, fxSrc: null })} /></span></label>
          <label>Intervall<PSelect value={c.interval || "monatlich"} onChange={(e) => set({ interval: e.target.value })}>{Object.keys(CT_FACTOR).map((k) => <option key={k}>{k}</option>)}</PSelect></label>
        </div>
        {c.currency && c.currency !== "EUR" && <FxRow cur={c.currency} date={todayISO()} amount={Number(c.amount) || null} fx={c.fx} fxDate={c.fxDate} fxSrc={c.fxSrc} eur={c.eurAmt} onPatch={(x) => set({ ...x, eurAmt: x.eur !== undefined ? x.eur : c.eurAmt, eur: undefined })} />}
        <div className="grid2">
          <label>Kundennummer<input value={c.customerNo || ""} onChange={(e) => set({ customerNo: e.target.value })} /></label>
          <label>Vertragsnummer<input value={c.contractNo || ""} onChange={(e) => set({ contractNo: e.target.value })} /></label>
        </div>
      </fieldset>
      <fieldset><legend>Laufzeit & Kündigung</legend>
        <div className="grid2">
          <label>Vertragsbeginn<input type="date" value={c.start || ""} onChange={(e) => set({ start: e.target.value })} /></label>
          <label>Mindestlaufzeit (Monate)<input type="number" inputMode="numeric" value={c.minMonths ?? ""} placeholder="z. B. 24, leer = unbefristet" onChange={(e) => set({ minMonths: e.target.value })} /></label>
        </div>
        <div className="grid2">
          <label>Kündigungsfrist<div className="inrow"><input type="number" inputMode="numeric" value={c.notice ?? ""} placeholder="z. B. 1" onChange={(e) => set({ notice: e.target.value })} />
            <PSelect value={c.noticeUnit || "Monate"} onChange={(e) => set({ noticeUnit: e.target.value })}><option>Monate</option><option>Wochen</option><option>Tage</option></PSelect></div></label>
          <label>Verlängert sich um (Monate)<input type="number" inputMode="numeric" value={c.renewMonths ?? ""} placeholder="z. B. 12 oder 1" onChange={(e) => set({ renewMonths: e.target.value })} /></label>
        </div>
        <div className="ctcalc">
          {c.cancelledAt ? <span>✕ Gekündigt am {fmtDate(c.cancelledAt)}</span>
            : d.open ? <span>Unbefristet – kündbar jederzeit, frühestens zum <b>{fmtDate(d.end)}</b></span>
            : d.end ? <span>Nächstes Vertragsende <b>{fmtDate(d.end)}</b>{d.cancelBy && <> · kündigen bis <b className={daysUntil(d.cancelBy) <= 30 ? "neg" : ""}>{fmtDate(d.cancelBy)}</b> ({daysUntil(d.cancelBy)} Tage)</>}</span>
            : <span className="muted">Beginn + Mindestlaufzeit + Frist eintragen, dann rechnet FinDocu den letzten Kündigungstag aus.</span>}
        </div>
        <div className="actions">
          {!c.cancelledAt ? <button className="btn" onClick={() => set({ cancelledAt: todayISO(), cancelledEnd: d.end })}>Als gekündigt markieren</button>
            : <button className="btn" onClick={() => set({ cancelledAt: null, cancelledEnd: null })}>Kündigung zurücknehmen</button>}
          <button className="btn" onClick={() => setLetter(true)}>✉️ Kündigungsschreiben</button>
        </div>
      </fieldset>
      <fieldset><legend>Dokumente</legend>
        {linked.map((x) => <div key={x.id} className="frow"><Thumb d={x} /><div className="grow"><b>{x.title}</b><small className="muted block">{fmtDate(x.documentDate)}</small></div>
          <button className="iconbtn" title="Öffnen" onClick={() => openOriginal(x)}>↗</button><button className="iconbtn" title="Lösen" onClick={() => set({ docIds: c.docIds.filter((i) => i !== x.id) })}>✕</button></div>)}
        <PSelect value="" onChange={(e) => e.target.value && set({ docIds: [...(c.docIds || []), e.target.value] })}>
          <option value="">＋ Dokument verknüpfen (Vertrag, Rechnung …)</option>
          {cand.map((x) => <option key={x.id} value={x.id}>{x.title} · {fmtDate(x.documentDate)}</option>)}
        </PSelect>
      </fieldset>
      <label>Notiz<textarea rows={2} value={c.note || ""} onChange={(e) => set({ note: e.target.value })} /></label>
      {init.name && <button className="link red" style={{ marginTop: 12 }} onClick={async () => (await uiAsk(`Vertrag „${c.name}“ löschen?`)) && (onDelete(c), onClose())}>Vertrag löschen</button>}
      </div></div>
      {side && pvDoc && <SidePreview key={pvDoc.id} d={pvDoc} tabs={pvTabs} onPrint={() => printDoc(pvDoc)} />}
      </div>
      {letter && createPortal(
        <Win id="ctletter" onClose={() => setLetter(false)} dirty={false}>
          <div className="panelhead"><b>Kündigung</b><XBtn /></div>
          <pre className="fulltext letter">{cancelLetter({ provider: c.provider, name: c.name, customerNumber: c.customerNo || c.contractNo, endDate: d.end }, me)}</pre>
          <div className="actions"><button className="btn primary" onClick={() => navigator.clipboard?.writeText(cancelLetter({ provider: c.provider, name: c.name, customerNumber: c.customerNo || c.contractNo, endDate: d.end }, me))}>Kopieren</button></div>
        </Win>, document.querySelector(".app") || document.body)}
    </Win>
  );
}

function ContractsPage({ docs, me, onOpen, onFiles, docBusy, notify = () => {} }) {
  const mob = useMobileBeta();
  const [list, setList] = useLsState("contractList", []);
  const [showDrop, setShowDrop] = useLsState("ctrDrop", true);
  const [waitIds, setWaitIds] = useLsState("ctrWait", []);
  const [prevCt, setPrevCt] = useState(null);
  const [ctCols, setCtCols] = useCols("vertraege", CT_COLS);
  const [scope, setScope] = useState(() => ls.get("ctScope", "alle"));
  useEffect(() => ls.set("ctScope", scope), [scope]);
  const [edit, setEdit] = useState(null), [showOld, setShowOld] = useState(false), [imp, setImp] = useState(false);
  const save = (c) => setList((l) => (l.some((x) => x.id === c.id) ? l.map((x) => (x.id === c.id ? c : x)) : [...l, c]));
  useEffect(() => { const id = ls.get("ctOpenReq", null); if (!id) return; ls.set("ctOpenReq", null); const c = list.find((x) => x.id === id); if (c) setEdit(c); }, []);
  const monthly = (c) => ctEur(c) * (CT_FACTOR[c.interval || "monatlich"] || 1);
  const active = list.filter((c) => !c.cancelledAt || (c.cancelledEnd && c.cancelledEnd >= todayISO()));
  const counting = active.filter((c) => !c.inactive);
  const inScope = (c) => scopeMatch(c, scope);
  const kit = useListKit("contracts", { def: "kuend", dateOf: (c) => c.start, sorts: {
    kuend: ["Kündigung", "früheste Frist zuerst", (a, b) => { const x = ctDates(a), y = ctDates(b); return (x.cancelBy || x.end || "9999").localeCompare(y.cancelBy || y.end || "9999"); }],
    kosten: ["Kosten", "höchste pro Monat zuerst", (a, b) => monthly(b) - monthly(a)],
    name: ["Name", "A–Z", (a, b) => (a.name || "").localeCompare(b.name || "", "de")],
    anbieter: ["Anbieter", "A–Z", (a, b) => (a.provider || "").localeCompare(b.provider || "", "de")] } });
  const [cf, setCf] = useState("alle"), [cq, setCq] = useState("");
  const soonOf = (c) => { const d = ctDates(c); return !c.cancelledAt && !c.inactive && !d.open && d.cancelBy && daysUntil(d.cancelBy) >= 0 && daysUntil(d.cancelBy) <= 60; };
  const ctF = { alle: (c) => active.includes(c), kuendbar: soonOf, inaktiv: (c) => active.includes(c) && c.inactive, gekuendigt: (c) => !active.includes(c) || !!c.cancelledAt };
  const CT_F = [["alle", "Aktuell"], ["kuendbar", "Bald kündbar"], ["inaktiv", "Inaktiv"], ["gekuendigt", "Gekündigt"]].map(([k, l]) => [k, l, list.filter(inScope).filter(ctF[k]).length]);
  const nq = norm(cq.trim());
  const shown = kit.apply(list.filter(inScope).filter(showOld && cf === "alle" ? () => true : ctF[cf]).filter((c) => !nq || norm(`${c.name} ${c.provider} ${c.customerNo} ${c.cat} ${(c.tags || []).join(" ")}`).includes(nq)))
    .map((c) => ({ c, d: ctDates(c) }));
  const { pick, togglePick, setPick } = kit;
  const newCtRef = useRef(null);
  const ctHead = ["Vertrag", "Anbieter", "Kategorie", "Bereich", "Betrag €", "Intervall", "pro Monat €", "Kundennr.", "Beginn", "Ende", "Kündigen bis", "Status", "Tags"];
  const ctRow = ({ c, d }) => [c.name || "", c.provider || "", c.cat || "", c.scope === "firma" ? "Firma" : "privat", r2e(c.amount), c.interval || "monatlich", r2e(monthly(c)), c.customerNo || "", c.start || "", d.end || "", d.cancelBy || "", c.cancelledAt ? "gekündigt" : c.inactive ? "inaktiv" : "aktiv", (c.tags || []).join(", ")];
  const tagCts = async (cs) => { const f = await kitTagPrompt(cs); if (!f) return; const ids = new Set(cs.map((c) => c.id)); setList((l) => l.map((x) => (ids.has(x.id) ? { ...x, tags: f(x) } : x))); };
  const sum = (sc) => counting.filter((c) => sc === "alle" || (c.scope || "privat") === sc).reduce((s, c) => s + monthly(c), 0);
  const soon = counting.filter(inScope).map((c) => ({ c, d: ctDates(c) })).filter(({ c, d }) => !c.cancelledAt && !d.open && d.cancelBy && daysUntil(d.cancelBy) >= 0 && daysUntil(d.cancelBy) <= 60);
  const docCands = docs.filter((d) => d.contract && !list.some((c) => (c.docIds || []).includes(d.id)));
  const fromDoc = (d) => {
    const k = d.contract, cat = Object.keys(ctCats()).find((x) => norm(`${k.provider} ${k.name} ${d.category}`).includes(norm(x.split(" ")[0]))) || "Sonstiges";
    const nm = String(k.noticePeriod || "").match(/(\d+)\s*(Monat|Woche|Tag)/i);
    return { id: uid(), scope: docScope(d), name: k.name || k.provider, provider: k.provider, cat, amount: k.amount ?? "", interval: k.interval || "monatlich",
      customerNo: k.customerNumber || "", start: k.startDate || "", end: k.endDate || "", notice: nm ? nm[1] : "", noticeUnit: nm ? (/woche/i.test(nm[2]) ? "Wochen" : /tag/i.test(nm[2]) ? "Tage" : "Monate") : "Monate",
      renewMonths: "", docIds: [d.id], note: k.noticePeriod ? "Kündigungsfrist laut Dokument: " + k.noticePeriod : "" };
  };
  // abgelegte Dateien: nach dem Auslesen erkannte Verträge automatisch anlegen
  useEffect(() => {
    if (!waitIds.length) return;
    const fin = waitIds.map((id) => docs.find((d) => d.id === id)).filter((d) => d && d.status !== "processing");
    const gone = waitIds.filter((id) => !docs.some((d) => d.id === id));
    if (!fin.length && !gone.length) return;
    const add = fin.filter((d) => d.contract?.provider && !list.some((c) => (c.docIds || []).includes(d.id))).map(fromDoc);
    if (add.length) { setList((l) => [...l, ...add]); notify(`${add.length} Vertrag${add.length === 1 ? "" : "e"} erkannt und angelegt: ${add.map((c) => c.name).join(", ")}`); }
    const none = fin.filter((d) => !d.contract?.provider);
    if (none.length) notify(`${none.length} Datei${none.length === 1 ? "" : "en"} ohne erkennbaren Vertrag – liegt in Dokumente`);
    const done = new Set([...fin.map((d) => d.id), ...gone]);
    setWaitIds((w) => w.filter((id) => !done.has(id)));
  }, [docs, waitIds]);
  const ctIcs = () => { const ev = shown.filter(({ c, d }) => !c.cancelledAt && d.cancelBy).map(({ c, d }) => icsEvent({ id: "ct-" + c.id, date: d.cancelBy, label: "Kündigung bis" }, { title: `${c.name} (${c.provider || ""})`, summary: `Letzter Tag zum Kündigen. Vertragsende ${d.end ? fmtDate(d.end) : "–"}. Kundennr. ${c.customerNo || "–"}` }));
    saveBlob(new Blob([["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FinDocu//DE", ...ev, "END:VCALENDAR"].join("\r\n")], { type: "text/calendar" }), "kuendigungstermine.ics"); };
  const ctExp = [{ head: `${shown.length} Verträge (aktueller Filter)` },
    { label: "🖨 Vertragsübersicht PDF", run: async () => { const rows = shown.map(ctRow); saveBlob(await tablePdf({ title: "Vertragsübersicht", subtitle: `Stand ${fmtDate(isoToday())}`, landscape: true,
      kpis: [["Verträge", String(shown.length)], ["pro Monat", fmtMoney(sumBy(shown.filter(({ c }) => !c.cancelledAt && !c.inactive), ({ c }) => monthly(c)))], ["pro Jahr", fmtMoney(12 * sumBy(shown.filter(({ c }) => !c.cancelledAt && !c.inactive), ({ c }) => monthly(c)))], ["Kündigung in 60 Tagen", String(soon.length)]],
      columns: [{ label: "Vertrag", w: 2.4 }, { label: "Anbieter", w: 2 }, { label: "Kategorie", w: 1.4 }, { label: "Betrag", w: 1.1, align: "right" }, { label: "Intervall", w: 1.2 }, { label: "pro Monat", w: 1.1, align: "right" }, { label: "Beginn", w: 1 }, { label: "Ende", w: 1 }, { label: "Kündigen bis", w: 1.1 }, { label: "Status", w: 0.9 }],
      rows: rows.map((r) => [r[0], r[1], r[2], r[4], r[5], r[6], r[8], r[9], r[10], r[11]]) }), `vertraege-${isoToday()}.pdf`); } },
    { label: "📊 Excel (.xlsx)", run: () => downloadXlsx(`vertraege-${isoToday()}.xlsx`, [{ name: "Verträge", head: ctHead, rows: shown.map(ctRow) }]) },
    { label: "📄 CSV", run: () => downloadCsv(`vertraege-${isoToday()}.csv`, ctHead, shown.map(ctRow)) },
    { label: "📅 Kündigungstermine (.ics)", sub: "in den Kalender, mit Erinnerung 2 Tage vorher", run: ctIcs }];
  const ctSc = scopeBits(scope, setScope, (k) => (k === "alle" ? active.length : active.filter((c) => scopeMatch(c, k)).length));
  const ctBar = <KitBar kit={kit} all={list.filter(inScope)} filters={CT_F} filter={cf} setFilter={setCf} q={cq} setQ={setCq} placeholder="Vertrag, Anbieter, Kundennr. suchen" hits={shown.length}
    tokens={[ctSc.token]} smart={ctSc.smart} sheet={ctSc.sheet}
    actions={[{ k: "new", icon: "＋", title: "Neuer Vertrag", run: newCtRef.current }, ...(docCands.length ? [{ k: "imp", icon: "📄", title: `Aus Dokumenten (${docCands.length})`, run: () => setImp((v) => !v) }] : []),
      ...(onFiles ? [{ k: "drop", icon: "📥", title: "Ablagefeld", sub: "ein-/ausblenden", on: showDrop, run: () => setShowDrop(!showDrop) }] : []), { head: "Export" }, ...exp2pick(ctExp.slice(1))]} />;
  const ctBulk = <KitBulk kit={kit} shown={shown} idOf={(o) => o.c.id} actions={[
    { icon: "⬇", label: "Excel", run: (sel) => downloadXlsx(`Vertraege-Auswahl-${isoToday()}.xlsx`, [{ name: "Auswahl", head: ctHead, rows: sel.map(ctRow) }]) },
    { icon: "#", label: "Tag", run: (sel) => tagCts(sel.map((o) => o.c)) },
    { icon: "⏸", label: "Aktiv/Inaktiv", run: (sel) => { const ids = new Set(sel.map((o) => o.c.id)), allOff = sel.every((o) => o.c.inactive); setList((l) => l.map((x) => (ids.has(x.id) ? { ...x, inactive: !allOff } : x))); } }]} />;
  const newCt = () => setEdit({ id: uid(), scope: scope === "firma" ? "firma" : "privat", interval: "monatlich", noticeUnit: "Monate", cat: "Internet", docIds: [] });
  // v1.0.9: „Als Vertrag anlegen“ aus Fixkosten & Abos → Editor vorbefüllt öffnen
  useEffect(() => { const p = ls.get("pendingContractNew", null); if (!p) return; ls.set("pendingContractNew", null); setEdit({ id: uid(), scope: "privat", interval: "monatlich", noticeUnit: "Monate", cat: "Internet", docIds: [], ...p }); }, []);
  newCtRef.current = newCt;
  const dropCt = async (files) => { const ids = await onFiles(files, { stay: true }); setWaitIds((w) => [...w, ...(ids || [])]); };
  return (
    <div className="ctpage">
      {mob ? (
      <div className="mpage">
        <MStats items={[{ label: "Kosten pro Monat", value: fmtMoney(sum(scope)), sub: `${fmtMoney(sum(scope) * 12)} im Jahr` },
          { label: "Kündbar in 60 Tagen", value: soon.length, vcls: soon.length ? "neg" : "", alert: !!soon.length, sub: soon[0] ? `${soon[0].c.name} bis ${fmtDate(soon[0].d.cancelBy)}` : "nichts dringend" },
          scope === "alle" && { label: "👤 Privat / 🏢 Firma", value: fmtMoney(sum("privat")), sub: `Firma ${fmtMoney(sum("firma"))} / Monat` }]} />
{ctBar}
        {imp && <section className="tile">
          {docCands.map((d) => <div key={d.id} className="frow"><Thumb d={d} /><div className="grow"><b>{d.contract.provider}</b><small className="muted block">{d.title}</small></div><button className="btn sm" onClick={() => setEdit(fromDoc(d))}>Übernehmen</button></div>)}
        </section>}
        <MScroll>
          {!shown.length && <MEmpty>{list.length ? "Keine Verträge für diesen Filter." : "Noch keine Verträge – mit „＋ Vertrag“ z. B. Internet, Handy, Strom oder Versicherungen eintragen."}</MEmpty>}
          {mGroup([...shown].sort((x, y) => (x.c.cat || "~").localeCompare(y.c.cat || "~", "de")), ({ c }) => c.cat || "Sonstiges").map(([g, l]) => (
            <React.Fragment key={g}>
              <MHead right={fmtMoney(l.filter(({ c }) => !c.cancelledAt && !c.inactive).reduce((s, { c }) => s + monthly(c), 0)) + " / Mon."}>{(ctCats()[g] || "📄") + " " + g}</MHead>
              {l.map(({ c, d }) => { const cdocs = (c.docIds || []).map((id) => docs.find((x) => x.id === id)).filter(Boolean); const left = d.cancelBy ? daysUntil(d.cancelBy) : null; return (
                <MItem key={c.id} icon={<MIco e={ctCats()[c.cat] || "📄"} />} title={c.name || "Vertrag"} dim={c.cancelledAt || c.inactive}
                  tags={[pick && (pick.has(c.id) ? "☑ gewählt" : "☐"), c.scope === "firma" && "Firma", c.inactive && "inaktiv", cdocs.length && "📎", ...(c.tags || []).map((t) => "#" + t)]}
                  sub={c.cancelledAt ? `gekündigt${c.cancelledEnd ? " zum " + fmtDate(c.cancelledEnd) : ""}` : d.open ? `${c.provider || ""} · jederzeit kündbar` : d.cancelBy ? `${c.provider ? c.provider + " · " : ""}kündigen bis ${fmtDate(d.cancelBy)}` : c.provider || "Laufzeit nicht eingetragen"}
                  amount={c.amount ? fmtMoney(Number(c.amount), c.currency || "EUR") : "—"} amountSub={(c.interval || "monatlich") + (c.currency && c.currency !== "EUR" ? " · ≈ " + fmtMoney(ctEur(c)) : "")}
                  pill={<span className="mpillrow">{!c.cancelledAt && left != null && left >= 0 && left <= 60 && <span className={"stpill " + (left <= 30 ? "st-over" : "st-draft")}>{left === 0 ? "heute" : `in ${left} T.`}</span>}{!pick && cdocs.length > 0 && <button className="mieye" title="Vorschau" aria-label="Vorschau" onClick={(e) => { e.stopPropagation(); setPrevCt(c.id); }}><IcoEye /></button>}</span>}
                  onClick={() => (pick ? togglePick(c.id) : setEdit(c))}
                  swipe={pick ? null : { left: [cdocs[0] && { icon: <IcoEye />, label: "Dokument", bg: "#0ea5e9", run: () => onOpen(cdocs[0].id) }],
                    right: [{ icon: c.inactive ? "▶" : "⏸", label: c.inactive ? "Aktiv" : "Inaktiv", bg: "#64748b", run: () => save({ ...c, inactive: !c.inactive }) },
                      d.cancelBy && !c.cancelledAt && { icon: "📅", label: "Kalender", bg: "#8b5cf6", run: () => saveBlob(new Blob([["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FinDocu//DE", icsEvent({ id: "ct-" + c.id, date: d.cancelBy, label: "Kündigung bis" }, { title: `${c.name} (${c.provider || ""})` }), "END:VCALENDAR"].join("\r\n")], { type: "text/calendar" }), "kuendigung.ics") }] }} />); })}
            </React.Fragment>
          ))}
        </MScroll>
      </div>
      ) : (<>
      <div className="invstats">
        <div className="tile"><small className="muted">Kosten pro Monat</small><b>{fmtMoney(sum(scope))}</b><small className="muted">{fmtMoney(sum(scope) * 12)} im Jahr</small></div>
        {scope === "alle" && <><div className="tile"><small className="muted">👤 Privat</small><b>{fmtMoney(sum("privat"))}</b><small className="muted">pro Monat</small></div>
          <div className="tile"><small className="muted">🏢 Firma</small><b>{fmtMoney(sum("firma"))}</b><small className="muted">pro Monat</small></div></>}
        <div className={"tile" + (soon.length ? " alert" : "")}><small className="muted">Kündbar in 60 Tagen</small><b className={soon.length ? "neg" : ""}>{soon.length}</b><small className="muted">{soon[0] ? `${soon[0].c.name} bis ${fmtDate(soon[0].d.cancelBy)}` : "nichts dringend"}</small></div>
      </div>
      {ctBar}
      {onFiles && showDrop && <DropField onFiles={dropCt} onHide={() => setShowDrop(false)} busy={!!docBusy} title="Verträge oder Ordner hierher ziehen" what="PDF & Fotos · Vertrag wird automatisch angelegt" />}
      {docBusy && waitIds.length > 0 && <ImportBar {...docBusy} />}
      <FitScroll card cols={["Vertrag", "Details", "Kosten · Kündigung"]}>
      {imp && <section className="tile">
        <div className="tilehead"><b>Von Claude erkannte Verträge in deinen Dokumenten</b></div>
        {docCands.map((d) => <div key={d.id} className="frow"><Thumb d={d} /><div className="grow"><b>{d.contract.provider}</b><small className="muted block">{d.title} · {d.contract.amount ? fmtMoney(d.contract.amount) + " " + (d.contract.interval || "") : ""}</small></div>
          <button className="btn sm" onClick={() => setEdit(fromDoc(d))}>Übernehmen</button></div>)}
      </section>}
      <section className="tile ctlist ltlist">
        {!shown.length && list.length > 0 && <p className="muted small">Keine Verträge für diesen Filter.</p>}
        {!list.length && <p className="muted small">Noch keine Verträge hinterlegt. Mit „＋ Vertrag“ z. B. Internet, Handy, Strom, Versicherungen oder Miete eintragen – FinDocu rechnet den letzten Kündigungstag aus. Erkannte Abos aus deinen Kontobuchungen findest du weiterhin unter „Fixkosten & Abos“.</p>}
        <ColTable DEF={pick ? { ...CT_COLS, lead: 72 } : CT_COLS} cfg={ctCols} setCfg={setCtCols} list={() => <>
        {shown.map(({ c, d }) => { const cdocs = (c.docIds || []).map((id) => docs.find((x) => x.id === id)).filter(Boolean); const open = prevCt === c.id && cdocs.length; return (
            <div key={c.id} className="dwrap ctwrap">
            <div className={"frow click ctrow" + (c.cancelledAt ? " ended" : "") + (c.inactive ? " inactive" : "") + (pick?.has(c.id) ? " picked" : "")} onClick={() => (pick ? togglePick(c.id) : setEdit(c))}>
              {pick && <KitPickBox on={pick.has(c.id)} />}
              {cdocs[0] ? <span><Thumb d={cdocs[0]} /></span>
                : <span className="caticon" style={{ width: 42, height: 42, fontSize: 20 }}><Glyph e={ctCats()[c.cat] || "📄"} /></span>}
              <div className="grow">
                <b>{c.name}</b> <small className="muted">{(c.scope || "privat") === "firma" ? "🏢" : "👤"}</small> <KitTags tags={c.tags} />
                <small className="muted block ctsub">{[c.provider, c.customerNo && "Nr. " + c.customerNo, c.interval || "monatlich", cdocs.length ? `📎 ${cdocs.length}` : ""].filter(Boolean).join(" · ")}{" · "}{c.cancelledAt ? <span className="muted">Gekündigt{c.cancelledEnd ? " zum " + fmtDate(c.cancelledEnd) : ""}</span>
                  : d.open ? <span className="muted">unbefristet · jederzeit kündbar</span>
                  : d.cancelBy ? <span className={daysUntil(d.cancelBy) <= 30 ? "neg" : daysUntil(d.cancelBy) <= 60 ? "warnc" : "muted"}>kündigen bis {fmtDate(d.cancelBy)} · Ende {fmtDate(d.end)}</span>
                  : d.end ? <span className="muted">Ende {fmtDate(d.end)}</span> : <span className="muted">Laufzeit nicht eingetragen</span>}</small>
              </div>
              <b className="invamt ctamt">{c.amount ? fmtMoney(Number(c.amount), c.currency || "EUR") : "—"}{c.currency && c.currency !== "EUR" && c.amount ? <small className="fxeur">≈ {fmtMoney(ctEur(c))}</small> : null}</b>
              <div className="ctacts" onClick={(e) => e.stopPropagation()}>
                {c.cancelledAt ? <span className="stpill ctstate st-void">Gekündigt</span> : <span className={"ctstatepick " + (c.inactive ? "off" : "on")}><PickMenu btnClass={"stpill ctstate " + (c.inactive ? "st-draft" : "st-paid")} label={c.inactive ? "Inaktiv" : "Aktiv"} title="Status ändern"
                  items={[{ head: "Status" }, { k: "a", icon: "●", title: "Aktiv", sub: "zählt zu den laufenden Kosten", on: !c.inactive, run: () => save({ ...c, inactive: false }) }, { k: "i", icon: "⏸", title: "Inaktiv", sub: "pausiert – zählt nicht zu den Kosten", on: !!c.inactive, run: () => save({ ...c, inactive: true }) }]} /></span>}
                <button className={"iconbtn" + (open ? " on" : "")} disabled={!cdocs.length} title={cdocs.length ? "Vorschau öffnen" : "Kein Dokument verknüpft"} onClick={() => setPrevCt(open ? null : c.id)}>{open ? <IcoEyeOff /> : <IcoEye />}</button>
                <MoreMenu items={[{ icon: "✎", title: "Bearbeiten", run: () => setEdit(c) }, cdocs[0] && { icon: <IcoPrint />, title: "Dokument drucken", run: () => printDoc(cdocs[0]) }, cdocs[0] && { icon: <IcoShare />, title: "Dokument teilen", run: () => shareDocs(cdocs) }, { icon: "#", title: "Tags bearbeiten", run: () => tagCts([c]) }]} />
              </div>
            </div>
            </div>); })}
          </>} table={() => shown.map(({ c, d }) => { const cdocs = (c.docIds || []).map((id) => docs.find((x) => x.id === id)).filter(Boolean); const open = prevCt === c.id && cdocs.length; return (
          <ColRow key={c.id} DEF={pick ? { ...CT_COLS, lead: 72 } : CT_COLS} cfg={ctCols} className={(c.cancelledAt ? " ended" : "") + (c.inactive ? " inactive" : "") + (pick?.has(c.id) ? " picked" : "")} onClick={() => (pick ? togglePick(c.id) : setEdit(c))}
            lead={<>{pick && <KitPickBox on={pick.has(c.id)} />}<span className="caticon" style={{ width: 34, height: 34, fontSize: 17 }}><Glyph e={ctCats()[c.cat] || "📄"} /></span></>}
            cells={{ name: <><b className="invname">{c.name}</b><small className="muted block">{[(c.scope || "privat") === "firma" ? "🏢 Firma" : "👤 Privat", cdocs.length ? `📎 ${cdocs.length}` : "", ...(c.tags || []).map((t) => "#" + t)].filter(Boolean).join(" · ")}</small></>,
              prov: <>{c.provider || <span className="muted">–</span>}{c.customerNo && <small className="muted block">Nr. {c.customerNo}</small>}</>, cat: c.cat || "Sonstiges", iv: c.interval || "monatlich",
              cancel: c.cancelledAt ? <span className="muted">gekündigt{c.cancelledEnd ? " zum " + fmtDate(c.cancelledEnd) : ""}</span> : d.open ? <span className="muted">jederzeit</span>
                : d.cancelBy ? <span className={daysUntil(d.cancelBy) <= 30 ? "neg" : daysUntil(d.cancelBy) <= 60 ? "warnc" : ""}>{fmtDate(d.cancelBy)}<small className="muted block">Ende {fmtDate(d.end)}</small></span>
                : d.end ? <span className="muted">Ende {fmtDate(d.end)}</span> : <span className="muted">–</span>,
              amt: <b className="invamt ctamt">{c.amount ? fmtMoney(Number(c.amount), c.currency || "EUR") : "—"}{c.currency && c.currency !== "EUR" && c.amount ? <small className="fxeur">≈ {fmtMoney(ctEur(c))}</small> : null}</b>,
              stat: <span onClick={(e) => e.stopPropagation()}>{c.cancelledAt ? <span className="stpill ctstate st-void">Gekündigt</span> : <span className={"ctstatepick " + (c.inactive ? "off" : "on")}><PickMenu btnClass={"stpill ctstate " + (c.inactive ? "st-draft" : "st-paid")} label={c.inactive ? "Inaktiv" : "Aktiv"} title="Status ändern"
                items={[{ head: "Status" }, { k: "a", icon: "●", title: "Aktiv", sub: "zählt zu den laufenden Kosten", on: !c.inactive, run: () => save({ ...c, inactive: false }) }, { k: "i", icon: "⏸", title: "Inaktiv", sub: "pausiert – zählt nicht zu den Kosten", on: !!c.inactive, run: () => save({ ...c, inactive: true }) }]} /></span>}</span> }}
            trail={<span className="invacts">
              <button className={"iconbtn" + (open ? " on" : "")} disabled={!cdocs.length} title={cdocs.length ? "Vorschau öffnen" : "Kein Dokument verknüpft"} onClick={() => setPrevCt(open ? null : c.id)}>{open ? <IcoEyeOff /> : <IcoEye />}</button>
              <MoreMenu items={[{ icon: "✎", title: "Bearbeiten", run: () => setEdit(c) }, cdocs[0] && { icon: <IcoPrint />, title: "Dokument drucken", run: () => printDoc(cdocs[0]) }, cdocs[0] && { icon: <IcoShare />, title: "Dokument teilen", run: () => shareDocs(cdocs) }, { icon: "#", title: "Tags bearbeiten", run: () => tagCts([c]) }]} />
            </span>} />); })} />
      </section>
      </FitScroll>
      </>)}
      {ctBulk}
      {prevCt && (() => { const pc = list.find((x) => x.id === prevCt); const pd = (pc?.docIds || []).map((id) => docs.find((x) => x.id === id)).filter(Boolean); return pd.length ? createPortal(
        <Win id="ctprev" onClose={() => setPrevCt(null)} dirty={false} className="docprevwin">
          <div className="panelhead"><b className="clamp">{pc.name}{pd.length > 1 ? ` · ${pd.length} Dokumente` : ""}</b>
            <button className="iconbtn" title="Vertrag bearbeiten" aria-label="Vertrag bearbeiten" onClick={() => { setPrevCt(null); setEdit(pc); }}><IcoEdit /></button><XBtn /></div>
          <div className="ctprevdocs">{pd.map((x) => <DocPreview key={x.id} d={x} onOpen={() => onOpen(x.id)} />)}</div>
        </Win>, document.querySelector(".app") || document.body) : null; })()}
      {edit && <ContractEditor key={edit.id || "neu"} c={edit} docs={docs} me={me} onSave={save} onDelete={(c) => setList((l) => l.filter((x) => x.id !== c.id))} onClose={() => setEdit(null)} />}
    </div>
  );
}
/* v0.99.71: Logo je Kunde – hochladen, aus Zwischenablage, von der Website laden */
// Logo neu zeichnen: Original + Größe (50–200 %) + Hintergrund → 160-px-Bild, das überall gleich angezeigt wird
function renderLogo(src, zoom = 100, bg = "weiss") {
  return new Promise((res) => { const im = new Image(); im.onload = () => { const P = 160, c = document.createElement("canvas"); c.width = c.height = P; const g = c.getContext("2d");
    if (bg === "weiss") { g.fillStyle = "#fff"; g.fillRect(0, 0, P, P); } else if (bg === "dunkel") { g.fillStyle = "#1c1c1e"; g.fillRect(0, 0, P, P); }
    const k = Math.min(P / im.width, P / im.height) * (zoom / 100), w = im.width * k, h = im.height * k; g.imageSmoothingQuality = "high"; g.drawImage(im, (P - w) / 2, (P - h) / 2, w, h);
    try { res(c.toDataURL("image/png")); } catch { res(src); } }; im.onerror = () => res(null); im.src = src; });
}
function ContactLogo({ c, set }) {
  const [busy, setBusy] = useState(""), ref = useRef(null);
  const z = c.logoZoom || 100, bg = c.logoBg || "weiss";
  const apply = async (orig, zz = z, bb = bg) => { const img = await renderLogo(orig, zz, bb); if (img) set({ logo: img, logoOrig: orig, logoZoom: zz, logoBg: bb }); else uiAlert("Bild konnte nicht gelesen werden"); };
  const fromFile = async (f) => { if (!f) return; setBusy("Logo wird gelesen …"); try { const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); }); const orig = await shrinkLogo(url, 400); if (orig) await apply(orig, 100, bg); else uiAlert("Bild konnte nicht gelesen werden"); } finally { setBusy(""); } };
  const tune = (zz, bb) => { const orig = c.logoOrig || c.logo; if (orig) apply(orig, zz, bb); };
  const fromWeb = async () => { if (!c.name?.trim()) return uiAlert("Bitte zuerst den Namen eintragen."); setBusy("Logo wird auf der Website gesucht …");
    try { const r = await fetch("/api/logo", { method: "POST", headers: { "content-type": "application/json", "x-app-token": ls.get("appToken", "") }, body: JSON.stringify({ items: [{ key: c.id || "k", name: c.name, purpose: [c.web, c.email && c.email.split("@")[1]].filter(Boolean).join(" ") }] }) });
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
      const x = (j.results || [])[0], orig = x?.logo && await shrinkLogo(x.logo, 400); if (orig) await apply(orig, 100, bg); else uiAlert("Kein Logo gefunden – du kannst eines hochladen."); }
    catch (e) { uiAlert("Logo-Suche nicht möglich: " + e.message); } finally { setBusy(""); } };
  const fromClip = async () => { try { for (const it of await navigator.clipboard.read()) { const t = it.types.find((x) => x.startsWith("image/")); if (t) return fromFile(await it.getType(t)); } uiAlert("In der Zwischenablage ist kein Bild."); } catch { uiAlert("Zwischenablage nicht lesbar – Bild bitte als Datei hochladen."); } };
  return (<div className="ctlogo" onPaste={(e) => { const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); fromFile(f); } }}
    onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const f = [...(e.dataTransfer?.files || [])].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); fromFile(f); } }}>
    <span className={"ctlogoprev" + (c.logo ? " has" : "")}>{c.logo ? <img src={c.logo} alt="Logo" /> : (c.name || "?").trim().slice(0, 1).toUpperCase()}</span>
    <div className="grow"><b>Logo</b><small className="muted block">{busy || "Wird in Kundenliste, Rechnungen und Mahnungen angezeigt. Bild hierher ziehen geht auch."}</small>
      <div className="row ctlogobtns">
        <button type="button" className="btn sm" disabled={!!busy} onClick={() => ref.current?.click()}>📷 Hochladen</button>
        <button type="button" className="btn sm" disabled={!!busy} onClick={fromWeb} title="Sucht das Logo über den Namen bzw. die Website">🌐 Von Website</button>
        <button type="button" className="btn sm" disabled={!!busy} onClick={fromClip}>📋 Einfügen</button>
        {c.logo && <button type="button" className="link small red" onClick={() => set({ logo: null, logoOrig: null, logoZoom: null, logoBg: null })}>Entfernen</button>}
      </div>
      {c.logo && <div className="ctlogotune">
        <label className="ctlogoz"><span>Größe</span><input type="range" min="50" max="200" step="5" value={z} onChange={(e) => tune(+e.target.value, bg)} aria-label="Logo-Größe" /><span className="ctlogov">{z} %</span>{z !== 100 && <button type="button" className="link small" onClick={() => tune(100, bg)}>↺</button>}</label>
        <div className="seg ctlogobg">{[["weiss", "Weiß"], ["transparent", "Transparent"], ["dunkel", "Dunkel"]].map(([k, l]) => <button key={k} type="button" className={bg === k ? "on" : ""} onClick={() => tune(z, k)}>{l}</button>)}</div>
      </div>}</div>
    <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; fromFile(f); }} />
  </div>);
}
function ContactEditor({ c: init, onSave, onDelete, onClose }) {
  const [types] = useContactTypes();
  const [c, setC] = useState(init);
  const set = (p) => setC((x) => ({ ...x, ...p }));
  const f = (k, label, ph = "", type = "text") => <label>{label}<input type={type} value={c[k] || ""} placeholder={ph} onChange={(e) => set({ [k]: e.target.value })} /></label>;
  return (
    <Win dock="kunde" tint={tintOf("firma")} id="contact" onClose={onClose} dirty={JSON.stringify(c) !== JSON.stringify(init)}>
      <div className="panelhead"><b>{init.name || "Neuer Kontakt"}</b><button className="btn primary" disabled={!c.name?.trim()} onClick={() => { onSave(c); onClose(); }}>Speichern</button><XBtn /></div>
      <WinHero icon={initials(c.name)} img={c.logo} title={c.name || "Neuer Kontakt"} scope={<FirmaPill />} chip={[c.type || types[0]?.name, c.number].filter(Boolean).join(" · ")} hint={[c.email, c.phone || c.mobile].filter(Boolean).join(" · ") || null} />
      <div className="typepick">{types.map((t) => <button key={t.id} className={"chip" + ((c.type || types[0]?.name) === t.name ? " on" : "")} style={(c.type || types[0]?.name) === t.name ? undefined : { color: t.color }} onClick={() => set({ type: t.name })}><TypeGlyph t={t} /> {t.name}</button>)}</div>
      <ContactLogo c={c} set={set} />
      <fieldset><legend>Kontakt</legend>
        <div className="grid2">{f("name", "Name / Firma", "z. B. Muster GmbH")}{f("contact", "Ansprechperson", "z. B. Frau Huber")}</div>
        <AddressText value={c.address || ""} onChange={(a) => set({ address: a })} />
        <div className="grid2">{f("email", "E-Mail", "", "email")}{f("phone", "Telefon", "", "tel")}</div>
        <div className="grid2">{f("mobile", "Mobil", "", "tel")}{f("web", "Website")}</div>
      </fieldset>
      <fieldset><legend>Geschäftlich</legend>
        <div className="grid2">{f("number", "Kundennummer")}{f("uid", "UID-Nr.", "ATU…")}</div>
        <label>Standard-Währung für Rechnungen<CurSelect value={c.currency || "EUR"} onChange={(v) => set({ currency: v === "EUR" ? undefined : v })} /></label>
        <div className="grid2">{f("iban", "IBAN")}{f("birthday", "Geburtstag", "", "date")}</div>
      </fieldset>
      <label>Notiz<textarea rows={3} value={c.note || ""} onChange={(e) => set({ note: e.target.value })} /></label>
      {init.name && <button className="link red" style={{ marginTop: 12 }} onClick={async () => (await uiAsk(`Kontakt „${c.name}“ löschen?`)) && (onDelete(c), onClose())}>Kontakt löschen</button>}
    </Win>
  );
}
/* Kontaktauswahl des Handys (Android/Chrome); null = nicht verfügbar → .vcf-Datei */
async function pickPhoneContacts() {
  if (!("contacts" in navigator && "select" in navigator.contacts)) return null;
  try {
    const props = await navigator.contacts.getProperties().catch(() => ["name", "email", "tel"]);
    const res = await navigator.contacts.select(props.filter((x) => ["name", "email", "tel", "address"].includes(x)), { multiple: true });
    return res.map((r) => ({ name: (r.name || [])[0] || "", email: (r.email || [])[0] || "", phone: (r.tel || [])[0] || "",
      address: r.address?.[0] ? [(r.address[0].addressLine || []).join(" "), [r.address[0].postalCode, r.address[0].city].filter(Boolean).join(" "), r.address[0].country].filter(Boolean).join("\n") : "" })).filter((c) => c.name);
  } catch (e) { return e.name === "AbortError" || e.name === "InvalidStateError" ? [] : null; }
}
/* vCard (.vcf) lesen – Export aus iPhone/Mac-Kontakten, Android, Google, Outlook */
const cityOf = (a) => { const l = String(a || "").split("\n"); return l.find((x) => /^\d{4,5}\s/.test(x.trim())) || l[l.length - 1] || ""; };
/* ---------- v1.0.8: Kontakte importieren – alle Quellen an einem Ort ----------
   Mac-App: Apple-Kontakte (inkl. iCloud) direkt · Android/Chrome: Kontaktauswahl des Handys ·
   überall: Outlook / Microsoft 365 und Google Kontakte (Anmeldung, nur Lesen) · vCard-Datei */
const CT_HELP = {
  mscontacts: ["Microsoft Entra / Azure → App-Registrierungen → deine FinDocu-App (dieselbe wie für OneDrive)", "API-Berechtigungen → Berechtigung hinzufügen → Microsoft Graph → Delegierte Berechtigungen → „Contacts.Read“ → Hinzufügen", "Keine Administrator-Zustimmung nötig – beim ersten Import fragt Microsoft dich selbst"],
  gcontacts: ["Google Cloud Console → dasselbe Projekt wie für Google Drive", "APIs & Dienste → Bibliothek → „People API“ → Aktivieren", "OAuth-Zustimmungsbildschirm → Bereiche → „…/auth/contacts.readonly“ hinzufügen (im Testmodus: dich als Testnutzer eintragen)"]
};
function ContactSourcesWin({ onPicked, onVcf, onClose }) {
  const [avail, setAvail] = useState({}), [conn, setConn] = useState({}), [busy, setBusy] = useState(""), [err, setErr] = useState(""), [help, setHelp] = useState("");
  const refresh = () => Promise.all(["mscontacts", "gcontacts"].map(async (id) => [id, !!(await kvGet("tok:" + id).catch(() => null))])).then((l) => setConn(Object.fromEntries(l)));
  useEffect(() => { contactsAvailable().then(setAvail).catch(() => {}); refresh(); }, []);
  const phoneOk = typeof navigator !== "undefined" && "contacts" in navigator && "select" in (navigator.contacts || {});
  const run = async (id, label, fn) => {
    setErr(""); setHelp(""); setBusy(id);
    try {
      const list = await fn();
      if (list === null) return;
      if (!list.length) { setErr(`${label}: keine Kontakte gefunden.`); return; }
      onPicked(list);
    } catch (e) { setErr(`${label}: ${e.message || e}`); if (/Berechtigung|verweigert|403/.test(e.message || "")) setHelp(id); }
    finally { setBusy(""); refresh(); }
  };
  const cloud = (id, icon, title, who) => {
    const on = avail[id];
    return (
      <div key={id} className="ctsrc">
        <button className="ctsrcbtn" disabled={!!busy} onClick={() => (on ? run(id, title, () => readCloudContacts(id)) : setHelp(help === id ? "" : id))}>
          <span className="ctsrcico" aria-hidden="true">{icon}</span>
          <span className="grow"><b>{title}</b><small className="muted block">{busy === id ? "Kontakte werden geladen …" : !on ? "Noch nicht eingerichtet – Anleitung anzeigen" : conn[id] ? `Verbunden · ${who}` : `Mit deinem ${who} anmelden · nur Lesen`}</small></span>
        </button>
        {on && conn[id] && !busy && <button className="link small" onClick={async () => { await logoutContacts(id); refresh(); }}>Abmelden</button>}
        {help === id && <ol className="small ctsrchelp">{(on ? [`Die Anmeldung funktioniert, aber ${title} gibt die Kontakte nicht frei:`, ...CT_HELP[id]] : [`${title} nutzt dieselbe App-Anmeldung wie die Cloud-Synchronisierung (${id === "mscontacts" ? "OneDrive" : "Google Drive"}) – diese ist ${srvWo()} noch nicht hinterlegt.`, ...CT_HELP[id]]).map((t, i) => <li key={i}>{t}</li>)}</ol>}
      </div>
    );
  };
  return (
    <Win id="ctsources" onClose={onClose} dirty={false} small>
      <div className="panelhead"><b>Kontakte importieren</b><XBtn /></div>
      <p className="muted small">Woher sollen die Kontakte kommen? Danach wählst du aus, welche übernommen werden – vorhandene werden erkannt.</p>
      <div className="ctsrclist">
        {isMacApp && <div className="ctsrc"><button className="ctsrcbtn" disabled={!!busy} onClick={() => run("apple", "Apple Kontakte", () => native("contacts_list"))}>
          <span className="ctsrcico" aria-hidden="true">📇</span>
          <span className="grow"><b>Apple Kontakte</b><small className="muted block">{busy === "apple" ? "Kontakte werden geladen … (beim ersten Mal fragt macOS um Erlaubnis)" : "Kontakte-App am Mac – inkl. iCloud, Exchange & Google-Konten"}</small></span></button></div>}
        {phoneOk && <div className="ctsrc"><button className="ctsrcbtn" disabled={!!busy} onClick={() => run("phone", "Handy-Kontakte", async () => (await pickPhoneContacts()) || [])}>
          <span className="ctsrcico" aria-hidden="true">📱</span>
          <span className="grow"><b>Handy-Kontakte</b><small className="muted block">Kontakte direkt am Handy auswählen</small></span></button></div>}
        {cloud("mscontacts", "✉️", "Outlook / Microsoft 365", "Microsoft-Konto")}
        {cloud("gcontacts", "🟦", "Google Kontakte", "Google-Konto")}
        <div className="ctsrc"><button className="ctsrcbtn" disabled={!!busy} onClick={onVcf}>
          <span className="ctsrcico" aria-hidden="true">📄</span>
          <span className="grow"><b>vCard-Datei (.vcf)</b><small className="muted block">Export aus jeder Kontakte-App – iPhone, Android, Outlook, Thunderbird …</small></span></button></div>
      </div>
      {err && <p className="warn small">{err}</p>}
    </Win>
  );
}
function ContactImportWin({ items: init, existing, onImport, onClose }) {
  const [items, setItems] = useState(() => init.map((c) => ({ ...c, on: !existing.some((x) => norm(x.name) === norm(c.name) || (c.email && norm(x.email) === norm(c.email))) })));
  const [q, setQ] = useState("");
  const dup = (c) => existing.some((x) => norm(x.name) === norm(c.name) || (c.email && norm(x.email) === norm(c.email)));
  const shown = items.map((c, i) => [c, i]).filter(([c]) => !q || norm(`${c.name} ${c.contact} ${c.email} ${c.phone} ${c.mobile}`).includes(norm(q)));
  const sel = items.filter((c) => c.on);
  return (
    <Win id="ctimport" onClose={onClose} dirty={false}>
      <div className="panelhead"><b>Kontakte übernehmen</b><button className="btn primary" disabled={!sel.length} onClick={() => onImport(sel)}>{sel.length} übernehmen</button><XBtn /></div>
      <p className="muted small">{items.length} Kontakt{items.length === 1 ? "" : "e"} gefunden. Bereits vorhandene (gleicher Name oder E-Mail) sind abgewählt.</p>
      <SearchBox placeholder="Filtern" value={q} onChange={setQ} />
      <div className="actions" style={{ marginTop: 0 }}>
        <button className="link" onClick={() => setItems((l) => l.map((c) => ({ ...c, on: true })))}>Alle</button>
        <button className="link" onClick={() => setItems((l) => l.map((c) => ({ ...c, on: false })))}>Keine</button>
      </div>
      {shown.map(([c, i]) => (
        <label key={i} className="frow click impcontact">
          <input type="checkbox" checked={c.on} onChange={(e) => setItems((l) => l.map((x, k) => (k === i ? { ...x, on: e.target.checked } : x)))} />
          <div className="grow"><b>{c.name}</b>{dup(c) && <small className="warnc"> · schon vorhanden</small>}
            <small className="muted block">{[c.contact, c.email, c.mobile || c.phone, cityOf(c.address)].filter(Boolean).join(" · ") || "—"}</small></div>
        </label>
      ))}
    </Win>
  );
}
function ContactsPage({ setTab, req = 0, busy, setBusy = () => {} }) {
  const mob = useMobileBeta();
  const [showDrop, setShowDrop] = useLsState("ctDrop", true);
  const dropVcf = async (files) => {
    let all = [];
    for (const [i, f] of files.entries()) { setBusy({ title: `Kontaktdatei ${i + 1} von ${files.length} wird gelesen …`, sub: f.name, done: i, total: files.length, n: files.length - i }); all = all.concat(parseVcf(await f.text())); }
    setBusy(null);
    if (!all.length) return uiAlert("Keine Kontakte in den Dateien gefunden.");
    setPicked(all.map((c) => ({ ...c, on: true })));
  };
  const [list, setList] = useLsState("customers", []);
  const [ctSort, setCtSort, ctDir] = useSortState("kunden", "name");
  const CT_SORTS = { name: ["Name", "A–Z", (a, b) => (a.name || "").localeCompare(b.name || "", "de")], neu: SORT_NEW, nummer: ["Nummer", "aufsteigend", (a, b) => String(a.number || "~").localeCompare(String(b.number || "~"), "de", { numeric: true })], ort: ["Ort", "A–Z", (a, b) => (a.city || "~").localeCompare(b.city || "~", "de")] };
  const [types] = useContactTypes();
  const typeOf = (c) => types.find((t) => t.name === (c.type || "Kunde")) || { name: c.type || "Kunde", icon: "👤", color: "#888" };
  const [picked, setPicked] = useState(null); // Import-Vorschau
  const vcfRef = useRef();
  useEffect(() => { if (ls.get("pendingContact", null)) { ls.set("pendingContact", null); setEdit({ id: uid(), type: "Kunde", name: "", number: nextNo() }); } }, [req]);
  useEffect(() => { const l = ls.get("pendingContactImport", null); if (l) { ls.set("pendingContactImport", null); setPicked(l.map((c) => ({ ...c, on: true }))); } }, [req]);
  const fromPhone = async () => {
    const out = await pickPhoneContacts();
    if (out === null) return vcfRef.current.click();
    if (out.length) setPicked(out.map((c) => ({ ...c, on: true })));
  };
  // v1.0.8: alle Kontaktquellen (Apple, Handy, Outlook, Google, vCard)
  const [sources, setSources] = useState(false);
  useEffect(() => { if (ls.get("pendingContactSources", null)) { ls.set("pendingContactSources", null); setSources(true); } }, [req]);
  useEffect(() => {   // Rückkehr von der Anmeldung (Outlook/Google) per Umleitung oder Deep-Link → Kontakte gleich laden
    const go = () => { const id = localStorage.getItem("ctNext"); if (!id) return; localStorage.removeItem("ctNext");
      readCloudContacts(id, { login: false }).then((l) => (l.length ? setPicked(l.map((c) => ({ ...c, on: true }))) : uiAlert("Keine Kontakte gefunden."))).catch((e) => uiAlert(e.message)); };
    go(); addEventListener("findocu-contacts", go); return () => removeEventListener("findocu-contacts", go);
  }, [req]);
  const [invoices, setInvoices] = useLsState("invoices", []);
  const [edit, setEdit] = useState(null), [q, setQ] = useState(""), [type, setType] = useState("alle");
  const [selId, setSelId] = useState(null), [assignOpen, setAssignOpen] = useState(false);
  const wide = false; // v0.94: Kundendatei am Desktop als schwebendes Fenster
  const selC = list.find((c) => c.id === selId) || null;
  useEdgeBack(() => setSelId(null), !!selC && mob);
  const unmatched = useMemo(() => invoices.filter((i) => i.customer?.name?.trim() && !custOf(i, list)), [invoices, list]);
  const assign = (invId, c) => setInvoices((l) => l.map((x) => (x.id === invId ? { ...x, customer: { ...(x.customer || {}), id: c.id } } : x)));
  const save = async (c) => {
    if (!list.some((x) => x.id === c.id)) { const no = await serverRecNo("cust", "K-", c.number); if (no === null) return; c = { ...c, number: no }; }
    setList((l) => (l.some((x) => x.id === c.id) ? l.map((x) => (x.id === c.id ? c : x)) : [...l, c]));
  };
  const nextNo = () => "K-" + String(list.reduce((m, c) => Math.max(m, parseInt(String(c.number || "").replace(/\D/g, ""), 10) || 0), 0) + 1).padStart(3, "0");
  const invMap = useMemo(() => { const m = new Map(); for (const i of invoices) { if (i.kind !== "rechnung" || ["entwurf", "storniert"].includes(i.status)) continue; const c = custOf(i, list); if (c) (m.get(c.id) || m.set(c.id, []).get(c.id)).push(i); } return m; }, [invoices, list]);
  const invOf = (c) => invMap.get(c.id) || [];
  const shown = list.filter((c) => type === "alle" || (c.type || "Kunde") === type)
    .filter((c) => !q || norm(`${c.name} ${c.contact} ${c.email} ${c.phone} ${c.address} ${c.number}`).includes(norm(q)))
    .sort((a, b) => ctDir * (CT_SORTS[ctSort] || CT_SORTS.name)[2](a, b));
  const shownV = useProgressiveAuto(shown);
  const [custCols, setCustCols] = useCols("kunden", CUST_COLS);
  const vcard = (c) => {
    const v = ["BEGIN:VCARD", "VERSION:3.0", `FN:${c.name}`, c.contact && `NOTE:Ansprechperson ${c.contact}`, c.email && `EMAIL:${c.email}`, c.phone && `TEL;TYPE=WORK:${c.phone}`, c.mobile && `TEL;TYPE=CELL:${c.mobile}`,
      c.address && `ADR;TYPE=WORK:;;${c.address.replace(/\n/g, ";")};;;;`, c.web && `URL:${c.web}`, "END:VCARD"].filter(Boolean).join("\r\n");
    downloadFiles([new File([v], safeName(c.name) + ".vcf", { type: "text/vcard" })]);
  };
  const detail = selC && <CustomerDetail c={selC} customers={list} invoices={invoices} typeOf={typeOf} back={mob} onBack={() => setSelId(null)} onEdit={() => setEdit(selC)} setTab={setTab} vcard={vcard} />;
  // v1.0.8: Export-Möglichkeiten (Menü ⋯ und ＋-Menü „Kunden exportieren“)
  const ctExp = [
          { label: "📇 vCard (.vcf)", sub: "für Handy, Outlook, iCloud", run: () => saveBlob(new Blob([vcardText(shown)], { type: "text/vcard" }), `kontakte-${isoToday()}.vcf`) },
          { label: "📊 Excel (.xlsx)", run: () => downloadXlsx(`kontakte-${isoToday()}.xlsx`, [{ name: "Kontakte", head: ["Nr.", "Art", "Name", "Ansprechperson", "Anschrift", "E-Mail", "Telefon", "Mobil", "Web", "UID", "Notiz"], rows: shown.map((c) => [c.number || "", c.type || "Kunde", c.name || "", c.contact || "", String(c.address || "").replace(/\n/g, ", "), c.email || "", c.phone || "", c.mobile || "", c.web || "", c.uid || "", c.note || ""]) }]) },
          { label: "🖨️ PDF (Kontaktliste)", sub: "zum Drucken oder Weitergeben", run: async () => { try { const co = { ...CO_DEFAULT, ...ls.get("company", {}) };
            saveBlob(await tablePdf({ title: `Kontaktliste${type !== "alle" ? " – " + type : ""}`, subtitle: `${co.name ? co.name + " · " : ""}${shown.length} Kontakte · Stand ${fmtDate(isoToday())}`, landscape: true, fontSize: 8,
              columns: [{ label: "Nr.", w: 0.8 }, { label: "Art", w: 1 }, { label: "Name", w: 2.6 }, { label: "Ansprechperson", w: 1.7 }, { label: "Anschrift", w: 3 }, { label: "E-Mail", w: 2.5 }, { label: "Telefon", w: 1.6 }, { label: "Mobil", w: 1.6 }, { label: "UID", w: 1.3 }],
              rows: shown.map((c) => [c.number || "", c.type || "Kunde", c.name || "", c.contact || "", String(c.address || "").replace(/\n/g, ", "), c.email || "", c.phone || "", c.mobile || "", c.uid || ""]), empty: "Keine Kontakte." }), `kontakte-${isoToday()}.pdf`); } catch (e) { uiAlert("PDF fehlgeschlagen: " + e.message); } } },
          { label: "📄 CSV", run: () => downloadCsv(`kontakte-${isoToday()}.csv`, ["Nr.", "Art", "Name", "Ansprechperson", "Anschrift", "E-Mail", "Telefon", "Mobil", "Web", "UID"], shown.map((c) => [c.number || "", c.type || "Kunde", c.name || "", c.contact || "", String(c.address || "").replace(/\n/g, ", "), c.email || "", c.phone || "", c.mobile || "", c.web || "", c.uid || ""])) }];
  const [expOpen, setExpOpen] = useState(false);
  useEffect(() => { if (ls.get("pendingContactExport", null)) { ls.set("pendingContactExport", null); setExpOpen(true); } }, [req]);
  return (
    <div className="ctpage">
      {mob && selC ? <div className="mpage custpage">{detail}</div> : mob ? (
      <div className="mpage">
        <MActs items={[{ label: "＋ Kontakt", primary: true, run: () => setEdit({ id: uid(), type: "Kunde", name: "", number: nextNo() }) }, unmatched.length > 0 && { label: `🔗 Zuordnen (${unmatched.length})`, run: () => setAssignOpen(true) }, { label: "📥 Importieren", run: () => setSources(true) }, { label: "📇 .vcf", run: () => vcfRef.current?.click() }]} />
        <input ref={vcfRef} type="file" accept=".vcf,text/vcard,text/x-vcard" multiple hidden onChange={async (e) => {
          const files = [...e.target.files]; e.target.value = ""; let all = [];
          for (const f of files) all = all.concat(parseVcf(await f.text()));
          if (!all.length) return uiAlert("Keine Kontakte in der Datei gefunden.");
          setPicked(all.map((c) => ({ ...c, on: true })));
        }} />
        <MBar q={q} setQ={setQ} placeholder="Name, E-Mail, Telefon, Ort suchen" lk={{ sortBy: ctSort, setSortBy: setCtSort, dir: ctDir, sorts: CT_SORTS }}
          chips={[["alle", "Alle", list.length, type === "alle", () => setType("alle")], ...types.map((t) => ["t:" + t.id, <><TypeGlyph t={t} /> {t.name}</>, list.filter((c) => (c.type || "Kunde") === t.name).length, type === t.name, () => setType(t.name)])]} />
        {busy && <ImportBar {...busy} />}
        <MScroll>
          {!shown.length && <MEmpty>{list.length ? "Keine Treffer." : "Noch keine Kontakte – mit „＋ Kontakt“ anlegen oder aus dem Handy übernehmen."}</MEmpty>}
          {mGroup(shownV, (c) => ((c.name || "#").trim()[0] || "#").toUpperCase()).map(([L, l]) => (
            <React.Fragment key={L}>
              <MHead right={l.length}>{L}</MHead>
              {l.map((c) => { const inv = invOf(c), open = inv.filter((i) => i.status !== "bezahlt"), tp = typeOf(c), tel = (c.mobile || c.phone || "").replace(/\s/g, ""); return (
                <MItem key={c.id} icon={<MAvatar text={c.name} color={tp.color} logo={c.logo} />} title={c.name || "Ohne Name"} tags={[{ label: <><TypeGlyph t={tp} /> {tp.name}</>, color: tp.color }]}
                  sub={[c.contact, cityOf(c.address), c.number].filter(Boolean).join(" · ")}
                  amount={inv.length ? fmtMoney(inv.reduce((s, i) => s + invEur(i), 0)) : null} amountSub={inv.length ? `${inv.length} Rechn.${open.length ? " · " + open.length + " offen" : ""}` : null}
                  onClick={() => setSelId(c.id)}
                  swipe={{ left: [setTab && { icon: "🧾", label: "Rechnung", bg: "#0ea5e9", run: () => { ls.set("pendingInvoice", { kind: "rechnung", customer: c }); setTab("invoices"); } }, { icon: "📇", label: "vCard", bg: "#8b5cf6", run: () => vcard(c) }],
                    right: [tel && { icon: "📞", label: "Anrufen", bg: "#16a34a", run: () => (location.href = "tel:" + tel) }, c.email && { icon: "✉️", label: "Mail", bg: "#3b82f6", run: () => (location.href = "mailto:" + c.email) }] }} />); })}
            </React.Fragment>
          ))}
        </MScroll>
      </div>
      ) : (<div className="custsplit"><div className="custlist">
      <div className="invbar lbhidden">
        <input ref={vcfRef} type="file" accept=".vcf,text/vcard,text/x-vcard" multiple hidden onChange={async (e) => {
          const files = [...e.target.files]; e.target.value = ""; let all = [];
          for (const f of files) all = all.concat(parseVcf(await f.text()));
          if (!all.length) return uiAlert("Keine Kontakte in der Datei gefunden.");
          setPicked(all.map((c) => ({ ...c, on: true })));
        }} />
      </div>
      {false && !("contacts" in navigator && "select" in (navigator.contacts || {})) && <p className="muted small hint">📱 <b>iPhone – direkt aus dem Adressbuch:</b> Einstellungen → Apps → Safari → Erweitert → Feature Flags → „Contact Picker API“ einschalten, dann FinDocu neu öffnen. Danach öffnet „Aus Handy-Kontakten“ die Kontaktauswahl des iPhones. <b>Ohne diese Einstellung:</b> Kontakte-App → Kontakte markieren → Teilen → „In Dateien sichern“ und die .vcf-Datei hier wählen. <b>Mac:</b> Kontakte → Ablage → Exportieren → vCard. <b>Android/Chrome:</b> funktioniert direkt.</p>}
      <ListBar q={q} setQ={setQ} placeholder="Name, E-Mail, Telefon, Ort suchen" id="kunden" hits={shown.length} lk={{ sortBy: ctSort, setSortBy: setCtSort, dir: ctDir, sorts: CT_SORTS }}
        tabs={[["alle", "Alle", list.length], ...types.map((t) => [t.name, t.name, list.filter((c) => (c.type || "Kunde") === t.name).length])]} tab={type} setTab={setType}
        actions={[{ k: "new", icon: "＋", title: "Neuer Kontakt", run: () => setEdit({ id: uid(), type: "Kunde", name: "", number: nextNo() }) },
          unmatched.length > 0 && { k: "assign", icon: "🔗", title: `Rechnungen zuordnen (${unmatched.length})`, sub: "Rechnungen ohne passenden Kunden", run: () => setAssignOpen(true) }, { k: "drop", icon: "📥", title: "Ablagefeld", sub: "ein-/ausblenden", on: showDrop, run: () => setShowDrop(!showDrop) }, { k: "phone", icon: "📥", title: "Kontakte importieren", sub: "Apple, Handy, Outlook, Google, vCard", run: () => setSources(true) },
          setTab && { k: "set", icon: "⚙︎", title: "Kontaktarten bearbeiten", run: () => { ls.set("openSettingsSec", "kontaktarten"); setTab("settings"); } }, { head: "Export" }, ...exp2pick([{ head: `${shown.length} Kontakte (aktueller Filter)` }, ...ctExp].filter((x) => !x.head))]} />
      {showDrop ? <DropField onFiles={dropVcf} onHide={() => setShowDrop(false)} busy={!!busy} title="Kontaktdateien (.vcf) oder Ordner hierher ziehen" what="vCard (.vcf)"
        accept=".vcf,text/vcard,text/x-vcard" isOk={(f) => /\.vcf$/i.test(f.name) || /vcard/i.test(f.type)} emptyMsg="Keine .vcf-Kontaktdateien gefunden." />
        : null}
      {busy && <ImportBar {...busy} />}
      <FitScroll card cols={["Name", "Art · Ort", "Offen"]}>
      <section className="tile ctlist">
        {!shown.length && <p className="muted small">{list.length ? "Keine Treffer." : "Noch keine Kontakte. Mit „＋ Kontakt“ anlegen, mit „📥 Kontakte importieren“ (Apple, Handy, Outlook, Google, vCard) übernehmen – Kunden aus Rechnungen werden hier automatisch gespeichert („Kunde merken“)."}</p>}
        <ColTable DEF={CUST_COLS} cfg={custCols} setCfg={setCustCols} list={() => <>
        {shownV.map((c) => { const inv = invOf(c), open = inv.filter((i) => i.status !== "bezahlt"); return (
            <div key={c.id} className={"frow click contactrow" + (selId === c.id && !mob ? " sel" : "")} onClick={() => setSelId(c.id)}>
              {c.logo ? <span className="caticon logo custlogo" style={{ width: 42, height: 42 }}><img src={c.logo} alt="" /></span> : <span className="caticon avatar" style={{ width: 42, height: 42 }}>{(c.name || "?").trim().slice(0, 1).toUpperCase()}</span>}
              <div className="grow">
                <b>{c.name}</b> <small style={{ color: typeOf(c).color }}><TypeGlyph t={typeOf(c)} /> {typeOf(c).name}</small> <small className="muted">{c.number || ""}</small>
                <small className="muted block">{[c.contact, cityOf(c.address)].filter(Boolean).join(" · ")}</small>
                <div className="cactions" onClick={(e) => e.stopPropagation()}>
                  {c.email && <a className="chip" href={`mailto:${c.email}`}>✉️ {c.email}</a>}
                  {(c.phone || c.mobile) && <a className="chip" href={`tel:${(c.mobile || c.phone).replace(/\s/g, "")}`}>📞 {c.mobile || c.phone}</a>}
                  {setTab && <button className="chip" onClick={() => { ls.set("pendingInvoice", { kind: "rechnung", customer: c }); setTab("invoices"); }}>🧾 Rechnung</button>}
                  <button className="chip" onClick={() => vcard(c)}>📇 vCard</button>
                </div>
              </div>
              {!!inv.length && <div className="right"><b>{fmtMoney(inv.reduce((s, i) => s + invEur(i), 0))}</b><small className={"block " + (open.length ? "warnc" : "muted")}>{inv.length} Rechnung{inv.length === 1 ? "" : "en"}{open.length ? ` · ${open.length} offen` : ""}</small></div>}
            </div>); })}
          </>} table={() => shownV.map((c) => { const inv = invOf(c), open = inv.filter((i) => i.status !== "bezahlt"); return (
          <ColRow key={c.id} DEF={CUST_COLS} cfg={custCols} className={"contactrow" + (selId === c.id ? " sel" : "")} onClick={() => setSelId(c.id)}
            lead={c.logo ? <span className="caticon logo custlogo" style={{ width: 34, height: 34 }}><img src={c.logo} alt="" /></span> : <span className="caticon avatar" style={{ width: 34, height: 34 }}>{(c.name || "?").trim().slice(0, 1).toUpperCase()}</span>}
            cells={{ name: <><b className="invname">{c.name}</b>{c.contact && <small className="muted block">{c.contact}</small>}</>, type: <span style={{ color: typeOf(c).color }}><TypeGlyph t={typeOf(c)} /> {typeOf(c).name}</span>,
              nr: c.number || <span className="muted">–</span>, city: cityOf(c.address) || <span className="muted">–</span>,
              contact: <span className="ccontact" onClick={(e) => e.stopPropagation()}>{c.email && <a className="iconbtn" title={c.email} href={`mailto:${c.email}`}>✉️</a>}{(c.phone || c.mobile) && <a className="iconbtn" title={c.mobile || c.phone} href={`tel:${(c.mobile || c.phone).replace(/\s/g, "")}`}>📞</a>}{!c.email && !c.phone && !c.mobile && <span className="muted">–</span>}</span>,
              open: inv.length ? <><b className="invamt">{fmtMoney(inv.reduce((s, i) => s + invEur(i), 0))}</b><small className={"block " + (open.length ? "warnc" : "muted")}>{inv.length} Rechnung{inv.length === 1 ? "" : "en"}{open.length ? ` · ${open.length} offen` : ""}</small></> : <span className="muted">–</span> }}
            trail={<span className="invacts">{setTab && <button className="iconbtn" title="Neue Rechnung" onClick={() => { ls.set("pendingInvoice", { kind: "rechnung", customer: c }); setTab("invoices"); }}>🧾</button>}<button className="iconbtn" title="vCard" onClick={() => vcard(c)}>📇</button></span>} />); })} />
      </section>
      </FitScroll>
      </div></div>)}
      {!mob && selC && createPortal(<Win dock="kunde" tint={tintOf("firma")} id="custdet" onClose={() => setSelId(null)} dirty={false} className="custwin" defW={720}>
        <div className="panelhead"><b>Kundendatei</b><XBtn /></div>
        <div className="custwinbody">{detail}</div>
      </Win>, document.querySelector(".app") || document.body)}
      {assignOpen && <AssignWin items={unmatched} customers={list} onAssign={assign} onNew={async (i) => { const no = await serverRecNo("cust", "K-", nextNo()); if (no === null) return; const c = { id: uid(), type: "Kunde", number: no, ...i.customer }; c.id = c.id && !list.some((x) => x.id === c.id) ? c.id : uid(); setList((l) => [...l, c]); assign(i.id, c); }} onClose={() => setAssignOpen(false)} />}
      {expOpen && <Win id="ctexport" onClose={() => setExpOpen(false)} dirty={false} small>
        <div className="panelhead"><b>Kunden exportieren</b><XBtn /></div>
        <p className="muted small">{shown.length} Kontakt{shown.length === 1 ? "" : "e"}{shown.length !== list.length ? " (aktueller Filter)" : ""} – in welchem Format?</p>
        <div className="ctsrclist">{ctExp.map((e, i) => { const [ic, ...t] = e.label.split(" "); return (
          <div key={i} className="ctsrc"><button className="ctsrcbtn" disabled={!shown.length} onClick={() => { setExpOpen(false); e.run(); }}>
            <span className="ctsrcico" aria-hidden="true">{ic}</span><span className="grow"><b>{t.join(" ")}</b>{e.sub && <small className="muted block">{e.sub}</small>}</span></button></div>); })}</div>
      </Win>}
      {sources && <ContactSourcesWin onClose={() => setSources(false)} onVcf={() => { setSources(false); vcfRef.current?.click(); }} onPicked={(l) => { setSources(false); setPicked(l.map((c) => ({ ...c, on: true }))); }} />}
      {picked && <ContactImportWin items={picked} existing={list} onClose={() => setPicked(null)} onImport={async (sel) => {
        let n = list.reduce((m, c) => Math.max(m, parseInt(String(c.number || "").replace(/\D/g, ""), 10) || 0), 0);
        const add = [];
        for (const c of sel) { const { on, ...rest } = c; const no = await serverRecNo("cust", "K-", "K-" + String(n + 1).padStart(3, "0")); if (no === null) return; n = Math.max(n + 1, parseInt(no.slice(2), 10) || 0); add.push({ id: uid(), type: "Kunde", number: no, ...rest }); }
        setList((l) => [...l, ...add]);
        setPicked(null);
      }} />}
      {edit && <ContactEditor c={edit} onSave={save} onDelete={(c) => setList((l) => l.filter((x) => x.id !== c.id))} onClose={() => setEdit(null)} />}
    </div>
  );
}
const custMatch = (c, inv) => { const k = inv?.customer; if (!k || !c) return false; if (k.id) return k.id === c.id;
  return !!(c.number && k.number && String(c.number).trim() === String(k.number).trim()) || (!!c.name && norm(k.name || "") === norm(c.name)); };
function custLedger(invs) {
  const ev = [];
  for (const x of invs.filter((i) => i.kind === "rechnung" && i.number && !["entwurf", "storniert"].includes(i.status))) {
    ev.push({ d: x.date, t: "Rechnung " + x.number, amt: invEur(x), x });
    (x.reminders || []).forEach((r, i) => { if (Number(r.fee)) ev.push({ d: r.date, t: `${remindName(r.level)} ${x.number}`, amt: Number(r.fee), x, ri: i }); });
    if (x.status === "bezahlt") ev.push({ d: x.paidAt || x.date, t: "Zahlung " + x.number, amt: -(invEur(x) + (x.reminders || []).reduce((s, r) => s + (Number(r.fee) || 0), 0)), x, pay: true });
  }
  ev.sort((a, b) => (a.d || "").localeCompare(b.d || "") || (a.pay ? 1 : 0) - (b.pay ? 1 : 0));
  let bal = 0; for (const e of ev) { bal = r2(bal + e.amt); e.bal = bal; }
  return ev;
}
function CustomerDetail({ c, customers = [], invoices, typeOf, back, onBack, onEdit, setTab, vcard }) {
  const [sub, setSub] = useState("uebersicht");
  useEffect(() => setSub("uebersicht"), [c.id]);
  const co = { ...CO_DEFAULT, ...ls.get("company", {}) };
  const mine = invoices.filter((i) => (customers.length ? custOf(i, customers)?.id === c.id : custMatch(c, i))).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const rech = mine.filter((i) => i.kind === "rechnung"), ang = mine.filter((i) => i.kind === "angebot");
  const valid = rech.filter((i) => !["entwurf", "storniert"].includes(i.status));
  const open = valid.filter((i) => ["offen", "überfällig"].includes(invState(i))), over = open.filter((i) => invState(i) === "überfällig");
  const yr = todayISO().slice(0, 4), revYear = valid.filter((i) => (i.date || "").startsWith(yr)).reduce((s, i) => s + invEur(i), 0);
  const paid = valid.filter((i) => i.status === "bezahlt" && i.paidAt && i.date);
  const avgDays = paid.length ? Math.round(paid.reduce((s, i) => s + Math.max(0, (new Date(i.paidAt) - new Date(i.date)) / 864e5), 0) / paid.length) : null;
  const rems = rech.flatMap((x) => (x.reminders || []).map((r, i) => ({ x, r, i }))).sort((a, b) => (b.r.date || "").localeCompare(a.r.date || ""));
  const led = custLedger(rech), saldo = led.length ? led[led.length - 1].bal : 0;
  const tp = typeOf(c), tel = (c.mobile || c.phone || "").replace(/\s/g, "");
  const pdf = async (x, i) => { const r = i != null ? x.reminders[i] : null; openPdf(await buildInvoicePdf(i != null ? { ...x, reminders: x.reminders.slice(0, i + 1) } : x, co, r), invFileName(x, r), "", c.email || x.customer?.email); };
  const newInv = (kind) => { ls.set("pendingInvoice", { kind, customer: c }); setTab?.("invoices"); };
  const topArt = (() => { const m = {}; valid.forEach((i) => (i.items || []).forEach((it) => { if (it.text) m[it.text] = (m[it.text] || 0) + 1; })); return Object.entries(m).sort((a, b) => b[1] - a[1])[0]?.[0]; })();
  const nextDue = open.map((i) => invDueEff(i)).filter(Boolean).sort()[0];
  const ledPdf = async () => saveBlob(await tablePdf({ title: `Kundenkonto ${c.name}`, subtitle: `${c.number ? "Kundennr. " + c.number + " · " : ""}Stand ${fmtDate(isoToday())}`,
    kpis: [["Saldo", fmtMoney(saldo)], ["Offen", fmtMoney(open.reduce((s, i) => s + invEur(i), 0))], ["Rechnungen", String(valid.length)]],
    columns: [{ label: "Datum", w: 1.2 }, { label: "Buchung", w: 4 }, { label: "Soll €", w: 1.3, align: "right" }, { label: "Haben €", w: 1.3, align: "right" }, { label: "Saldo €", w: 1.3, align: "right" }],
    rows: led.map((e) => [fmtDate(e.d), e.t, e.amt > 0 ? r2e(e.amt) : "", e.amt < 0 ? r2e(-e.amt) : "", r2e(e.bal)]) }), `Kundenkonto-${safeName(c.name)}-${isoToday()}.pdf`);
  const invRow = (x) => { const s = invState(x), ui = STATE_UI[s] || [s, ""]; return (
    <div key={x.id} className="frow click cdrow" onClick={() => pdf(x)}>
      <div className="grow"><b>{x.number || (x.kind === "angebot" ? "Angebot (Entwurf)" : "Entwurf")}</b><small className="muted block">{fmtDate(x.date)}{x.kind === "rechnung" && ["offen", "überfällig"].includes(s) ? " · fällig " + fmtDate(invDueEff(x)) : x.paidAt ? " · bezahlt " + fmtDate(x.paidAt) : ""}{(x.items || [])[0]?.text ? " · " + x.items[0].text : ""}</small></div>
      <div className="right"><b>{fmtInv(x)}</b><span className={"stpill " + ui[1]}>{ui[0]}</span></div>
    </div>); };
  const tabs = [["uebersicht", "Übersicht"], ["rechnungen", "Rechnungen", rech.length], ["angebote", "Angebote", ang.length], ["mahnungen", "Mahnungen", rems.length], ["konto", "Konto"]];
  return (<div className="custdet">
    {back && <div className="docsubbar"><button className="navback" data-fback="1" onClick={onBack}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg><span>Kunden</span></button></div>}
    <div className="cdhead" data-dockhead="">
      {c.logo ? <span className="caticon logo custlogo cdav"><img src={c.logo} alt="" /></span> : <span className="caticon avatar cdav" style={{ color: tp.color }}>{(c.name || "?").trim().slice(0, 1).toUpperCase()}</span>}
      <div className="grow"><b className="cdname">{c.name}</b><small className="muted block"><span style={{ color: tp.color }}><TypeGlyph t={tp} /> {tp.name}</span>{c.number ? " · " + c.number : ""}{cityOf(c.address) ? " · " + cityOf(c.address) : ""}</small></div>
      <div className="cdacts">
        {c.email && <a className="iconbtn" href={`mailto:${c.email}`} title={c.email} aria-label="E-Mail">✉︎</a>}
        {tel && <a className="iconbtn" href={`tel:${tel}`} title={c.mobile || c.phone} aria-label="Anrufen">☎︎</a>}
        <button className="iconbtn" title="Kontakt bearbeiten" aria-label="Kontakt bearbeiten" onClick={onEdit}><IcoEdit /></button>
        <PickMenu btnClass="btn lbmore" label="⋯" title="Kunde" items={[setTab && { k: "r", icon: "🧾", title: "Neue Rechnung", run: () => newInv("rechnung") }, setTab && { k: "a", icon: "📝", title: "Neues Angebot", run: () => newInv("angebot") },
          { k: "k", icon: "📒", title: "Kundenkonto als PDF", run: ledPdf }, open.length > 0 && { k: "op", icon: "📮", title: "Offene Posten als PDF", run: async () => saveBlob(await openItemsPdf(rech), `Offene-Posten-${safeName(c.name)}.pdf`) }, vcard && { k: "v", icon: "📇", title: "vCard", run: () => vcard(c) }].filter(Boolean)} />
      </div>
    </div>
    <div className="cdkpis">
      <div><small>Umsatz {yr}</small><b>{fmtMoney(revYear)}</b><small>gesamt {fmtMoney(valid.reduce((s, i) => s + invEur(i), 0))}</small></div>
      <div className={open.length ? "warn" : ""}><small>Offen</small><b className={over.length ? "neg" : ""}>{fmtMoney(open.reduce((s, i) => s + invEur(i), 0))}</b><small>{open.length ? `${open.length} Rechn.${over.length ? " · " + over.length + " überfällig" : ""}` : "alles bezahlt"}</small></div>
      <div><small>Rechnungen</small><b>{valid.length}</b><small>{ang.length ? ang.length + (ang.length === 1 ? " Angebot" : " Angebote") : " "}</small></div>
      <div><small>Ø Zahlungsdauer</small><b>{avgDays != null ? avgDays + " Tage" : "–"}</b></div>
    </div>
    <div className="lbtabs cdtabs" role="tablist">{tabs.map(([k, l, n]) => <button key={k} role="tab" aria-selected={sub === k} className={"lbtab" + (sub === k ? " on" : "")} onClick={() => setSub(k)}>{l}{n != null && <small>{n}</small>}</button>)}</div>
    <div className="cdbody">
      {sub === "uebersicht" && <section className="tile cdlist">
        {over.length > 0 ? <div className="frow"><span className="grow">Überfällig</span><b className="neg">{over.length} Rechnung{over.length === 1 ? "" : "en"} · {fmtMoney(over.reduce((s, i) => s + invEur(i), 0))}</b></div>
          : nextDue ? <div className="frow"><span className="grow">Nächste Fälligkeit</span><b>{fmtDate(nextDue)}</b></div> : null}
        {rech[0] && <div className="frow click" onClick={() => pdf(rech[0])}><span className="grow">Letzte Rechnung</span><b>{rech[0].number || "Entwurf"} · {fmtDate(rech[0].date)}</b></div>}
        {paid[0] && <div className="frow"><span className="grow">Letzte Zahlung</span><b>{fmtDate([...paid].sort((a, b) => b.paidAt.localeCompare(a.paidAt))[0].paidAt)}</b></div>}
        {topArt && <div className="frow"><span className="grow">Häufigste Leistung</span><b className="clamp">{topArt}</b></div>}
        {c.contact && <div className="frow"><span className="grow">Ansprechperson</span><b>{c.contact}</b></div>}
        {c.email && <div className="frow"><span className="grow">E-Mail</span><a href={`mailto:${c.email}`}>{c.email}</a></div>}
        {(c.phone || c.mobile) && <div className="frow"><span className="grow">Telefon</span><a href={`tel:${tel}`}>{c.mobile || c.phone}</a></div>}
        {c.address && <div className="frow"><span className="grow">Anschrift</span><b style={{ whiteSpace: "pre-line", textAlign: "right" }}>{c.address}</b></div>}
        {c.uid && <div className="frow"><span className="grow">UID</span><b>{c.uid}</b></div>}
        {c.note && <div className="frow"><span className="grow">Notiz</span><span style={{ whiteSpace: "pre-line", textAlign: "right" }}>{c.note}</span></div>}
        {!mine.length && <p className="muted small">Noch keine Rechnungen oder Angebote für diesen Kunden.</p>}
        {setTab && <div className="actions"><button className="btn primary" onClick={() => newInv("rechnung")}>＋ Rechnung</button><button className="btn" onClick={() => newInv("angebot")}>＋ Angebot</button></div>}
      </section>}
      {sub === "rechnungen" && <section className="tile cdlist">{rech.length ? rech.map(invRow) : <p className="muted small">Noch keine Rechnungen.</p>}
        {setTab && <div className="actions"><button className="btn primary" onClick={() => newInv("rechnung")}>＋ Rechnung</button></div>}</section>}
      {sub === "angebote" && <section className="tile cdlist">{ang.length ? ang.map(invRow) : <p className="muted small">Noch keine Angebote.</p>}
        {setTab && <div className="actions"><button className="btn primary" onClick={() => newInv("angebot")}>＋ Angebot</button></div>}</section>}
      {sub === "mahnungen" && <section className="tile cdlist">{rems.length ? rems.map(({ x, r, i }) => (
        <div key={x.id + ":" + i} className="frow click cdrow" onClick={() => pdf(x, i)}>
          <div className="grow"><b>{remindName(r.level)}</b><small className="muted block">{x.number} · {fmtDate(r.date)}{r.due ? " · Frist " + fmtDate(r.due) : ""}</small></div>
          <div className="right"><b>{fmtInv(x)}</b>{Number(r.fee) ? <small className="muted block">+ {fmtMoney(Number(r.fee))} Spesen</small> : null}</div>
        </div>)) : <p className="muted small">Keine Mahnungen – dieser Kunde zahlt pünktlich.</p>}</section>}
      {sub === "konto" && <section className="tile cdlist cdledger">
        <div className="frow cdsaldo"><span className="grow">Saldo{saldo > 0 ? " (Kunde schuldet)" : ""}</span><b className={saldo > 0 ? "neg" : "pos"}>{fmtMoney(saldo)}</b></div>
        {!led.length && <p className="muted small">Noch keine Buchungen – ausgestellte Rechnungen, Mahnspesen und Zahlungen erscheinen hier.</p>}
        {[...led].reverse().map((e, k) => (
          <div key={k} className="frow click cdrow" onClick={() => pdf(e.x, e.ri)}>
            <span className="cddate">{fmtDate(e.d)}</span><div className="grow"><b>{e.t}</b></div>
            <span className={"cdamt " + (e.amt < 0 ? "pos" : "")}>{e.amt < 0 ? "− " + fmtMoney(-e.amt) : "+ " + fmtMoney(e.amt)}</span><span className="cdbal">{fmtMoney(e.bal)}</span>
          </div>))}
        {!!led.length && <div className="actions"><button className="btn" onClick={ledPdf}>📒 Kundenkonto PDF</button>{open.length > 0 && <button className="btn" onClick={async () => saveBlob(await openItemsPdf(rech), `Offene-Posten-${safeName(c.name)}.pdf`)}>📮 Offene Posten PDF</button>}</div>}
      </section>}
    </div>
  </div>);
}
function AssignWin({ items, customers, onAssign, onNew, onClose }) {
  const sorted = [...customers].sort((a, b) => (a.name || "").localeCompare(b.name || "", "de"));
  return (<Win id="assign" onClose={onClose} dirty={false} small>
    <div className="panelhead"><b>Rechnungen zuordnen</b><XBtn /></div>
    <p className="muted small" style={{ margin: "0 16px 8px" }}>Diese Rechnungen passen zu keinem Kontakt (Name oder Kundennummer weichen ab). Kunden wählen oder als neuen Kunden anlegen – der Name auf der Rechnung bleibt unverändert.</p>
    <div className="assignlist">{!items.length && <p className="muted" style={{ margin: 16 }}>Alles zugeordnet ✓</p>}
      {items.map((i) => <div key={i.id} className="frow"><div className="grow"><b>{i.customer.name}</b><small className="muted block">{i.number || (i.kind === "angebot" ? "Angebot" : "Entwurf")} · {fmtDate(i.date)} · {fmtInv(i)}</small></div>
        <PSelect value="" onChange={(e) => { const c = customers.find((x) => x.id === e.target.value); if (c) onAssign(i.id, c); }}><option value="">Kunde wählen …</option>{sorted.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</PSelect>
        <button className="btn sm" onClick={() => onNew(i)}>＋ Neu</button></div>)}
    </div>
  </Win>);
}
/* ======================= Besitz & Garantie (Privat + Firma) ======================= */
const AST_COLS = { lead: 40, flex: "name", trail: 120, trailLbl: "Aktionen", cols: [["name", "Gerät"], ["brand", "Marke", 130], ["date", "Gekauft", 104], ["warr", "Garantie", 170], ["dealer", "Händler", 150], ["price", "Kaufpreis", 116, "r"], ["stat", "Status", 120], ["scope", "Bereich", 100]] };
const ASSET_DEF_WARR = 24;
const astState = (a) => { if (astOut(a)) return "aus"; const e = astEndAll(a); if (!e) return "offen"; const d = daysUntil(e); return d < 0 ? "abgelaufen" : d <= 90 ? "bald" : "aktiv"; };
const AstIco = ({ a, size = 46 }) => a.photo ? <img className="artphoto" src={a.photo} alt="" style={{ width: size, height: size }} />
  : <span className="caticon" style={{ width: size, height: size, fontSize: size * 0.45 }}><Glyph e={astEmo(a)} /></span>;

function AssetEditor({ a: init, docs, txs = [], accounts = [], openTx, onLinkTx, onScan, onUpload, onOpenDoc, onSave, onDelete, onClose, notify }) {
  const [a, setA] = useState(init);
  const set = (p) => setA((x) => ({ ...x, ...p }));
  const [busy, setBusy] = useState(false), [touched, setTouched] = useState({});
  const fileRef = useRef(), photoRef = useRef(), filled = useRef(null);
  const tset = (p) => { set(p); setTouched((t) => ({ ...t, ...Object.fromEntries(Object.keys(p).map((k) => [k, true])) })); };
  const doc = a.docId ? (docs || []).find((d) => d.id === a.docId) : null;
  const attach = async (file, opts = {}) => { setBusy(true); filled.current = null; try { const id = await onUpload(file, opts); if (id) set({ docId: id }); } finally { setBusy(false); } };
  useEffect(() => {
    if (!doc || doc.status !== "done" || filled.current === doc.id) return;
    filled.current = doc.id;
    const li = (doc.lineItems || [])[0];
    setA((x) => ({ ...x,
      name: touched.name && x.name ? x.name : x.name || li?.name || doc.title || "",
      date: touched.date ? x.date : pastOrToday(doc.purchaseDate || doc.documentDate, todayISO()),
      price: touched.price && x.price ? x.price : x.price !== "" && x.price != null ? x.price : doc.amount?.total ?? "",
      ...(!(touched.price && x.price) && (x.price === "" || x.price == null) && doc.amount?.currency && doc.amount.currency !== "EUR" ? { currency: doc.amount.currency, fx: doc.amount.fx || null, fxDate: doc.amount.fxDate || null, fxSrc: doc.amount.fxSrc || null } : {}),
      dealer: touched.dealer && x.dealer ? x.dealer : x.dealer || doc.merchant || doc.sender || "" }));
    notify?.("Beleg ausgelesen" + (doc.amount?.total != null ? ": " + fmtMoney(doc.amount.total) : ""));
  }, [doc?.status, doc?.id]);
  const w = astWarr(a), e = astExtra(a), end = astEndAll(a);
  const cats = [...new Set([...Object.keys(ASSET_CATS), a.cat].filter(Boolean))];
  // v1.0.26: Vorschau wie in den anderen Reitern (angedockt = eigenes Fenster, Popup = rechts angehängt) + verknüpfte Buchung mit Kaufbeleg (📎)
  const wideDet = useMedia("(min-width:1000px)") && !IS_TABLET, dockedA = useDocked("besitz");
  const [sideOpen, setSideOpen] = useState(() => !!ls.get("astSidePrev", false)), [prevOpen, setPrevOpen] = useState(false);
  const side = wideDet && sideOpen && !!doc && !dockedA;
  const toggleSide = () => setSideOpen((v) => { ls.set("astSidePrev", !v); return !v; });
  const [sideW, setSideW] = useState(() => ls.get("astSidePrevW", 520));
  useEffect(() => { const t = setTimeout(() => ls.set("astSidePrevW", sideW), 200); return () => clearTimeout(t); }, [sideW]);
  const openPrev = () => (wideDet && !dockedA ? toggleSide() : setPrevOpen(true));
  const priceN = toNum(a.price ?? "");
  const linkedTx = (a.txId && txs.find((t) => t.id === a.txId)) || (a.docId && txs.find((t) => t.docId === a.docId)) || null;
  const sugTx = useMemo(() => { if (linkedTx || !priceN || !a.date) return null; const dw = norm(a.dealer || "").split(/\s+/).filter((x) => x.length > 2);
    const c = txs.filter((t) => t.amount < 0 && Math.abs(Math.abs(t.amount) - priceN) < 0.01 && Math.abs((new Date(t.date) - new Date(a.date)) / 864e5) <= 5)
      .map((t) => ({ t, sc: dw.filter((w) => norm(`${t.counterparty} ${t.purpose}`).includes(w)).length * 10 - Math.abs((new Date(t.date) - new Date(a.date)) / 864e5) }));
    return c.sort((x, y) => y.sc - x.sc)[0]?.t || null; }, [txs, priceN, a.date, a.dealer, !!linkedTx]);
  const linkIt = async (t) => { set({ txId: t.id }); if (a.docId && !t.docId) await onLinkTx?.(t.id, a.docId); notify?.("Buchung verknüpft"); };
  const accN = (id) => accounts.find((x) => x.id === id)?.name || "Konto";
  const clip = doc ? <button type="button" className="iconbtn astclipb" title="Kaufbeleg ansehen" aria-label="Kaufbeleg ansehen" onClick={openPrev}><IcoClip /></button> : null;
  return (
    <Win dock="besitz" tint={tintOf(a)} id="astedit" onClose={onClose} dirty={JSON.stringify(a) !== JSON.stringify(init)} className={side ? "detsplit" : ""} extraW={side ? sideW : 0} onExtraW={setSideW}>
      <div className="detbody"><div className="detcol">
      <div className="panelhead"><b>{init.name || "Neues Gerät"}</b>{doc && <button className={"btn detprevbtn" + (side ? " on" : "")} title="Kaufbeleg-Vorschau" aria-pressed={side} onClick={openPrev}><IcoEye /> <span>Vorschau</span></button>}<button className="btn primary" disabled={!a.name?.trim()} onClick={() => { onSave({ ...a, price: a.price === "" || a.price == null ? "" : toNum(a.price) }); onClose(); }}>Speichern</button><XBtn /></div>
      {init.name && <MHero icon="🛡️" sub={[a.brand, a.cat].filter(Boolean).join(" · ") || "Gerät"} title={a.name || init.name} value={a.price !== "" && a.price != null ? fmtMoney(toNum(a.price), a.currency || "EUR") : null}
        pills={[a.date && "gekauft " + fmtDate(a.date), astEndAll(a) && { label: (astEndAll(a) < todayISO() ? "Garantie abgelaufen " : "Garantie bis ") + fmtDate(astEndAll(a)), cls: astEndAll(a) < todayISO() ? "st-draft" : "st-paid" }]} />}
      <WinHero icon="🛡️" img={a.photo} title={a.name || "Neues Gerät"} scope={<ScopeSelect obj={a} onPick={(p) => set(p)} />}
        chip={[a.cat, a.brand].filter(Boolean).join(" · ") || null}
        hint={astEndAll(a) ? (astEndAll(a) < todayISO() ? "Garantie abgelaufen am " : "Garantie bis ") + fmtDate(astEndAll(a)) + (astEndAll(a) >= todayISO() ? " · noch " + daysUntil(astEndAll(a)) + " Tage" : "") : a.date ? "gekauft " + fmtDate(a.date) : null} />
      <div className="detform">
      {(a.docId || busy) && (doc?.status === "processing" || busy) && <div className="expatt"><span className="attpdf">📄</span><div className="grow"><b>{busy ? "Beleg wird hochgeladen …" : "KI liest den Beleg …"}</b><small className="muted block">Gerät, Preis und Datum werden gleich ausgefüllt</small></div><span className="spin" /></div>}
      {(a.docId || busy) ? (
        <div className={"expatt asttx" + (linkedTx ? "" : sugTx ? " sug" : " none")}>
          <span className="asttxic">{linkedTx ? "🏦" : sugTx ? "💡" : "🏦"}</span>
          <div className="grow">{linkedTx ? <><b>Buchung verknüpft</b><small className="muted block">{[linkedTx.counterparty || linkedTx.purpose, fmtDate(linkedTx.date), accN(linkedTx.accountId), fmtMoney(linkedTx.amount)].filter(Boolean).join(" · ")}</small></>
            : sugTx ? <><b>Passende Buchung gefunden</b><small className="muted block">{[sugTx.counterparty || sugTx.purpose, fmtDate(sugTx.date), accN(sugTx.accountId), fmtMoney(sugTx.amount)].filter(Boolean).join(" · ")}</small></>
            : <><b>Keine Buchung verknüpft</b><small className="muted block">{doc?.status === "done" ? [doc.merchant || doc.sender, doc.amount?.total != null && fmtMoney(doc.amount.total)].filter(Boolean).join(" · ") + " · in den Konten noch nicht gefunden" : "Kaufbeleg angehängt"}</small></>}</div>
          {clip}
          {linkedTx ? <>{openTx && <button className="btn sm" onClick={() => openTx(linkedTx)}>Öffnen</button>}<button className="iconbtn" title="Verknüpfung lösen" aria-label="Verknüpfung lösen" onClick={() => set({ txId: null })}>✕</button></>
            : sugTx ? <button className="btn sm primary" onClick={() => linkIt(sugTx)}>Verknüpfen</button> : null}
          <MoreMenu items={[doc && { icon: "👁", title: "Kaufbeleg ansehen", run: openPrev }, doc && onOpenDoc && { icon: "✎", title: "Kaufbeleg bearbeiten", run: () => onOpenDoc(doc.id) }, { icon: "✕", title: "Kaufbeleg entfernen", run: () => set({ docId: null }) }]} />
        </div>
      ) : onUpload && (
        <div className="expscan two">
          <button className="expbig" onClick={() => onScan((f, o) => attach(f, { ...o, scanned: true }))}><span className="expico">📷</span><b>Kaufbeleg scannen</b><small>KI liest Gerät, Preis, Datum & Händler</small></button>
          <button className="expbig" onClick={() => fileRef.current.click()}><span className="expico">🖼</span><b>Foto / PDF</b><small>aus Galerie oder Dateien</small></button>
          <input ref={fileRef} type="file" accept="image/*,application/pdf" hidden onChange={(ev) => { const f = ev.target.files[0]; ev.target.value = ""; if (f) attach(f); }} />
        </div>
      )}
      <label>Bezeichnung<input value={a.name || ""} placeholder="z. B. PlayStation 5, Waschmaschine, Bohrmaschine" onChange={(ev) => tset({ name: ev.target.value })} /></label>
      <div className="row astphoto">
        <span className="click" onClick={() => photoRef.current.click()} title="Foto ändern"><AstIco a={a} size={54} /></span>
        <div className="grow"><button className="btn sm" onClick={() => photoRef.current.click()}>📷 {a.photo ? "Produktfoto ändern" : "Produktfoto hinzufügen"}</button>{a.photo && <button className="link red small" onClick={() => set({ photo: "" })}> entfernen</button>}</div>
        <input ref={photoRef} type="file" accept="image/*" hidden onChange={async (ev) => { const f = ev.target.files[0]; ev.target.value = ""; if (f) try { set({ photo: await resizeImg(f) }); } catch {} }} />
      </div>
      <div className="grid2">
        <label>Kategorie<PSelect value={a.cat || "Sonstiges"} onChange={(ev) => set({ cat: ev.target.value })}>{cats.map((c) => <option key={c}>{(ASSET_CATS[c] || "📦") + " " + c}</option>)}</PSelect></label>
        <label>Marke / Modell<input value={a.brand || ""} placeholder="z. B. Sony CFI-2016" onChange={(ev) => set({ brand: ev.target.value })} /></label>
      </div>
      <div className="grid2">
        <label>Kaufdatum<input type="date" value={a.date || ""} max={todayISO()} onChange={(ev) => tset({ date: ev.target.value })} /></label>
        <label>Kaufpreis<span className="row expcur"><input inputMode="decimal" value={a.price ?? ""} onChange={(ev) => tset({ price: ev.target.value })} /><CurSelect value={a.currency || "EUR"} onChange={(v) => set({ currency: v === "EUR" ? undefined : v, fx: null, fxDate: null, fxSrc: null, eurAmt: null })} /></span></label>
        <label>Händler<input value={a.dealer || ""} placeholder="z. B. MediaMarkt" onChange={(ev) => tset({ dealer: ev.target.value })} /></label>
        <label>Seriennummer<input value={a.serial || ""} onChange={(ev) => set({ serial: ev.target.value })} /></label>
      </div>
      {a.currency && a.currency !== "EUR" && <FxRow cur={a.currency} date={a.date || todayISO()} amount={numLoose(a.price ?? "") || null} fx={a.fx} fxDate={a.fxDate} fxSrc={a.fxSrc} eur={a.eurAmt} onPatch={(x) => set({ ...x, eurAmt: x.eur !== undefined ? x.eur : a.eurAmt, eur: undefined })} />}
      <div className="astwarr">
        <small className="muted">Garantie</small>
        <div className="grid2">
          <label>Gewährleistung (Monate)<input inputMode="numeric" value={a.warrMonths ?? ASSET_DEF_WARR} onChange={(ev) => set({ warrMonths: ev.target.value })} /></label>
          <label>Herstellergarantie (Monate)<input inputMode="numeric" value={a.extraMonths ?? ""} placeholder="falls länger" onChange={(ev) => set({ extraMonths: ev.target.value })} /></label>
        </div>
        <label>Vorwarnung (Tage vorher)<input inputMode="numeric" value={a.remindDays ?? 30} onChange={(ev) => set({ remindDays: ev.target.value })} /></label>
        {a.date ? (
          <p className="small">{w ? <>Gewährleistung bis <b>{fmtDate(w)}</b></> : "Keine Gewährleistung eingetragen"}{e ? <> · Herstellergarantie bis <b>{fmtDate(e)}</b></> : ""}
            {end && <><br /><span className={daysUntil(end) < 0 ? "neg" : daysUntil(end) <= 90 ? "" : "pos"}>{daysUntil(end) < 0 ? `seit ${-daysUntil(end)} Tagen abgelaufen` : `noch ${daysUntil(end)} Tage`}</span> · erscheint im Fristen-Kalender</>}</p>
        ) : <p className="muted small">Kaufdatum eintragen – daraus wird das Garantieende berechnet.</p>}
      </div>
      <label>Notiz<textarea rows={2} value={a.note || ""} placeholder="z. B. Standort, Zubehör, Garantiebedingungen" onChange={(ev) => set({ note: ev.target.value })} /></label>
      <label className="check"><input type="checkbox" checked={!!a.soldAt} onChange={(ev) => set({ soldAt: ev.target.checked ? todayISO() : "" })} /> Verkauft / ausgeschieden</label>
      {a.soldAt && <div className="grid2">
        <label>Datum<input type="date" value={a.soldAt} max={todayISO()} onChange={(ev) => set({ soldAt: ev.target.value })} /></label>
        <label>Verkaufspreis €<input inputMode="decimal" value={a.soldPrice ?? ""} onChange={(ev) => set({ soldPrice: ev.target.value })} /></label>
      </div>}
      {init.name && <button className="link red" style={{ marginTop: 12 }} onClick={async () => (await uiAsk(`„${a.name}“ wirklich löschen?`)) && (onDelete(a), onClose())}>Gerät löschen</button>}
      </div></div>
      {side && doc && <SidePreview key={doc.id} d={doc} onPrint={() => printDoc(doc)} />}
      </div>
      {!side && prevOpen && doc && createPortal(
        <Win id="docprev" onClose={() => setPrevOpen(false)} dirty={false} className="docprevwin" fitDoc={doc}>
          <div className="panelhead"><b className="clamp">{doc.title}</b><button className="iconbtn" title="Drucken" aria-label="Drucken" onClick={() => printDoc(doc)}><IcoPrint /></button><XBtn /></div>
          <SidePreview d={doc} noPrint />
        </Win>, document.querySelector(".app") || document.body)}
    </Win>
  );
}

function AssetsPage({ docs, onOpen, onScan, onUpload, notify, calSync, setCalSync, token, txs = [], accounts = [], openTx, onLinkTx }) {
  const mob = useMobileBeta();
  const [list, setList] = useLsState("besitz", []);
  const [scope, setScope] = useLsState("astScope", "alle");
  const [filter, setFilter] = useState("alle"), [q, setQ] = useState("");
  const [mode, setMode] = useLsState("astView", "list");
  const [edit, setEdit] = useState(null), [syncOpen, setSyncOpen] = useState(false);
  const [astSort, setAstSort, astDir] = useSortState("besitz", "ablauf");
  const AST_SORTS = { ablauf: ["Garantie-Ende", "läuft zuerst ab", (x, y) => (astEndAll(x) || "9999").localeCompare(astEndAll(y) || "9999") || (x.name || "").localeCompare(y.name || "", "de")], datum: ["Kaufdatum", "neueste zuerst", (x, y) => (y.date || "").localeCompare(x.date || "")], neu: SORT_NEW, preis: ["Preis", "höchster zuerst", (x, y) => (Number(y.price) || 0) - (Number(x.price) || 0)], name: ["Name", "A–Z", (x, y) => (x.name || "").localeCompare(y.name || "", "de")] };
  useEffect(() => { const id = ls.get("assetOpenReq", null); if (!id) return; ls.set("assetOpenReq", null); const x = list.find((y) => y.id === id); if (x) setEdit(x); }, []);
  const save = (a) => setList((l) => (l.some((x) => x.id === a.id) ? l.map((x) => (x.id === a.id ? a : x)) : [...l, a]));
  const inScope = list.filter((a) => scopeMatch(a, scope));
  const byState = (st) => inScope.filter((a) => astState(a) === st);
  const shown = inScope.filter((a) => (filter === "alle" ? !astOut(a) : filter === "aus" ? astOut(a) : astState(a) === filter))
    .filter((a) => !q || norm(`${a.name} ${a.brand} ${a.serial} ${a.dealer} ${a.cat} ${a.note}`).includes(norm(q)))
    .sort((x, y) => astDir * (AST_SORTS[astSort] || AST_SORTS.ablauf)[2](x, y));
  const shownV = useProgressiveAuto(shown);
  const [astCols, setAstCols] = useCols("besitz", AST_COLS);
  const value = inScope.filter((a) => !astOut(a)).reduce((s, a) => s + astEur(a), 0);
  const dlDocsA = useMemo(() => assetDlDocs(inScope), [inScope]);
  const calItems = dlDocsA.flatMap((d) => d.deadlines.map((dl) => [dl, d]));
  const newAsset = () => setEdit({ id: uid(), name: "", scope: scope === "firma" ? "firma" : "privat", cat: "Elektronik", date: todayISO(), price: "", warrMonths: ASSET_DEF_WARR, remindDays: 30 });
  const rows = () => shown.map((a) => [a.name, a.brand || "", a.cat || "", (a.scope || "privat") === "firma" ? "Firma" : "Privat", a.date || "", toNum(a.price) || "", a.dealer || "", a.serial || "", astWarr(a) || "", astExtra(a) || "", astOut(a) ? "ausgeschieden" : astState(a), a.note || ""]);
  const head = ["Bezeichnung", "Marke/Modell", "Kategorie", "Bereich", "Kaufdatum", "Kaufpreis €", "Händler", "Seriennr.", "Gewährleistung bis", "Herstellergarantie bis", "Status", "Notiz"];
  const scopeName = scope === "alle" ? "privat-firma" : scope;
  const exportItems = [{ head: `${shown.length} Geräte · ${scope === "alle" ? "Privat & Firma" : scope === "firma" ? "Firma" : "Privat"}` },
    { label: "🖨 Inventarliste PDF", sub: "mit Kaufwert und Garantieende", run: async () => { const by = {};
      shown.forEach((a) => (by[a.cat || "Sonstiges"] = by[a.cat || "Sonstiges"] || []).push(a));
      saveBlob(await tablePdf({ title: "Inventarliste", subtitle: `${scope === "alle" ? "Privat & Firma" : scope === "firma" ? "Firma" : "Privat"} · Stand ${fmtDate(todayISO())}`, landscape: true,
        kpis: [["Geräte", String(shown.length)], ["Kaufwert", fmtMoney(shown.reduce((s, a) => s + astEur(a), 0))], ["In Garantie", String(shown.filter((a) => ["aktiv", "bald"].includes(astState(a))).length)]],
        columns: [{ label: "Bezeichnung", w: 3 }, { label: "Marke / Modell", w: 2 }, { label: "Seriennr.", w: 1.6 }, { label: "Gekauft", w: 1.1 }, { label: "Händler", w: 1.6 }, { label: "Preis €", w: 1.1, align: "right" }, { label: "Garantie bis", w: 1.2 }],
        sections: Object.entries(by).map(([g, l]) => ({ heading: (ASSET_CATS[g] ? "" : "") + g, rows: l.map((a) => [a.name, a.brand || "", a.serial || "", a.date ? fmtDate(a.date) : "", a.dealer || "", toNum(a.price) || "", astEndAll(a) ? fmtDate(astEndAll(a)) : "—"]) })),
        note: "Gewährleistung in Österreich: 2 Jahre ab Übergabe. Eine Herstellergarantie kann länger laufen – es gilt das jeweils spätere Datum.\nFür Versicherungs- oder Steuerzwecke bitte zusätzlich die Original-Kaufbelege aufbewahren." }), `inventarliste-${scopeName}-${todayISO()}.pdf`); } },
    { label: "📊 Excel (.xlsx)", run: () => downloadXlsx(`besitz-${scopeName}-${todayISO()}.xlsx`, [{ name: "Besitz", head, rows: rows() }]) },
    { label: "📄 CSV", run: () => downloadCsv(`besitz-${scopeName}-${todayISO()}.csv`, head, rows()) },
    { label: "📅 Garantie-Termine (.ics)", sub: "einmalig herunterladen", disabled: !calItems.length, run: () => downloadIcs(calItems, `garantie-${scopeName}.ics`) }];
  const stats = [{ label: "Kaufwert", value: fmtMoney(value), sub: `${inScope.filter((a) => !astOut(a)).length} Geräte${scope === "alle" ? " (Privat & Firma)" : ""}` },
    { label: "In Garantie", value: byState("aktiv").length + byState("bald").length, sub: "von " + inScope.filter((a) => !astOut(a)).length, onClick: () => setFilter("alle") },
    { label: "Läuft bald ab", value: byState("bald").length, vcls: byState("bald").length ? "neg" : "", alert: !!byState("bald").length, sub: "in 90 Tagen", onClick: () => setFilter("bald") },
    { label: "Abgelaufen", value: byState("abgelaufen").length, sub: "ohne Garantie", onClick: () => setFilter("abgelaufen") },
    { label: "Ausgeschieden", value: inScope.filter(astOut).length, sub: "verkauft / entsorgt", onClick: () => setFilter("aus") }];
  const chips = [["alle", "Alle", inScope.filter((a) => !astOut(a)).length], ["bald", "Läuft bald ab", byState("bald").length], ["aktiv", "In Garantie", byState("aktiv").length], ["abgelaufen", "Abgelaufen", byState("abgelaufen").length], ["aus", "Ausgeschieden", inScope.filter(astOut).length]];
  const sub = (a) => { const end = astEndAll(a), st = astState(a); return [a.brand, a.date && "gekauft " + fmtDate(a.date), astOut(a) ? (a.soldAt ? "ausgeschieden " + fmtDate(a.soldAt) : "ausgeschieden") : end ? (st === "abgelaufen" ? "Garantie abgelaufen " + fmtDate(end) : "Garantie bis " + fmtDate(end)) : "kein Garantieende"].filter(Boolean).join(" · "); };
  const pill = (a) => { const st = astState(a); if (st === "bald") return <span className="stpill st-over">in {daysUntil(astEndAll(a))} T.</span>; if (st === "aktiv") return <span className="stpill st-paid">Garantie</span>; return null; };
  const cal = <MonthCalendar items={calItems} docs={dlDocsA} onOpen={(id) => { const x = list.find((y) => "as:" + y.id === id); if (x) setEdit(x); }} saveDoc={() => notify?.("Das Garantieende ergibt sich aus Kaufdatum und Dauer – bitte im Gerät ändern")} />;
  const empty = <MEmpty>{list.length ? "Keine Treffer in dieser Ansicht." : "Noch nichts erfasst. Mit „＋ Gerät“ anlegen oder den Kaufbeleg scannen – das Garantieende landet automatisch im Fristen-Kalender."}</MEmpty>;
  const scopeSeg = <div className="seg scopeseg">{[["alle", "", "Privat & Firma"], ...SCOPES, ...scopeOpts().filter((o) => !o.fixed).map((o) => [o.id, o.icon, o.label])].map(([k, i, l]) => <button key={k} className={scope === k ? "on" : ""} onClick={() => setScope(k)}>{i} {l} <small>({list.filter((a) => scopeMatch(a, k)).length})</small></button>)}</div>;
  const viewSeg = <div className="seg" role="group" aria-label="Ansicht"><button className={mode === "list" ? "on" : ""} onClick={() => setMode("list")}>☰ Liste</button><button className={mode === "cal" ? "on" : ""} onClick={() => setMode("cal")}>📅 Kalender</button></div>;
  return (
    <div className="ctpage astpage">
      {mob ? (
      <div className="mpage">
        {scopeSeg}
        <MStats items={stats.slice(0, 4)} />
        <MActs items={[{ label: "＋ Gerät", primary: true, run: newAsset }, { label: "📷 Beleg scannen", run: () => { newAsset(); setTimeout(() => document.querySelector(".win .expbig, .sheet .expbig")?.click(), 60); } }, { label: mode === "cal" ? "☰ Liste" : "📅 Kalender", run: () => setMode(mode === "cal" ? "list" : "cal") }]} />
        <MBar q={q} setQ={setQ} placeholder="Gerät, Marke, Seriennummer suchen" lk={{ sortBy: astSort, setSortBy: setAstSort, dir: astDir, sorts: AST_SORTS }} chips={chips.filter(([k, , n]) => n || k === "alle").map(([k, l, n]) => [k, l, n, filter === k, () => setFilter(k)])}><ExportMenu items={exportItems} /></MBar>
        {mode === "cal" ? cal : (
          <MScroll>
            {!shown.length && empty}
            {shownV.map((a) => (
              <MItem key={a.id} icon={<AstIco a={a} />} title={a.name} dim={astOut(a)} tags={[(a.scope || "privat") === "firma" && "Firma", a.docId && "📎"]}
                sub={sub(a)} amount={a.price !== "" && a.price != null ? fmtMoney(toNum(a.price)) : "—"} pill={pill(a)} onClick={() => setEdit(a)}
                swipe={{ left: [a.docId && { icon: <IcoEye />, label: "Beleg", bg: "#0ea5e9", run: () => onOpen(a.docId) }],
                  right: [{ icon: "📅", label: "Kalender", bg: "#8b5cf6", run: () => downloadIcs(assetDlDocs([a]).flatMap((d) => d.deadlines.map((dl) => [dl, d])), "garantie.ics") },
                    { icon: astOut(a) ? "▶" : "📤", label: astOut(a) ? "Aktiv" : "Aus", bg: "#64748b", run: () => save({ ...a, soldAt: astOut(a) ? "" : todayISO(), inactive: false }) }] }} />
            ))}
          </MScroll>
        )}
      </div>
      ) : (<>
      {scopeSeg}
      <div className="kbstats">{stats.map((s, i) => <div key={i} className={"tile kbstat" + (s.onClick ? " click" : "") + (s.alert ? " mwarn" : "")} onClick={s.onClick}><small className="muted">{s.label}</small><b className={s.vcls || ""}>{s.value}</b><small className="muted">{s.sub}</small></div>)}</div>
      <div className="invbar">
        <button className="btn primary" onClick={newAsset}>＋ Gerät</button>
        {viewSeg}
        <span className="grow" />
        <button className={"btn" + (calSync?.on ? " synced" : "")} onClick={() => setSyncOpen(true)}><IcoCalSync /> {calSync?.on ? "Apple Kalender verbunden" : "Mit Apple Kalender verbinden"}</button>
        <ExportMenu items={exportItems} />
      </div>
      {mode === "cal" ? cal : (<>
        <ListBar q={q} setQ={setQ} placeholder="Gerät, Marke, Seriennummer, Händler suchen" id="besitz" hits={shown.length} lk={{ sortBy: astSort, setSortBy: setAstSort, dir: astDir, sorts: AST_SORTS }}
          tabs={chips.filter(([k, , n]) => n || k === "alle").map(([k, l, n]) => [k, l, n])} tab={filter} setTab={setFilter} />
        <FitScroll card cols={["Gerät", "Marke · Kauf · Garantie", "Kaufpreis"]}>
          <section className="tile ctlist">
            {!shown.length && empty}
            <ColTable DEF={AST_COLS} cfg={astCols} setCfg={setAstCols} list={() => <>
            {shown.length > 0 && <div className="astrow asthead" aria-hidden="true"><span /><span>Gerät</span><span className="r">Kaufpreis</span><span className="r">Status · Aktionen</span></div>}
              {shownV.map((a) => { const d = a.docId && docs.find((x) => x.id === a.docId), st = astState(a), end = astEndAll(a);
                const stp = astOut(a) ? <span className="stpill st-void">ausgeschieden</span> : st === "bald" ? <span className="stpill st-over" title={"Garantie bis " + fmtDate(end)}>in {daysUntil(end)} T.</span> : st === "aktiv" ? <span className="stpill st-paid" title={"Garantie bis " + fmtDate(end)}>Garantie</span> : st === "abgelaufen" ? <span className="stpill astexp" title={"abgelaufen " + fmtDate(end)}>abgelaufen</span> : <span className="stpill st-draft">ohne Garantie</span>;
                const stop = (f) => (e) => { e.stopPropagation(); f(); };
                return (
                <div key={a.id} className={"astrow click" + (astOut(a) ? " ended" : "")} onClick={() => setEdit(a)}>
                  <AstIco a={a} size={42} />
                  <div className="astmain"><b className="one">{a.name}</b>
                    <small className="muted block one">{[sub(a), a.serial && "Nr. " + a.serial, a.dealer].filter(Boolean).join(" · ")}</small></div>
                  <div className="r astamt"><b>{a.price !== "" && a.price != null ? fmtMoney(toNum(a.price), a.currency || "EUR") : "—"}</b><small className="muted block">{a.date ? fmtDate(a.date) : ""}</small></div>
                  <div className="aststat" onClick={(e) => e.stopPropagation()}>
                    <span className="astslot astslot1">{stp}</span><span className="astslot astslot2">{(a.scope || "privat") === "firma" && <span className="stpill st-draft astfirma" title="Firma">🏢 Firma</span>}</span>
                    <span className="astacts dactions">
                      <button type="button" className={d ? "" : "astnone"} disabled={!d} title={d ? "Kaufbeleg ansehen" : "Kein Kaufbeleg"} aria-label="Kaufbeleg ansehen" onClick={stop(() => d && onOpen(d.id))}><IcoEye /></button>
                      <button type="button" title="Bearbeiten" aria-label="Bearbeiten" onClick={stop(() => setEdit(a))}><IcoEdit /></button>
                      <MoreMenu items={[{ icon: "✎", title: "Bearbeiten", run: () => setEdit(a) }, d && { icon: "🖨", title: "Kaufbeleg drucken", run: () => printDoc(d) }, d && { icon: "⤴", title: "Kaufbeleg teilen", run: () => shareDocs([d]) }, !d && { icon: "📎", title: "Kaufbeleg hinzufügen", sub: "im Gerät unter „Kaufbeleg“", run: () => setEdit(a) }, end && { icon: "📅", title: "Im Kalender zeigen", sub: "Garantie bis " + fmtDate(end), run: () => setMode("cal") }]} />
                    </span></div>
                </div>); })}
              </>} table={() => shownV.map((a) => { const d = a.docId && docs.find((x) => x.id === a.docId), st = astState(a), end = astEndAll(a);
              const stp = astOut(a) ? <span className="stpill st-void">ausgeschieden</span> : st === "bald" ? <span className="stpill st-over" title={"Garantie bis " + fmtDate(end)}>in {daysUntil(end)} T.</span> : st === "aktiv" ? <span className="stpill st-paid" title={"Garantie bis " + fmtDate(end)}>Garantie</span> : st === "abgelaufen" ? <span className="stpill astexp" title={"abgelaufen " + fmtDate(end)}>abgelaufen</span> : <span className="stpill st-draft">ohne Garantie</span>;
              const stop = (f) => (e) => { e.stopPropagation(); f(); };
              return <ColRow key={a.id} DEF={AST_COLS} cfg={astCols} className={astOut(a) ? "ended" : ""} onClick={() => setEdit(a)} lead={<AstIco a={a} size={34} />}
                cells={{ name: <><b className="invname">{a.name}</b>{a.serial && <small className="muted block">Nr. {a.serial}</small>}</>, brand: a.brand || <span className="muted">–</span>,
                  date: a.date ? fmtDate(a.date) : <span className="muted">–</span>,
                  warr: astOut(a) ? (a.soldAt ? "ausgeschieden " + fmtDate(a.soldAt) : "ausgeschieden") : end ? (st === "abgelaufen" ? "abgelaufen " + fmtDate(end) : "bis " + fmtDate(end)) : <span className="muted">–</span>,
                  dealer: a.dealer || <span className="muted">–</span>, price: <b className="invamt">{a.price !== "" && a.price != null ? fmtMoney(toNum(a.price), a.currency || "EUR") : "—"}</b>,
                  stat: stp, scope: (a.scope || "privat") === "firma" ? <span className="stpill st-draft astfirma">🏢 Firma</span> : <span className="stpill st-draft">👤 Privat</span> }}
                trail={<span className="astacts dactions">
                  <button type="button" className={d ? "" : "astnone"} disabled={!d} title={d ? "Kaufbeleg ansehen" : "Kein Kaufbeleg"} aria-label="Kaufbeleg ansehen" onClick={stop(() => d && onOpen(d.id))}><IcoEye /></button>
                  <button type="button" title="Bearbeiten" aria-label="Bearbeiten" onClick={stop(() => setEdit(a))}><IcoEdit /></button>
                  <MoreMenu items={[{ icon: "✎", title: "Bearbeiten", run: () => setEdit(a) }, d && { icon: "🖨", title: "Kaufbeleg drucken", run: () => printDoc(d) }, d && { icon: "⤴", title: "Kaufbeleg teilen", run: () => shareDocs([d]) }, !d && { icon: "📎", title: "Kaufbeleg hinzufügen", sub: "im Gerät unter „Kaufbeleg“", run: () => setEdit(a) }, end && { icon: "📅", title: "Im Kalender zeigen", sub: "Garantie bis " + fmtDate(end), run: () => setMode("cal") }]} />
                </span>} />; })} />
          </section>
          <p className="muted small fsnote">Gewährleistung in Österreich: 2 Jahre ab Übergabe; eine Herstellergarantie kann länger laufen. Garantie-Enden erscheinen automatisch im Reiter „Umtauschfrist“ und im Kalender-Abo.</p>
        </FitScroll>
      </>)}
      
      </>)}
      {edit && <AssetEditor key={edit.id || "neu"} a={edit} docs={docs} txs={txs} accounts={accounts} openTx={openTx} onLinkTx={onLinkTx} onScan={onScan} onUpload={onUpload} onOpenDoc={onOpen} notify={notify}
        onSave={save} onDelete={(a) => setList((l) => l.filter((x) => x.id !== a.id))} onClose={() => setEdit(null)} />}
      {syncOpen && <CalSyncSheet sync={calSync} setSync={setCalSync} items={calItems} token={token} notify={notify} onClose={() => setSyncOpen(false)} what="Fristen & Garantien" />}
    </div>
  );
}

export { AssetEditor, AssetsPage, ContactsPage, ContractEditor, ContractsPage };
