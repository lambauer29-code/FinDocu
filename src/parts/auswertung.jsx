// v1.5.0: aus App.jsx ausgelagert – wird erst geladen, wenn dieser Bereich geöffnet wird (schnellerer Start).
// Erzeugt mit dem Aufteil-Werkzeug; der Inhalt ist unverändert aus App.jsx übernommen.
import { createPortal } from "react-dom";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { saveBlob, downloadCsv, downloadXlsx, tablePdf } from "../exports.js";
import { portfolio } from "../importers.js";
import { Glyph } from "../icons.jsx";
import { AccIcon, Bar, CO_DEFAULT, CalSyncSheet, CatGlyph, CatIcon, DL_DEF, DL_KINDS, DashGrid, DlSettingsWin, Donut, DropField, ExportMenu, FB_EMPTY, INV_HEAD, IcoCalSync, IcoEdit, IcoEye, IcoPrint, KIND_DEFS, KU_LIMIT, LineChart, MEmpty, MONTHS_DE, MScroll, MiniBars, MonthCalendar, PALETTE, PSelect, RL_DEF, RangeCalendar, RlPanel, SORT_NEW, SearchBox, SidePreview, SortCtl, SwipeRow, Win, XBtn, accStyle, accountBalance, addMon, afterOpening, amtStr, balEstimated, blobToImages, canEur, catLabel, catMeta, daysUntil, db, dlCfgGet, dlKindOf, docCur, docFx, docScope, downloadIcs, earData, earPdf, earSheets, fmtDate, fmtInv, fmtMoney, invDue, invDueEff, invEur, invRow, invState, invTotal, isoToday, kindCol, kindIcon, loadPdfjs, ls, lsSetEv, mGroup, monthLabel, monthsRange, norm, openItemsPdf, openPdf, parseAmt, pct, printDoc, remindName, steuerberaterZip, sumBy, toEur, todayISO, totEur, uid, useFlag, useLsState, useMedia, useMobileBeta, useProgressiveAuto, useSortState } from "../App.jsx";


/* ======================= Firmen-Auswertung ======================= */
function BizReport({ docs, txs = [], accounts = [], notify, setTab, editing = false, setEditing = () => {} }) {
  const [rlCfg] = useLsState("rlCfg", RL_DEF);
  const [list] = useLsState("invoices", []);
  const [fb] = useLsState("fbook", FB_EMPTY);
  const thisYear = todayISO().slice(0, 4);
  const [year, setYear] = useState(thisYear);
  const years = [...new Set([thisYear, ...list.map((x) => (x.date || "").slice(0, 4)).filter(Boolean)])].sort().reverse();
  const inY = (d) => year === "alle" || (d || "").startsWith(year);
  const inv = list.filter((x) => x.kind === "rechnung" && !["entwurf", "storniert"].includes(invState(x)));
  const yInv = inv.filter((x) => inY(x.date));
  const net = (x) => invEur({ ...x, fee: 0 }), sum = (l, f = invEur) => l.reduce((s, x) => s + f(x), 0);
  const billed = sum(yInv, net);
  const paidL = inv.filter((x) => invState(x) === "bezahlt" && inY(x.paidAt || x.date));
  const received = sum(paidL);
  const openL = inv.filter((x) => ["offen", "überfällig"].includes(invState(x)));
  const overL = openL.filter((x) => invState(x) === "überfällig");
  const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
  const paidWithDates = yInv.filter((x) => invState(x) === "bezahlt" && x.paidAt && x.date);
  const avgDays = paidWithDates.length ? Math.round(paidWithDates.reduce((s, x) => s + Math.max(0, days(x.date, x.paidAt)), 0) / paidWithDates.length) : null;
  const onTime = paidWithDates.filter((x) => x.paidAt <= invDue(x)).length;
  // Betriebsausgaben: Dokumente „Firma“ mit Ausgabe + Kilometergeld aus dem Fahrtenbuch
  const bizDocs = docs.filter((d) => d.scope === "firma" && d.direction === "ausgabe" && d.amount?.total && inY(d.documentDate || d.createdAt));
  const expDocs = bizDocs.reduce((s, d) => s + Math.abs(totEur(d) ?? d.amount.total), 0);
  const bizTrips = (fb.entries || []).filter((e) => e.type === "trip" && e.purpose === "business" && inY(e.date));
  const bizKm = bizTrips.reduce((s, e) => s + Math.max(0, (+e.endKm || 0) - (+e.startKm || 0)), 0);
  const kmRate = +(fb.settings?.kmRate ?? 0.5);
  // v1.5.0: die 30.000-km-Grenze gilt je Kalenderjahr (bei „Gesamt“ wurde sie vorher über alle Jahre zusammen angewendet)
  const kmByYear = {}; for (const e of bizTrips) { const y = (e.date || "").slice(0, 4); kmByYear[y] = (kmByYear[y] || 0) + Math.max(0, (+e.endKm || 0) - (+e.startKm || 0)); }
  const kmCapped = Object.values(kmByYear).reduce((s, k) => s + Math.min(k, 30000), 0);
  const kmMoney = kmCapped * kmRate;
  const profit = received - expDocs - kmMoney;
  // Monate
  const months = year === "alle" ? (() => { const t = todayISO().slice(0, 7); const o = []; for (let i = 11; i >= 0; i--) o.push(addMon(t, -i)); return o; })() : Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
  const chart = months.map((m) => ({ k: m, label: monthLabel(m).split(" ")[0], a: sum(inv.filter((x) => invState(x) === "bezahlt" && (x.paidAt || x.date || "").startsWith(m))), b: sum(inv.filter((x) => (x.date || "").startsWith(m)), net) }));
  // Kunden
  const byCust = {};
  yInv.forEach((x) => { const k = x.customer?.name || "Ohne Kunde"; const c = byCust[k] || (byCust[k] = { k, v: 0, n: 0, open: 0, late: 0 }); c.v += net(x); c.n++; if (["offen", "überfällig"].includes(invState(x))) c.open += invTotal(x); if ((x.reminders || []).length) c.late++; });
  const custs = Object.values(byCust).sort((a, b) => b.v - a.v);
  // Leistungen
  const byItem = {};
  yInv.forEach((x) => (x.items || []).forEach((it) => { const k = normName(it.text || "Position").split("\n")[0].slice(0, 60); const o = byItem[k] || (byItem[k] = { k, v: 0, q: 0, unit: it.unit || "" }); o.v += (+it.qty || 0) * (+it.price || 0); o.q += +it.qty || 0; }));
  const items = Object.values(byItem).sort((a, b) => b.v - a.v).slice(0, 10);
  // Angebote
  const offers = list.filter((x) => x.kind === "angebot" && x.status !== "entwurf" && inY(x.date));
  const accepted = offers.filter((x) => x.status === "angenommen"), declined = offers.filter((x) => x.status === "abgelehnt");
  // Mahnungen
  const rem = inv.flatMap((x) => (x.reminders || []).map((r) => ({ x, r }))).filter((h) => inY(h.r.date));
  const feesPaid = inv.filter((x) => invState(x) === "bezahlt" && inY(x.paidAt || x.date)).reduce((s, x) => s + (+x.fee || 0), 0);
  const withRem = yInv.filter((x) => (x.reminders || []).length).length;
  // Kleinunternehmer
  const kuYear = year === "alle" ? thisYear : year;
  const kuRev = sum(inv.filter((x) => (x.date || "").startsWith(kuYear)), net);
  const kuPct = Math.min(100, (kuRev / KU_LIMIT) * 100);
  return (
    <div className="anapage">
      <div className="anahead">
        <div className="chips anaaccs">{[...years, "alle"].map((y) => <button key={y} className={"chip" + (year === y ? " on" : "")} onClick={() => setYear(y)}>{y === "alle" ? "Gesamt" : y}</button>)}
          <ExportMenu label="⬇︎ Export" items={[
            { head: `Zeitraum: ${year === "alle" ? "gesamt" : year}` },
            { label: "📦 Steuerberater-Paket (ZIP)", sub: "EAR als Excel + PDF, Rechnungsausgangsbuch, offene Posten, alle Rechnungen und Belege", run: async () => saveBlob(await steuerberaterZip(year, list, docs, fb, { ...CO_DEFAULT, ...ls.get("company", {}) }), `Steuerberater-${year === "alle" ? "gesamt" : year}.zip`) },
            { label: "📊 Einnahmen-Ausgaben-Rechnung Excel", run: () => downloadXlsx(`EAR-${year}.xlsx`, earSheets(year, earData(year, list, docs, fb))) },
            { label: "🖨 Einnahmen-Ausgaben-Rechnung PDF", run: async () => saveBlob(await earPdf(year, earData(year, list, docs, fb), ls.get("company", {}).name), `EAR-${year}.pdf`) },
            { label: "📒 Rechnungsausgangsbuch Excel", run: () => downloadXlsx(`Rechnungsausgangsbuch-${year}.xlsx`, [{ name: "Rechnungen", head: INV_HEAD, rows: list.filter((x) => x.kind === "rechnung" && x.number && inY(x.date)).map(invRow) }]) },
            { label: "📮 Offene Posten PDF", run: async () => saveBlob(await openItemsPdf(list), `Offene-Posten-${isoToday()}.pdf`) }]} /></div>
      </div>
      <WidgetBoard storeKey="bizGrid" title="Firmenauswertung" editing={editing} setEditing={setEditing}>
      {(rlCfg.showFirma ?? true) && <W k="ruecklage" label="Rücklage & Kleinunternehmergrenze" w="half" icon="💰" desc="Einkommensteuer, SVS, Umsatzgrenze"><RlPanel compact txs={txs} accounts={accounts} docs={docs} setTab={setTab} notify={notify} /></W>}
      <W k="kennzahlen" label="Kennzahlen"><div className="anakpis">
        <div className="tile kpi"><small className="muted">Fakturiert</small><div className="kpiv">{fmtMoney(billed)}</div><small className="muted">{yInv.length} Rechnungen</small></div>
        <div className="tile kpi"><small className="muted">Eingegangen</small><div className="kpiv pos">{fmtMoney(received)}</div><small className="muted">{paidL.length} bezahlt</small></div>
        <div className="tile kpi click" onClick={() => setTab("invoices")}><small className="muted">Offen</small><div className={"kpiv" + (overL.length ? " neg" : "")}>{fmtMoney(sum(openL))}</div><small className={overL.length ? "warnc" : "muted"}>{openL.length} offen{overL.length ? ` · ${overL.length} überfällig` : ""}</small></div>
        <div className="tile kpi"><small className="muted">Ø Zahlungsdauer</small><div className="kpiv">{avgDays != null ? avgDays + " Tage" : "—"}</div><small className="muted">{paidWithDates.length ? `${pct(onTime, paidWithDates.length)} % pünktlich` : "noch keine Zahlungen"}</small></div>
      </div></W>
      <W k="einnahmen-ausgaben-rechnung" label="Einnahmen-Ausgaben-Rechnung"><section className="tile">
        <div className="tilehead"><b>Einnahmen-Ausgaben-Rechnung</b><small>{year === "alle" ? "gesamt" : year} · vereinfacht</small></div>
        <div className="earrow"><span>Betriebseinnahmen (bezahlte Rechnungen)</span><b className="pos">{fmtMoney(received)}</b></div>
        <div className="earrow"><span>Betriebsausgaben (Dokumente „Firma“, {bizDocs.length})</span><b className="neg">−{fmtMoney(expDocs)}</b></div>
        <div className="earrow"><span>Kilometergeld ({bizKm.toLocaleString("de-AT")} km × {fmtMoney(kmRate)}){kmCapped < bizKm ? " · max. 30.000 km je Jahr" : ""}</span><b className="neg">−{fmtMoney(kmMoney)}</b></div>
        <div className="earrow total"><span>Gewinn (vor Steuern & SV)</span><b className={profit >= 0 ? "pos" : "neg"}>{fmtMoney(profit)}</b></div>
        <small className="muted">Nur eine Übersicht aus den Daten der App – keine Steuerberatung. Ausgaben zählen, wenn das Dokument als „Firma“ markiert ist.</small>
      </section></W>
      <W k="umsatz-pro-monat" label="Umsatz pro Monat"><section className="tile">
        <div className="tilehead"><b>Umsatz pro Monat</b></div>
        <div className="kuhead"><small className="muted">Kleinunternehmergrenze {kuYear}</small><small><b>{fmtMoney(kuRev)}</b> / {fmtMoney(KU_LIMIT)} · {Math.round(kuPct)} %</small></div>
        <div className="kubar"><div style={{ width: kuPct + "%", background: kuPct > 90 ? "var(--red)" : kuPct > 75 ? "var(--warn)" : "var(--acc)" }} /></div>
        <MiniBars data={chart} h={140} />
        <div className="legend"><span className="dot inc" />Zahlungseingang <span className="dot out" />fakturiert</div>
      </section></W>
        <W k="kunden" label="Kunden" w="half"><section className="tile">
          <div className="tilehead"><b>Kunden</b><small>{custs.length}</small></div>
          {custs.slice(0, 10).map((c) => (
            <div key={c.k} className="frow"><div className="grow"><div className="row1"><span>{c.k}</span><span><b>{fmtMoney(c.v)}</b></span></div>
              <Bar value={c.v} max={custs[0].v} color="var(--acc)" />
              <small className="muted">{c.n} Rechnung{c.n === 1 ? "" : "en"} · {pct(c.v, billed)} %{c.open ? <span className="warnc"> · offen {fmtMoney(c.open)}</span> : ""}{c.late ? ` · ${c.late}× gemahnt` : ""}</small></div></div>))}
          {!custs.length && <p className="muted small">Noch keine Rechnungen in diesem Zeitraum.</p>}
        </section></W>
        <W k="leistungen-und-artikel" label="Leistungen & Artikel" w="half"><section className="tile">
          <div className="tilehead"><b>Leistungen & Artikel</b></div>
          {items.map((x) => (
            <div key={x.k} className="frow"><div className="grow"><div className="row1"><span>{x.k}</span><span><b>{fmtMoney(x.v)}</b></span></div>
              <Bar value={x.v} max={items[0].v} color="#8b5cf6" /><small className="muted">{String(Math.round(x.q * 100) / 100).replace(".", ",")} {x.unit} · {pct(x.v, billed)} %</small></div></div>))}
          {!items.length && <p className="muted small">Keine Positionen.</p>}
        </section></W>
        <W k="angebote" label="Angebote" w="half"><section className="tile">
          <div className="tilehead"><b>Angebote</b></div>
          <div className="minikpis">
            <div><small className="muted">Gestellt</small><b>{offers.length}</b><small className="muted">{fmtMoney(sum(offers, net))}</small></div>
            <div><small className="muted">Angenommen</small><b className="pos">{accepted.length}</b><small className="muted">{offers.length ? pct(accepted.length, offers.length) + " %" : "—"}</small></div>
            <div><small className="muted">Abgelehnt</small><b>{declined.length}</b><small className="muted">{fmtMoney(sum(declined, net))}</small></div>
          </div>
        </section></W>
        <W k="mahnwesen" label="Mahnwesen" w="half"><section className="tile click" onClick={() => setTab("mahnungen")}>
          <div className="tilehead"><b>Mahnwesen</b><span className="muted">›</span></div>
          <div className="minikpis">
            <div><small className="muted">Versendet</small><b>{rem.length}</b><small className="muted">Erinnerungen & Mahnungen</small></div>
            <div><small className="muted">Gemahnte Rechnungen</small><b>{withRem}</b><small className="muted">{yInv.length ? pct(withRem, yInv.length) + " % aller" : "—"}</small></div>
            <div><small className="muted">Mahngebühren</small><b>{fmtMoney(feesPaid)}</b><small className="muted">eingenommen</small></div>
          </div>
          {overL.slice(0, 4).map((x) => (
            <div key={x.id} className="frow"><div className="grow"><b>{x.number}</b><small className="muted block">{x.customer?.name} · seit {fmtDate(invDueEff(x))} fällig · {(x.reminders || []).length ? remindName((x.reminders || []).length - 1) : "noch nicht gemahnt"}</small></div>
              <div className="right"><b className="neg">{fmtInv(x)}</b></div></div>))}
        </section></W>
      </WidgetBoard>
    </div>
  );
}
const normName = (s) => String(s || "").replace(/\s+/g, " ").trim();
const WD = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

function Analysis({ txs, accounts, hasCash, editing = false, setEditing = () => {} }) {
  const thisMonth = todayISO().slice(0, 7);
  const [mode, setMode] = useLsState("anaMode", "month"); // month | year | 12m
  const [cur, setCur] = useState(thisMonth);
  const [accSel, setAccSel] = useLsState("anaAccs", []);
  const [kind, setKind] = useState("out"); // out | in
  const [drill, setDrill] = useState(null); // Kategorie
  const [drillM, setDrillM] = useState(null); // Händler
  const [drillS, setDrillS] = useState(null); // v0.99.85: Unterkategorie
  const valid = accSel.filter((id) => accounts.some((a) => a.id === id));
  const base = useMemo(() => txs.filter((t) => t.kind !== "broker" && t.category !== "Umbuchung" && !(hasCash && t.category === "Bargeld") && (t.currency || "EUR") === "EUR"
    && (!valid.length || valid.includes(t.accountId))), [txs, valid.join(","), hasCash]);
  const year = cur.slice(0, 4);
  // eigener Zeitraum (tagesgenau)
  const [cRange, setCRange] = useLsState("anaCustom", { from: thisMonth.slice(0, 4) + "-01-01", to: todayISO() });
  const cFrom = cRange.from <= cRange.to ? cRange.from : cRange.to, cTo = cRange.from <= cRange.to ? cRange.to : cRange.from;
  const custom = mode === "custom";
  const [cOpen, setCOpen] = useState(false);
  const cBtn = useRef(null), cPanel = useRef(null);
  const [cLeft, setCLeft] = useState(0);
  useEffect(() => {
    if (!cOpen) return;
    const place = () => { const b = cBtn.current, pnl = cPanel.current; if (!b || !pnl) return;
      const wrap = pnl.offsetParent?.getBoundingClientRect(), br = b.getBoundingClientRect(), w = pnl.offsetWidth; if (!wrap) return;
      let left = br.left + br.width / 2 - w / 2; left = Math.max(12, Math.min(left, innerWidth - w - 12)); setCLeft(Math.round(left - wrap.left)); };
    place(); addEventListener("resize", place); return () => removeEventListener("resize", place);
  }, [cOpen]);
  const dayShift = (d, n) => { const x = new Date(d + "T12:00:00"); x.setDate(x.getDate() + n); return x.toLocaleDateString("sv-SE"); };
  const cDays = Math.round((new Date(cTo + "T12:00:00") - new Date(cFrom + "T12:00:00")) / 864e5) + 1;
  const [from, to] = custom ? [cFrom.slice(0, 7), cTo.slice(0, 7)] : mode === "year" ? [year + "-01", year + "-12"] : mode === "12m" ? [addMon(cur, -11), cur] : [cur, cur];
  const span = monthsRange(from, to).length;
  const [pFrom, pTo] = [addMon(from, -span), addMon(to, -span)];
  const inR = (t, a, b) => { const m = t.date.slice(0, 7); return m >= a && m <= b; };
  const list = custom ? base.filter((t) => t.date >= cFrom && t.date <= cTo) : base.filter((t) => inR(t, from, to));
  const prev = custom ? base.filter((t) => t.date >= dayShift(cFrom, -cDays) && t.date <= dayShift(cFrom, -1)) : base.filter((t) => inR(t, pFrom, pTo));
  const sum = (l, s) => l.filter((t) => (s > 0 ? t.amount > 0 : t.amount < 0)).reduce((x, t) => x + Math.abs(t.amount), 0);
  const inc = sum(list, 1), out = sum(list, -1), pInc = sum(prev, 1), pOut = sum(prev, -1);
  const sel = list.filter((t) => (kind === "out" ? t.amount < 0 : t.amount > 0));
  const byCat = {}; sel.forEach((t) => { byCat[t.category || "Sonstiges"] = (byCat[t.category || "Sonstiges"] || 0) + Math.abs(t.amount); });
  const pByCat = {}; prev.filter((t) => (kind === "out" ? t.amount < 0 : t.amount > 0)).forEach((t) => { pByCat[t.category || "Sonstiges"] = (pByCat[t.category || "Sonstiges"] || 0) + Math.abs(t.amount); });
  const parts = Object.entries(byCat).map(([c, v]) => ({ c, v })).sort((a, b) => b.v - a.v);
  const selTotal = kind === "out" ? out : inc;
  // Verlauf: 12 Monate bis zum Ende des Zeitraums
  const chartTo = custom ? to : mode === "year" ? (year === thisMonth.slice(0, 4) ? thisMonth : year + "-12") : cur;
  const chartMonths = custom && span > 1 ? monthsRange(span > 36 ? addMon(to, -35) : from, to) : monthsRange(addMon(chartTo, -11), chartTo);
  const chart = chartMonths.map((m) => { const l = base.filter((t) => t.date.startsWith(m)); return { k: m, label: monthLabel(m).split(" ")[0], a: sum(l, 1), b: sum(l, -1) }; });
  const avgOut = chart.reduce((s, x) => s + x.b, 0) / Math.max(1, chart.filter((x) => x.a || x.b).length);
  // Händler
  const merch = {}; sel.forEach((t) => { const k = normName(t.counterparty || t.purpose || "Unbekannt"); const m = merch[k] || (merch[k] = { k, v: 0, n: 0, cat: t.category }); m.v += Math.abs(t.amount); m.n++; });
  const topMerch = Object.values(merch).sort((a, b) => b.v - a.v);
  // Positionen aus Kassenbons
  const items = list.filter((t) => t.amount < 0 && t.items?.length).flatMap((t) => t.items.map((it) => ({ ...it, merchant: t.counterparty })));
  const byItemCat = {}; items.forEach((it) => { byItemCat[it.category || "Sonstiges"] = (byItemCat[it.category || "Sonstiges"] || 0) + (it.total || 0); });
  const itemParts = Object.entries(byItemCat).map(([c, v]) => ({ c, v })).sort((a, b) => b.v - a.v);
  const byItem = {}; items.forEach((it) => { const k = normName(it.name).toLowerCase(); const x = byItem[k] || (byItem[k] = { name: normName(it.name), v: 0, q: 0, shops: new Set() }); x.v += it.total || 0; x.q += +it.qty || 1; x.shops.add(it.merchant); });
  const topItems = Object.values(byItem).sort((a, b) => b.v - a.v).slice(0, 10);
  const itemTotal = itemParts.reduce((s, p) => s + p.v, 0);
  // Wochentage (Ausgaben)
  const wd = Array(7).fill(0); list.filter((t) => t.amount < 0).forEach((t) => { wd[(new Date(t.date).getDay() + 6) % 7] += -t.amount; });
  const wdMax = Math.max(1, ...wd);
  const biggest = list.filter((t) => t.amount < 0).sort((a, b) => a.amount - b.amount).slice(0, 5);
  const dayLabel = (d) => { const x = new Date(d + "T12:00:00"); return `${String(x.getDate()).padStart(2, "0")}. ${monthLabel(d.slice(0, 7))}`; };
  const periodLabel = custom ? `${dayLabel(cFrom)} – ${dayLabel(cTo)}` : mode === "year" ? year : mode === "12m" ? `${monthLabel(from)} – ${monthLabel(to)}` : new Date(cur + "-15").toLocaleDateString("de-AT", { month: "long", year: "numeric" });
  const step = (n) => setCur((c) => { const m = mode === "year" ? addMon(c, 12 * n) : addMon(c, n); return m > thisMonth ? thisMonth : m; });
  const delta = (a, b) => { if (!b) return null; const d = Math.round(((a - b) / b) * 100); return d; };
  const Delta = ({ a, b, good = "down" }) => { const d = delta(a, b); if (d == null || !isFinite(d)) return null; const up = d > 0; const bad = good === "down" ? up : !up;
    return <small className={"delta " + (d === 0 ? "" : bad ? "bad" : "good")}>{up ? "▲" : d < 0 ? "▼" : "•"} {Math.abs(d)} %</small>; };
  const pal = (c, i) => catMeta(c).color || PALETTE[i % PALETTE.length];

  if (drill) {
    const SUBNONE = "ohne Unterkategorie", subK = (t) => t.subcategory || SUBNONE;
    const l = sel.filter((t) => (t.category || "Sonstiges") === drill && (!drillS || subK(t) === drillS) && (!drillM || normName(t.counterparty || t.purpose || "Unbekannt") === drillM)).sort((a, b) => b.date.localeCompare(a.date));
    const ss = {}; sel.filter((t) => (t.category || "Sonstiges") === drill).forEach((t) => { ss[subK(t)] = (ss[subK(t)] || 0) + Math.abs(t.amount); });
    const hasSubs = Object.keys(ss).some((k) => k !== SUBNONE);
    const hist = chartMonths.map((m) => { const v = base.filter((t) => t.date.startsWith(m) && (t.category || "Sonstiges") === drill && (kind === "out" ? t.amount < 0 : t.amount > 0)).reduce((s, t) => s + Math.abs(t.amount), 0); return { k: m, label: monthLabel(m).split(" ")[0], [kind === "out" ? "b" : "a"]: v }; });
    const mm = {}; sel.filter((t) => (t.category || "Sonstiges") === drill && (!drillS || subK(t) === drillS)).forEach((t) => { const k = normName(t.counterparty || t.purpose || "Unbekannt"); mm[k] = (mm[k] || 0) + Math.abs(t.amount); });
    return (
      <div className="anapage">
        <div className="anahead"><button className="btn sm" data-fback="1" onClick={() => { setDrill(null); setDrillM(null); setDrillS(null); }}>‹ Zurück</button><b className="grow">{catLabel(drill, drillS)}</b><small className="muted">{periodLabel}</small></div>
        <section className="tile anakpi"><CatIcon c={drill} size={44} /><div><small className="muted">{kind === "out" ? "Ausgaben" : "Einnahmen"}</small><div className="kpiv">{fmtMoney(byCat[drill] || 0)}</div>
          <small className="muted">{pct(byCat[drill] || 0, selTotal)} % vom Gesamt · {l.length} Buchungen</small> <Delta a={byCat[drill] || 0} b={pByCat[drill] || 0} good={kind === "out" ? "down" : "up"} /></div></section>
        <section className="tile"><div className="tilehead"><b>Verlauf</b><small>12 Monate</small></div><MiniBars data={hist} /></section>
        {hasSubs && <section className="tile"><div className="tilehead"><b>Unterkategorien</b>{drillS && <button className="link" onClick={() => setDrillS(null)}>alle zeigen</button>}</div>
          {Object.entries(ss).sort((a, b) => (a[0] === SUBNONE) - (b[0] === SUBNONE) || b[1] - a[1]).map(([k, v]) => (
            <div key={k} className={"frow click" + (drillS === k ? " on" : "")} onClick={() => { setDrillS(drillS === k ? null : k); setDrillM(null); }}>
              <div className="grow"><b className={k === SUBNONE ? "muted" : ""}>↳ {k}</b><Bar value={v} max={byCat[drill]} color={catMeta(drill).color} /></div><div className="right"><b>{fmtMoney(v)}</b><small className="muted block">{pct(v, byCat[drill] || 0)} %</small></div>
            </div>))}
        </section>}
        <section className="tile"><div className="tilehead"><b>Händler</b>{drillM && <button className="link" onClick={() => setDrillM(null)}>alle zeigen</button>}</div>
          {Object.entries(mm).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => (
            <div key={k} className={"frow click" + (drillM === k ? " on" : "")} onClick={() => setDrillM(drillM === k ? null : k)}>
              <div className="grow"><b>{k}</b><Bar value={v} max={byCat[drill]} color={catMeta(drill).color} /></div><div className="right"><b>{fmtMoney(v)}</b></div>
            </div>))}
        </section>
        <section className="tile"><div className="tilehead"><b>Buchungen</b><small>{l.length}</small></div>
          {l.slice(0, 100).map((t) => (
            <div key={t.id} className="frow"><div className="grow"><b>{t.counterparty || t.purpose || "Buchung"}</b><small className="muted block">{fmtDate(t.date)}{t.subcategory ? " · " + t.subcategory : ""}{t.items?.length ? ` · ${t.items.length} Positionen` : ""}</small></div>
              <div className="right"><b className={t.amount < 0 ? "neg" : "pos"}>{fmtMoney(t.amount)}</b></div></div>))}
        </section>
      </div>
    );
  }

  return (
    <div className="anapage">
      <div className="anahead">
        <div className="anasegwrap">
        <div className="seg sm">{[["month", "Monat"], ["year", "Jahr"], ["12m", "12 Monate"], ["custom", "Eigener Zeitraum"]].map(([k, l]) => <button key={k} ref={k === "custom" ? cBtn : undefined} className={mode === k ? "on" : ""} aria-expanded={k === "custom" ? custom && cOpen : undefined}
          onClick={() => { if (k === "custom") { if (custom) setCOpen(!cOpen); else { setMode("custom"); setCOpen(true); } } else { setMode(k); setCOpen(false); } }}>{l}{k === "custom" && <span className="anacaret" aria-hidden="true">{custom && cOpen ? "▴" : "▾"}</span>}</button>)}</div>
        {custom && cOpen && (
          <div className="anacustom" ref={cPanel} style={{ left: cLeft }} role="dialog" aria-label="Eigener Zeitraum">
            <RangeCalendar from={cFrom} to={cTo} max={todayISO()} onChange={(f, t) => setCRange({ from: f, to: t })} />
            <div className="chips anapresets">{[["Dieses Jahr", thisMonth.slice(0, 4) + "-01-01", todayISO()], ["Letzte 30 Tage", dayShift(todayISO(), -29), todayISO()], ["Letzte 90 Tage", dayShift(todayISO(), -89), todayISO()],
              ["Letztes Jahr", (+thisMonth.slice(0, 4) - 1) + "-01-01", (+thisMonth.slice(0, 4) - 1) + "-12-31"]].map(([l, f, t]) => <button key={l} className={"chip" + (cRange.from === f && cRange.to === t ? " on" : "")} onClick={() => setCRange({ from: f, to: t })}>{l}</button>)}</div>
            <small className="muted">{cDays} Tage · Vergleich mit den {cDays} Tagen davor</small>
          </div>
        )}
        </div>
        {custom ? <div className="anaper">
            <b className="anarange" role="button" tabIndex={0} title="Zeitraum ändern" onClick={() => setCOpen(!cOpen)}>{periodLabel}</b>
          </div> : <div className="anaper"><button className="iconbtn" aria-label="Zurück" onClick={() => step(-1)}>‹</button><b>{periodLabel}</b><button className="iconbtn" aria-label="Weiter" disabled={cur >= thisMonth} onClick={() => step(1)}>›</button></div>}
      </div>
      {accounts.length > 1 && (
        <div className="chips anaaccs">
          <button className={"chip" + (!valid.length ? " on" : "")} onClick={() => setAccSel([])}>Alle Konten</button>
          {accounts.map((a) => <button key={a.id} className={"chip" + (valid.includes(a.id) ? " on" : "")} onClick={() => setAccSel(valid.includes(a.id) ? valid.filter((x) => x !== a.id) : [...valid, a.id])}>{a.icon && a.icon !== "none" ? a.icon : kindIcon(a.kind)} {a.name}</button>)}
        </div>
      )}
      <WidgetBoard storeKey="anaGrid" title="Analyse" editing={editing} setEditing={setEditing}>
      <W k="kennzahlen" label="Kennzahlen"><div className="anakpis">
        <div className="tile kpi"><small className="muted">Einnahmen</small><div className="kpiv pos">{fmtMoney(inc)}</div><Delta a={inc} b={pInc} good="up" /></div>
        <div className="tile kpi"><small className="muted">Ausgaben</small><div className="kpiv neg">{fmtMoney(out)}</div><Delta a={out} b={pOut} /></div>
        <div className="tile kpi"><small className="muted">Saldo</small><div className={"kpiv " + (inc - out >= 0 ? "pos" : "neg")}>{(inc - out >= 0 ? "+" : "") + fmtMoney(inc - out)}</div><small className="muted">Vorperiode {fmtMoney(pInc - pOut)}</small></div>
        <div className="tile kpi"><small className="muted">Sparquote</small><div className="kpiv">{inc > 0 ? Math.round(((inc - out) / inc) * 100) + " %" : "—"}</div><small className="muted">vom Einkommen übrig</small></div>
      </div></W>
      <W k="in-und-out" label="In & Out"><section className="tile">
        <div className="tilehead"><b>In & Out</b><small>Ø Ausgaben {fmtMoney(avgOut)}/Monat</small></div>
        <MiniBars data={chart} h={150} sel={mode === "month" ? cur : null} onPick={(m) => { setMode("month"); setCur(m); }} />
        <div className="legend"><span className="dot inc" />Einnahmen <span className="dot out" />Ausgaben</div>
      </section></W>
      <W k="kategorien" label="Kategorien"><section className="tile">
        <div className="tilehead"><b>Kategorien</b>
          <div className="seg sm">{[["out", "Ausgaben"], ["in", "Einnahmen"]].map(([k, l]) => <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{l}</button>)}</div></div>
        {parts.length ? (<>
          <div className="anadonut"><Donut parts={parts} total={selTotal} /></div>
          {parts.map((p, i) => (
            <div key={p.c} className="frow click" onClick={() => setDrill(p.c)}>
              <CatIcon c={p.c} size={36} />
              <div className="grow"><div className="row1"><span>{p.c}</span><span><b>{fmtMoney(p.v)}</b></span></div>
                <Bar value={p.v} max={parts[0].v} color={pal(p.c, i)} />
                <small className="muted">{pct(p.v, selTotal)} % · {sel.filter((t) => (t.category || "Sonstiges") === p.c).length} Buchungen</small> <Delta a={p.v} b={pByCat[p.c] || 0} good={kind === "out" ? "down" : "up"} /></div>
              <span className="muted">›</span>
            </div>))}
        </>) : <p className="muted small">Keine {kind === "out" ? "Ausgaben" : "Einnahmen"} im Zeitraum.</p>}
      </section></W>
        <W k="top-haendler" label="Top-Händler" w="half"><section className="tile">
          <div className="tilehead"><b>Top-Händler</b><small>{kind === "out" ? "Ausgaben" : "Einnahmen"}</small></div>
          {topMerch.slice(0, 8).map((m) => (
            <div key={m.k} className="frow click" onClick={() => { setDrill(m.cat || "Sonstiges"); setDrillM(m.k); }}>
              <CatIcon c={m.cat} size={32} />
              <div className="grow"><b>{m.k}</b><small className="muted block">{m.n}× · Ø {fmtMoney(m.v / m.n)}</small></div>
              <div className="right"><b>{fmtMoney(m.v)}</b></div>
            </div>))}
          {!topMerch.length && <p className="muted small">Keine Daten.</p>}
        </section></W>
        <W k="groesste-ausgaben" label="Größte Ausgaben" w="half"><section className="tile">
          <div className="tilehead"><b>Größte Ausgaben</b></div>
          {biggest.map((t) => (
            <div key={t.id} className="frow"><CatIcon c={t.category} size={32} /><div className="grow"><b>{t.counterparty || t.purpose || "Buchung"}</b><small className="muted block">{fmtDate(t.date)} · {t.category}</small></div>
              <div className="right"><b className="neg">{fmtMoney(t.amount)}</b></div></div>))}
          {!biggest.length && <p className="muted small">Keine Ausgaben.</p>}
        </section></W>
        <W k="ausgaben-nach-wochentag" label="Ausgaben nach Wochentag" w="half"><section className="tile">
          <div className="tilehead"><b>Ausgaben nach Wochentag</b></div>
          <div className="wdbars">{wd.map((v, i) => (
            <div key={i} className="wdcol" title={fmtMoney(v)}><div className="wdv" style={{ height: (v / wdMax) * 100 + "%" }} /><small>{WD[i]}</small></div>))}</div>
          <small className="muted">{!wd.some(Boolean) ? "Noch keine Ausgaben in diesem Zeitraum" : "Am meisten am "}{wd.some(Boolean) && ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"][wd.indexOf(Math.max(...wd))]}{wd.some(Boolean) ? ` (${fmtMoney(Math.max(...wd))})` : ""}</small>
        </section></W>
        <W k="einkaufs-positionen" label="Einkaufs-Positionen" w="half"><section className="tile">
          <div className="tilehead"><b>Einkaufs-Positionen</b><small>{items.length} Artikel aus Belegen</small></div>
          {itemParts.length ? (<>
            {itemParts.slice(0, 8).map((p, i) => (
              <div key={p.c} className="frow"><div className="grow"><div className="row1"><span>{p.c}</span><span><b>{fmtMoney(p.v)}</b></span></div>
                <Bar value={p.v} max={itemParts[0].v} color={PALETTE[i % PALETTE.length]} /><small className="muted">{pct(p.v, itemTotal)} %</small></div></div>))}
            <div className="tilehead" style={{ marginTop: 10 }}><b>Top-Artikel</b></div>
            {topItems.map((x) => (
              <div key={x.name} className="exprow"><span className="muted">{String(Math.round(x.q * 100) / 100).replace(".", ",")}×</span><span className="grow">{x.name}<small className="muted block">{[...x.shops].filter(Boolean).join(", ")}</small></span><b>{fmtMoney(x.v)}</b></div>))}
          </>) : <p className="muted small">Noch keine Positionen – scanne Kassenbons im Reiter „Ausgabe“, dann siehst du hier, wofür du im Detail Geld ausgibst (z. B. Getränke, Snacks, Drogerie).</p>}
        </section></W>
      </WidgetBoard>
    </div>
  );
}

/* ======================= Verschiebbare Widgets (Analyse-Reiter) ======================= */
const W = ({ children }) => children;
function WidgetBoard({ storeKey, title, editing = false, setEditing = () => {}, children }) {
  const items = React.Children.toArray(children).filter((c) => c && c.props && c.props.k)
    .map((c) => ({ k: c.props.k, label: c.props.label, w: c.props.w || "full", icon: c.props.icon, desc: c.props.desc, el: c.props.children }));
  const widgets = Object.fromEntries(items.map((x) => [x.k, [x.label, x.w === "half" ? 6 : x.w === "third" ? 4 : 12, x.icon || "▦", x.desc || ""]]));
  const els = Object.fromEntries(items.map((x) => [x.k, x.el || null]));
  const migrate = (l) => {
    if (l) return { gap: 16, h: {}, w: {}, ...l };
    const old = ls.get(storeKey.replace(/Grid$/, "Board"), null); // Anordnung aus v0.54.0 übernehmen
    return { order: old?.order?.length ? old.order : items.map((x) => x.k), hidden: old?.hidden || [], gap: 16, h: {}, compact: true,
      w: Object.fromEntries(Object.entries(old?.w || {}).map(([k, v]) => [k, v === "half" ? 6 : 12])) };
  };
  return <DashGrid storeKey={storeKey} widgets={widgets} migrate={migrate} els={els} editing={editing} setEditing={setEditing} title={title} />;
}

/* ======================= Vermögen ======================= */
const ASSET_KINDS = { immo: ["🏠", "Immobilie"], auto: ["🚗", "Fahrzeug"], gold: ["🪙", "Gold & Wertsachen"], depot: ["📈", "Depot / Fonds"], krypto: ["₿", "Krypto"], pension: ["🧓", "Vorsorge"], sonst: ["💎", "Sonstiges"], kredit: ["🏦", "Kredit (Schuld)"] };

function WealthExport({ accs, assets, points, assetVal }) {
  const accRows = accs.slice().sort((a, b) => b.now - a.now).map((x) => [x.a.name, KIND_DEFS[x.a.kind || "bank"]?.[1] || "Konto", x.a.iban || "", Math.round(x.now * 100) / 100]);
  const pos = assets.filter((x) => assetVal(x) >= 0), neg = assets.filter((x) => assetVal(x) < 0);
  const aRows = (l) => l.map((x) => [x.name, ASSET_KINDS[x.kind]?.[1] || "", "seit " + fmtDate(x.since), Math.round(assetVal(x) * 100) / 100]);
  const tAcc = sumBy(accs, (x) => x.now), tPos = sumBy(pos, assetVal), tNeg = sumBy(neg, assetVal), net = tAcc + tPos + tNeg;
  const head = ["Bezeichnung", "Art", "Info", "Wert €"];
  return <ExportMenu items={[
    { head: `Stichtag ${fmtDate(isoToday())} · Nettovermögen ${fmtMoney(net)}` },
    { label: "🖨 Vermögensaufstellung PDF", sub: "Konten, Vermögenswerte, Schulden, Verlauf", run: async () => saveBlob(await tablePdf({
      title: "Vermögensaufstellung", subtitle: `Stichtag ${fmtDate(isoToday())}`,
      kpis: [["Konten", fmtMoney(tAcc)], ["Vermögenswerte", fmtMoney(tPos)], ["Schulden", fmtMoney(tNeg)], ["Nettovermögen", fmtMoney(net)]],
      columns: [{ label: "Bezeichnung", w: 3.2 }, { label: "Art", w: 1.8 }, { label: "Info", w: 2.6 }, { label: "Wert €", w: 1.5, align: "right" }],
      sections: [{ heading: "Konten", rows: accRows, totals: ["Summe Konten", "", "", Math.round(tAcc * 100) / 100] },
        { heading: "Weitere Vermögenswerte", rows: aRows(pos), totals: ["Summe Vermögenswerte", "", "", Math.round(tPos * 100) / 100], empty: "keine erfasst" },
        { heading: "Schulden", rows: aRows(neg), totals: ["Summe Schulden", "", "", Math.round(tNeg * 100) / 100], empty: "keine erfasst" },
        { heading: "Verlauf (Monatsende)", rows: points.slice().reverse().map((p) => [monthLabel(p.m), "", "", Math.round(p.v * 100) / 100]) },
        { heading: "Nettovermögen", rows: [], totals: ["Nettovermögen", "", "", Math.round(net * 100) / 100] }],
      note: "Kontostände laut FinDocu (letzter Stand + erfasste Buchungen). Depots: nur Ein-/Auszahlungen, ohne aktuellen Kurswert." }), `vermoegensaufstellung-${isoToday()}.pdf`) },
    { label: "📊 Excel (.xlsx)", run: () => downloadXlsx(`vermoegen-${isoToday()}.xlsx`, [{ name: "Aufstellung", head, rows: [...accRows, ...aRows(pos), ...aRows(neg), ["Nettovermögen", "", "", Math.round(net * 100) / 100]] },
      { name: "Verlauf", head: ["Monat", "Vermögen €"], rows: points.map((p) => [p.m, Math.round(p.v * 100) / 100]) }]) },
    { label: "📄 CSV", run: () => downloadCsv(`vermoegen-${isoToday()}.csv`, head, [...accRows, ...aRows(pos), ...aRows(neg), ["Nettovermögen", "", "", Math.round(net * 100) / 100]]) }]} />;
}
function Wealth({ txs, accounts, openAccount, editing = false, setEditing = () => {} }) {
  const thisMonth = todayISO().slice(0, 7);
  const [range, setRange] = useLsState("wealthRange", 12);
  const [assets, setAssets] = useLsState("assets", []);
  const [edit, setEdit] = useState(null);
  const [wSel, setWSel] = useLsState("wealthAccs", []);
  const [wAssets, setWAssets] = useLsState("wealthAssets", true);
  const wValid = wSel.filter((id) => accounts.some((a) => a.id === id));
  const allAccs = accounts.map((a) => ({ a, now: accountBalance(a, txs) })).filter((x) => x.now != null);
  const accs = allAccs.filter((x) => !wValid.length || wValid.includes(x.a.id));
  const pf = useMemo(() => portfolio(wValid.length ? txs.filter((t) => wValid.includes(t.accountId)) : txs), [txs, wValid.join()]);
  const firstTx = txs.reduce((m, t) => (t.date < m ? t.date : m), thisMonth + "-31").slice(0, 7);
  const firstM = [firstTx, ...assets.map((x) => (x.since || thisMonth).slice(0, 7))].sort()[0];
  const start = range === 0 ? (firstM < thisMonth ? firstM : addMon(thisMonth, -1)) : addMon(thisMonth, -(range - 1));
  const months = monthsRange(start, thisMonth);
  const endOf = (m) => m + "-31";
  // Kontostand am Monatsende = heutiger Stand − alle späteren Umsätze
  const accAt = (x, m) => x.now - txs.filter((t) => t.accountId === x.a.id && t.date > endOf(m)).reduce((s, t) => s + t.amount, 0)
    - (x.a.kind === "cash" && x.a.atm ? txs.filter((t) => t.accountId !== x.a.id && t.category === "Bargeld" && t.amount < 0 && t.date > endOf(m) && afterOpening(t, x.a)).reduce((s, t) => s - t.amount, 0) : 0);
  const assetVal = (x) => (x.kind === "kredit" ? -Math.abs(+x.value || 0) : +x.value || 0);
  const assetAt = (m) => !wAssets ? 0 : assets.filter((x) => (x.since || "").slice(0, 7) <= m).reduce((s, x) => s + assetVal(x), 0);
  const points = months.map((m) => ({ m, v: accs.reduce((s, x) => s + accAt(x, m), 0) + assetAt(m) }));
  const now = points[points.length - 1]?.v || 0, first = points[0]?.v || 0, prevM = points[points.length - 2]?.v;
  const change = now - first;
  const groups = {};
  accs.forEach((x) => { const k = KIND_DEFS[x.a.kind || "bank"] ? x.a.kind || "bank" : "bank"; groups[k] = (groups[k] || 0) + x.now; });
  (wAssets ? assets : []).forEach((x) => { const k = "a-" + (x.kind || "sonst"); groups[k] = (groups[k] || 0) + assetVal(x); });
  const gList = Object.entries(groups).map(([k, v]) => ({ k, v, label: k.startsWith("a-") ? ASSET_KINDS[k.slice(2)]?.[1] : KIND_DEFS[k][1], icon: k.startsWith("a-") ? ASSET_KINDS[k.slice(2)]?.[0] : KIND_DEFS[k][0] })).sort((a, b) => b.v - a.v);
  const posTotal = gList.filter((g) => g.v > 0).reduce((s, g) => s + g.v, 0);
  const debts = gList.filter((g) => g.v < 0).reduce((s, g) => s + g.v, 0);
  const monthly = points.slice(1).map((p, i) => ({ k: p.m, label: monthLabel(p.m).split(" ")[0], d: p.v - points[i].v }));
  const COLORS = ["#5ee6cf", "#3b82f6", "#f59e0b", "#8b5cf6", "#ec4899", "#22c55e", "#f97316", "#14b8a6", "#ef4444"];
  const saveAsset = () => { const v = parseAmt(edit.value); if (!edit.name.trim() || isNaN(v)) return;
    const a = { ...edit, name: edit.name.trim(), value: v, since: edit.since || todayISO() };
    setAssets((l) => (l.some((x) => x.id === a.id) ? l.map((x) => (x.id === a.id ? a : x)) : [...l, a])); setEdit(null); };
  return (
    <div className="wealthpage">
      {(allAccs.length > 0 || assets.length > 0) && (
        <div className="chips anaaccs">
          <button className={"chip" + (!wValid.length ? " on" : "")} onClick={() => setWSel([])}>Alle Konten</button>
          {allAccs.map(({ a }) => <button key={a.id} className={"chip" + (wValid.includes(a.id) ? " on" : "")} onClick={() => setWSel(wValid.includes(a.id) ? wValid.filter((x) => x !== a.id) : [...wValid, a.id])}>{a.icon && a.icon !== "none" ? a.icon : kindIcon(a.kind)} {a.name}</button>)}
          {assets.length > 0 && <button className={"chip" + (wAssets ? " on" : "")} onClick={() => setWAssets(!wAssets)}>💎 Weitere Werte</button>}
          <WealthExport accs={accs} assets={wAssets ? assets : []} points={points} assetVal={assetVal} />
        </div>
      )}
      <WidgetBoard storeKey="wealthGrid" title="Vermögen" editing={editing} setEditing={setEditing}>
      <W k="vermoegensverlauf" label="Vermögensverlauf"><section className="tile wealthhero">
        <small className="muted">{wValid.length ? `Vermögen · ${wValid.length} von ${allAccs.length} Konten` : "Nettovermögen"}</small>
        <div className="kpiv big">{fmtMoney(now)}</div>
        <div className="wealthdelta">
          <span className={change >= 0 ? "pos" : "neg"}>{change >= 0 ? "▲ +" : "▼ "}{fmtMoney(change)}{first ? ` (${Math.round((change / Math.abs(first)) * 100)} %)` : ""}</span>
          <small className="muted"> seit {monthLabel(months[0])}</small>
          {prevM != null && <small className="muted"> · Vormonat {now - prevM >= 0 ? "+" : ""}{fmtMoney(now - prevM)}</small>}
        </div>
        <div className="seg sm">{[[6, "6 M"], [12, "1 J"], [36, "3 J"], [0, "Alles"]].map(([k, l]) => <button key={k} className={range === k ? "on" : ""} onClick={() => setRange(k)}>{l}</button>)}</div>
        <LineChart points={points} />
      </section></W>
        <W k="verteilung" label="Verteilung" w="half"><section className="tile">
          <div className="tilehead"><b>Verteilung</b><small>{debts ? `Schulden ${fmtMoney(debts)}` : ""}</small></div>
          {posTotal > 0 && <div className="stackbar">{gList.filter((g) => g.v > 0).map((g, i) => <div key={g.k} style={{ width: (g.v / posTotal) * 100 + "%", background: COLORS[i % COLORS.length] }} title={g.label} />)}</div>}
          {gList.map((g, i) => (
            <div key={g.k} className="frow"><span className="dot" style={{ background: g.v > 0 ? COLORS[gList.filter((x) => x.v > 0).indexOf(g) % COLORS.length] : "var(--red)" }} /><span>{g.icon}</span>
              <div className="grow"><b>{g.label}</b></div><div className="right"><b className={g.v < 0 ? "neg" : ""}>{fmtMoney(g.v)}</b><small className="muted block">{g.v > 0 ? pct(g.v, posTotal) + " %" : ""}</small></div></div>))}
          {!gList.length && <p className="muted small">Noch keine Konten mit Kontostand.</p>}
        </section></W>
        <W k="veraenderung-pro-monat" label="Veränderung pro Monat" w="half"><section className="tile">
          <div className="tilehead"><b>Veränderung pro Monat</b></div>
          {monthly.length ? (
            <div className="mbars diverge" style={{ height: 130 }}>
              {(() => { const mx = Math.max(1, ...monthly.map((x) => Math.abs(x.d))); return monthly.slice(-12).map((x) => (
                <div key={x.k} className="mcol" title={`${monthLabel(x.k)}: ${x.d >= 0 ? "+" : ""}${fmtMoney(x.d)}`}>
                  <div className="dpos">{x.d > 0 && <div className="v inc" style={{ height: (x.d / mx) * 100 + "%" }} />}</div>
                  <div className="dneg">{x.d < 0 && <div className="v out" style={{ height: (-x.d / mx) * 100 + "%" }} />}</div>
                  <small>{x.label}</small>
                </div>)); })()}
            </div>) : <p className="muted small">Noch kein Verlauf.</p>}
        </section></W>
      <W k="konten" label="Konten"><section className="tile">
        <div className="tilehead"><b>Konten</b><small>{fmtMoney(accs.reduce((s, x) => s + x.now, 0))}</small></div>
        {accs.sort((a, b) => b.now - a.now).map((x) => { const d = x.now - accAt(x, months[0]); return (
          <div key={x.a.id} className="frow click" onClick={() => openAccount(x.a.id)}>
            <span className={"caticon" + (x.a.iconImg ? " own" : "")} style={{ width: 38, height: 38, "--c": kindCol(x.a.kind), fontSize: 18 }}><AccIcon a={x.a} className="acci" force /></span>
            <div className="grow"><b style={accStyle(x.a)}>{x.a.name}</b><small className="muted block">{KIND_DEFS[x.a.kind || "bank"]?.[1]}{balEstimated(x.a) ? " · aus Umsätzen berechnet" : ""}</small></div>
            <div className="right"><b className={x.now < 0 ? "neg" : ""}>{fmtMoney(x.now)}</b><small className={"block " + (d >= 0 ? "pos" : "neg")}>{d >= 0 ? "+" : ""}{fmtMoney(d)}</small></div>
          </div>); })}
      </section></W>
      <W k="depot" label="Depot-Positionen" w="half" icon="📈" desc="Wertpapiere, Dividenden, Gebühren">{pf.count > 0 && (
        <section className="tile">
          <div className="tilehead"><b>Depot-Positionen</b><small>{pf.positions.length} Positionen</small></div>
          <div className="stats">
            <div><small>Investiert (netto)</small><b>{fmtMoney(pf.invested)}</b></div>
            <div><small>Dividenden & Zinsen</small><b className="pos">{fmtMoney(pf.income)}</b></div>
            <div><small>Gebühren & Steuern</small><b>{fmtMoney(pf.costs)}</b></div>
          </div>
          {pf.positions.map((p) => (
            <div key={p.key} className="frow">
              <span className="caticon" style={{ width: 40, height: 40, "--c": "#14b8a6", fontSize: 18 }}><Glyph e="📈" /></span>
              <div className="grow"><b className="clamp">{p.name || p.isin}</b><small className="muted block">{p.isin} · {p.shares.toLocaleString("de-AT", { maximumFractionDigits: 4 })} Stk.</small></div>
              <div className="right"><b>{fmtMoney(p.cost)}</b><small className="muted block">Einstand</small></div>
            </div>
          ))}
          <p className="muted small">Ohne Live-Kurse – Einstandswerte aus deinen Käufen/Verkäufen.</p>
        </section>
      )}</W>
      <W k="weitere-vermoegenswerte-und-schulden" label="Weitere Vermögenswerte & Schulden"><section className="tile">
        <div className="tilehead"><b>Weitere Vermögenswerte & Schulden</b><button className="link" onClick={() => setEdit({ id: uid(), name: "", kind: "immo", value: "", since: todayISO() })}>＋ Hinzufügen</button></div>
        {!assets.length && !edit && <p className="muted small">Immobilie, Auto, Gold, Depot oder Kredite manuell erfassen – sie fließen ins Nettovermögen ein.</p>}
        {assets.map((x) => (
          <div key={x.id} className="frow click" onClick={() => setEdit({ ...x, value: amtStr(x.value) })}>
            <span className="caticon" style={{ width: 38, height: 38, fontSize: 18, "--c": "#a855f7" }}><Glyph e={ASSET_KINDS[x.kind]?.[0] || "💎"} /></span>
            <div className="grow"><b>{x.name}</b><small className="muted block">{ASSET_KINDS[x.kind]?.[1]} · seit {fmtDate(x.since)}</small></div>
            <div className="right"><b className={assetVal(x) < 0 ? "neg" : ""}>{fmtMoney(assetVal(x))}</b></div>
          </div>))}
        {edit && (
          <div className="assetedit">
            <div className="grid2">
              <label>Bezeichnung<input value={edit.name} autoFocus onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="z. B. Wohnung Linz" /></label>
              <label>Art<PSelect value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value })}>{Object.entries(ASSET_KINDS).map(([k, [i, l]]) => <option key={k} value={k}>{i} {l}</option>)}</PSelect></label>
              <label>{edit.kind === "kredit" ? "Offene Schuld" : "Aktueller Wert"}<input inputMode="decimal" value={edit.value} onChange={(e) => setEdit({ ...edit, value: e.target.value })} placeholder="0,00" /></label>
              <label>Seit<input type="date" value={edit.since} onChange={(e) => setEdit({ ...edit, since: e.target.value })} /></label>
            </div>
            <div className="row gap">
              <button className="btn primary sm" onClick={saveAsset}>Speichern</button>
              <button className="btn sm" onClick={() => setEdit(null)}>Abbrechen</button>
              {assets.some((x) => x.id === edit.id) && <button className="btn sm danger" onClick={() => { setAssets((l) => l.filter((x) => x.id !== edit.id)); setEdit(null); }}>Löschen</button>}
            </div>
          </div>
        )}
      </section></W>
      </WidgetBoard>
    </div>
  );
}
/* ======================= Journal (v0.99): Drei-Spalten-Journal · Prüf-Modus · Monats-Zeitleiste · iPhone-Vollbild ======================= */
const jDate = (d) => (d.documentDate || d.createdAt || "").slice(0, 10);
const jMonth = (d) => jDate(d).slice(0, 7);
const jSigned = (d) => { const t = d.amount?.total; if (t == null || isNaN(t)) return null; return d.direction === "einnahme" ? Math.abs(t) : d.direction === "ausgabe" ? -Math.abs(t) : 0; };
const jUnconf = (d) => d.confirmed === false;
// v0.99.81: Summen in Euro (Fremdwährung umgerechnet), Einzelbeträge in der Originalwährung
const jEur = (d) => { const v = jSigned(d); if (v == null || docCur(d) === "EUR") return v; const e = toEur(Math.abs(v), docCur(d), docFx(d)); return e == null ? 0 : Math.sign(v) * e; };
const jFmt = (d, v = jSigned(d), sign = false) => (v == null ? "" : (sign && v > 0 ? "+" : "") + fmtMoney(v, docCur(d)));
const jEurHint = (d) => (docCur(d) !== "EUR" && canEur(d) && jSigned(d) ? <small className="fxeur">≈ {fmtMoney(jEur(d))}</small> : null);
const J_FILTERS = [["alle", "▤", "Alle"], ["unbest", "○", "Unbestätigt"], ["unbez", "€", "Unbezahlt"], ["ohnebu", "⬚", "Ohne Buchung"], ["neu", "⇣", "Neu (7 Tage)"]];
// Werte der KI im PDF suchen → farbige Markierungen (nur PDFs mit Textebene)
async function docMarks(blob, d) {
  if (!blob || blob.type !== "application/pdf") return [];
  const want = [];
  const money = (v, kind, label) => { if (v == null || isNaN(v) || !+v) return; const a = Math.abs(+v); const de = a.toLocaleString("de-AT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    want.push({ kind, label, vars: [...new Set([de, de.replace(/[.\s ]/g, ""), a.toFixed(2), a.toFixed(2).replace(".", ","), a.toLocaleString("en-US", { minimumFractionDigits: 2 })])] }); };
  money(d.amount?.total, "total", "Betrag"); money(d.amount?.vat, "vat", "USt"); money(d.amount?.net, "net", "Netto");
  const dt = d.documentDate; if (/^\d{4}-\d{2}-\d{2}$/.test(dt || "")) { const [y, m, dd] = dt.split("-"); want.push({ kind: "date", label: "Datum", vars: [`${dd}.${m}.${y}`, `${+dd}.${+m}.${y}`, `${dd}.${m}.${y.slice(2)}`, dt, `${dd}/${m}/${y}`] }); }
  if (!want.length) return [];
  try {
    const pdf = await (await loadPdfjs()).getDocument({ data: await blob.arrayBuffer() }).promise, out = [];
    for (let p = 1; p <= Math.min(pdf.numPages, 12); p++) {
      const pg = await pdf.getPage(p), vp = pg.getViewport({ scale: 1 }), tc = await pg.getTextContent();
      for (const it of tc.items) {
        const s = (it.str || "").trim(); if (!s) continue;
        for (const w of want) {
          if ((w.n || 0) >= 4) continue;
          const v = w.vars.find((x) => s === x || s.endsWith(" " + x) || s.startsWith(x + " ") || (x.length >= 6 && s.includes(x)));
          if (!v) continue;
          const h = Math.abs(it.transform[3]) || 9, x = it.transform[4], y = it.transform[5], wd = it.width || s.length * h * 0.5;
          const frac = s.length > v.length ? Math.max(0, s.indexOf(v)) / s.length : 0, fw = s.length > v.length ? v.length / s.length : 1;
          out.push({ p: p - 1, kind: w.kind, label: w.label, l: (x + wd * frac - 2) / vp.width, r: (x + wd * (frac + fw) + 2) / vp.width, t: 1 - (y + h * 1.05) / vp.height, b: 1 - (y - h * 0.3) / vp.height });
          w.n = (w.n || 0) + 1;
        }
      }
    }
    return out;
  } catch { return []; }
}
function JournalPreview({ d, compact = false, onSwipe, onOpen }) {
  const [pages, setPages] = useState(null), [marks, setMarks] = useState([]), [err, setErr] = useState("");
  const sw = useRef(null);
  useEffect(() => { let dead = false; setPages(null); setMarks([]); setErr("");
    db.getFile(d.id).then(async (b) => { if (dead) return; if (!b) { setErr("Datei nicht gefunden"); setPages([]); return; }
      const imgs = await blobToImages(b, Math.min(1600, Math.round((compact ? 700 : 1000) * (window.devicePixelRatio || 1))), 12); if (dead) return; setPages(imgs);
      const m = await docMarks(b, d); if (!dead) setMarks(m); }).catch((e) => { if (!dead) { setErr(e.message); setPages([]); } });
    return () => { dead = true; }; }, [d.id, d.amount?.total, d.documentDate]);
  const ts = (e) => { sw.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  const te = (e) => { const s = sw.current; sw.current = null; if (!s || !onSwipe) return; const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y; if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) onSwipe(dx < 0 ? 1 : -1); };
  return (
    <div className="jprev" onTouchStart={ts} onTouchEnd={te}>
      {!pages && <div className="dpload">Beleg wird geladen …</div>}
      {err && <p className="muted small center-text">{err}</p>}
      {pages?.map((src, p) => (
        <div key={p} className={"jpage" + (onOpen ? " jpclick" : "")} onClick={onOpen} title={onOpen ? "Groß anzeigen" : undefined}>
          <img src={src} alt={`Seite ${p + 1}`} />
          {marks.filter((m) => m.p === p).map((m, i) => <span key={i} className={"jmark jm-" + m.kind} title={m.label} style={{ left: m.l * 100 + "%", width: (m.r - m.l) * 100 + "%", top: m.t * 100 + "%", height: (m.b - m.t) * 100 + "%" }} />)}
        </div>
      ))}
      {!!marks.length && <div className="jlegend">{[["date", "Datum"], ["total", "Betrag"], ["net", "Netto"], ["vat", "USt"]].filter(([k]) => marks.some((m) => m.kind === k)).map(([k, l]) => <span key={k}><i className={"jm-" + k} />{l}</span>)}</div>}
    </div>
  );
}
// v1.0.26: Platz, der unter dem Journal-Raster noch folgt (Abstände der umgebenden Bereiche + nachfolgende Elemente) – damit unten kein scrollbarer Rand entsteht
const jBelow = (el) => { let h = 0; for (let n = el; n && !n.classList?.contains("app"); n = n.parentElement) { const cs = getComputedStyle(n); h += parseFloat(cs.marginBottom) || 0;
  if (n !== el) h += (parseFloat(cs.paddingBottom) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
  for (let x = n.nextElementSibling; x; x = x.nextElementSibling) { const p = getComputedStyle(x).position; if (p !== "fixed" && p !== "absolute") h += x.getBoundingClientRect().height; } }
  const app = el?.closest(".app"); if (app) h += parseFloat(getComputedStyle(app).paddingBottom) || 0; return Math.ceil(h) + 2; };
function JournalPage({ docs, txs = [], categories, saveDoc, onOpen, notify, onFiles, busy }) {
  const [showDrop, setShowDrop] = useLsState("jDrop", true);
  const [jsPos] = useFlag("jStripPos", "c");   // v0.99.30: Leiste über dem Beleg – c = schwebend, b = eine Zeile
  const mobB = useMobileBeta(), slim = useMedia("(max-width:999px)"), mob = mobB || slim, [boxW, setBoxW] = useState(1400), narrow = boxW < 1180;
  const [mode, setMode] = useLsState("jMode", "journal");                       // journal | pruefen | monate
  const [filt, setFilt] = useLsState("jFilt", "alle");
  const [sel, setSel] = useLsState("jSel", { y: todayISO().slice(0, 4), m: "" });
  const [facet, setFacet] = useState(null);                                        // { k: "cat"|"contact"|"tag", v }
  const [openY, setOpenY] = useLsState("jOpenY", { [todayISO().slice(0, 4)]: true });
  const [cur, setCur] = useState(null), [side, setSide] = useState(false), [phoneOpen, setPhoneOpen] = useState(false);
  const [q, setQ] = useState("");
  const [mClosed, setMClosed] = useLsState("jMClosed", []);
  const [jDet] = useFlag("jDetail", "spalte");     // v0.99.66: breit – Spalte rechts · schwebend auf dem Beleg · Karte wie am Handy
  const detOn = !narrow && jDet === "spalte", sheetOn = jDet === "handy";                                                         // breit: Prüfkarte rechts · schmal: Leiste unter der Vorschau
  useEffect(() => { if (!phoneOpen) return; const c = document.documentElement.classList; c.add("jpopen"); return () => c.remove("jpopen"); }, [phoneOpen]);
  const txByDoc = useMemo(() => { const m = new Map(); for (const t of txs) if (t.docId) m.set(t.docId, t); return m; }, [txs]);
  const base = useMemo(() => docs.filter((d) => !d.deletedAt && !d.stmt), [docs]);
  const week = new Date(Date.now() - 7 * 864e5).toISOString();
  const test = { alle: () => true, unbest: jUnconf, unbez: (d) => d.direction === "ausgabe" && d.amount?.total && !d.paid, ohnebu: (d) => d.amount?.total && d.direction !== "keine" && !txByDoc.has(d.id) && !d.paidCash, neu: (d) => (d.createdAt || "") >= week };
  const cnt = (k) => base.filter(test[k]).length;
  const years = useMemo(() => [...new Set(base.map((d) => jDate(d).slice(0, 4)).filter(Boolean))].sort().reverse(), [base]);
  const effFilt = mode === "pruefen" ? "unbest" : filt;
  const [jS, setJS, jDir] = useSortState("journal", "datum");
  const J_SORTS = { datum: ["Datum", "neueste zuerst", (a, b) => jDate(b).localeCompare(jDate(a)) || (b.createdAt || "").localeCompare(a.createdAt || "")], neu: SORT_NEW, betrag: ["Betrag", "höchster zuerst", (a, b) => Math.abs(jEur(b) || 0) - Math.abs(jEur(a) || 0)], name: ["Absender", "A–Z", (a, b) => (a.sender || "~").localeCompare(b.sender || "~", "de")] };
  const jSort = <SortCtl sorts={J_SORTS} sortBy={jS} setSortBy={setJS} dir={jDir} />;
  const list = useMemo(() => {
    const qn = norm(q);
    return base.filter((d) => test[effFilt](d)
      && (mode === "pruefen" || !sel.y || (sel.y === "ohne" ? !jDate(d) : jDate(d).startsWith(sel.y + (sel.m ? "-" + sel.m : ""))))
      && (!facet || (facet.k === "cat" ? d.category === facet.v : facet.k === "contact" ? (facet.v ? (d.sender || "") === facet.v : !d.sender) : (d.tags || []).includes(facet.v)))
      && (!qn || norm(`${d.title} ${d.sender} ${d.category} ${d.subcategory || ""} ${(d.tags || []).join(" ")} ${d.amount?.total ?? ""}`).includes(qn)))
      .sort((a, b) => jDir * (J_SORTS[jS] || J_SORTS.datum)[2](a, b));
  }, [base, effFilt, sel, facet, q, mode, txByDoc, jS, jDir]);
  const jFlat = !(jS === "datum" && jDir === 1);
  const listV = useProgressiveAuto(list, 80);
  const curDoc = list.find((d) => d.id === cur) || (mob ? null : list[0]) || null;
  useEffect(() => { if (!mob && !list.some((d) => d.id === cur)) setCur(list[0]?.id || null); }, [list, mob]);
  const idx = curDoc ? list.findIndex((d) => d.id === curDoc.id) : -1;
  const go = (dir) => { const n = list[idx + dir]; if (n) { setCur(n.id); setTimeout(() => document.querySelector(`.jrow[data-id="${n.id}"]`)?.scrollIntoView({ block: "nearest" }), 0); } };
  const confirm = async () => {
    if (!curDoc) return;
    const nextId = list[idx + 1]?.id || list[idx - 1]?.id || null;
    if (jUnconf(curDoc)) await saveDoc({ ...curDoc, confirmed: true, confirmedAt: new Date().toISOString() });
    if (mode === "pruefen") { if (nextId) setCur(nextId); else { notify?.("Alle Belege geprüft ✓"); setPhoneOpen(false); } } else go(1);
  };
  useEffect(() => {
    if (mob) return;
    const k = (e) => { if (e.target.closest("input,textarea,select,[contenteditable]") || document.querySelector(".win:not(.small) .panelhead")) return;
      if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); go(1); } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); go(-1); } else if (e.key === "Enter" && mode === "pruefen" && !e.target.closest("button,a,summary,[role=button],[role=tab]")) { e.preventDefault(); confirm(); } };   // v1.5.0: Enter bestätigt nur im Prüf-Modus und nicht, wenn ein Knopf den Fokus hat
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  });
  // Höhe: Spalten füllen den Bildschirm bis unten
  const boxRef = useRef(null), [boxH, setBoxH] = useState(null);
  useEffect(() => { if (mob) return; const f = () => { const r = boxRef.current?.getBoundingClientRect(); if (r) { setBoxH(Math.max(420, Math.round(innerHeight - r.top - Math.max(14, jBelow(boxRef.current))))); setBoxW(Math.round(r.width)); } }; f(); addEventListener("resize", f); const t = setTimeout(f, 300);
    const ro = boxRef.current ? new ResizeObserver(f) : null; ro?.observe(boxRef.current); return () => { removeEventListener("resize", f); clearTimeout(t); ro?.disconnect(); }; }, [mob, mode, showDrop]);
  const sum = list.reduce((s, d) => s + (jEur(d) || 0), 0);
  const senders = useMemo(() => { const m = {}; base.forEach((d) => { if (d.sender) m[d.sender] = (m[d.sender] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([s]) => s); }, [base]);
  const catCnt = useMemo(() => { const m = {}; base.forEach((d) => { m[d.category] = (m[d.category] || 0) + 1; }); return m; }, [base]);
  const tagCnt = useMemo(() => { const m = {}; base.forEach((d) => (d.tags || []).forEach((t) => { m[t] = (m[t] || 0) + 1; })); return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 20); }, [base]);
  const monthsOf = (y) => [...new Set(base.filter((d) => jDate(d).startsWith(y)).map((d) => jMonth(d).slice(5, 7)))].sort();
  const pickYM = (y, m = "") => { setSel({ y, m }); setFacet(null); if (mode === "monate" && m) setMode("journal"); setSide(false); };

  const [fold, setFold] = useLsState("jFold", {});
  const sh = (k, l, n) => <button type="button" className={"jsh" + (fold[k] ? " shut" : "")} onClick={() => setFold({ ...fold, [k]: !fold[k] })} aria-expanded={!fold[k]}><span className="grow">{l}</span>{fold[k] && n > 0 && <span className="jcnt">{n}</span>}<span className="jchev">▾</span></button>;
  const modeBar = (<>
    <div className="jmodes">
      <div className="seg">{[["journal", "📓 Journal"], ["pruefen", `✓ Prüfen${cnt("unbest") ? " (" + cnt("unbest") + ")" : ""}`], ["monate", "🗓 Monate"]].map(([k, l]) => <button key={k} className={mode === k ? "on" : ""} onClick={() => { setMode(k); if (k === "pruefen") { const f = base.filter(jUnconf).sort((a, b) => jDate(b).localeCompare(jDate(a)))[0]; setCur(f?.id || null); if (mob && f) setPhoneOpen(true); } }}>{l}</button>)}</div>
      {mode !== "monate" && !mob && <SearchBox className="sbplain jsearch" icon={false} value={q} onChange={setQ} placeholder="Belege durchsuchen" />}
      {mode !== "monate" && !mob && jSort}
      {onFiles && <button className={"chip jdropchip" + (showDrop ? " on" : "")} title="Ablagefeld ein-/ausblenden" onClick={() => setShowDrop(!showDrop)}>📥{mob ? "" : " Ablagefeld"}</button>}
    </div>
    {onFiles && showDrop && <DropField onFiles={onFiles} onHide={() => setShowDrop(false)} busy={busy} title="Belege, Rechnungen oder Ordner hierher ziehen" what="wird automatisch eingelesen und einsortiert" isOk={() => true} accept="" />}
  </>);
  const sidebar = (
    <nav className={"jside" + (side ? " open" : "")}>
      {J_FILTERS.map(([k, ic, l]) => <button key={k} className={"jsi" + (filt === k && mode !== "pruefen" ? " on" : "")} onClick={() => { setFilt(k); if (mode === "pruefen") setMode("journal"); setSide(false); }}><span className="jic">{ic}</span><span className="grow">{l}</span>{k !== "alle" && cnt(k) > 0 && <span className="jcnt">{cnt(k)}</span>}</button>)}
      <h5>Journal</h5>
      {years.map((y) => (<React.Fragment key={y}>
        <button className={"jsi" + (sel.y === y && !sel.m ? " on" : "")} onClick={() => { setOpenY({ ...openY, [y]: !openY[y] }); pickYM(y); }}><span className="jic">{openY[y] ? "▾" : "▸"}</span><span className="grow">📁 {y}</span></button>
        {openY[y] && monthsOf(y).map((m) => <button key={m} className={"jsi jsub" + (sel.y === y && sel.m === m ? " on" : "")} onClick={() => pickYM(y, m)}><span className="grow">{MONTHS_DE[+m - 1]}</span><span className="jcnt">{base.filter((d) => jMonth(d) === y + "-" + m).length}</span></button>)}
      </React.Fragment>))}
      {base.some((d) => !jDate(d)) && <button className={"jsi" + (sel.y === "ohne" ? " on" : "")} onClick={() => pickYM("ohne")}><span className="jic">📁</span><span className="grow">Ohne Datum</span></button>}
      <button className={"jsi" + (!sel.y ? " on" : "")} onClick={() => pickYM("")}><span className="jic">∞</span><span className="grow">Alle Jahre</span></button>
      {sh("contact", "Kontakte", senders.length)}
      {!fold.contact && <button className={"jsi" + (facet?.k === "contact" && !facet.v ? " on" : "")} onClick={() => setFacet(facet?.k === "contact" && !facet.v ? null : { k: "contact", v: "" })}><span className="jic">🏢</span><span className="grow">Nicht zugewiesen</span></button>}
      {!fold.contact && senders.slice(0, 12).map((s) => <button key={s} className={"jsi" + (facet?.k === "contact" && facet.v === s ? " on" : "")} onClick={() => setFacet(facet?.v === s ? null : { k: "contact", v: s })}><span className="jic">·</span><span className="grow one">{s}</span></button>)}
      {sh("cat", "Kategorien", categories.filter((c) => catCnt[c]).length)}
      {!fold.cat && categories.filter((c) => catCnt[c]).map((c) => <button key={c} className={"jsi" + (facet?.k === "cat" && facet.v === c ? " on" : "")} onClick={() => setFacet(facet?.v === c && facet.k === "cat" ? null : { k: "cat", v: c })}><span className="jic"><CatGlyph c={c} /></span><span className="grow one">{c}</span><span className="jcnt">{catCnt[c]}</span></button>)}
      {!!tagCnt.length && sh("tag", "Schlagwörter", tagCnt.length)}
      {!fold.tag && tagCnt.map(([t, n]) => <button key={t} className={"jsi" + (facet?.k === "tag" && facet.v === t ? " on" : "")} onClick={() => setFacet(facet?.v === t && facet.k === "tag" ? null : { k: "tag", v: t })}><span className="jic">#</span><span className="grow one">{t}</span><span className="jcnt">{n}</span></button>)}
    </nav>
  );
  const row = (d) => { const v = jSigned(d); return (
    <button key={d.id} data-id={d.id} className={"jrow" + (curDoc?.id === d.id ? " on" : "")} onClick={() => { setCur(d.id); if (mob) setPhoneOpen(true); }}>
      <span className={"jdot" + (jUnconf(d) ? " un" : "")} title={jUnconf(d) ? "unbestätigt" : "bestätigt"} />
      <span className="grow"><span className="jrd">{jDate(d) ? fmtDate(jDate(d)).slice(0, 6) + fmtDate(jDate(d)).slice(8) : "–"}</span><small className="one">{d.sender || d.title}</small></span>
      <span className="jra"><b className={v > 0 ? "pos" : v < 0 ? "neg" : ""}>{v != null && v !== 0 ? jFmt(d, v, true) : d.amount?.total ? fmtMoney(d.amount.total, docCur(d)) : ""}</b>
        {jEurHint(d)}</span>
    </button>); };
  const onOriginal = async () => { const b = await db.getFile(curDoc.id); if (b) openPdf(b, curDoc.fileName || "Beleg.pdf", curDoc.title); };
  const pos = curDoc && (mode === "pruefen" ? `${idx + 1} von ${list.length} unbestätigt` : `${idx + 1} von ${list.length}`);
  const [jColsRaw, setJCols] = useLsState("jCols", JCOL_DEF), jCols = jColNorm(jColsRaw);
  const jWide = useMedia("(min-width:1100px)");
  // v1.0.24: Höhe der Vorschau in der Mitte am unteren Rand ziehen (Doppelklick = volle Höhe), wird gemerkt
  const [jcH, setJcH] = useLsState("jCenterH", null), jcRef = useRef(null);
  // v1.0.26: Beleg passt sich der Höhe der Mitte an (nie abgeschnitten)
  useEffect(() => { const el = jcRef.current; if (!el) return; const f = () => { const pv = el.querySelector(".jprev"); const top = pv ? pv.getBoundingClientRect().top - el.getBoundingClientRect().top : 0;
    el.style.setProperty("--jpvh", Math.max(160, Math.round(el.clientHeight - top - 24 - (el.querySelector(".jlegend") ? 34 : 0))) + "px"); };
    f(); const ro = new ResizeObserver(f); ro.observe(el); const t = setTimeout(f, 400); return () => { ro.disconnect(); clearTimeout(t); }; });
  const jcDrag = (e) => { e.preventDefault(); const el = jcRef.current; if (!el) return; const y0 = e.clientY, h0 = el.getBoundingClientRect().height, max = el.parentElement.getBoundingClientRect().height;
    const mv = (ev) => { const h = Math.round(Math.max(220, Math.min(max, h0 + ev.clientY - y0))); setJcH(h >= max - 4 ? null : h); };
    const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); document.documentElement.classList.remove("rowresizing"); };
    document.documentElement.classList.add("rowresizing"); addEventListener("pointermove", mv); addEventListener("pointerup", up); };
  const jKeys = jCols.order.filter((k) => (k === "side" ? mode !== "pruefen" : k === "insp" ? detOn : true)), jColsOn = jWide && !narrow && !mob;
  const fields = curDoc && <JournalCard key={curDoc.id} d={curDoc} tx={txByDoc.get(curDoc.id)} onConfirm={confirm} onEdit={() => onOpen(curDoc.id)} pos={pos}
    onPrev={idx > 0 ? () => go(-1) : null} onNext={idx < list.length - 1 ? () => go(1) : null} />;

  /* ---------- 3 · Monats-Zeitleiste ---------- */
  if (mode === "monate") {
    const ms = {}; base.forEach((d) => { const k = jMonth(d) || "ohne"; (ms[k] = ms[k] || []).push(d); });
    const keys = Object.keys(ms).filter((k) => !sel.y || sel.y === "ohne" || k.startsWith(sel.y)).sort().reverse();
    return (
      <div className="jpage-wrap">{modeBar}
        <div className="chips jyears">{["", ...years].map((y) => <button key={y || "alle"} className={"chip" + (sel.y === y ? " on" : "")} onClick={() => setSel({ y, m: "" })}>{y || "Alle"}</button>)}</div>
        <div className="jmonths">{keys.map((k) => { const l = ms[k], out = l.filter((d) => (jEur(d) || 0) < 0).reduce((s, d) => s - jEur(d), 0), inc = l.filter((d) => (jEur(d) || 0) > 0).reduce((s, d) => s + jEur(d), 0), un = l.filter(jUnconf).length;
          const cats = {}; l.forEach((d) => { if ((jEur(d) || 0) < 0) cats[d.category] = (cats[d.category] || 0) - jEur(d); }); const top = Object.entries(cats).sort((a, b) => b[1] - a[1]);
          return (<button key={k} className="tile jmonth" onClick={() => { if (k === "ohne") pickYM("ohne"); else { setSel({ y: k.slice(0, 4), m: k.slice(5, 7) }); setOpenY({ ...openY, [k.slice(0, 4)]: true }); setMode("journal"); } }}>
            <div className="jmh"><b>{k === "ohne" ? "Ohne Datum" : MONTHS_DE[+k.slice(5, 7) - 1] + " " + k.slice(0, 4)}</b><span className={"stpill " + (un ? "st-open" : "st-paid")}>{un ? `${un} unbestätigt` : "alle bestätigt"}</span></div>
            <div className="jmk"><span>{l.length} Belege</span>{out > 0 && <b className="neg">−{fmtMoney(out)}</b>}{inc > 0 && <b className="pos">+{fmtMoney(inc)}</b>}</div>
            {out > 0 && <div className="jbar">{top.slice(0, 5).map(([c, v]) => <span key={c} title={`${c}: ${fmtMoney(v)}`} style={{ flex: v, background: catMeta(c).color }} />)}</div>}
            <small className="muted one">{top.slice(0, 3).map(([c, v]) => `${c} ${fmtMoney(v).replace(",00", "")}`).join(" · ")}</small>
          </button>); })}
          {!keys.length && <MEmpty>Keine Belege.</MEmpty>}</div>
      </div>);
  }
  /* ---------- 4 · iPhone ---------- */
  if (mob) {
    const groups = jFlat ? [[null, listV]] : mGroup(listV, (d) => jMonth(d));
    return (
      <div className="jpage-wrap jmob mpage">{modeBar}
        <div className="msticky jsticky">
        <SearchBox className="sbplain jsearch" icon={false} value={q} onChange={setQ} placeholder="Belege durchsuchen" />
        {mode !== "monate" && <div className="mtxsort">{jSort}</div>}
        <div className="chips jchips">{J_FILTERS.map(([k, ic, l]) => <button key={k} className={"chip" + (effFilt === k ? " on" : "")} onClick={() => { setFilt(k); if (mode === "pruefen") setMode("journal"); }}>{l}{k !== "alle" && cnt(k) ? ` ${cnt(k)}` : ""}</button>)}</div>
        {mode !== "pruefen" && <div className="chips jyears">{["", ...years].map((y) => <button key={y || "alle"} className={"chip" + (sel.y === y && !sel.m ? " on" : "")} onClick={() => setSel({ y, m: "" })}>{y || "Alle"}</button>)}{sel.m && <button className="chip on" onClick={() => setSel({ ...sel, m: "" })}>{MONTHS_DE[+sel.m - 1]} ✕</button>}</div>}
        </div>
        <MScroll extra="jmscroll">{groups.map(([m, l]) => { const shut = m !== null && mClosed.includes(m || "ohne"); return (<React.Fragment key={m ?? "flat"}>
          {m !== null && <button type="button" className={"jmhead" + (shut ? " shut" : "")} onClick={() => setMClosed(shut ? mClosed.filter((x) => x !== (m || "ohne")) : [...mClosed, m || "ohne"])} aria-expanded={!shut}>
            <span className="jmhl"><span className="jchev">▾</span>{m ? MONTHS_DE[+m.slice(5, 7) - 1] + " " + m.slice(0, 4) : "Ohne Datum"}<small className="jmn">{l.length}</small></span><span className="muted">{fmtMoney(l.reduce((s, d) => s + (jEur(d) || 0), 0))}</span></button>}
          {!shut && l.map(row)}</React.Fragment>); })}
          {!list.length && <MEmpty>{mode === "pruefen" ? "Alles geprüft ✓" : "Keine Belege für diese Auswahl."}</MEmpty>}
          {groups.length > 1 && <div className="jmall"><button className="link" onClick={() => setMClosed([])}>Alle aufklappen</button><button className="link" onClick={() => setMClosed(groups.map(([m]) => m || "ohne"))}>Alle zuklappen</button></div>}
        </MScroll>
        {phoneOpen && curDoc && createPortal(
          <div className="jphone">
            <div className="jphead"><button className="link" data-fback="1" aria-label="Zurück zum Journal" onClick={() => setPhoneOpen(false)}>‹ Journal</button><b className="one">{curDoc.title}</b>
</div>
            <JournalPreview d={curDoc} compact onSwipe={go} onOpen={onOriginal} />
            <JPhoneSheet>{fields}</JPhoneSheet>
          </div>, document.querySelector(".app") || document.body)}
      </div>);
  }
  /* ---------- 1 + 2 · Drei-Spalten-Journal / Prüf-Modus ---------- */
  return (
    <div className="jpage-wrap">{modeBar}
      <div ref={boxRef} className={"jgrid jv-c" + (narrow ? " narrow" : "") + (mode === "pruefen" ? " pruef" : "") + (detOn ? " det" : " nodet") + (jColsOn ? " jcustom" : "")} style={{ ...(boxH ? { height: boxH } : {}), ...(jColsOn ? { gridTemplateColumns: jKeys.map((k) => (k === "center" ? "minmax(0,1fr)" : (jCols.w[k] || JCOL_DEF.w[k]) + "px")).join(" "), ...Object.fromEntries(jKeys.map((k, i) => ["--o-" + k, i])) } : {}) }}>
        {jColsOn && <JColsOverlay boxRef={boxRef} keys={jKeys} cfg={jCols} setCfg={setJCols} />}
        {mode !== "pruefen" && sidebar}
        <div className="jlist">
          <div className="jlhead"><span className="jlht"><b>{mode === "pruefen" ? "Zu prüfen" : facet ? (facet.v || "Nicht zugewiesen") : sel.m ? MONTHS_DE[+sel.m - 1] + " " + sel.y : sel.y === "ohne" ? "Ohne Datum" : sel.y || "Alle Jahre"}</b><small className="muted">{list.length} {list.length === 1 ? "Beleg" : "Belege"}</small></span>
            <b className={"jlsumtop " + (sum >= 0 ? "pos" : "neg")} title="Summe">{fmtMoney(sum)}</b></div>
          <div className="jlscroll">{listV.map(row)}{!list.length && <MEmpty>{mode === "pruefen" ? "Alles geprüft ✓" : "Keine Belege."}</MEmpty>}</div>
        </div>
        <div ref={jcRef} className={"jcenter" + (curDoc && !detOn && !sheetOn ? " js-" + jsPos : "") + (sheetOn ? " jsheet-on" : "") + (jcH && !narrow ? " jcsized" : "")} style={jcH && !narrow ? { height: jcH } : undefined}>
          {curDoc && !detOn && !sheetOn && <div className={"jstrip jstop js" + jsPos} title={curDoc.title || curDoc.fileName}>
            <div className="grow jstxt"><b className="one">{curDoc.title || curDoc.fileName}</b><small className="muted one">{[jDate(curDoc) && fmtDate(jDate(curDoc)), curDoc.sender, curDoc.category].filter(Boolean).join(" · ")}</small></div>
            {jSigned(curDoc) != null && <b className={"jsamt " + (jSigned(curDoc) >= 0 ? "pos" : "neg")}>{jFmt(curDoc)}{jEurHint(curDoc)}</b>}
            <span className="jsicons">
              {jUnconf(curDoc) && <button className="jsib ok" onClick={() => confirm()} title="Bestätigen" aria-label="Bestätigen">✓</button>}
              <button className="jsib" disabled={idx <= 0} onClick={() => go(-1)} aria-label="Vorheriger Beleg" title="Vorheriger Beleg">‹</button>
              <button className="jsib edit" onClick={() => onOpen(curDoc.id)} aria-label="Bearbeiten" title="Bearbeiten"><IcoEdit /></button>
              <button className="jsib" disabled={idx >= list.length - 1} onClick={() => go(1)} aria-label="Nächster Beleg" title="Nächster Beleg">›</button>
            </span>
          </div>}
          {curDoc ? <JournalPreview d={curDoc} onOpen={onOriginal} /> : <MEmpty>Kein Beleg ausgewählt.</MEmpty>}
          {sheetOn && curDoc && <div className="jdsheet"><JPhoneSheet>{fields}</JPhoneSheet></div>}
          {!narrow && <i className="jcgrip" onPointerDown={jcDrag} onDoubleClick={() => setJcH(null)} title="Höhe ändern (Doppelklick = volle Höhe)" />}</div>
        {detOn && <div className="jinsp">{fields}</div>}
      </div>
      {mode === "pruefen" && <small className="muted block jhint">Tastatur: ↑/↓ wechseln · Enter = Bestätigen &amp; weiter</small>}
    </div>
  );
}
// v1.0.18: Journal – Spalten verschiebbar (am Griff ⠿ ziehen) und in der Breite änderbar (am Rand ziehen)
const JCOL_SEL = { side: ".jside", list: ".jlist", center: ".jcenter", insp: ".jinsp" };
const JCOL_LBL = { side: "Ordner", list: "Belege", center: "Vorschau", insp: "Details" };
const JCOL_DEF = { order: ["side", "list", "center", "insp"], w: { side: 230, list: 270, insp: 270 } };
const jColNorm = (c) => { const o = (c?.order || []).filter((k) => JCOL_LBL[k]); for (const k of JCOL_DEF.order) if (!o.includes(k)) o.push(k); return { order: o, w: { ...JCOL_DEF.w, ...(c?.w || {}) } }; };
function JColsOverlay({ boxRef, keys, cfg, setCfg }) {
  const [rects, setRects] = useState([]), [drag, setDrag] = useState(null);
  useEffect(() => {   // useEffect: der Ref des Rasters ist erst nach dem Einhängen des Elternteils gesetzt
    const box = boxRef.current; if (!box) return;
    const m = () => { const br = box.getBoundingClientRect(); setRects(keys.map((k) => { const el = box.querySelector(":scope>" + JCOL_SEL[k]); if (!el || !el.offsetWidth) return null; const r = el.getBoundingClientRect(); return { k, l: r.left - br.left, w: r.width }; }).filter(Boolean)); };
    m(); const ro = new ResizeObserver(m); ro.observe(box); addEventListener("resize", m);
    return () => { ro.disconnect(); removeEventListener("resize", m); };
  }, [keys.join(), JSON.stringify(cfg)]);
  const startMove = (e, k) => {
    e.preventDefault(); const box = boxRef.current, br = box.getBoundingClientRect();
    let target = null;
    const mv = (ev) => { const x = ev.clientX - br.left; const others = rects.filter((r) => r.k !== k);
      let idx = others.findIndex((r) => x < r.l + r.w / 2); if (idx < 0) idx = others.length;
      const lineX = idx < others.length ? others[idx].l - 5 : others[others.length - 1].l + others[others.length - 1].w + 5;
      target = idx; setDrag({ k, x, lineX }); };
    const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); setDrag(null);
      if (target == null) return; const vis = keys.filter((x) => x !== k); vis.splice(target, 0, k);
      const hidden = cfg.order.filter((x) => !keys.includes(x)); setCfg({ ...cfg, order: [...vis, ...hidden] }); };
    addEventListener("pointermove", mv); addEventListener("pointerup", up); setDrag({ k, x: null, lineX: null });
  };
  const startSize = (e, i) => {
    e.preventDefault(); const a = rects[i], b = rects[i + 1], x0 = e.clientX;
    const k = a.k !== "center" ? a.k : b.k, sign = a.k !== "center" ? 1 : -1, w0 = cfg.w[k] || JCOL_DEF.w[k];
    document.body.classList.add("win-moving");
    const mv = (ev) => setCfg({ ...cfg, w: { ...cfg.w, [k]: Math.round(Math.max(170, Math.min(720, w0 + sign * (ev.clientX - x0)))) } });
    const up = () => { document.body.classList.remove("win-moving"); removeEventListener("pointermove", mv); removeEventListener("pointerup", up); };
    addEventListener("pointermove", mv); addEventListener("pointerup", up);
  };
  const changed = JSON.stringify(jColNorm(cfg)) !== JSON.stringify(jColNorm(JCOL_DEF));
  return (<div className="jcolsov" aria-hidden="false">
    {rects.map((r) => <button key={r.k} type="button" className={"jcolgrip" + (drag?.k === r.k ? " on" : "")} style={{ left: r.l + r.w / 2 }} title={`„${JCOL_LBL[r.k]}“ verschieben – ziehen`} onPointerDown={(e) => startMove(e, r.k)}>⠿</button>)}
    {rects.slice(0, -1).map((r, i) => <span key={"rz" + r.k} className="jcolrz" style={{ left: r.l + r.w + 5 }} title="Breite ändern – ziehen" onPointerDown={(e) => startSize(e, i)}><i /></span>)}
    {drag?.lineX != null && <span className="jcolline" style={{ left: drag.lineX }} />}
    {changed && <button type="button" className="link small jcolreset" onClick={() => setCfg(JCOL_DEF)} title="Spalten zurücksetzen">↺ Spalten</button>}
  </div>);
}
function JournalCard({ d, tx, onConfirm, onEdit, pos, onPrev, onNext }) {
  const v = jSigned(d);
  return (<div className="jcard">
    {pos && <div className="jpos muted small">{pos}</div>}
    <div className="jbtns jcbtns">
      <div className="jnav3">
        <button className="btn jnavb" disabled={!onPrev} onClick={onPrev} aria-label="Vorheriger Beleg" title="Zurück">‹</button>
        <button className="btn primary jconfirm jedit" onClick={onEdit}>✎ Bearbeiten</button>
        <button className="btn jnavb" disabled={!onNext} onClick={onNext} aria-label="Nächster Beleg" title="Nächster Beleg">›</button>
      </div>
      {jUnconf(d) && <button className="btn jconfok" onClick={() => onConfirm()}>✓ Bestätigen &amp; weiter</button>}
    </div>
    <b className="jctitle">{d.title || d.fileName}</b>
    {v != null && <div className={"jcamt " + (v >= 0 ? "pos" : "neg")}>{v > 0 ? "+ " : ""}{fmtMoney(v, docCur(d))}{jEurHint(d)}</div>}
    <div className="jcmeta">
      {jDate(d) && <span>📅 {fmtDate(jDate(d))}</span>}
      {d.sender && <span>👤 {d.sender}</span>}
      <span><CatGlyph c={d.category} /> {catLabel(d.category || "Sonstiges", d.subcategory)}</span>
      <span>{docScope(d) === "firma" ? "🏢 Firma" : "👤 Privat"}</span>
      {d.direction === "ausgabe" && <span>{d.paid ? "✓ bezahlt" : "○ offen"}</span>}
      {(d.tags || []).length > 0 && <span>#{d.tags.join(" #")}</span>}
    </div>
    <div className="jtx">{tx ? <span className="pos">✓ Buchung {fmtDate(tx.date)} · {fmtMoney(tx.amount)}</span> : d.amount?.total && d.direction !== "keine" ? <span className="muted">keine Buchung verknüpft</span> : null}</div>
    {d.notes && <p className="muted small jcnote">{d.notes}</p>}
  </div>);
}
function JPhoneSheet({ children }) {
  // v0.99.6: Karte mit Griff – ziehen (hoch/runter) oder antippen; rastet bei „wenig“ bzw. „alle Felder“ ein
  const ref = useRef(null), drag = useRef(null);
  const [h, setH] = useState(null), [dragging, setDragging] = useState(false);
  const box = () => (ref.current?.closest(".jcenter") || ref.current?.parentElement)?.getBoundingClientRect().height || innerHeight;
  const lo = () => Math.round(box() * 0.42), hi = () => Math.round(box() * 0.86);
  const cur = h ?? lo(), open = cur > (lo() + hi()) / 2;
  useEffect(() => { document.documentElement.style.setProperty("--jpsh", cur + "px"); }, [cur]);
  useEffect(() => () => document.documentElement.style.removeProperty("--jpsh"), []);
  const down = (e) => { drag.current = { y: e.clientY, h: cur, moved: false }; try { e.currentTarget.setPointerCapture(e.pointerId); } catch {} };
  const move = (e) => { const d = drag.current; if (!d) return; const dy = d.y - e.clientY; if (!d.moved && Math.abs(dy) > 6) { d.moved = true; setDragging(true); } if (d.moved) setH(Math.max(120, Math.min(hi(), d.h + dy))); };
  const up = () => { const d = drag.current; drag.current = null; setDragging(false); if (!d) return;
    if (!d.moved) return setH(open ? lo() : hi());
    setH((x) => ((x ?? lo()) > (lo() + hi()) / 2 ? hi() : lo())); };
  return <div ref={ref} className={"jpsheet" + (open ? " open" : "") + (dragging ? " drag" : "")} style={{ height: cur }}>
    <div className="jpgrab" role="button" tabIndex={0} aria-label={open ? "Felder verkleinern" : "Alle Felder"} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}><span />{open ? "Weniger" : "Alle Felder ↑"}</div>
    <div className="jpsbody">{children}</div></div>;
}

/* ---------- Fristen ---------- */
function Deadlines({ docs: docsAll, onOpen: onEdit, saveDoc, calSync, setCalSync, token, notify }) {
  const [dlc0] = useLsState("dlCfg", DL_DEF), dlc = { ...DL_DEF, ...dlc0 }, [setOpen, setSetOpen] = useState(false);
  const kindN = (k) => docsAll.filter((d) => dlKindOf(d) === k).reduce((n, d) => n + (d.deadlines || []).filter((x) => !x.done).length, 0);
  const docs = docsAll.filter((d) => !dlc.hide?.[dlKindOf(d)]);
  // Klick auf eine Frist: verknüpfte Rechnung/Datei direkt anzeigen (Bearbeiten über ✎ im Fenster)
  const [prev, setPrev] = useState(null);
  const onOpen = (id) => { const d = docs.find((x) => x.id === id); if (d && !d.isContract && d.mimeType) setPrev(d); else onEdit(id); };
  const [showDone, setShowDone] = useState(false);
  const [mode, setMode] = useState(() => ls.get("deadlineView", "cal"));
  useEffect(() => ls.set("deadlineView", mode), [mode]);
  const [syncOpen, setSyncOpen] = useState(false);
  const allItems = docs.flatMap((doc) => (doc.deadlines || []).map((dl) => [dl, doc])).sort((a, b) => a[0].date.localeCompare(b[0].date));
  const items = docs.flatMap((doc) => (doc.deadlines || []).map((dl) => [dl, doc]))
    .filter(([dl]) => showDone || !dl.done)
    .sort((a, b) => a[0].date.localeCompare(b[0].date));
  const groups = [
    ["Überfällig", items.filter(([dl]) => !dl.done && daysUntil(dl.date) < 0)],
    ["Nächste 7 Tage", items.filter(([dl]) => !dl.done && daysUntil(dl.date) >= 0 && daysUntil(dl.date) <= 7)],
    ["Später", items.filter(([dl]) => !dl.done && daysUntil(dl.date) > 7)],
    ["Erledigt", items.filter(([dl]) => dl.done)]
  ];
  const toggle = (dl, doc) => {
    const deadlines = doc.deadlines.map((x) => (x.id === dl.id ? { ...x, done: !x.done } : x));
    // Zahlungsfrist erledigt → Rechnung als bezahlt markieren
    const paid = /zahl|fällig/i.test(dl.label) && !dl.done ? true : doc.paid;
    saveDoc({ ...doc, deadlines, paid });
  };

  return (
    <>
      <div className="filters dlbar">
        <div className="seg" role="group" aria-label="Ansicht">
          <button className={mode === "cal" ? "on" : ""} onClick={() => setMode("cal")}>📅 Kalender</button>
          <button className={mode === "list" ? "on" : ""} onClick={() => setMode("list")}>☰ Liste</button>
        </div>
        <span className="grow" />
        <button className="btn" onClick={() => setSetOpen(true)} title="Vorlauf, Uhrzeit, Benachrichtigungen, automatische Termine">🔔 Erinnerungen</button>
        <button className={"btn" + (calSync.on ? " synced" : "")} onClick={() => setSyncOpen(true)}><IcoCalSync /> {calSync.on ? "Kalender verbunden" : "Mit Kalender verbinden"}</button>
        <button className="btn" onClick={() => downloadIcs(allItems.filter(([dl]) => !dl.done), "fristen.ics")} disabled={!allItems.length} title="Einmalig als .ics herunterladen">⬇︎ .ics</button>
        {mode === "list" && <label className="check"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Erledigte zeigen</label>}
      </div>
      <div className="chips dlkinds">{DL_KINDS.map(([k, i, l]) => <button key={k} className={"chip k-" + k + (dlc.hide?.[k] ? "" : " on")} onClick={() => lsSetEv("dlCfg", { ...dlCfgGet(), hide: { ...dlc.hide, [k]: !dlc.hide?.[k] } })}><i className="dlkdot" />{i} {l}{kindN(k) ? <span className="cnt">{kindN(k)}</span> : null}</button>)}</div>
      {setOpen && <DlSettingsWin onClose={() => setSetOpen(false)} notify={notify} />}
      {prev && (
        <Win id="docprev" onClose={() => setPrev(null)} dirty={false} className="docprevwin" fitDoc={prev}>
          <div className="panelhead"><b className="clamp">{prev.title}</b>
            <button className="iconbtn" title="Drucken" aria-label="Drucken" onClick={() => printDoc(prev)}><IcoPrint /></button>
            <button className="iconbtn" title="Bearbeiten" aria-label="Bearbeiten" onClick={() => { const id = prev.id; setPrev(null); onEdit(id); }}><IcoEdit /></button>
            <XBtn /></div>
          <SidePreview d={prev} noPrint />
        </Win>
      )}
      {syncOpen && <CalSyncSheet sync={calSync} setSync={setCalSync} items={allItems.filter(([dl]) => !dl.done)} token={token} notify={notify} onClose={() => setSyncOpen(false)} />}
      {mode === "cal" && <MonthCalendar items={allItems} docs={docs} onOpen={onOpen} saveDoc={saveDoc} />}
      {mode === "list" && !items.length && <div className="empty"><p>Keine offenen Fristen 🎉</p></div>}
      {mode === "list" && groups.map(([name, g]) => !!g.length && (
        <section key={name}>
          <h3 className={name === "Überfällig" ? "red" : ""}>{name}</h3>
          <ul className="list">
            {g.map(([dl, doc]) => {
              const n = daysUntil(dl.date);
              return (
                <SwipeRow key={dl.id} left={[{ icon: dl.done ? "↺" : "✓", label: dl.done ? "Offen" : "Erledigt", bg: "#16a34a", run: () => toggle(dl, doc) }]}
                  right={[{ icon: <IcoEye />, label: "Öffnen", bg: "#3b82f6", run: () => onOpen(doc.id) }, { icon: "📅", label: "Kalender", bg: "#8b5cf6", run: () => downloadIcs([[dl, doc]], "frist.ics") }]}>
                <li className={dl.done ? "done" : ""}>
                  <div className="row1">
                    <label className="check" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" checked={dl.done} onChange={() => toggle(dl, doc)} />
                      <span className="title">{dl.label}</span>
                    </label>
                    <span className={n < 0 ? "red" : n <= 7 ? "warn" : ""}>{fmtDate(dl.date)}</span>
                  </div>
                  <div className="row2" onClick={() => onOpen(doc.id)}>
                    <span>{doc.title}</span>
                    {doc.amount?.total != null && <span>{fmtMoney(doc.amount.total, doc.amount.currency)}</span>}
                    <span className="muted">{n === 0 ? "heute" : n < 0 ? `vor ${-n} T.` : `in ${n} T.`}</span>
                  </div>
                  <button className="link" onClick={() => downloadIcs([[dl, doc]], "frist.ics")}>📅 In Kalender</button>
                </li></SwipeRow>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}

export { Analysis, BizReport, Deadlines, JournalPage, Wealth };
