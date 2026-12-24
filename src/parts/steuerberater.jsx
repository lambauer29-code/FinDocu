// v1.5.0: aus App.jsx ausgelagert – wird erst geladen, wenn dieser Bereich geöffnet wird (schnellerer Start).
// Erzeugt mit dem Aufteil-Werkzeug; der Inhalt ist unverändert aus App.jsx übernommen.
import { createPortal } from "react-dom";
import React, { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { loadImage, detectCorners, warp, applyFilter, toJpeg, pagesToPdf } from "../scan.js";
import { saveBlob, tablePdf, zipBlob, csvBlob, xlsxBlob } from "../exports.js";
import { AmtInput, AreaSelect, CO_DEFAULT, CatIcon, CountryBar, CurSelect, DropField, E1A_KZ, E1A_OK, E1A_SKIP, E1KV_CLS, E1KV_KZ, ExportMenu, FB_EMPTY, FxRow, INTERVAL_FACTOR, INV_HEAD, IS_TABLET, IcoEye, IcoPrint, KB_KZ, Label, ListInput, MEmpty, MONTHS_DE, MON_VIEWS, MenuCancel, MoreMenu, NewCategoryWin, PSelect, PickMenu, RL_TRADE, RL_TRADE_TXT, RT_YEARS, RlKuBar, RlPanel, RlShowToggles, STB_KINDS, STB_REPORTS, STB_REP_DEF, STB_REP_PRE, ScopePick, ScopeSelect, SearchBox, SidePreview, StbRSec, StmtBelegWin, StmtImportWin, StmtWin, SubSelect, TX_SCOPES, Thumb, WIN_ANSI_EXTRA, Win, XBtn, addMon, aiKzOf, aiNum, amtStr, astEur, bizPctOf, buildInvoicePdf, canEur, classifyItems, copy, csvSheets, ctryName, db, docCur, docFileName, download, downloadIcs, dupByHash, dupCfgGet, dupCtx, e1kvData, e1kvGuess, earData, earPdf, earSheets, epcPayload, fbPdf, fbSheets, fileSafe, fileUi, flagOf, fmtDate, fmtInv, fmtMoney, fmtStamp, invDueEff, invEur, invFileName, invRow, invState, invTotal, kbBalAt, kbNo, kbR2, kbRun, kbSigned, kindIcon, kzGuess, ls, lsSetEv, markSeen, monthLabel, monthsRange, norm, openItemsPdf, openPdf, parseAmt, payAmt, payEur, printBlobs, printDoc, r2e, remindName, rlGo, rlMarg, rlSalaryData, rlTax, rtDocEnd, sha256Hex, sharePdf, stbAiCache, stbAiCall, stbAiHash, stbAiPayload, stbData, stbOpt, stbReport, stbYearData, stmtLegendTxt, stmtMarkedPdf, stmtRows, sumBy, tintOf, toNum, todayISO, uiAlert, uiAsk, uiPrompt, uid, useCountry, useDocked, useKassa, useLsState, useMedia, useMobileBeta } from "../App.jsx";

const E1A_LBL = Object.fromEntries(E1A_KZ.map(([k, l]) => [k, l]));
const ctryKey = (cc, y) => cc + ":" + y;
const ctryUsesAi = (cc) => cc !== "AT" || ls.get("stbAtMode", "app") === "ki";
function ctryProfile(cc, year) {
  const all = ls.get("stbCtry", {}); if (all[ctryKey(cc, year)]) return all[ctryKey(cc, year)];
  const ys = Object.keys(all).filter((k) => k.startsWith(cc + ":")).map((k) => +k.split(":")[1]).sort((a, b) => Math.abs(a - year) - Math.abs(b - year) || b - a);
  return ys.length ? all[ctryKey(cc, ys[0])] : null;
}
const ctryFx = (C) => { if (!C) return 1; if (C.currency === "EUR") return 1; const o = +String(ls.get("stbFx:" + C.cc, "") || "").replace(",", "."); return o > 0 ? o : C.fx || null; };
function ctrySanitize(r, cc, year) {
  const id = (v) => String(v ?? "").replace(/[^\w.\-\/ ]/g, "").trim().slice(0, 16);
  const str = (v, m = 200) => (v == null ? "" : String(v).slice(0, m));
  const arr = (a, m) => (Array.isArray(a) ? a.map((x) => str(x, 300)).filter(Boolean).slice(0, m) : []);
  let lines = (Array.isArray(r.lines) ? r.lines : []).map((l) => ({ id: id(l?.id), label: str(l?.label, 120), dir: l?.dir === "in" ? "in" : "out" })).filter((l) => l.id && l.label);
  lines = lines.filter((l, i) => lines.findIndex((x) => x.id === l.id) === i).slice(0, 30);
  if (!lines.some((l) => l.dir === "in")) lines.unshift({ id: "IN", label: "Betriebseinnahmen", dir: "in" });
  if (!lines.some((l) => l.dir === "out")) lines.push({ id: "OUT", label: "Betriebsausgaben", dir: "out" });
  const has = (x, dir) => lines.some((l) => l.id === x && (!dir || l.dir === dir));
  const firstIn = lines.find((l) => l.dir === "in").id, lastOut = [...lines].reverse().find((l) => l.dir === "out").id;
  const sp0 = r.special || {}, pick = (k, dir, fb) => (has(id(sp0[k]), dir) ? id(sp0[k]) : fb);
  const special = { revenue: pick("revenue", "in", firstIn), otherIn: null, otherOut: pick("otherOut", "out", lastOut) };
  special.otherIn = pick("otherIn", "in", special.revenue);
  for (const k of ["goods", "depreciation", "travel", "vehicle", "social"]) special[k] = pick(k, "out", k === "depreciation" || k === "travel" ? special.otherOut : null);
  const okKz = (v, dir) => (v === "skip" ? "skip" : has(id(v), dir) ? id(v) : null);
  const fromAt = {}; for (const [kz, , d] of E1A_KZ) fromAt[kz] = okKz((r.fromAt || {})[kz], d) || (d === "in" ? (kz === "9040" ? special.revenue : special.otherIn) : kz === "9130" ? special.depreciation : kz === "9160" ? special.travel : special.otherOut);
  const kzMap = {}; for (const [k, v] of Object.entries(r.kzMap || {})) { const z = okKz(v?.kz, k.startsWith("+") ? "in" : "out"); if (z) kzMap[k] = { kz: z, why: str(v?.why, 80) }; }
  const R = r.rules || {}, n = (v, lo, hi) => aiNum(v, lo, hi);
  const al = R.allowance && n(R.allowance.rate, 0.001, 0.5) != null ? { label: str(R.allowance.label, 60) || "Freibetrag", rate: R.allowance.rate, cap: n(R.allowance.cap, 1, 1e12) } : null;
  const cur = /^[A-Z]{3}$/.test(String(r.currency || "")) ? r.currency : "EUR";
  return { cc, year: String(year), at: r.at || new Date().toISOString(), currency: cur, fx: cur === "EUR" ? 1 : n(r.fxEur, 1e-4, 1e7), fxNote: str(r.fxNote),
    authority: str(r.authority, 80), taxSystem: str(r.taxSystem, 500), form: str(r.form, 120) || "Gewinnermittlung", formShort: str(r.formShort, 40) || str(r.form, 40) || "Gewinnermittlung", lineWord: str(r.lineWord, 20) || "Zeile", profitMethod: str(r.profitMethod, 200),
    forms: arr(r.forms, 6), lines, special, fromAt, kzMap,
    rules: { smallLimit: n(R.smallLimit, 1, 1e13), smallLabel: str(R.smallLabel, 80) || "Kleinunternehmergrenze", smallTol: n(R.smallTol, 1, 1e13), smallBasis: R.smallBasis === "netto" ? "netto" : "brutto", smallPrev: n(R.smallPrev, 1, 1e13),
      gwg: n(R.gwg, 0, 1e12), gwgLabel: str(R.gwgLabel, 80), afaFirstYear: ["half", "month", "full", "none"].includes(R.afaFirstYear) ? R.afaFirstYear : "month",
      kmRate: n(R.kmRate, 0.001, 1e5), kmMaxKm: n(R.kmMaxKm, 1, 1e7), kmLabel: str(R.kmLabel, 80), allowance: al, vatStandard: n(R.vatStandard, 0, 0.6) },
    reports: { km: r.reports?.km !== false, anlagen: r.reports?.anlagen !== false, umsatz: r.reports?.umsatz !== false, waren: r.reports?.waren !== false },
    deadlines: arr(r.deadlines, 4), notes: arr(r.notes, 6), openQuestions: arr(r.openQuestions, 4), sources: (r.sources || []).filter((x) => /^https?:/.test(x?.url || "")).slice(0, 10) };
}
// Kategorien des Jahres (für die KI-Zuordnung)
function stbCatsOf(D, year) {
  const m = new Map(); for (const r of D.rows) { if (!(r.t.date || "").startsWith(String(year)) || r.scope !== "firma" || r.transfer || !r.biz) continue;
    const key = (r.biz > 0 ? "+" : "-") + (r.t.category || "Sonstiges"), x = m.get(key) || { key, kategorie: r.t.category || "Sonstiges", art: r.biz > 0 ? "Einnahme" : "Ausgabe", summe: 0 }; x.summe = r2e(x.summe + Math.abs(r.biz)); m.set(key, x); }
  return [...m.values()].sort((a, b) => b.summe - a.summe);
}
async function ctryRunAi(cc, year, D) {
  const act = ls.get("stbActivity", {});
  const activity = [act.label || STB_KINDS.find((k) => k[0] === act.kind)?.[1], act.text, ls.get("stbBizDesc", "")].filter(Boolean).join(" – ");
  const fb = ls.get("fbook", FB_EMPTY), cats = stbCatsOf(D, year);
  const ctx = { cats, trips: (fb.entries || []).filter((e) => e.type === "trip" && e.purpose === "business" && (e.date || "").startsWith(String(year))).length, assets: ls.get("assets", []).filter((a) => a.scope === "firma").length, umsatz: r2e(sumBy(cats.filter((c) => c.art === "Einnahme"), (c) => c.summe)) };
  const r = await stbAiCall({ mode: "country", intl: true, year: String(year), country: { code: cc, name: ctryName(cc) }, activity, ctx });
  const p = ctrySanitize(r, cc, year);
  lsSetEv("stbCtry", { ...ls.get("stbCtry", {}), [ctryKey(cc, year)]: p });
  return p;
}
function afaIntl(a, year, gwgEur, mode) {
  const p = astEur(a), d = a.date || "", y0 = +d.slice(0, 4), m0 = +d.slice(5, 7) || 1, nd = Math.max(1, Number(a.afaYears) || 0);
  const isG = gwgEur != null && p <= gwgEur;
  if (!p || !y0 || +year < y0) return { afa: 0, book: p, gwg: isG, nd };
  if (isG) return { afa: +year === y0 ? p : 0, book: 0, gwg: true, nd: 1 };
  if (!a.afaYears) return { afa: 0, book: p, gwg: false, nd: 0, missing: true };
  const full = p / nd, first = mode === "half" ? (m0 > 6 ? 0.5 : 1) : mode === "month" ? (13 - m0) / 12 : mode === "none" ? 0 : 1; let rest = p, afa = 0;
  for (let y = y0; y <= +year && rest > 0.004; y++) { const v = Math.min(rest, y === y0 ? full * first : full); if (y === +year) afa = v; rest -= v; }
  return { afa: r2e(afa), book: r2e(Math.max(0, rest)), gwg: false, nd };
}
function stbYearDataIntl(year, D, opt, map, C) {
  const yr = String(year), inY = (d) => (d || "").startsWith(yr), fx = ctryFx(C), toEur = (v) => (v == null || !fx ? null : r2e(v / fx));
  const L = C.lines, dirOf = Object.fromEntries(L.map((l) => [l.id, l.dir])), has = (x) => x === E1A_SKIP || !!dirOf[x];
  const kzOf = (key, cat, cp, txt, income) => { const u = map[key]; if (u && has(u)) return u; const a = C.kzMap[key]?.kz; if (a && has(a)) return a; return C.fromAt[kzGuess(cat, cp, txt, income)] || (income ? C.special.revenue : C.special.otherOut); };
  const lines = [];
  for (const r of D.rows) { if (!inY(r.t.date) || r.scope !== "firma" || r.transfer || !r.biz) continue;
    const t = r.t, income = r.biz > 0, key = (income ? "+" : "-") + (t.category || "Sonstiges");
    lines.push({ id: t.id, date: t.date, src: r.acc?.name || "Bank", partner: t.counterparty || "", text: (t.purpose || "").slice(0, 160), cat: t.category || "Sonstiges", mapKey: key, kz: kzOf(key, t.category, t.counterparty, t.purpose, income), amount: r.biz, beleg: r.doc ? (r.doc.title || "Beleg") : "", hasDoc: !!r.doc }); }
  const kassen = ls.get("kassen", []), kent = ls.get("kassaEntries", []);
  for (const e of kent) { if (!inY(e.date)) continue; const k = kassen.find((x) => x.id === e.kasse), atKz = KB_KZ[e.cat] || (e.kind === "ein" ? "9090" : "9230");
    lines.push({ id: e.id, date: e.date, src: "Kassa " + (k?.name || ""), partner: "", text: e.text || "", cat: e.cat || "", mapKey: null, kz: atKz === E1A_SKIP ? E1A_SKIP : C.fromAt[atKz], amount: kbSigned(e), beleg: e.beleg || (e.eigen ? "Eigenbeleg" : e.docId ? "Dokument" : ""), hasDoc: !!(e.beleg || e.eigen || e.docId), kassa: true }); }
  const R = C.rules, fb = ls.get("fbook", FB_EMPTY), veh = Object.fromEntries((fb.vehicles || []).map((v) => [v.id, v]));
  const trips = (fb.entries || []).filter((e) => e.type === "trip" && e.purpose === "business" && inY(e.date)).sort((a, b) => a.date.localeCompare(b.date));
  const km = sumBy(trips, (e) => Math.max(0, e.endKm - e.startKm)), kmBill = R.kmMaxKm ? Math.min(km, R.kmMaxKm) : km;
  const rate = R.kmRate && fx ? R.kmRate / fx : 0, kmEur = r2e(kmBill * rate);
  if (opt.km && kmEur) lines.push({ id: "km", date: yr + "-12-31", src: "Fahrtenbuch", partner: "", text: `${R.kmLabel || "Kilometerpauschale"}: ${km.toLocaleString("de-AT")} km × ${String(R.kmRate).replace(".", ",")} ${C.currency}`, cat: "Kilometerpauschale", kz: C.special.travel, amount: -kmEur, beleg: "Fahrtenbuch", hasDoc: true, auto: true });
  const gwgEur = R.gwg != null ? toEur(R.gwg) : null;
  const anl = ls.get("assets", []).filter((a) => (a.scope || "privat") === "firma").map((a) => ({ a, ...afaIntl(a, yr, gwgEur, R.afaFirstYear) }));
  const afaSum = r2e(sumBy(anl, (x) => x.afa));
  if (afaSum) lines.push({ id: "afa", date: yr + "-12-31", src: "Anlagenverzeichnis", partner: "", text: `Abschreibung ${anl.filter((x) => x.afa).length} Anlagegüter`, cat: "Abschreibung", kz: C.special.depreciation, amount: -afaSum, beleg: "Anlagenverzeichnis", hasDoc: true, auto: true });
  lines.sort((a, b) => a.date.localeCompare(b.date));
  for (const l of lines) if (!has(l.kz)) l.kz = l.amount > 0 ? C.special.otherIn : C.special.otherOut;
  const used = lines.filter((l) => l.kz !== E1A_SKIP);
  const byKz = {}; for (const l0 of L) byKz[l0.id] = { sum: 0, n: 0, lines: [] };
  for (const l of used) { const b = byKz[l.kz]; b.sum = r2e(b.sum + (dirOf[l.kz] === "in" ? l.amount : -l.amount)); b.n++; b.lines.push(l); }
  const inc = r2e(sumBy(L.filter((l) => l.dir === "in"), (l) => byKz[l.id].sum)), out = r2e(sumBy(L.filter((l) => l.dir === "out"), (l) => byKz[l.id].sum)), profit = r2e(inc - out);
  const al = R.allowance, alCap = al?.cap != null ? toEur(al.cap) : null, gfb = al && profit > 0 ? r2e(Math.min(profit, alCap ?? profit) * al.rate) : 0;
  const invs = ls.get("invoices", []).filter((x) => x.kind === "rechnung" && x.number && !["entwurf", "storniert"].includes(invState(x)) && inY(x.date));
  const rev = byKz[C.special.revenue] || { sum: 0, lines: [] };
  const umsatzM = Array.from({ length: 12 }, (_, i) => { const m = `${yr}-${String(i + 1).padStart(2, "0")}`; return { m, inv: r2e(sumBy(invs.filter((x) => x.date.startsWith(m)), invTotal)), erl: r2e(sumBy(rev.lines.filter((l) => l.date.startsWith(m)), (l) => l.amount)) }; });
  const umsatz = invs.length ? r2e(sumBy(invs, invEur)) : rev.sum;
  const kuLimit = R.smallLimit != null ? toEur(R.smallLimit) : null, kuTol = R.smallTol != null ? toEur(R.smallTol) : null;
  const goods = C.special.goods ? byKz[C.special.goods].lines : [];
  const priv = [];
  for (const r of D.rows) if (inY(r.t.date) && r.transfer && r.acc?.use === "firma") priv.push({ date: r.t.date, art: r.t.amount < 0 ? "Entnahme (Umbuchung)" : "Einlage (Umbuchung)", text: `${r.t.counterparty || ""} ${r.t.purpose || ""}`.trim(), amount: r.t.amount, src: r.acc?.name || "" });
  for (const e of kent) if (inY(e.date) && /Privat/.test(e.cat || "")) priv.push({ date: e.date, art: e.cat, text: e.text || "", amount: kbSigned(e), src: "Kassa" });
  priv.sort((a, b) => a.date.localeCompare(b.date));
  const noDoc = used.filter((l) => l.amount < 0 && !l.hasDoc), unklar = D.rows.filter((r) => inY(r.t.date) && r.scope === "unklar" && !r.transfer);
  return { intl: true, C, fx, yr, lines, used, byKz, kzList: L.map((l) => [l.id, l.label, l.dir]), inc, out, profit, gfb, invs, umsatz, umsatzM, kuLimit, kuTol, anl, afaSum, trips, km, kmBill, kmEur, rate, veh, goods, priv, noDoc, unklar };
}
const ctryTwo = (Y) => Y.C.currency !== "EUR" && !!Y.fx;
const fmtLoc = (Y, v) => (ctryTwo(Y) && v != null && isFinite(v) ? fmtMoney(v * Y.fx, Y.C.currency) : "");
const STB_REPORTS_INTL = [
  ["gesamt", "📘", "Jahresbericht für den Steuerberater", "Ergebnis, Formularzeilen, Freibetrag, Umsatzgrenze, Hinweise des Landes"],
  ["form", "🧮", "Formular – Zeilen", "Einnahmen und Ausgaben je Zeile des Formulars, mit Einzelposten"],
  ["journal", "📒", "Einnahmen-Ausgaben-Journal", "Alle Firmenbuchungen chronologisch mit Zeile und Beleg"],
  ["umsatz", "📈", "Umsatz & Kleinunternehmergrenze", "Monatlicher Umsatz kumuliert gegen die Grenze des Landes"],
  ["anlagen", "🏷️", "Anlagenverzeichnis mit Abschreibung", "Nach den Abschreibungsregeln des Landes"],
  ["waren", "📦", "Wareneingangsbuch", "Wareneinkäufe mit laufender Nummer und Lieferant"],
  ["km", "🚗", "Kilometerpauschale", "Geschäftliche Fahrten aus dem Fahrtenbuch × Satz des Landes"],
  ["privat", "👤", "Privatentnahmen & -einlagen", "Umbuchungen Firmenkonto ↔ privat und Privatbuchungen der Kassa"],
  ["offen", "📮", "Offene Posten (Forderungen)", "Unbezahlte Ausgangsrechnungen zum Stichtag"],
  ["fehlt", "⚠️", "Fehlende Belege & unklare Buchungen", "Was der Steuerberater sonst nachfragen würde"]];
const intlTitle = (k, C) => k === "form" ? `${C.formShort} – ${C.lineWord === "Zeile" ? "Zeilen" : C.lineWord}` : k === "umsatz" ? `Umsatz & ${C.rules.smallLabel}` : k === "km" ? C.rules.kmLabel || "Kilometerpauschale" : STB_REPORTS_INTL.find((r) => r[0] === k)?.[2] || k;
async function stbReportIntl(k, fmt, Y, co) {
  const C = Y.C, cur = C.currency, two = ctryTwo(Y), yr = Y.yr, LW = C.lineWord;
  const X = (sheets) => (fmt === "csv" ? csvSheets(sheets) : xlsxBlob(sheets));
  const LC = `Betrag ${cur}`, addL = (rows, i) => (two ? rows.map((r) => [...r, typeof r[i] === "number" ? r2e(r[i] * Y.fx) : ""]) : rows), H = (h) => (two ? [...h, LC] : h);
  const lcol = two ? [{ label: LC, w: 1.2, align: "right" }] : [];
  const who = `${co.name || "Firma"}${co.owner ? " · " + co.owner : ""}${co.taxNo ? " · StNr. " + co.taxNo : ""}`, sub = `${who} · ${ctryName(C.cc)} · Steuerjahr ${yr}`;
  const num = (v) => (v == null ? "–" : v.toLocaleString("de-AT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " " + cur);
  const kpi = (l, v) => [l + (two ? " · " + num(v * Y.fx) : ""), fmtMoney(v)];
  const note = `Regeln für ${ctryName(C.cc)} ${C.year} laut KI-Websuche vom ${new Date(C.at).toLocaleDateString("de-AT")} – bitte prüfen. Formular: ${C.form}.\n` + (two ? `Umrechnung: 1 EUR = ${Y.fx.toLocaleString("de-AT", { maximumFractionDigits: 4 })} ${cur}${C.fxNote ? " (" + C.fxNote + ")" : ""}.\n` : "") + "Einnahmen/Ausgaben nach Zahlungsfluss (Bank + Kassabuch), Firmenanteil laut Zuordnung in FinDocu.\nVorbereitung für den Steuerberater – keine Steuerberatung.";
  const P = (o) => tablePdf({ subtitle: sub, note, ...o });
  const kzRows = Y.kzList.map(([id, l, d]) => [id, l, d === "in" ? "Einnahme" : "Ausgabe", Y.byKz[id].n, Y.byKz[id].sum]).filter((r) => r[3] || r[0] === C.special.revenue);
  const jRow = (l) => [l.date, l.src, l.partner, l.text, l.cat, l.kz === E1A_SKIP ? "–" : l.kz, l.amount, l.beleg || (l.hasDoc ? "ja" : "FEHLT")];
  const JH = ["Datum", "Konto/Quelle", "Partner", "Text", "Kategorie", LW, "Betrag €", "Beleg"];
  const anlRows = Y.anl.map((x) => [x.a.name + (x.a.brand ? " · " + x.a.brand : ""), x.a.date || "", astEur(x.a), x.a.dealer || "", x.gwg ? "GWG" : x.missing ? "fehlt" : x.nd + " J.", x.afa, x.gwg ? 0 : x.book]);
  const AH = ["Anlagegut", "Anschaffung", "Kosten €", "Lieferant", "Nutzungsdauer", `Abschreibung ${yr} €`, "Restbuchwert €"];
  let cum = 0; const uRows = Y.umsatzM.map((x) => { cum = r2e(cum + (Y.invs.length ? x.inv : x.erl)); return [monthLabel(x.m), Y.invs.length ? x.inv : x.erl, cum, Y.kuLimit != null ? r2e(Y.kuLimit - cum) : ""]; });
  const UH = ["Monat", "Umsatz €", "kumuliert €", "bis Grenze €"];
  const wRows = Y.goods.map((l, i) => [i + 1, l.date, l.partner || l.src, l.text, -l.amount, l.beleg || ""]), WH = ["Nr.", "Datum", "Lieferant", "Bezeichnung", "Betrag €", "Beleg"];
  const kmRows = Y.trips.map((e) => [e.date, Y.veh[e.vid]?.name || "", Y.veh[e.vid]?.plate || "", e.from || "", e.to || "", e.note || "", Math.max(0, e.endKm - e.startKm), r2e(Math.max(0, e.endKm - e.startKm) * Y.rate)]);
  const KH = ["Datum", "Fahrzeug", "Kennzeichen", "Von", "Nach", "Zweck", "km", "Betrag €"];
  const pRows = Y.priv.map((x) => [x.date, x.art, x.src, x.text, x.amount]), PH = ["Datum", "Art", "Konto", "Text", "Betrag €"];
  const R = C.rules, al = R.allowance;
  const resRows = [["Betriebseinnahmen", Y.inc], ["Betriebsausgaben", -Y.out], ["Gewinn", Y.profit], ...(al ? [[al.label, -Y.gfb], ["Gewinn nach " + al.label, r2e(Y.profit - Y.gfb)]] : []), ["Umsatz", Y.umsatz], ...(Y.kuLimit != null ? [[R.smallLabel, Y.kuLimit]] : [])];
  if (k === "gesamt") {
    if (fmt !== "pdf") return X([{ name: "Ergebnis", head: H(["Position", "Betrag €"]), rows: addL(resRows, 1) }, { name: C.formShort.slice(0, 28), head: H([LW, "Bezeichnung", "Art", "Posten", "Betrag €"]), rows: addL(kzRows, 4) },
      { name: "Journal", head: H(JH), rows: addL(Y.used.map(jRow), 6) }, { name: "Umsatz", head: UH, rows: uRows }, { name: "Anlagen", head: AH, rows: anlRows }, { name: "Wareneingang", head: WH, rows: wRows }, { name: "Kilometer", head: KH, rows: kmRows }, { name: "Privat", head: PH, rows: pRows }]);
    const hin = [`${Y.noDoc.length} Ausgaben ohne Beleg · ${Y.unklar.length} Buchungen Privat/Firma unklar`, `${Y.anl.length} Anlagegüter, Abschreibung ${fmtMoney(Y.afaSum)}${Y.anl.some((x) => x.missing) ? " – bei manchen fehlt die Nutzungsdauer" : ""}`, `${Y.trips.length} geschäftliche Fahrten, ${Y.km.toLocaleString("de-AT")} km`, `${Y.priv.length} Privatentnahmen/-einlagen`, ...C.notes, ...C.openQuestions.map((q) => "Klären: " + q), ...C.deadlines.map((d) => "Frist: " + d)];
    return P({ title: `Jahresbericht ${yr} – ${ctryName(C.cc)}`, kpis: [kpi("Einnahmen", Y.inc), kpi("Ausgaben", Y.out), kpi("Gewinn", Y.profit), al ? kpi("nach " + al.label, Y.profit - Y.gfb) : kpi("Umsatz", Y.umsatz)],
      columns: [{ label: LW, w: 1.1 }, { label: "Bezeichnung", w: 5 }, { label: "Posten", w: 0.8, align: "right" }, { label: "Betrag €", w: 1.4, align: "right" }, ...lcol],
      sections: [{ heading: C.form, rows: addL(kzRows.map((r) => [r[0], r[1], r[3], r[2] === "Ausgabe" ? -r[4] : r[4]]), 3), totals: ["", "Gewinn/Verlust", Y.used.length, Y.profit, ...(two ? [r2e(Y.profit * Y.fx)] : [])] },
        ...(al ? [{ heading: al.label, rows: addL([["", `${String(+(al.rate * 100).toFixed(2)).replace(".", ",")} %${al.cap ? " bis " + num(al.cap) + " Gewinn" : ""}`, "", -Y.gfb]], 3), totals: ["", "Gewinn nach " + al.label, "", r2e(Y.profit - Y.gfb), ...(two ? [r2e((Y.profit - Y.gfb) * Y.fx)] : [])] }] : []),
        ...(Y.kuLimit != null ? [{ heading: R.smallLabel, rows: addL([["", `Umsatz ${yr} (${Y.invs.length ? "Ausgangsrechnungen" : "Erlöse"}, ${R.smallBasis})`, "", Y.umsatz], ["", "Grenze", "", Y.kuLimit], ...(Y.kuTol ? [["", "zweite Grenze / Toleranz", "", Y.kuTol]] : []), ["", Y.umsatz <= Y.kuLimit ? "unter der Grenze ✓" : "ÜBER der Grenze – mit dem Steuerberater klären", "", ""]], 3) }] : []),
        { heading: "Hinweise", rows: hin.map((t) => ["", t, "", "", ...(two ? [""] : [])]) }] });
  }
  if (k === "form") {
    const KH2 = H([LW, "Bezeichnung", "Art", "Posten", "Betrag €"]);
    if (fmt === "csv") return csvBlob(KH2, addL(kzRows, 4));
    if (fmt !== "pdf") return X([{ name: C.formShort.slice(0, 28), head: KH2, rows: addL(kzRows, 4) }, ...Y.kzList.filter(([id]) => Y.byKz[id].n).map(([id]) => ({ name: (LW + " " + id).slice(0, 28), head: H(JH), rows: addL(Y.byKz[id].lines.map(jRow), 6) }))]);
    return P({ title: `${C.form} ${yr}`, landscape: true, kpis: [kpi("Einnahmen", Y.inc), kpi("Ausgaben", Y.out), kpi("Gewinn", Y.profit), al ? kpi(al.label, Y.gfb) : kpi("Umsatz", Y.umsatz)],
      columns: [{ label: "Datum", w: 1 }, { label: "Konto/Quelle", w: 1.6 }, { label: "Partner", w: 2.2 }, { label: "Text", w: 3.4 }, { label: "Kategorie", w: 1.8 }, { label: "Betrag €", w: 1.2, align: "right" }, ...lcol],
      sections: Y.kzList.filter(([id]) => Y.byKz[id].n).map(([id, l]) => ({ heading: `${LW} ${id} – ${l}`, rows: addL(Y.byKz[id].lines.map((x) => [x.date, x.src, x.partner, x.text, x.cat, Math.abs(x.amount)]), 5), totals: ["", "", "", "", "Summe", Y.byKz[id].sum, ...(two ? [r2e(Y.byKz[id].sum * Y.fx)] : [])] })) });
  }
  if (k === "journal") {
    if (fmt === "csv") return csvBlob(H(JH), addL(Y.lines.map(jRow), 6));
    if (fmt !== "pdf") return X([{ name: "Journal", head: H(JH), rows: addL(Y.lines.map(jRow), 6) }]);
    return P({ title: `Einnahmen-Ausgaben-Journal ${yr}`, landscape: true, columns: [{ label: "Datum", w: 1 }, { label: "Konto", w: 1.5 }, { label: "Partner", w: 2 }, { label: "Text", w: 3.2 }, { label: "Kategorie", w: 1.6 }, { label: LW, w: 0.7 }, { label: "Betrag €", w: 1.1, align: "right" }, { label: "Beleg", w: 1.6 }, ...lcol],
      rows: two ? Y.lines.map((l) => [...jRow(l), r2e(l.amount * Y.fx)]) : Y.lines.map(jRow), totals: ["", "", "", "", "", "", Y.profit, "Gewinn", ...(two ? [r2e(Y.profit * Y.fx)] : [])] });
  }
  if (k === "umsatz") { if (fmt !== "pdf") return X([{ name: "Umsatz", head: UH, rows: uRows }]);
    return P({ title: `Umsatz & ${R.smallLabel} ${yr}`, kpis: [kpi("Umsatz", Y.umsatz), ...(Y.kuLimit != null ? [kpi("Grenze", Y.kuLimit), kpi("Rest", Y.kuLimit - Y.umsatz)] : []), ...(Y.kuTol ? [kpi("zweite Grenze", Y.kuTol)] : [])],
      columns: [{ label: "Monat", w: 2 }, { label: "Umsatz €", w: 1.4, align: "right" }, { label: "kumuliert €", w: 1.4, align: "right" }, { label: "bis Grenze €", w: 1.4, align: "right" }], rows: uRows }); }
  if (k === "anlagen") { if (fmt !== "pdf") return X([{ name: "Anlagen", head: AH, rows: anlRows }]);
    return P({ title: `Anlagenverzeichnis ${yr}`, landscape: true, columns: [{ label: "Anlagegut", w: 3.4 }, { label: "Anschaffung", w: 1.1 }, { label: "Kosten €", w: 1.1, align: "right" }, { label: "Lieferant", w: 2.2 }, { label: "Nutzungsdauer", w: 1.2 }, { label: `Abschreibung ${yr} €`, w: 1.3, align: "right" }, { label: "Restbuchwert €", w: 1.2, align: "right" }],
      rows: anlRows, totals: ["Summe", "", sumBy(Y.anl, (x) => astEur(x.a)), "", "", Y.afaSum, sumBy(Y.anl, (x) => (x.gwg ? 0 : x.book))], empty: "Keine Anlagegüter mit Zuordnung „Firma“ in Besitz & Garantie.",
      note: `${R.gwg != null ? `Sofortabschreibung bis ${num(R.gwg)}${R.gwgLabel ? " (" + R.gwgLabel + ")" : ""}. ` : ""}Anschaffungsjahr: ${{ half: "Halbjahresregel", month: "monatsgenau anteilig", full: "volles Jahr", none: "Abschreibung ab Folgejahr" }[R.afaFirstYear]}.\n` + note }); }
  if (k === "waren") { if (fmt !== "pdf") return X([{ name: "Wareneingang", head: WH, rows: wRows }]);
    return P({ title: `Wareneingangsbuch ${yr}`, landscape: true, columns: [{ label: "Nr.", w: 0.6 }, { label: "Datum", w: 1 }, { label: "Lieferant", w: 2.6 }, { label: "Bezeichnung", w: 4 }, { label: "Betrag €", w: 1.2, align: "right" }, { label: "Beleg", w: 2 }], rows: wRows, totals: ["", "", "", "Summe", C.special.goods ? Y.byKz[C.special.goods].sum : 0, ""] }); }
  if (k === "km") { if (fmt !== "pdf") return X([{ name: "Kilometer", head: KH, rows: kmRows }]);
    return P({ title: `${R.kmLabel || "Kilometerpauschale"} ${yr}`, landscape: true, kpis: [["Fahrten", String(Y.trips.length)], ["Kilometer", Y.km.toLocaleString("de-AT")], ["Satz", R.kmRate ? `${String(R.kmRate).replace(".", ",")} ${cur}/km` : "–"], kpi("Betrag", Y.kmEur)],
      columns: [{ label: "Datum", w: 1 }, { label: "Fahrzeug", w: 1.6 }, { label: "Kennz.", w: 1 }, { label: "Von", w: 1.8 }, { label: "Nach", w: 1.8 }, { label: "Zweck", w: 2.6 }, { label: "km", w: 0.7, align: "right" }, { label: "Betrag €", w: 1, align: "right" }], rows: kmRows, totals: ["", "", "", "", "", R.kmMaxKm ? `Summe (max. ${R.kmMaxKm.toLocaleString("de-AT")} km)` : "Summe", Y.km, Y.kmEur] }); }
  if (k === "privat") { if (fmt !== "pdf") return X([{ name: "Privat", head: PH, rows: pRows }]);
    return P({ title: `Privatentnahmen & -einlagen ${yr}`, columns: [{ label: "Datum", w: 1 }, { label: "Art", w: 2 }, { label: "Konto", w: 1.6 }, { label: "Text", w: 3.4 }, { label: "Betrag €", w: 1.2, align: "right" }], rows: pRows, totals: ["", "", "", "Saldo", sumBy(Y.priv, (x) => x.amount)], empty: "Keine Einträge." }); }
  if (k === "offen" && fmt !== "pdf") { const l = ls.get("invoices", []).filter((x) => x.kind === "rechnung" && x.number && !["bezahlt", "entwurf", "storniert"].includes(invState(x)));
    return X([{ name: "Offene Posten", head: ["Rechnung", "Datum", "Kunde", "fällig", "Betrag €", "Status"], rows: l.map((x) => [x.number, x.date, x.customer?.name || "", x.due || "", invEur(x), invState(x)]) }]); }
  if (k === "offen") return openItemsPdf(ls.get("invoices", []));
  const fRows = Y.noDoc.map((l) => [l.date, l.src, l.partner, l.text, l.amount]), uRows2 = Y.unklar.map((r) => [r.t.date, r.acc?.name || "", r.t.counterparty || "", (r.t.purpose || "").slice(0, 120), r.t.amount]);
  if (fmt !== "pdf") return X([{ name: "Ohne Beleg", head: ["Datum", "Konto", "Partner", "Text", "Betrag €"], rows: fRows }, { name: "Unklar", head: ["Datum", "Konto", "Partner", "Text", "Betrag €"], rows: uRows2 }]);
  return P({ title: `Fehlende Belege & unklare Buchungen ${yr}`, landscape: true, columns: [{ label: "Datum", w: 1 }, { label: "Konto", w: 1.6 }, { label: "Partner", w: 2.4 }, { label: "Text", w: 3.6 }, { label: "Betrag €", w: 1.1, align: "right" }],
    sections: [{ heading: "Firmenausgaben ohne Beleg", rows: fRows, empty: "keine ✓" }, { heading: "Privat oder Firma unklar", rows: uRows2, empty: "keine ✓" }] });
}
function StbCountryInfo({ C, cc, year, D, Y, Yat, busy, setBusy, notify }) {
  const [fxO, setFxO] = useLsState("stbFx:" + cc, "");
  const R = C.rules, two = C.currency !== "EUR", n = (v) => (v == null ? "–" : fmtMoney(v, C.currency));
  const re = async () => { setBusy("ctry"); try { await ctryRunAi(cc, year, D); notify?.("Länderprofil aktualisiert"); } catch (e) { notify?.("KI: " + e.message); } finally { setBusy(""); } };
  const rows = [
    ["Formular", C.form + (C.forms.length ? ` · ${C.forms.join(", ")}` : "")],
    ["Gewinnermittlung", C.profitMethod],
    [R.smallLabel, R.smallLimit != null ? `${n(R.smallLimit)} ${R.smallBasis}${R.smallTol ? " · zweite Grenze " + n(R.smallTol) : ""}${R.smallPrev ? " · Vorjahr " + n(R.smallPrev) : ""}` : "keine / unklar"],
    ["Geringwertige Wirtschaftsgüter", R.gwg != null ? `${n(R.gwg)}${R.gwgLabel ? " · " + R.gwgLabel : ""}` : "–"],
    ["Abschreibung im Anschaffungsjahr", { half: "Halbjahresregel", month: "monatsgenau anteilig", full: "volles Jahr", none: "ab Folgejahr" }[R.afaFirstYear]],
    [R.kmLabel || "Kilometerpauschale", R.kmRate ? `${String(R.kmRate).replace(".", ",")} ${C.currency}/km${R.kmMaxKm ? " · max. " + R.kmMaxKm.toLocaleString("de-AT") + " km" : ""}` : "keine"],
    [R.allowance?.label || "Freibetrag auf den Gewinn", R.allowance ? `${String(+(R.allowance.rate * 100).toFixed(2)).replace(".", ",")} %${R.allowance.cap ? " bis " + n(R.allowance.cap) : ""}` : "keiner"],
    ["Umsatzsteuer Normalsatz", R.vatStandard != null ? String(+(R.vatStandard * 100).toFixed(2)).replace(".", ",") + " %" : "–"],
    ["Steuerbehörde", C.authority]].filter((r) => r[1]);
  return (<div className="ctryinfo">
    {String(C.year) !== String(year) && <div className="rlnote">Die Regeln stammen aus {C.year}. <button className="link" disabled={!!busy} onClick={re}>Für {year} abfragen</button></div>}
    {C.taxSystem && <p className="small">{C.taxSystem}</p>}
    <div className="rlrows">{rows.map(([l, v]) => <div key={l}><span>{l}</span><b>{v}</b></div>)}
      <div><span>Währung</span><b>{C.currency}{two ? ` · 1 EUR = ${(ctryFx(C) || 0).toLocaleString("de-AT", { maximumFractionDigits: 4 })} ${C.currency}` : ""}</b></div></div>
    {two && <label className="ctryfx">Eigener Kurs (1 EUR = … {C.currency}, leer = KI-Kurs{C.fx ? " " + C.fx.toLocaleString("de-AT", { maximumFractionDigits: 4 }) : ""})<input inputMode="decimal" value={fxO} placeholder={C.fx ? String(C.fx).replace(".", ",") : "z. B. 0,94"} onChange={(e) => setFxO(e.target.value.replace(/[^\d.,]/g, ""))} /></label>}
    {two && !ctryFx(C) && <p className="red small">Kein Wechselkurs bekannt – bitte oben eintragen, sonst fehlen Grenzen und km-Satz.</p>}
    {cc === "AT" && Yat && <div className="rlnote">Gegencheck mit der eingebauten Berechnung: Gewinn {fmtMoney(Yat.profit)} (KI-Profil: {fmtMoney(Y.profit)}){Math.abs(Yat.profit - Y.profit) < 1 ? " ✓ gleich" : ` · Differenz ${fmtMoney(Y.profit - Yat.profit)}`}</div>}
    {!!C.deadlines.length && <><small className="muted pickhead">Fristen</small><ul className="rlnotes">{C.deadlines.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
    {!!C.notes.length && <><small className="muted pickhead">Hinweise</small><ul className="rlnotes">{C.notes.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
    {!!C.openQuestions.length && <><small className="muted pickhead">Mit dem Steuerberater klären</small><ul className="rlnotes">{C.openQuestions.map((x, i) => <li key={i}>⚠ {x}</li>)}</ul></>}
    {!!C.sources.length && <details className="airules"><summary>Quellen ({C.sources.length})</summary>{C.sources.map((s, i) => <a key={i} className="small block one" href={s.url} target="_blank" rel="noreferrer">{s.title || s.url}</a>)}</details>}
    <div className="actions"><button className="btn" disabled={!!busy} onClick={re}>{busy === "ctry" ? "⏳ KI recherchiert …" : `✨ Regeln für ${year} neu abfragen`}</button><small className="muted">Stand {fmtStamp(C.at)} · KI mit Websuche – bitte prüfen</small></div>
  </div>);
}
function StbCtryIntro({ cc, year, D, busy, setBusy, notify }) {
  const [err, setErr] = useState("");
  const run = async () => { setBusy("ctry"); setErr(""); try { await ctryRunAi(cc, year, D); notify?.("Länderprofil übernommen"); } catch (e) { setErr(e.message); } finally { setBusy(""); } };
  return (<section className="tile ctryintro"><div className="tilehead"><b>{flagOf(cc)} {ctryName(cc)} – Steuerregeln {year}</b></div>
    <p className="small">Die KI sucht im Web die aktuellen Regeln für {ctryName(cc)}. Dazu gehören das Formular für die Gewinnermittlung mit seinen Zeilen, die Kleinunternehmergrenze, geringwertige Wirtschaftsgüter, Abschreibung, Kilometerpauschale, Freibeträge, die Landeswährung und der Wechselkurs. Danach ordnet sie deine Kategorien den Zeilen zu.</p>
    <p className="muted small">Die Berichte rechnet die App dann selbst aus deinen Buchungen. Beträge werden in Euro und in Landeswährung angezeigt. Die Abfrage dauert etwa 30–60 Sekunden.</p>
    <div className="actions"><button className="btn primary" disabled={!!busy} onClick={run}>{busy === "ctry" ? "⏳ KI recherchiert …" : `✨ Steuerregeln für ${year} abfragen`}</button></div>
    {err && <p className="red small">✕ {err}</p>}</section>);
}
function StbReportsIntl({ D, notify, setTab, accounts, txs = [], cc }) {
  const thisY = todayISO().slice(0, 4);
  const years = [...new Set([thisY, String(+thisY - 1), ...D.rows.map((r) => r.t.date.slice(0, 4))])].sort().reverse().slice(0, 6);
  const [year, setYear] = useLsState("stbRepYear", String(+thisY - (+todayISO().slice(5, 7) <= 4 ? 1 : 0)));
  const [opt, setOpt] = useLsState("stbRepOptI", { km: true });
  const [map, setMap] = useLsState("stbKzMap:" + cc, {});
  const [allC] = useLsState("stbCtry", {}), [fxO] = useLsState("stbFx:" + cc, "");
  const [sel, setSel] = useLsState("stbRepSelI", ["gesamt", "form", "journal", "anlagen", "km", "fehlt"]);
  const [open, setOpen] = useLsState("stbRepOpenI", { ctry: true, exp: true, ai: true });
  const [kzOpen, setKzOpen] = useState(null), [busy, setBusy] = useState(""), [assetsV, setAssetsV] = useState(0);
  const [aiV, setAiV] = useState(0), [aiErr, setAiErr] = useState("");
  const C = useMemo(() => ctryProfile(cc, +year), [allC, cc, year]);
  const Y = useMemo(() => (C ? stbYearDataIntl(year, D, opt, map, C) : null), [C, year, D, JSON.stringify(opt), map, assetsV, fxO]);
  const Yat = useMemo(() => { if (cc !== "AT" || !C) return null; try { return stbYearData(year, D, stbOpt(), ls.get("stbKzMap", {})); } catch { return null; } }, [cc, C, year, D]);
  const co = { ...CO_DEFAULT, ...ls.get("company", {}) };
  const head = <div className="row stbrepbar"><div className="chips">{years.map((y) => <button key={y} className={"chip" + (year === y ? " on" : "")} onClick={() => setYear(y)}>{y}</button>)}</div></div>;
  if (!C || !Y) return <div className="stbrep">{head}<StbCtryIntro cc={cc} year={year} D={D} busy={busy} setBusy={setBusy} notify={notify} /></div>;
  const R = C.rules, two = ctryTwo(Y), L2 = (v) => (two ? <small className="muted block">{fmtLoc(Y, v)}</small> : null);
  const repOk = (k) => k === "umsatz" ? Y.kuLimit != null && R !== null && C.reports.umsatz : k === "km" ? !!R.kmRate && C.reports.km : k === "waren" ? !!C.special.goods && C.reports.waren : k === "anlagen" ? C.reports.anlagen || Y.anl.length > 0 : true;
  const REPS = STB_REPORTS_INTL.filter((r) => repOk(r[0])), selV = sel.filter((k) => REPS.some((r) => r[0] === k));
  const tag = (k) => `${intlTitle(k, C)} ${ctryName(cc)} ${year}`.replace(/[\\/:*?"<>|–]/g, "-");
  const preview = async (k) => { setBusy(k + "prev"); try { await openPdf(await stbReportIntl(k, "pdf", Y, co), `${tag(k)}.pdf`, `${intlTitle(k, C)} ${year}`); } catch (e) { notify("Vorschau fehlgeschlagen: " + e.message); } finally { setBusy(""); } };
  const dl = async (k, fmt) => { setBusy(k + fmt); try { saveBlob(await stbReportIntl(k, fmt, Y, co), `${tag(k)}.${fmt}`); } catch (e) { notify("Export fehlgeschlagen: " + e.message); } finally { setBusy(""); } };
  const zipAll = async () => { setBusy("zip"); try { const files = []; for (const k of selV) for (const f of ["pdf", "xlsx"]) files.push({ name: `${String(STB_REPORTS_INTL.findIndex((r) => r[0] === k) + 1).padStart(2, "0")} ${tag(k)}.${f}`, data: await stbReportIntl(k, f, Y, co) });
    saveBlob(await zipBlob(files), `Steuerberater ${ctryName(cc)} ${fileSafe(co.name || "")} ${year}.zip`.replace(/\s+/g, " ")); notify(`${files.length} Dateien als ZIP erstellt`); } catch (e) { notify("Export fehlgeschlagen: " + e.message); } finally { setBusy(""); } };
  const tog = (k) => setOpen({ ...open, [k]: !open[k] });
  const cats = (() => { const m = new Map(); for (const l of Y.lines) if (l.mapKey) { const x = m.get(l.mapKey) || { key: l.mapKey, cat: l.cat, inc: l.amount > 0, n: 0, sum: 0, kz: l.kz, ai: !map[l.mapKey] && C.kzMap[l.mapKey] }; x.n++; x.sum = r2e(x.sum + Math.abs(l.amount)); m.set(l.mapKey, x); } return [...m.values()].sort((a, b) => b.sum - a.sum); })();
  const setAsset = (id, patch) => { ls.set("assets", ls.get("assets", []).map((a) => (a.id === id ? { ...a, ...patch } : a))); setAssetsV((v) => v + 1); };
  const aiKey = `stbAi:${cc}:${year}`, aiC = ls.get(aiKey, null);
  const aiData = () => ({ land: ctryName(cc), waehrung: C.currency, kurs1Eur: Y.fx, formular: C.form, jahr: year, einnahmen: Y.inc, ausgaben: Y.out, gewinn: Y.profit, freibetrag: Y.gfb, umsatz: Y.umsatz, grenzeEur: Y.kuLimit,
    zeilen: Object.fromEntries(Y.kzList.filter(([id]) => Y.byKz[id].n).map(([id, l]) => [id, { bezeichnung: l, summe: Y.byKz[id].sum, posten: Y.byKz[id].n }])),
    kategorien: cats.slice(0, 40).map((c) => ({ kategorie: c.cat, art: c.inc ? "Einnahme" : "Ausgabe", zeile: c.kz, summe: c.sum })),
    anlagen: Y.anl.map((x) => ({ kategorie: x.a.cat || "Anlagegut", kaufdatum: x.a.date || null, kosten: astEur(x.a), nutzungsdauer: x.gwg ? "GWG" : x.nd || null, abschreibung: x.afa })),
    kilometer: { fahrten: Y.trips.length, km: Y.km, betrag: Y.kmEur }, ohneBeleg: { anzahl: Y.noDoc.length, summe: r2e(-sumBy(Y.noDoc, (l) => l.amount)) }, unklar: Y.unklar.length });
  const runCheck = async () => { setBusy("ai"); setAiErr(""); try { const r = await stbAiCall({ mode: "check", intl: true, year, country: { code: cc, name: ctryName(cc) }, data: aiData() }); ls.set(aiKey, { at: r.at || new Date().toISOString(), res: r }); setAiV((v) => v + 1); } catch (e) { setAiErr(e.message); } finally { setBusy(""); } };
  const pct = Y.kuLimit ? Math.min(100, Math.round((Y.umsatz / Y.kuLimit) * 100)) : 0;
  return (<div className="stbrep">
    {head}
    <div className="stbrkpis">
      <div><small className="muted">Betriebseinnahmen</small><b className="pos">{fmtMoney(Y.inc)}</b>{L2(Y.inc)}</div>
      <div><small className="muted">Betriebsausgaben</small><b className="neg">{fmtMoney(Y.out)}</b>{L2(Y.out)}</div>
      <div><small className="muted">Gewinn</small><b>{fmtMoney(Y.profit)}</b>{L2(Y.profit)}</div>
      <div><small className="muted">{R.allowance ? R.allowance.label : "Umsatz"}</small><b>{fmtMoney(R.allowance ? Y.gfb : Y.umsatz)}</b>{L2(R.allowance ? Y.gfb : Y.umsatz)}</div>
    </div>
    {Y.kuLimit != null && <div className="stbku"><div className="row"><b>{R.smallLabel} {year}</b><span className="grow" /><small className="muted">{fmtMoney(Y.umsatz)} von {fmtMoney(Y.kuLimit)}{two ? ` (${fmtMoney(R.smallLimit, C.currency)})` : ""}</small></div>
      <div className="stbkubar"><i style={{ width: pct + "%" }} className={pct >= 100 ? "over" : pct >= 85 ? "warn" : ""} /></div>
      <small className="muted">{Y.umsatz <= Y.kuLimit ? `Noch ${fmtMoney(Y.kuLimit - Y.umsatz)} bis zur Grenze (${R.smallBasis})` : Y.kuTol && Y.umsatz <= Y.kuTol ? "Über der Grenze, aber unter der zweiten Grenze – mit dem Steuerberater klären" : "Über der Grenze – Umsatzsteuerpflicht mit dem Steuerberater klären"}</small></div>}

    <StbRSec open={open} onTog={tog} id="ctry" title={`${flagOf(cc)} Länderprofil ${ctryName(cc)}`} sub={`${C.formShort} · Stand ${new Date(C.at).toLocaleDateString("de-AT")}`}>
      <StbCountryInfo C={C} cc={cc} year={year} D={D} Y={Y} Yat={Yat} busy={busy} setBusy={setBusy} notify={notify} />
    </StbRSec>

    <StbRSec open={open} onTog={tog} id="exp" title="📤 Berichte exportieren" sub={`${selV.length} ausgewählt`}>
      <div className="stbrlist">{REPS.map(([k, ic, , d]) => (<div key={k} className="stbritem">
        <input type="checkbox" checked={sel.includes(k)} onChange={(e) => setSel(e.target.checked ? [...sel, k] : sel.filter((x) => x !== k))} aria-label={intlTitle(k, C) + " für ZIP auswählen"} />
        <span className="stbric">{ic}</span><div className="grow"><b>{intlTitle(k, C)}</b><small className="muted block">{k === "form" ? `${C.form} – ${d}` : d}</small></div>
        <div className="stbrfmts">{["pdf", "xlsx", "csv"].map((f) => <button key={f} className="btn sm" disabled={!!busy} onClick={() => dl(k, f)}>{busy === k + f ? "…" : { pdf: "PDF", xlsx: "Excel", csv: "CSV" }[f]}</button>)}<button className="btn sm stbprev" disabled={!!busy} title="Vorschau" aria-label={intlTitle(k, C) + " – Vorschau"} onClick={() => preview(k)}>{busy === k + "prev" ? "…" : <IcoEye />}</button></div>
      </div>))}</div>
      <div className="actions"><button className="btn primary" disabled={!selV.length || !!busy} onClick={zipAll}>{busy === "zip" ? "Wird erstellt …" : `📦 Ausgewählte als ZIP (${selV.length})`}</button>
        {two && <small className="muted">Beträge in Euro, zusätzlich in {C.currency} (Spalte „Betrag {C.currency}“)</small>}</div>
    </StbRSec>

    <StbRSec open={open} onTog={tog} id="ai" title={`🛡️ KI-Prüfung (${ctryName(cc)})`} sub={aiC ? "geprüft " + new Date(aiC.at).toLocaleDateString("de-AT") : ""}>
      <span hidden>{aiV}</span>
      <p className="muted small">Die KI prüft deine Jahreswerte mit Websuche nach dem Recht von {ctryName(cc)}: Zuordnung der Zeilen, Grenzen, Abschreibung und fehlende Belege.</p>
      <div className="actions"><button className="btn" disabled={!!busy} onClick={runCheck}>{busy === "ai" ? "⏳ KI prüft …" : aiC ? "🛡️ Neu prüfen" : "🛡️ Jetzt prüfen"}</button></div>
      {aiErr && <p className="red small">✕ {aiErr}</p>}
      {aiC && <StbAiFindings res={aiC.res} />}
    </StbRSec>

    <StbRSec open={open} onTog={tog} id="kz" title={`🧮 ${C.formShort} – ${C.lineWord === "Zeile" ? "Zeilen" : C.lineWord}`} sub={`${Y.used.length} Posten`}>
      <div className="stbkz">{Y.kzList.filter(([id]) => Y.byKz[id].n || id === C.special.revenue).map(([id, l, dir]) => (<React.Fragment key={id}>
        <button type="button" className={"stbkzr" + (kzOpen === id ? " open" : "")} onClick={() => setKzOpen(kzOpen === id ? null : id)}><span className="kz">{id}</span><span className="grow">{l}<small className="muted"> · {Y.byKz[id].n} Posten</small></span><b className={dir === "in" ? "pos" : ""}>{dir === "in" ? "" : "−"}{fmtMoney(Y.byKz[id].sum)}{two && <small className="muted block">{fmtLoc(Y, Y.byKz[id].sum)}</small>}</b></button>
        {kzOpen === id && <div className="stbkzl">{Y.byKz[id].lines.slice(0, 300).map((x) => <div key={x.id + x.date} className="stbkzi"><span>{fmtDate(x.date)}</span><span className="grow one">{x.partner || x.text || x.cat}<small className="muted"> · {x.src}{x.hasDoc ? "" : " · ohne Beleg"}</small></span><b>{fmtMoney(Math.abs(x.amount))}</b></div>)}</div>}
      </React.Fragment>))}
        <div className="stbkzr tot"><span className="kz" /><span className="grow">Gewinn / Verlust</span><b>{fmtMoney(Y.profit)}{two && <small className="muted block">{fmtLoc(Y, Y.profit)}</small>}</b></div>
        {R.allowance && <div className="stbkzr tot"><span className="kz" /><span className="grow">{R.allowance.label}</span><b>−{fmtMoney(Y.gfb)}</b></div>}</div>
    </StbRSec>

    <StbRSec open={open} onTog={tog} id="anl" title="🏷️ Anlagenverzeichnis & Abschreibung" sub={`${Y.anl.length} Anlagegüter · ${fmtMoney(Y.afaSum)}`}>
      {!Y.anl.length ? <p className="muted small">Keine Geräte mit Zuordnung „Firma“. In <button className="link" onClick={() => setTab?.("besitz")}>Besitz &amp; Garantie</button> ein Gerät auf „Firma“ stellen, dann erscheint es hier.</p>
        : <div className="stbanl">{Y.anl.map((x) => <div key={x.a.id} className="stbanli"><div className="grow"><b className="one">{x.a.name}</b><small className="muted block">{x.a.date ? fmtDate(x.a.date) : "kein Kaufdatum"} · {fmtMoney(astEur(x.a))}{x.a.dealer ? " · " + x.a.dealer : ""}</small></div>
          {x.gwg ? <span className="stpill st-paid">GWG – sofort</span> : <label className="stbnd">Nutzungsdauer<input inputMode="numeric" value={x.a.afaYears || ""} placeholder="Jahre" onChange={(e) => setAsset(x.a.id, { afaYears: e.target.value.replace(/\D/g, "").slice(0, 2) })} /></label>}
          <div className="stbanlv"><small className="muted">{year}</small><b>{x.missing ? "–" : fmtMoney(x.afa)}</b></div></div>)}</div>}
      <small className="muted">{R.gwg != null ? `Sofort absetzbar bis ${fmtMoney(R.gwg, C.currency)}${two && Y.fx ? ` (≈ ${fmtMoney(R.gwg / Y.fx)})` : ""}. ` : ""}Im Anschaffungsjahr: {{ half: "Halbjahresregel", month: "monatsgenau anteilig", full: "volles Jahr", none: "Abschreibung ab Folgejahr" }[R.afaFirstYear]}. Kaufbuchung unten bei „Zuordnung“ auf „nicht absetzen“ stellen, damit sie nicht doppelt zählt.</small>
    </StbRSec>

    <StbRSec open={open} onTog={tog} id="map" title={`🔗 Zuordnung Kategorien → ${C.lineWord === "Zeile" ? "Zeilen" : C.lineWord}`} sub={`${cats.length} Kategorien`}>
      <div className="stbmap">{cats.map((c) => <div key={c.key} className="stbmapr"><span className="grow">{c.inc ? "＋" : "−"} {c.cat}<small className="muted"> · {c.n}× · {fmtMoney(c.sum)}</small>{c.ai && <small className="aitag" title={c.ai.why || ""}>✨ KI{c.ai.why ? ": " + c.ai.why : ""}</small>}</span>
        <PSelect value={map[c.key] || c.kz} onChange={(e) => setMap({ ...map, [c.key]: e.target.value })}>{Y.kzList.filter((k) => (k[2] === "in") === c.inc).map(([id, l]) => <option key={id} value={id}>{id} · {l}</option>)}<option value={E1A_SKIP}>nicht absetzen / über Abschreibung / privat</option></PSelect></div>)}</div>
      {Object.keys(map).length > 0 && <button className="link" onClick={() => setMap({})}>Eigene Änderungen zurücksetzen (KI-Zuordnung)</button>}
    </StbRSec>

    {!!R.kmRate && <StbRSec open={open} onTog={tog} id="opt" title="⚙︎ Angaben für die Berechnung">
      <label className="switchrow"><span><b>{R.kmLabel || "Kilometerpauschale"} aus dem Fahrtenbuch</b><small className="muted block">{String(R.kmRate).replace(".", ",")} {C.currency}/km · {Y.trips.length} Fahrten, {Y.km.toLocaleString("de-AT")} km = {fmtMoney(Y.kmEur)}</small></span><input type="checkbox" className="switch" checked={opt.km !== false} onChange={(e) => setOpt({ ...opt, km: e.target.checked })} /></label>
    </StbRSec>}
    <p className="muted small">Vorbereitung für den Steuerberater nach den Regeln von {ctryName(cc)} laut KI-Websuche – keine Steuerberatung. Grundlage: Firmenbuchungen (Bank + Kassabuch) laut Zuordnung Firma/Privat.</p>
  </div>);
}
function StbReports(p) {
  const [cc, setCc] = useCountry(), [mode] = useLsState("stbAtMode", "app");
  const ai = cc !== "AT" || mode === "ki";
  return (<><CountryBar cc={cc} setCc={setCc} />{ai ? <StbReportsIntl key={cc} {...p} cc={cc} /> : <StbReportsAT {...p} />}</>);
}
/* Rücklage für andere Länder (bzw. Österreich im KI-Modus) */
const RLI_DEF = { trade: "ki", salary: "ki", salL: {}, paidTax: {}, paidSoc: {}, proj: true };
function rlComputeIntl(year, D, cfg, ai, cc) {
  const y = String(year), C = ctryProfile(cc, +y); if (!C) return { y, noProfile: true };
  const map = ls.get("stbKzMap:" + cc, {}), opt = ls.get("stbRepOptI", { km: true });
  const Y = stbYearDataIntl(y, D, opt, map, C), Yp = stbYearDataIntl(String(+y - 1), D, opt, map, C);
  const now = todayISO(), cur = now.slice(0, 4) === y, doy = cur ? Math.round((new Date(now) - new Date(y + "-01-01")) / 864e5) + 1 : 365;
  const f = cur && cfg.proj && doy >= 30 ? 365 / doy : 1, fx = ctryFx(C) || aiNum(ai?.fxEur, 1e-4, 1e7) || 1, ccy = C.currency;
  const socBooked = C.special.social ? Y.byKz[C.special.social]?.sum || 0 : 0;
  const P = r2e((Y.profit + socBooked) * f);
  const umsY = Y.umsatz, umsP = r2e(umsY * f), umsPrev = Yp.umsatz, kuL = Y.kuLimit, kuT = Y.kuTol || Y.kuLimit;
  const kuLevel = kuL == null ? "ok" : umsPrev > kuL ? "prev" : umsY > kuT ? "over" : umsY > kuL ? "tol" : umsY > kuL * 0.8 || umsP > kuL ? "warn" : "ok";
  const base0 = { y, C, Y, cur, f, fx, ccy, P, umsY, umsP, umsPrev, kuL, kuT, kuLevel, kuLabel: C.rules.smallLabel, profitY: Y.profit };
  const R = ai?.rules; if (!R) return { ...base0, needAi: true };
  const trade = cfg.trade !== "ki" ? cfg.trade : ai.trade || "betrieb", kShare = trade === "kapital" ? 1 : trade === "gemischt" ? aiNum(ai.kapitalShare, 0, 1) ?? 0.5 : 0;
  const PbL = Math.max(0, P * (1 - kShare)) * fx, PkL = Math.max(0, P * kShare) * fx;
  const mand = R.socialMandatory !== false, sRate = aiNum(R.socialRate, 0, 0.7) ?? 0, sMin = aiNum(R.socialMin, 0, 1e12) ?? 0, sMax = aiNum(R.socialMax, 1, 1e13) ?? Infinity;
  const socBase = mand && PbL > 0 ? Math.min(Math.max(PbL, sMin), sMax) : 0, socL = mand && PbL > 0 ? socBase * sRate + (aiNum(R.socialFixed, 0, 1e9) ?? 0) : 0;
  const b = Array.isArray(R.brackets) ? R.brackets : [];
  const brOk = b.length >= 1 && b.length <= 15 && b.every((x, i) => Array.isArray(x) && aiNum(x[1], 0, 0.8) != null && (x[0] == null ? i === b.length - 1 : aiNum(x[0], 1, 1e13) != null && (!i || x[0] > b[i - 1][0])));
  const br = brOk ? b.map(([h, t]) => [h ?? null, t]) : null;
  const salL = cfg.salary === "manuell" ? +String(cfg.salL?.[cc + ":" + y] || 0).replace(",", ".") || 0 : cfg.salary === "keine" ? 0 : aiNum(ai.salaryTaxable, 0, 1e13);
  const S = salL ?? 0, baseT = Math.max(0, PbL - (R.socialDeductible !== false ? socL : 0));
  const alR = aiNum(R.allowanceRate, 0, 0.5), alC = aiNum(R.allowanceCap, 1, 1e13), allow = alR ? Math.min(baseT, alC ?? baseT) * alR : 0, T = Math.max(0, baseT - allow);
  const taxBL = br ? rlTax(S + T, br) - rlTax(S, br) : 0, taxKL = PkL * (aiNum(R.capitalRate, 0, 0.7) ?? 0);
  const E = (v) => r2e(v / fx);
  const taxTotal = E(taxBL + taxKL), socTotal = E(socL);
  const pv = (o) => +String(o?.[cc + ":" + y] ?? "").replace(",", ".") || 0;
  const taxPaid = pv(cfg.paidTax), socPaid = pv(cfg.paidSoc);
  const taxOwed = r2e(Math.max(0, taxTotal - taxPaid)), socOwed = r2e(Math.max(0, socTotal - socPaid)), total = r2e(taxOwed + socOwed);
  return { ...base0, ai, R, br, trade, kShare, PbL, PkL, socBase, socL, socTotal, socPaid, socOwed, S, salNeed: salL == null, baseT, allow, T, taxBL, taxKL, taxTotal, taxPaid, taxOwed, total, monthly: r2e(total / 12), marg: br ? rlMarg(S + T, br) : null, sRate };
}
async function rlRunAiIntl(cc, year, D, cfg, r) {
  const y = String(year), cats = stbCatsOf(D, y).slice(0, 25);
  const data = { land: ctryName(cc), jahr: y, stand: todayISO(), waehrungProfil: r.ccy, kurs1EurProfil: r.fx, gewinnBisherEur: r.profitY, gewinnHochgerechnetEur: r.P, umsatzBisherEur: r.umsY,
    taetigkeit: ls.get("stbActivity", {}), beschreibung: ls.get("stbBizDesc", ""), kategorien: cats, gehalt: { modus: cfg.salary, eingaengeEur: rlSalaryData(D, y) } };
  const res = await stbAiCall({ mode: "reserve", intl: true, year: y, country: { code: cc, name: ctryName(cc) }, data });
  lsSetEv("rlAi", { ...ls.get("rlAi", {}), [cc + ":" + y]: { ...res, year: y } });
  return res;
}
function RlPanelIntl({ txs, accounts, docs, year: year0, compact = false, setTab, notify, cc }) {
  const [year, setYear] = useState(year0 || todayISO().slice(0, 4));
  const [cfg0] = useLsState("rlCfgI", {}), cfg = { ...RLI_DEF, ...cfg0 };
  const [aiMap] = useLsState("rlAi", {}), [allC] = useLsState("stbCtry", {}), [fxO] = useLsState("stbFx:" + cc, "");
  const D = useMemo(() => stbData(txs, accounts, docs), [txs, accounts, docs]);
  const ai = aiMap?.[cc + ":" + year] || null;
  const r = useMemo(() => { try { return rlComputeIntl(year, D, cfg, ai, cc); } catch (e) { console.error(e); return null; } }, [D, year, JSON.stringify(cfg), ai, allC, cc, fxO]);
  const [busy, setBusy] = useState(""), [err, setErr] = useState("");
  const setCfg = (p) => lsSetEv("rlCfgI", { ...RLI_DEF, ...ls.get("rlCfgI", {}), ...p });
  const name = `${flagOf(cc)} ${ctryName(cc)}`;
  if (!r) return <section className="tile"><p className="muted">Rücklage konnte nicht berechnet werden.</p></section>;
  if (compact) return (<section className="tile rlcard click" onClick={() => rlGo(setTab)}>
    <div className="tilehead"><b>💰 Rücklage {r.y}</b><small>{name}</small></div>
    {r.noProfile || r.needAi ? <small className="muted block">{r.noProfile ? "Noch keine Steuerregeln für dieses Land" : "Noch keine KI-Werte"} – im Steuerberater-Reiter unter „Rücklage“ abfragen.</small> : <>
      <div className="rlkpis sm"><div><small>Zurücklegen</small><b>{fmtMoney(r.total)}</b></div><div><small>Steuer</small><b>{fmtMoney(r.taxOwed)}</b></div><div><small>Sozialvers.</small><b>{fmtMoney(r.socOwed)}</b></div></div>
      <small className="muted block">≈ {fmtMoney(r.monthly)} pro Monat{r.ccy !== "EUR" ? ` · ${fmtMoney(r.total * r.fx, r.ccy)}` : ""}</small></>}
    {r.kuL != null && !r.noProfile && <RlKuBar r={r} small />}
  </section>);
  if (r.noProfile) return <StbCtryIntro cc={cc} year={year} D={D} busy={busy} setBusy={setBusy} notify={notify} />;
  const runAi = async () => { setBusy("ai"); setErr(""); try { await rlRunAiIntl(cc, year, D, cfg, r); notify?.("KI-Auswertung übernommen"); } catch (e) { setErr(e.message); } finally { setBusy(""); } };
  const years = [...new Set([todayISO().slice(0, 4), String(+todayISO().slice(0, 4) - 1), ...txs.map((t) => (t.date || "").slice(0, 4))])].filter(Boolean).sort().reverse().slice(0, 4);
  const row = (l, v, sub) => <div><span>{l}{sub && <small className="muted block">{sub}</small>}</span><b>{v}</b></div>;
  const pctTxt = (v) => String(+(v * 100).toFixed(2)).replace(".", ",") + " %";
  const two = r.ccy !== "EUR", Lc = (v) => fmtMoney(v, r.ccy), both = (eur) => fmtMoney(eur) + (two ? ` · ${Lc(eur * r.fx)}` : "");
  const R = r.R || {};
  return (<div className="rlpage">
    <div className="row stbtoolbar"><div className="chips">{years.map((y) => <button key={y} className={"chip" + (year === y ? " on" : "")} onClick={() => setYear(y)}>{y}</button>)}</div><span className="grow" />
      <button className="btn" disabled={!!busy} onClick={runAi}>{busy === "ai" ? "⏳ KI recherchiert …" : ai ? "🤖 KI neu auswerten" : "🤖 Steuersätze mit KI abfragen"}</button></div>
    {err && <p className="red small">✕ {err}</p>}
    {r.needAi && <div className="rlnote">Für die Rücklage braucht die App die Steuer- und Sozialversicherungssätze von {ctryName(cc)} für {year}. <button className="link" disabled={!!busy} onClick={runAi}>Jetzt mit KI abfragen</button></div>}
    {!r.needAi && <section className="tile">
      <div className="tilehead"><b>💰 Rücklage {r.y} · {name}</b><small>{r.cur && r.f > 1 ? `Stand ${fmtDate(todayISO())} · aufs Jahr hochgerechnet` : "Gesamtjahr"}</small></div>
      <div className="rlkpis"><div><small>Zurücklegen gesamt</small><b>{fmtMoney(r.total)}</b>{two && <small className="muted block">{Lc(r.total * r.fx)}</small>}</div><div><small>{R.taxLabel || "Einkommensteuer"}</small><b>{fmtMoney(r.taxOwed)}</b></div><div><small>{R.socialLabel || "Sozialversicherung"}</small><b>{fmtMoney(r.socOwed)}</b></div></div>
      <div className="rlrows">
        {row("Gewinn Firma bisher", both(r.profitY), "Einnahmen − Ausgaben laut Länderprofil")}
        {r.f > 1 && row("Gewinn hochgerechnet", both(r.P))}
        {row("Einordnung", RL_TRADE_TXT[r.trade] || r.trade, cfg.trade === "ki" ? ai?.tradeWhy || "" : "selbst gewählt")}
        {r.PbL > 0 && row(R.socialLabel || "Sozialversicherung", both(r.socTotal), R.socialMandatory === false ? "keine Pflicht laut KI" : `${pctTxt(r.sRate)} auf ${Lc(r.socBase)}${R.socialFixed ? " + " + Lc(R.socialFixed) + " fix" : ""}`)}
        {r.allow > 0 && row(R.allowanceLabel || "Freibetrag", "− " + Lc(r.allow))}
        {r.PbL > 0 && row("Einkommen aus Anstellung", r.salNeed ? "fehlt" : Lc(r.S), cfg.salary === "ki" ? ai?.salaryWhy || "KI-Schätzung" : cfg.salary === "keine" ? "keine Anstellung" : "selbst eingetragen")}
        {r.marg != null && r.PbL > 0 && row("Dein Grenzsteuersatz", pctTxt(r.marg))}
        {!r.br && <p className="red small">Steuertarif konnte nicht übernommen werden – bitte neu abfragen.</p>}
        {r.PbL > 0 && row(R.taxLabel || "Einkommensteuer", both(r.taxBL / r.fx), `auf ${Lc(r.T)} zusätzlich zum Gehalt`)}
        {r.PkL > 0 && row("Steuer auf Kapitalerträge", both(r.taxKL / r.fx), R.capitalRate != null ? pctTxt(R.capitalRate) : "")}
        {row("Schon bezahlt", fmtMoney(r.taxPaid + r.socPaid), "unten eintragen")}
      </div>
      {r.total > 0 && <div className="rlhint">➜ Empfehlung: <b>{fmtMoney(r.monthly)} pro Monat</b>{two ? ` (${Lc(r.monthly * r.fx)})` : ""} auf ein eigenes Sparkonto</div>}
      <small className="muted block">Schätzung mit KI-Werten für {ctryName(cc)} – keine Steuerberechnung. Maßgeblich sind Bescheid bzw. Steuerberater im Land.</small>
    </section>}
    {r.kuL != null && <section className="tile"><RlKuBar r={r} /></section>}
    {ai && <section className="tile">
      <div className="tilehead"><b>🤖 KI-Auswertung</b><small>{fmtStamp(ai.at)}</small></div>
      {(ai.notes || []).length > 0 && <ul className="rlnotes">{ai.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
      {(ai.sources || []).length > 0 && <div className="small muted">Quellen: {ai.sources.slice(0, 6).map((s, i) => <a key={i} href={s.url} target="_blank" rel="noreferrer">{s.title || s.url}{i < Math.min(5, ai.sources.length - 1) ? " · " : ""}</a>)}</div>}
    </section>}
    <section className="tile rlset">
      <div className="tilehead"><b>⚙︎ Einstellungen Rücklage</b></div>
      <label>Einkommen aus der Anstellung<PSelect value={cfg.salary} onChange={(e) => setCfg({ salary: e.target.value })}><option value="ki">🤖 KI schätzt aus den Gehaltseingängen</option><option value="manuell">✍️ Steuerpflichtiges Jahresgehalt eintragen</option><option value="keine">Kein Gehalt / keine Anstellung</option></PSelect></label>
      {cfg.salary === "manuell" && <label>Steuerpflichtiges Jahresgehalt {r.y} ({r.ccy})<input inputMode="decimal" value={cfg.salL?.[cc + ":" + r.y] ?? ""} onChange={(e) => setCfg({ salL: { ...cfg.salL, [cc + ":" + r.y]: e.target.value } })} /></label>}
      <label>Firmengewinn ist steuerlich<PSelect value={cfg.trade} onChange={(e) => setCfg({ trade: e.target.value })}>{RL_TRADE.map(([k, l]) => <option key={k} value={k}>{k === "kapital" ? "Kapitalerträge (Sondersatz)" : l}</option>)}</PSelect></label>
      <div className="rlgrid2">
        <label>Schon an die Steuer bezahlt {r.y} (€)<input inputMode="decimal" value={cfg.paidTax?.[cc + ":" + r.y] ?? ""} onChange={(e) => setCfg({ paidTax: { ...cfg.paidTax, [cc + ":" + r.y]: e.target.value } })} /></label>
        <label>Schon an die Sozialvers. bezahlt {r.y} (€)<input inputMode="decimal" value={cfg.paidSoc?.[cc + ":" + r.y] ?? ""} onChange={(e) => setCfg({ paidSoc: { ...cfg.paidSoc, [cc + ":" + r.y]: e.target.value } })} /></label>
      </div>
      <label className="check"><input type="checkbox" checked={cfg.proj} onChange={(e) => setCfg({ proj: e.target.checked })} /> Laufendes Jahr aufs Gesamtjahr hochrechnen</label>
      <RlShowToggles />
    </section>
  </div>);
}

function StbReportsAT({ D, notify, setTab, accounts, txs = [] }) {
  const thisY = todayISO().slice(0, 4);
  const years = [...new Set([thisY, String(+thisY - 1), ...D.rows.map((r) => r.t.date.slice(0, 4))])].sort().reverse().slice(0, 6);
  const [year, setYear] = useLsState("stbRepYear", String(+thisY - (+todayISO().slice(5, 7) <= 4 ? 1 : 0)));
  const [opt, setOpt] = useLsState("stbRepOpt", STB_REP_DEF);
  const [map, setMap] = useLsState("stbKzMap", {});
  const [sel, setSel] = useLsState("stbRepSel", STB_REP_PRE);
  const [open, setOpen] = useLsState("stbRepOpen", { act: true, exp: true, kzl: true, ai: true });
  const [kzOpen, setKzOpen] = useState(null), [busy, setBusy] = useState("");
  const [assetsV, setAssetsV] = useState(0);
  const O = { ...STB_REP_DEF, ...opt };
  const [actP] = useLsState("stbActivity", {}), prof = actP?.info?.profile?.reports || {};
  const [kvV, setKvV] = useState(0);
  useEffect(() => { const f = (e) => { if (/^(e1kv|stbKzAi|stbKanzlei)/.test(e.detail?.key || "")) setKvV((n) => n + 1); }; addEventListener("findocu-ls", f); return () => removeEventListener("findocu-ls", f); }, []);
  const Y = useMemo(() => ({ ...stbYearData(year, D, O, map), e1kv: e1kvData(year, txs, accounts || []) }), [year, D, JSON.stringify(O), map, assetsV, txs, kvV]);
  const hasBroker = Y.e1kv.depots.length > 0;
  // v0.99.33: Berichte passend zum Tätigkeitsprofil
  const repOk = (k) => k === "e1kv" ? (hasBroker || prof.e1kv === true) : k === "pausch" ? prof.pausch !== false : k === "waren" ? prof.waren !== false : k === "km" ? prof.km !== false : k === "anlagen" ? prof.anlagen !== false : (k === "e1a" || k === "journal") ? prof.e1a !== false : k === "umsatz" ? prof.ku !== false : true;
  const REPS = STB_REPORTS.filter((r) => repOk(r[0]));
  const hidden = STB_REPORTS.filter((r) => !repOk(r[0]));
  const selV = sel.filter((k) => REPS.some((r) => r[0] === k));
  const [zipCsv, setZipCsv] = useLsState("stbZipCsv", false);
  const co = { ...CO_DEFAULT, ...ls.get("company", {}) };
  const tag = (k) => `${STB_REPORTS.find((r) => r[0] === k)[2]} ${year}`.replace(/[\\/:*?"<>|–]/g, "-");
  const title = (k) => STB_REPORTS.find((r) => r[0] === k)[2];
  const preview = async (k) => { setBusy(k + "prev"); try { await openPdf(await stbReport(k, "pdf", Y, co), `${tag(k)}.pdf`, `${title(k)} ${year}`); } catch (e) { notify("Vorschau fehlgeschlagen: " + e.message); } finally { setBusy(""); } };
  const dl = async (k, fmt) => { if (!(await stbAiGate(Y, O, `${title(k)} (${fmt.toUpperCase()})`))) return; setBusy(k + fmt); try { saveBlob(await stbReport(k, fmt, Y, co), `${tag(k)}.${fmt}`); } catch (e) { notify("Export fehlgeschlagen: " + e.message); } finally { setBusy(""); } };
  const zipAll = async () => { if (!(await stbAiGate(Y, O, `${selV.length} Berichte als ZIP`))) return; setBusy("zip"); try { const files = []; for (const k of selV) { const r = REPS.find((x) => x[0] === k); if (!r) continue; for (const f of r[4].filter((f) => zipCsv || f !== "csv")) files.push({ name: `${String(STB_REPORTS.indexOf(r) + 1).padStart(2, "0")} ${tag(k)}.${f}`, data: await stbReport(k, f, Y, co) }); }
    saveBlob(await zipBlob(files), `Steuerberater Berichte ${fileSafe(co.name || "")} ${year}.zip`.replace(/\s+/g, " ")); notify(`${files.length} Dateien als ZIP erstellt`); } catch (e) { notify("Export fehlgeschlagen: " + e.message); } finally { setBusy(""); } };
  const tog = (k) => setOpen({ ...open, [k]: !open[k] });
  const cats = useMemo(() => { const m = new Map(); for (const l of Y.lines) if (l.mapKey) { const x = m.get(l.mapKey) || { key: l.mapKey, cat: l.cat, inc: l.amount > 0, n: 0, sum: 0, kz: map[l.mapKey] || aiKzOf(l.mapKey) || kzGuess(l.cat, "", "", l.amount > 0), ai: !map[l.mapKey] && ls.get("stbKzAi", {})[l.mapKey] }; x.n++; x.sum = r2e(x.sum + Math.abs(l.amount)); m.set(l.mapKey, x); } return [...m.values()].sort((a, b) => b.sum - a.sum); }, [Y, map]);
  const pct = Math.min(100, Math.round((Y.umsatz / Y.kuLimit) * 100));
  const setAsset = (id, patch) => { ls.set("assets", ls.get("assets", []).map((a) => (a.id === id ? { ...a, ...patch } : a))); setAssetsV((v) => v + 1); };
  return (<div className="stbrep">
    <div className="row stbrepbar"><div className="chips">{years.map((y) => <button key={y} className={"chip" + (year === y ? " on" : "")} onClick={() => setYear(y)}>{y}</button>)}</div></div>
    <div className="stbrkpis">
      <div><small className="muted">Betriebseinnahmen</small><b className="pos">{fmtMoney(Y.inc)}</b></div>
      <div><small className="muted">Betriebsausgaben</small><b className="neg">{fmtMoney(Y.out)}</b></div>
      <div><small className="muted">Gewinn</small><b>{fmtMoney(Y.profit)}</b></div>
      <div><small className="muted">Grundfreibetrag (KZ 9221)</small><b>{fmtMoney(Y.gfb)}</b></div>
    </div>
    <div className="stbku"><div className="row"><b>Kleinunternehmergrenze {year}</b><span className="grow" /><small className="muted">{fmtMoney(Y.umsatz)} von {fmtMoney(Y.kuLimit)}</small></div>
      <div className="stbkubar"><i style={{ width: pct + "%" }} className={pct >= 100 ? "over" : pct >= 85 ? "warn" : ""} /></div>
      <small className="muted">{Y.umsatz <= Y.kuLimit ? `Noch ${fmtMoney(Y.kuLimit - Y.umsatz)} bis zur Grenze (brutto)` : +year >= 2025 && Y.umsatz <= Y.kuLimit * 1.1 ? "Über der Grenze, aber innerhalb der 10-%-Toleranz – ab nächstem Jahr umsatzsteuerpflichtig" : "Über der Grenze – Umsatzsteuerpflicht mit dem Steuerberater klären"}</small></div>

    <StbRSec open={open} onTog={tog} id="act" title="💼 Deine Tätigkeit" sub={O.ai && O.ai.year === year ? "Werte von KI übernommen" : ""}>
      <StbActivity O={O} setOpt={setOpt} year={year} ctx={{ cats: cats.map((c) => ({ key: c.key, kategorie: c.cat, art: c.inc ? "Einnahme" : "Ausgabe", summe: c.sum })),
        secs: [...new Map(txs.filter((t) => t.kind === "broker" && (t.isin || t.security)).map((t) => [t.isin || t.security, { k: t.isin || t.security, name: t.security || t.isin }])).values()].slice(0, 80),
        depots: Y.e1kv.depots.length, depotIds: Y.e1kv.depots.map((d) => d.id), trips: Y.trips.length, umsatz: Y.umsatz }} />
    </StbRSec>

    <StbRSec open={open} onTog={tog} id="exp" title="📤 Berichte exportieren" sub={`${selV.length} ausgewählt`}>
      <div className="stbrlist">{REPS.map(([k, ic, t, d, fmts]) => (<div key={k} className="stbritem">
        <input type="checkbox" checked={sel.includes(k)} onChange={(e) => setSel(e.target.checked ? [...sel, k] : sel.filter((x) => x !== k))} aria-label={t + " für ZIP auswählen"} />
        <span className="stbric">{ic}</span><div className="grow"><b>{t}</b><small className="muted block">{d}</small></div>
        <div className="stbrfmts">{fmts.map((f) => <button key={f} className="btn sm" disabled={!!busy} onClick={() => dl(k, f)}>{busy === k + f ? "…" : { pdf: "PDF", xlsx: "Excel", csv: "CSV" }[f]}</button>)}{fmts.includes("pdf") && <button className="btn sm stbprev" disabled={!!busy} title="Vorschau" aria-label={title(k) + " – Vorschau"} onClick={() => preview(k)}>{busy === k + "prev" ? "…" : <IcoEye />}</button>}</div>
      </div>))}</div>
      <div className="actions"><button className="btn primary" disabled={!selV.length || !!busy} onClick={zipAll}>{busy === "zip" ? "Wird erstellt …" : `📦 Ausgewählte als ZIP (${selV.length})`}</button>
        <label className="check mini"><input type="checkbox" checked={zipCsv} onChange={(e) => setZipCsv(e.target.checked)} /> CSV-Dateien ins ZIP (sonst PDF + Excel)</label>
        {hidden.length > 0 && <small className="muted">Passend zu deiner Tätigkeit ausgeblendet: {hidden.map((r) => r[2]).join(", ")}</small>}
        <button className="link" onClick={() => setSel(sel.length === STB_REPORTS.length ? STB_REP_PRE : STB_REPORTS.map((r) => r[0]))}>{sel.length === STB_REPORTS.length ? "Standardauswahl" : "Alle auswählen"}</button></div>
    </StbRSec>

    <StbRSec open={open} onTog={tog} id="kzl" title="🏛️ Export für die Kanzlei-Software" sub="BMD · RZL · DATEV">
      <StbKanzlei Y={Y} O={O} co={co} notify={notify} accounts={accounts || []} />
    </StbRSec>

    <StbRSec open={open} onTog={tog} id="ai" title="🛡️ KI-Prüfung (österreichisches Steuerrecht)">
      <StbAiStatus Y={Y} O={O} />
    </StbRSec>

    {(hasBroker || prof.e1kv) && <StbRSec open={open} onTog={tog} id="e1kv" title="📈 Beilage E 1kv – Kapitalerträge" sub={`${Y.e1kv.depots.length} Depots`}>
      <StbE1kv txs={txs} accounts={accounts || []} year={year} />
    </StbRSec>}

    <StbRSec open={open} onTog={tog} id="kz" title="🧮 Beilage E 1a – Kennzahlen" sub={`${Y.used.length} Posten`}>
      <div className="stbkz">{E1A_KZ.filter(([kz]) => Y.byKz[kz]?.n || kz === "9040").map(([kz, l, dir]) => (<React.Fragment key={kz}>
        <button type="button" className={"stbkzr" + (kzOpen === kz ? " open" : "")} onClick={() => setKzOpen(kzOpen === kz ? null : kz)}><span className="kz">{kz}</span><span className="grow">{l}<small className="muted"> · {Y.byKz[kz].n} Posten</small></span><b className={dir === "in" ? "pos" : ""}>{dir === "in" ? "" : "−"}{fmtMoney(Y.byKz[kz].sum)}</b></button>
        {kzOpen === kz && <div className="stbkzl">{Y.byKz[kz].lines.slice(0, 300).map((x) => <div key={x.id + x.date} className="stbkzi"><span>{fmtDate(x.date)}</span><span className="grow one">{x.partner || x.text || x.cat}<small className="muted"> · {x.src}{x.hasDoc ? "" : " · ohne Beleg"}</small></span><b>{fmtMoney(Math.abs(x.amount))}</b></div>)}</div>}
      </React.Fragment>))}
        <div className="stbkzr tot"><span className="kz" /><span className="grow">Gewinn / Verlust</span><b>{fmtMoney(Y.profit)}</b></div>
        <div className="stbkzr tot"><span className="kz">9221</span><span className="grow">Grundfreibetrag 15 % (max. 4.950 €)</span><b>−{fmtMoney(Y.gfb)}</b></div></div>
    </StbRSec>

    <StbRSec open={open} onTog={tog} id="pausch" title="⚖️ Pauschalierungsvergleich" sub={Y.best ? "günstigste: " + Y.best.name.split(" ")[0] : ""}>
      <div className="stbvars">{Y.variants.map((v) => <div key={v.k} className={"stbvar" + (Y.best?.k === v.k ? " best" : "") + (v.ok ? "" : " no")}>
        <b>{v.name}</b><small className="muted block">{v.note || "alle tatsächlichen Betriebsausgaben laut Aufstellung"}</small>
        <div className="row"><span>Ausgaben</span><b>{fmtMoney(v.ba)}</b></div><div className="row"><span>Gewinn</span><b>{fmtMoney(v.gewinn)}</b></div><div className="row"><span>nach Grundfreibetrag</span><b>{fmtMoney(v.steuerbasis)}</b></div>
        {Y.best?.k === v.k && <span className="stpill st-paid">günstigste</span>}</div>)}</div>
      <small className="muted">Grobe Gegenüberstellung – Voraussetzungen, Sperrfristen und Pflichtversicherung mit dem Steuerberater klären.</small>
    </StbRSec>

    <StbRSec open={open} onTog={tog} id="anl" title="🏷️ Anlagenverzeichnis & AfA" sub={`${Y.anl.length} Anlagegüter · AfA ${fmtMoney(Y.afaSum)}`}>
      {!Y.anl.length ? <p className="muted small">Keine Geräte mit Zuordnung „Firma“. In <button className="link" onClick={() => setTab?.("besitz")}>Besitz &amp; Garantie</button> ein Gerät auf „Firma“ stellen, dann erscheint es hier.</p>
        : <div className="stbanl">{Y.anl.map((x) => <div key={x.a.id} className="stbanli"><div className="grow"><b className="one">{x.a.name}</b><small className="muted block">{x.a.date ? fmtDate(x.a.date) : "kein Kaufdatum"} · {fmtMoney(astEur(x.a))}{x.a.dealer ? " · " + x.a.dealer : ""}</small></div>
          {x.gwg ? <span className="stpill st-paid">GWG – sofort</span> : <label className="stbnd">Nutzungsdauer<input inputMode="numeric" value={x.a.afaYears || ""} placeholder="Jahre" onChange={(e) => setAsset(x.a.id, { afaYears: e.target.value.replace(/\D/g, "").slice(0, 2) })} /></label>}
          <div className="stbanlv"><small className="muted">AfA {year}</small><b>{x.missing ? "–" : fmtMoney(x.afa)}</b></div></div>)}</div>}
      <small className="muted">Geringwertige Wirtschaftsgüter bis 1.000 € werden sofort abgesetzt; sonst linear über die Nutzungsdauer, Halbjahres-AfA bei Anschaffung im 2. Halbjahr. Wird ein Anlagegut über AfA abgesetzt, die Kaufbuchung unten bei „Zuordnung“ auf „nicht absetzen“ stellen, damit es nicht doppelt zählt.</small>
    </StbRSec>

    <StbRSec open={open} onTog={tog} id="map" title="🔗 Zuordnung Kategorien → Kennzahlen" sub={`${cats.length} Kategorien`}>
      <div className="stbmap">{cats.map((c) => <div key={c.key} className="stbmapr"><span className="grow">{c.inc ? "＋" : "−"} {c.cat}<small className="muted"> · {c.n}× · {fmtMoney(c.sum)}</small>{c.ai && <small className="aitag" title={c.ai.why || ""}>✨ KI{c.ai.why ? ": " + c.ai.why : ""}</small>}</span>
        <PSelect value={map[c.key] || c.kz} onChange={(e) => setMap({ ...map, [c.key]: e.target.value })}>{E1A_KZ.filter((k) => (k[2] === "in") === c.inc).map(([kz, l]) => <option key={kz} value={kz}>{kz} · {l}</option>)}<option value={E1A_SKIP}>nicht absetzen / über AfA / privat</option></PSelect></div>)}</div>
      {Object.keys(map).length > 0 && <button className="link" onClick={() => setMap({})}>Eigene Änderungen zurücksetzen (KI-/automatische Zuordnung)</button>}
      {Object.keys(ls.get("stbKzAi", {})).length > 0 && <small className="muted">✨ = von der KI passend zu deiner Tätigkeit zugeordnet. Eine eigene Auswahl hat immer Vorrang.</small>}
    </StbRSec>

    <StbRSec open={open} onTog={tog} id="opt" title="⚙︎ Angaben für die Berechnung">
      <label className="switchrow"><span><b>Kleinunternehmer (umsatzsteuerbefreit)</b><small className="muted block">Bruttosystem – Beträge inkl. USt</small></span><input type="checkbox" className="switch" checked={O.ku} onChange={(e) => setOpt({ ...O, ku: e.target.checked, aiSet: { ...(O.aiSet || {}), ku: undefined } })} /></label>
      {O.aiSet?.ku !== undefined && <small className="aitag">✨ KI{O.aiSet.ku ? ": " + O.aiSet.ku : ""}</small>}
      <label className="switchrow"><span><b>Kilometergeld aus dem Fahrtenbuch</b><small className="muted block">Nur wenn das Fahrzeug nicht im Betriebsvermögen ist (sonst tatsächliche Kfz-Kosten)</small></span><input type="checkbox" className="switch" checked={O.km} onChange={(e) => setOpt({ ...O, km: e.target.checked, aiSet: { ...(O.aiSet || {}), km: undefined } })} /></label>
      {O.aiSet?.km !== undefined && <small className="aitag">✨ KI{O.aiSet.km ? ": " + O.aiSet.km : ""}</small>}
      <label>Arbeitsplatzpauschale<PSelect value={O.apl} onChange={(e) => setOpt({ ...O, apl: e.target.value, aiSet: { ...(O.aiSet || {}), apl: undefined } })}><option value="0">keine</option><option value="300">klein – 300 € (andere Arbeitsstätte vorhanden)</option><option value="1200">groß – 1.200 € (keine andere Arbeitsstätte)</option></PSelect></label>
      {O.aiSet?.apl !== undefined && <small className="aitag">✨ KI{O.aiSet.apl ? ": " + O.aiSet.apl : ""}</small>}
      <div className="actpick"><span className="grow"><small className="muted block">Art der Tätigkeit</small><b>{actP?.label || STB_KINDS.find((k) => k[0] === actP?.kind)?.[1] || "noch nicht gewählt"}</b>{actP?.det && Object.keys(actP.det).length ? <small className="muted block">{[CAP_OPTS.form.find((x) => x[0] === actP.det.form)?.[1], (actP.det.inst || []).map((k) => CAP_OPTS.inst.find((x) => x[0] === k)?.[1]).join(", "), CAP_OPTS.broker.find((x) => x[0] === actP.det.broker)?.[1]].filter(Boolean).join(" · ")}</small> : null}</span>
        <button className="link" onClick={() => { setOpen({ ...open, act: true }); setTimeout(() => document.querySelector(".actsearch input")?.focus(), 60); }}>Ändern</button></div>
      {(actP?.info?.profile?.capital || ACT_CATALOG.find((x) => x.id === actP?.cat)?.capital) ? <small className="muted">Pauschalierungen gelten nicht für Kapitaleinkünfte (Trading) – deshalb ausgeblendet.</small> : <>
      <label>Satz für die KU-Pauschalierung<PSelect value={O.kuType} onChange={(e) => setOpt({ ...O, kuType: e.target.value })}><option value="gewerbe">Gewerbe / Handwerk – 45 % (KU-Pauschalierung)</option><option value="dienst">Dienstleistung – 20 % (KU-Pauschalierung)</option></PSelect></label>
      <label className="switchrow"><span><b>Beratende/unterrichtende Tätigkeit</b><small className="muted block">Basispauschalierung dann 6 % statt 15 %</small></span><input type="checkbox" className="switch" checked={O.basis6} onChange={(e) => setOpt({ ...O, basis6: e.target.checked })} /></label>
      </>}
    </StbRSec>
    <p className="muted small">Vorbereitung für den Steuerberater nach österreichischem Recht (Stand 2026) – keine Steuerberatung. Grundlage: Firmenbuchungen (Bank + Kassabuch) laut Zuordnung Firma/Privat.</p>
  </div>);
}
let stbGateUi = null;
/* vor jedem Export: gültige Prüfung vorhanden → weiter, sonst Dialog */
async function stbAiGate(Y, O, what) {
  const c = stbAiCache(Y.yr), h = stbAiHash(Y, O);
  if (c?.hash === h && c.res && !(c.res.findings || []).some((f) => f.level === "error")) return true;
  if (!stbGateUi) return true;
  return new Promise((resolve) => stbGateUi({ Y, O, what, resolve }));
}
const AI_LVL = { error: ["⛔", "Fehler"], warn: ["⚠️", "Hinweis"], info: ["ℹ️", "Info"], ok: ["✅", "OK"] };
function StbAiFindings({ res }) {
  if (!res) return null;
  const f = (res.findings || []).slice().sort((a, b) => ["error", "warn", "info", "ok"].indexOf(a.level) - ["error", "warn", "info", "ok"].indexOf(b.level));
  return (<div className="aifind">
    {res.summary && <p className="aisum">{res.summary}</p>}
    {f.map((x, i) => <div key={i} className={"aif " + (x.level || "info")}><span>{AI_LVL[x.level]?.[0] || "ℹ️"}</span><div className="grow"><b>{x.title}</b>{x.area && <small className="muted"> · {x.area}</small>}
      {x.detail && <small className="block">{x.detail}</small>}{x.fix && <small className="block muted">→ {x.fix}</small>}
      {x.source && /^https?:/.test(x.source) && <a className="small" href={x.source} target="_blank" rel="noreferrer">Quelle</a>}</div></div>)}
    {!!res.rules?.length && <details className="airules"><summary>Geprüfte Werte ({res.rules.length})</summary>{res.rules.map((r, i) => <div key={i} className="row small"><span className="grow">{r.name}</span><b>{r.value}</b></div>)}</details>}
    {!!res.sources?.length && <details className="airules"><summary>Quellen ({res.sources.length})</summary>{res.sources.map((s, i) => <a key={i} className="small block one" href={s.url} target="_blank" rel="noreferrer">{s.title || s.url}</a>)}</details>}
  </div>);
}
function StbAiGateHost() {
  const [req, setReq] = useState(null), [st, setSt] = useState("choose"), [res, setRes] = useState(null), [err, setErr] = useState("");
  const [detail, setDetail] = useLsState("stbAiDetail", false);
  useEffect(() => { stbGateUi = (r) => { setReq(r); setRes(null); setErr(""); const c = stbAiCache(r.Y.yr); if (c?.res && c.hash === stbAiHash(r.Y, r.O)) { setRes(c.res); setSt("done"); } else setSt("choose"); }; return () => { stbGateUi = null; }; }, []);
  if (!req) return null;
  const close = (ok) => { req.resolve(!!ok); setReq(null); };
  const run = async () => {
    setSt("busy"); setErr("");
    try { const r = await stbAiCall({ mode: "check", year: req.Y.yr, detail, data: stbAiPayload(req.Y, req.O, detail) });
      ls.set("stbAi:" + req.Y.yr, { hash: stbAiHash(req.Y, req.O), detail, at: r.at || new Date().toISOString(), res: r }); window.dispatchEvent(new Event("findocu-stbai")); setRes(r); setSt("done");
    } catch (e) { setErr(e.message); setSt("error"); }
  };
  const errs = (res?.findings || []).filter((f) => f.level === "error").length, warns = (res?.findings || []).filter((f) => f.level === "warn").length;
  const exp = !!req.what;
  return (<Win id="stbaigate" onClose={() => close(false)} small defW={560}>
    <div className="panelhead"><b>🛡️ KI-Prüfung {req.Y.yr}</b><XBtn /></div>
    <div className="aigate">
      {st === "choose" && <>
        <p className="small">{exp ? <>Vor dem Export von <b>{req.what}</b> prüft die KI deine Werte</> : "Die KI prüft deine Werte"} nach dem aktuellen österreichischen Steuerrecht und recherchiert dazu im Internet (bmf.gv.at, usp.gv.at, wko.at …). Dauer ca. 20–60 Sekunden.</p>
        <small className="muted">Welche Daten darf die KI sehen?</small>
        <label className={"aiopt" + (!detail ? " on" : "")}><input type="radio" checked={!detail} onChange={() => setDetail(false)} /><span><b>Nur Summen &amp; Kategorien</b><small className="muted block">Keine Namen, IBANs oder Kundendaten – reicht für die Rechtsprüfung.</small></span></label>
        <label className={"aiopt" + (detail ? " on" : "")}><input type="radio" checked={detail} onChange={() => setDetail(true)} /><span><b>Auch einzelne Buchungen</b><small className="muted block">Genauere Prüfung einzelner Posten (bis 250 größte Buchungen, mit Partnername und Zweck).</small></span></label>
        <div className="actions"><button className="btn primary" onClick={run}>{exp ? "Prüfen & exportieren" : "Jetzt prüfen"}</button>{exp && <button className="link" onClick={() => close(true)}>Ohne Prüfung exportieren</button>}<button className="link" onClick={() => close(false)}>Abbrechen</button></div>
      </>}
      {st === "busy" && <div className="aibusy"><span className="spin" /> <span>Recherchiere aktuelles Steuerrecht und prüfe deine Werte …</span></div>}
      {st === "error" && <><p className="warn small">KI-Prüfung nicht möglich: {err}</p>
        <div className="actions"><button className="btn" onClick={run}>Erneut versuchen</button>{exp && <button className="link" onClick={() => close(true)}>Ohne Prüfung exportieren</button>}<button className="link" onClick={() => close(false)}>Abbrechen</button></div></>}
      {st === "done" && <>
        <div className={"aihead " + (errs ? "error" : warns ? "warn" : "ok")}>{errs ? `⛔ ${errs} Fehler` : warns ? `⚠️ ${warns} Hinweis${warns === 1 ? "" : "e"}` : "✅ Keine Beanstandungen"}<small className="muted"> · geprüft {res?.at ? new Date(res.at).toLocaleString("de-AT", { dateStyle: "short", timeStyle: "short" }) : ""}</small></div>
        <StbAiFindings res={res} />
        <small className="muted block">KI-Einschätzung mit Websuche – keine Steuerberatung. Im Zweifel mit dem Steuerberater klären.</small>
        <div className="actions">{exp ? <><button className="btn primary" onClick={() => close(true)}>{errs ? "Trotzdem exportieren" : "Exportieren"}</button><button className="link" onClick={() => close(false)}>Erst korrigieren</button></> : <button className="btn" onClick={() => close(false)}>Schließen</button>}
          <button className="link" onClick={() => setSt("choose")}>Neu prüfen</button></div>
      </>}
    </div>
  </Win>);
}
function StbActivity({ O, setOpt, year, ctx = {} }) {
  const [act, setAct] = useLsState("stbActivity", { kind: "", text: ls.get("stbBizDesc", ""), info: null });
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const info = act.info;
  // v0.99.33: Suchfeld mit eingebauter Liste + KI-Recherche
  const [q, setQ] = useState(act.label || ""), [sOpen, setSOpen] = useState(false), sRef = useRef(null);
  const hits = useMemo(() => actSearch(q), [q]);
  const cat = ACT_CATALOG.find((a) => a.id === act.cat), isCap = !!(cat?.capital || info?.profile?.capital);
  const det = act.det || {};
  useEffect(() => { if (!sOpen) return; const out = (e) => { if (!sRef.current?.contains(e.target)) setSOpen(false); }; document.addEventListener("pointerdown", out); return () => document.removeEventListener("pointerdown", out); }, [sOpen]);
  const pick = (a) => { const n = a ? { ...act, cat: a.id, label: a.name, kind: a.kind, info: null } : { ...act, cat: "", label: q.trim(), kind: "andere", text: act.text || q.trim(), info: null }; setAct(n); setQ(n.label); setSOpen(false); if (!(a?.capital)) run(n); };
  const tried = useRef({});
  useEffect(() => { if (!act.info || busy || tried.current[year]) return; if (O.ai && O.ai.year === year) return; tried.current[year] = true; const t = setTimeout(() => run(), 400); return () => clearTimeout(t); }, [year]);
  const detTxt = (d) => [d.form && CAP_OPTS.form.find((x) => x[0] === d.form)?.[1], (d.inst || []).map((k) => CAP_OPTS.inst.find((x) => x[0] === k)?.[1]).join(", "), d.broker && CAP_OPTS.broker.find((x) => x[0] === d.broker)?.[1]].filter(Boolean).join(" · ");
  const run = async (a0) => {
    const A = a0 && a0.cat !== undefined ? a0 : act;
    if (!A.label && !A.kind && !A.text?.trim()) return setErr("Bitte Tätigkeit suchen oder beschreiben");
    setBusy(true); setErr("");
    try { const r = await stbAiCall({ mode: "activity", year, kind: A.label || STB_KINDS.find((k) => k[0] === A.kind)?.[1] || "", activity: A.text, details: detTxt(A.det || {}),
        ctx: { cats: ctx.cats || [], secs: (ctx.secs || []).map((x) => x.name), depots: ctx.depots || 0, trips: ctx.trips || 0, umsatz: ctx.umsatz || 0 } });
      // 1) Kategorien → Kennzahlen
      if (r.kzMap && typeof r.kzMap === "object") { const m = {}; for (const [k, v] of Object.entries(r.kzMap)) { const kz = String(v?.kz ?? v ?? "").trim(); if ((ctx.cats || []).some((c) => c.key === k) && E1A_OK(kz)) m[k] = { kz, why: String(v?.why || "").slice(0, 80) }; } lsSetEv("stbKzAi", m); }
      // 2) Wertpapierklassen
      if (r.secClasses && typeof r.secClasses === "object") { const m = {}; for (const [n, c] of Object.entries(r.secClasses)) { const x = (ctx.secs || []).find((s2) => s2.name === n || s2.k === n); if (x && E1KV_CLS.some(([k]) => k === c)) m[x.k] = c; } lsSetEv("e1kvClassAi", m); }
      // 3) Kontenplan (nur wenn nicht selbst angepasst)
      if (r.konten && typeof r.konten === "object") { const cur = ls.get("stbKanzlei", {}); if (!cur.konten || cur.aiKonten) { const k = {}; for (const [kz, kt] of Object.entries(r.konten)) if (KZ_KONTO_DEF[kz] && /^\d{4}$/.test(String(kt).trim())) k[kz] = String(kt).trim(); if (Object.keys(k).length) lsSetEv("stbKanzlei", { ...cur, konten: k, aiKonten: true }); } }
      // 4) Depots Inland/Ausland (nur ohne eigene Einstellung)
      const st = r.settings || {};
      if (st.depots === "ausland" || st.depots === "inland") { const dep = ls.get("e1kvDepot", {}); let ch = false; for (const id of ctx.depotIds || []) if (!dep[id]) { dep[id] = st.depots; ch = true; } if (ch) lsSetEv("e1kvDepot", dep); }
      setAct((a) => ({ ...a, ...A, info: r }));
      const ai = { basisRate: aiNum(r.basisRate, 0.01, 0.3), basisMax: aiNum(r.basisMax, 1000, 500000), basisLimit: aiNum(r.basisLimit, 10000, 5e6), kuRate: aiNum(r.kuRate, 0.05, 0.6), kuMax: aiNum(r.kuMax, 1000, 100000), kuLimit: aiNum(r.kuLimit, 20000, 500000), kuTolerance: aiNum(r.kuTolerance, 20000, 600000), year };
      // 5) Schalter (Kleinunternehmer, Kilometergeld, Arbeitsplatzpauschale)
      const why = st.why || {}, aiSet = {};
      const n = { ...O, kuType: r.kuType === "dienst" ? "dienst" : r.kuType === "gewerbe" ? "gewerbe" : O.kuType, basis6: typeof r.basis6 === "boolean" ? r.basis6 : O.basis6, ai };
      if (typeof st.ku === "boolean") { n.ku = st.ku; aiSet.ku = why.ku || ""; }
      if (typeof st.km === "boolean") { n.km = st.km; aiSet.km = why.km || ""; }
      if (["0", "300", "1200"].includes(String(st.apl))) { n.apl = String(st.apl); aiSet.apl = why.apl || ""; }
      if (st.depots) aiSet.depots = why.depots || "";
      setOpt({ ...n, aiSet });
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (<>
    <div className="grid2">
      <div className="actsearch" ref={sRef}><label>Art der Tätigkeit<input value={q} placeholder="Suchen, z. B. Trading, Elektriker, Onlineshop …" onFocus={() => setSOpen(true)} onChange={(e) => { setQ(e.target.value); setSOpen(true); }} onKeyDown={(e) => { if (e.key === "Escape") setSOpen(false); if (e.key === "Enter") { e.preventDefault(); hits[0] && norm(hits[0].name).includes(norm(q)) ? pick(hits[0]) : q.trim() && pick(null); } }} /></label>
        {sOpen && <div className="addrsug actsug" role="listbox">
          {hits.map((a) => <button type="button" key={a.id} onClick={() => pick(a)}><b>{a.name}</b><small className="muted">{a.sub}</small></button>)}
          {q.trim().length > 1 && <button type="button" className="actai" onClick={() => pick(null)}><b>✨ „{q.trim()}“ mit KI im Internet recherchieren</b><small className="muted">nach aktuellem österreichischem Recht</small></button>}
          <MenuCancel onClick={() => setSOpen(false)} />
        </div>}
      </div>
      <label>Beschreibung (eigene Worte)<input value={act.text || ""} placeholder="z. B. Elektroinstallationen für Private, Material vom Großhandel" onChange={(e) => setAct({ ...act, text: e.target.value })} /></label>
    </div>
    {isCap && <div className="capq">
      <small className="muted">Für Trading braucht die KI noch ein paar Angaben:</small>
      <div className="chips">{CAP_OPTS.form.map(([k, l]) => <button key={k} type="button" className={"chip" + (det.form === k ? " on" : "")} onClick={() => setAct({ ...act, det: { ...det, form: k } })}>{l}</button>)}</div>
      <div className="chips">{CAP_OPTS.inst.map(([k, l]) => { const on = (det.inst || []).includes(k); return <button key={k} type="button" className={"chip" + (on ? " on" : "")} onClick={() => setAct({ ...act, det: { ...det, inst: on ? det.inst.filter((x) => x !== k) : [...(det.inst || []), k] } })}>{l}</button>; })}</div>
      <div className="chips">{CAP_OPTS.broker.map(([k, l]) => <button key={k} type="button" className={"chip" + (det.broker === k ? " on" : "")} onClick={() => setAct({ ...act, det: { ...det, broker: k } })}>{l}</button>)}</div>
    </div>}
    <div className="actions"><button className="btn" disabled={busy} onClick={() => run()}>{busy ? "Recherchiere im Internet …" : info ? "🔎 Erneut mit KI prüfen" : "🔎 Mit KI prüfen & Werte übernehmen"}</button>{err && <small className="red">{err}</small>}</div>
    {info && <div className="aiact">
      <b>{info.activity || "Tätigkeit"}</b><small className="muted"> · KI-Ergebnis vom {info.at ? fmtDate(info.at.slice(0, 10)) : "–"}</small>
      <div className="aiacg">
        {info.incomeType && <span><small className="muted">Einkunftsart</small>{info.incomeType}</span>}
        {info.socialInsurance && <span><small className="muted">Sozialversicherung</small>{info.socialInsurance}</span>}
        {aiNum(info.basisRate, 0, 1) != null && <span><small className="muted">Basispauschalierung</small>{String(+(info.basisRate * 100).toFixed(1)).replace(".", ",")} %{info.basisMax ? ` (max. ${fmtMoney(info.basisMax)})` : ""}</span>}
        {aiNum(info.kuRate, 0, 1) != null && <span><small className="muted">KU-Pauschalierung</small>{Math.round(info.kuRate * 100)} %{info.kuMax ? ` (max. ${fmtMoney(info.kuMax)})` : ""}</span>}
        {info.kuLimit && <span><small className="muted">Kleinunternehmergrenze</small>{fmtMoney(info.kuLimit)}{info.kuTolerance ? ` · Toleranz ${fmtMoney(info.kuTolerance)}` : ""}</span>}
      </div>
      {!!info.branchPausch?.filter((b) => b?.name).length && <div className="small"><b>Branchenpauschalierung:</b> {info.branchPausch.filter((b) => b?.name).map((b) => `${b.name}${b.info ? " – " + b.info : ""}`).join(" · ")}</div>}
      {info.profile && <div className="aiprof">
        {!!info.profile.forms?.length && <div><small className="muted">Formulare</small><b>{info.profile.forms.join(", ")}</b></div>}
        {info.profile.taxRate && <div><small className="muted">Steuersatz</small><span>{info.profile.taxRate}</span></div>}
        {info.profile.license && <div><small className="muted">Gewerbe / Konzession</small><span>{info.profile.license}</span></div>}
        {info.profile.deductible && <div><small className="muted">Absetzbar</small><span>{info.profile.deductible}</span></div>}
        {!!info.profile.deadlines?.length && <div><small className="muted">Fristen</small><span>{info.profile.deadlines.join(" · ")}</span></div>}
        {!!info.profile.openQuestions?.length && <div className="aiopen"><small className="muted">Mit dem Steuerberater klären</small><span>{info.profile.openQuestions.map((x, i) => <span key={i} className="block">⚠ {x}</span>)}</span></div>}
      </div>}
      {!!info.notes?.length && <ul className="small ainotes">{info.notes.slice(0, 5).map((n, i) => <li key={i}>{n}</li>)}</ul>}
      {!!info.sources?.length && <details className="airules"><summary>Quellen ({info.sources.length})</summary>{info.sources.map((s, i) => <a key={i} className="small block one" href={s.url} target="_blank" rel="noreferrer">{s.title || s.url}</a>)}</details>}
      {(() => { const n1 = Object.keys(ls.get("stbKzAi", {})).length, n2 = Object.keys(ls.get("e1kvClassAi", {})).length, k = ls.get("stbKanzlei", {}).aiKonten; return (n1 || n2 || k || O.aiSet) ? <small className="aitag block">✨ Von der KI eingestellt: {[n1 && `${n1} Kategorien → Kennzahlen`, n2 && `${n2} Wertpapierklassen`, k && "Kontenplan BMD/DATEV", O.aiSet && Object.keys(O.aiSet).filter((x) => O.aiSet[x] !== undefined).length && "Angaben (Kleinunternehmer, km-Geld, Arbeitsplatz, Depots)"].filter(Boolean).join(" · ")}</small> : null; })()}
      <small className="muted block">Übernommen in die Berichte{info.profile?.reports ? " – unpassende Berichte werden ausgeblendet" : ""}. KI-Recherche – keine Steuerberatung.</small>
      {O.ai && <button className="link small" onClick={() => setOpt({ ...O, ai: null })}>Eingebaute Standardwerte verwenden</button>}
    </div>}
  </>);
}
/* ---------- Kanzlei-Exporte (BMD, DATEV/RZL, Belege) ---------- */
const KZ_KONTO_DEF = { "9040": "4000", "9090": "4800", "9100": "5010", "9110": "5800", "9120": "6000", "9150": "7200", "9160": "7340", "9170": "7320", "9180": "7400", "9190": "7500", "9200": "7650", "9220": "8280", "9225": "7780", "9230": "7790" };
const STB_KZL_DEF = { berater: "", mandant: "", bank: "2800", kassa: "2700", privat: "9600", accKonto: {}, konten: {} };
const stbKzl = () => { const x = ls.get("stbKanzlei", {}); return { ...STB_KZL_DEF, ...x, konten: { ...KZ_KONTO_DEF, ...(x.konten || {}) }, accKonto: { ...(x.accKonto || {}) } }; };
const cp1252 = (s) => { const out = []; for (const ch of s) { const c = ch.codePointAt(0); if (c < 128 || (c >= 160 && c < 256)) out.push(c); else { const i = WIN_ANSI_EXTRA.indexOf(ch); const map = [0x80, 0x82, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8a, 0x8b, 0x8c, 0x8e, 0x91, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0x9b, 0x9c, 0x9e, 0x9f]; out.push(i >= 0 ? map[i] : 63); } } return new Uint8Array(out); };
const ansiCsv = (lines) => new Blob([cp1252(lines.join("\r\n") + "\r\n")], { type: "text/csv;charset=windows-1252" });
const deAmt = (v) => Math.abs(v).toFixed(2).replace(".", ",");
const q = (s) => `"${String(s ?? "").replace(/"/g, '""').replace(/[\r\n;]+/g, " ")}"`;
// Buchungszeilen für den Export (ohne automatische Posten wie AfA/km-Geld/Pauschalen)
function stbExportRows(Y) {
  const k = stbKzl(), yy = Y.yr.slice(2); let n = 0;
  return Y.lines.filter((l) => !l.auto && (l.kz !== E1A_SKIP || (l.kassa && /Privat/.test(l.cat)))).map((l) => {
    const konto = l.kz === E1A_SKIP ? k.privat : k.konten[l.kz] || k.konten["9230"];
    const gkonto = l.kassa ? k.kassa : (l.accId && k.accKonto[l.accId]) || k.bank;
    n++;
    return { ...l, konto, gkonto, belegnr: (l.kassa ? "K" : "B") + yy + String(n).padStart(4, "0"), sh: l.amount < 0 ? "S" : "H", sym: l.kassa ? "KA" : "BK" };
  });
}
function datevCsv(Y) {
  const k = stbKzl(), rows = stbExportRows(Y), now = new Date(), ts = now.toISOString().replace(/\D/g, "").slice(0, 17);
  const head1 = ["\"EXTF\"", 700, 21, "\"Buchungsstapel\"", 12, ts, "", "\"FD\"", "\"FinDocu\"", "\"\"", k.berater || 1001, k.mandant || 1, Y.yr + "0101", 4, Y.yr + "0101", Y.yr + "1231", q(`FinDocu EAR ${Y.yr}`), "\"\"", 1, 0, 0, "\"EUR\"", "", "\"\"", "", "", "\"\"", "", "", "\"\"", "\"\""].join(";");
  const head2 = "Umsatz (ohne Soll/Haben-Kz);Soll/Haben-Kennzeichen;WKZ Umsatz;Kurs;Basis-Umsatz;WKZ Basis-Umsatz;Konto;Gegenkonto (ohne BU-Schlüssel);BU-Schlüssel;Belegdatum;Belegfeld 1;Belegfeld 2;Skonto;Buchungstext";
  const lines = rows.map((r) => [deAmt(r.amount), q(r.sh), q("EUR"), "", "", "", r.konto, r.gkonto, "", r.date.slice(8, 10) + r.date.slice(5, 7), q(r.belegnr), "", "", q((r.partner || r.text || r.cat).slice(0, 60))].join(";"));
  return ansiCsv([head1, head2, ...lines]);
}
function bmdCsv(Y) {
  const rows = stbExportRows(Y), d = (iso) => iso.split("-").reverse().join(".");
  const head = "satzart;konto;gkonto;belegnr;belegdat;buchdat;buchsymbol;buchcode;betrag;prozent;steuer;steuercode;text;extbelegnr";
  return ansiCsv([head, ...rows.map((r) => ["0", r.konto, r.gkonto, r.belegnr, d(r.date), d(r.date), r.sym, r.sh === "S" ? "1" : "2", deAmt(r.amount), "0", "0,00", "", q(((r.partner ? r.partner + " " : "") + (r.text || r.cat)).slice(0, 80)), q(r.beleg || "")].join(";"))]);
}
const STB_BL_HEAD = ["Belegnr.", "Datum", "Konto", "Gegenkonto", "S/H", "Betrag €", "Partner", "Text", "KZ", "Beleg-Datei"];
async function belegeZip(Y, onStep) {
  const rows = stbExportRows(Y), files = [], list = [];
  for (const r of rows) {
    let fn = "";
    if (r.docId) { onStep?.(`Beleg ${r.belegnr} …`); const b = await db.getFile(r.docId).catch(() => null);
      if (b) { const ext = b.type === "application/pdf" ? "pdf" : (b.type.split("/")[1] || "jpg").replace("jpeg", "jpg"); fn = `${r.belegnr} ${r.date} ${fileSafe(r.partner || r.cat).slice(0, 40)}.${ext}`; files.push({ name: "Belege/" + fn, data: b }); } }
    list.push([r.belegnr, r.date, r.konto, r.gkonto, r.sh, r.amount, r.partner || "", r.text || "", r.kz === E1A_SKIP ? "–" : r.kz, fn || (r.hasDoc ? r.beleg || "Papierbeleg" : "FEHLT")]);
  }
  files.unshift({ name: "Belegliste.csv", data: csvBlob(STB_BL_HEAD, list) }, { name: "Belegliste.xlsx", data: xlsxBlob([{ name: "Belege", head: STB_BL_HEAD, rows: list }]) });
  return zipBlob(files);
}
const STB_KZL_EXP = [
  ["bmd", "BMD NTCS", "Buchungsimport-CSV (Satzart 0) für BMD – häufigste Kanzlei-Software in Österreich", "csv"],
  ["datev", "DATEV-Format (auch RZL)", "EXTF-Buchungsstapel; RZL und BMD (DATEV-Schnittstelle) lesen dieses Format ein", "csv"],
  ["belege", "Belege + Belegliste", "Alle Belege benannt nach Belegnummer, dazu Belegliste (Excel/CSV) – passt zu den Buchungsdateien", "zip"],
  ["alle", "Alles zusammen", "BMD + DATEV + Belege + Jahresbericht in einer ZIP-Datei", "zip"]];
async function stbKanzleiFile(k, Y, co, onStep) {
  const base = `${fileSafe(co.name || "Firma")} ${Y.yr}`;
  if (k === "bmd") return [{ name: `BMD Buchungsimport ${base}.csv`, data: bmdCsv(Y) }];
  if (k === "datev") return [{ name: `EXTF_Buchungsstapel_${Y.yr}.csv`, data: datevCsv(Y) }];
  if (k === "belege") return [{ name: `Belege ${base}.zip`, data: await belegeZip(Y, onStep) }];
  const files = [{ name: `BMD Buchungsimport ${base}.csv`, data: bmdCsv(Y) }, { name: `EXTF_Buchungsstapel_${Y.yr}.csv`, data: datevCsv(Y) },
    { name: `Jahresbericht ${Y.yr}.pdf`, data: await stbReport("gesamt", "pdf", Y, co) }, { name: `E1a Kennzahlen ${Y.yr}.xlsx`, data: await stbReport("e1a", "xlsx", Y, co) }];
  const bz = await belegeZip(Y, onStep); files.push({ name: `Belege ${base}.zip`, data: bz });
  return [{ name: `Kanzlei-Export ${base}.zip`, data: await zipBlob(files) }];
}
function StbKanzlei({ Y, O, co, notify, accounts }) {
  const [cfg, setCfg] = useLsState("stbKanzlei", {});
  const K = { ...STB_KZL_DEF, ...cfg, konten: { ...KZ_KONTO_DEF, ...(cfg.konten || {}) }, accKonto: { ...(cfg.accKonto || {}) } };
  const [busy, setBusy] = useState(""), [showK, setShowK] = useState(false);
  const rows = useMemo(() => stbExportRows(Y), [Y, JSON.stringify(cfg)]);
  const skipped = Y.lines.filter((l) => !l.auto && l.kz === E1A_SKIP && !(l.kassa && /Privat/.test(l.cat))).length;
  const accIds = [...new Set(Y.lines.filter((l) => l.accId).map((l) => l.accId))];
  const go = async (k, label) => {
    if (!(await stbAiGate(Y, O, label))) return;
    setBusy(k); try { for (const f of await stbKanzleiFile(k, Y, co, (s) => setBusy(k + ":" + s))) saveBlob(f.data, f.name); notify(`${label} erstellt`); } catch (e) { notify("Export fehlgeschlagen: " + e.message); } finally { setBusy(""); }
  };
  return (<>
    <div className="stbrlist">{STB_KZL_EXP.map(([k, t, d, f]) => <div key={k} className="stbritem"><span className="stbric">{{ bmd: "🟦", datev: "🟩", belege: "🗂️", alle: "📦" }[k]}</span>
      <div className="grow"><b>{t}</b><small className="muted block">{d}</small></div>
      <div className="stbrfmts"><button className={"btn sm" + (k === "alle" ? " primary" : "")} disabled={!!busy} onClick={() => go(k, t)}>{busy.startsWith(k) ? (busy.split(":")[1] || "…") : f.toUpperCase()}</button></div></div>)}</div>
    <small className="muted">{rows.length} Buchungen · Gegenkonto Bank {K.bank}, Kassa {K.kassa}{skipped ? ` · ${skipped} Buchungen mit „nicht absetzen“ sind nicht enthalten (z. B. Anlagenkauf – bitte separat übergeben)` : ""}. Automatische Posten (AfA, Kilometergeld, Pauschalen) stehen im Jahresbericht, nicht im Buchungsexport.</small>
    <button className="link" onClick={() => setShowK(!showK)}>{showK ? "▾" : "▸"} Kontenplan &amp; Kanzlei-Daten</button>
    {showK && <div className="stbkzlcfg">
      <div className="grid2"><label>DATEV Beraternummer<input inputMode="numeric" value={K.berater} placeholder="vom Steuerberater" onChange={(e) => setCfg({ ...cfg, berater: e.target.value.replace(/\D/g, "") })} /></label>
        <label>DATEV Mandantennummer<input inputMode="numeric" value={K.mandant} placeholder="vom Steuerberater" onChange={(e) => setCfg({ ...cfg, mandant: e.target.value.replace(/\D/g, "") })} /></label></div>
      <div className="grid3"><label>Bank<input value={K.bank} onChange={(e) => setCfg({ ...cfg, bank: e.target.value })} /></label><label>Kassa<input value={K.kassa} onChange={(e) => setCfg({ ...cfg, kassa: e.target.value })} /></label><label>Privat<input value={K.privat} onChange={(e) => setCfg({ ...cfg, privat: e.target.value })} /></label></div>
      {accIds.length > 1 && <><small className="muted">Eigenes Konto je Bankkonto (leer = {K.bank})</small>
        <div className="grid3">{accIds.map((id) => <label key={id}>{accounts.find((a) => a.id === id)?.name || "Konto"}<input value={K.accKonto[id] || ""} placeholder={K.bank} onChange={(e) => setCfg({ ...cfg, accKonto: { ...K.accKonto, [id]: e.target.value } })} /></label>)}</div></>}
      <small className="muted">Sachkonto je E1a-Kennzahl (Vorschlag nach dem österreichischen Einheitskontenrahmen – mit deinem Steuerberater abstimmen)</small>
      <div className="stbkzk">{E1A_KZ.filter(([kz]) => KZ_KONTO_DEF[kz]).map(([kz, l]) => <label key={kz}><span><b>{kz}</b> {l}</span><input value={K.konten[kz]} onChange={(e) => setCfg({ ...cfg, aiKonten: false, konten: { ...K.konten, [kz]: e.target.value } })} /></label>)}</div>
      {cfg.aiKonten && <small className="aitag">✨ Sachkonten von der KI passend zu deiner Tätigkeit vorgeschlagen – eigene Änderungen haben Vorrang</small>}
      {(cfg.konten || cfg.bank) && <button className="link small" onClick={() => setCfg({ berater: cfg.berater, mandant: cfg.mandant })}>Kontenplan zurücksetzen</button>}
    </div>}
  </>);
}
function StbAiStatus({ Y, O }) {
  const [, bump] = useState(0);
  useEffect(() => { const f = () => bump((n) => n + 1); window.addEventListener("findocu-stbai", f); return () => window.removeEventListener("findocu-stbai", f); }, []);
  const c = stbAiCache(Y.yr), fresh = c && c.hash === stbAiHash(Y, O), f = c?.res?.findings || [];
  const errs = f.filter((x) => x.level === "error").length, warns = f.filter((x) => x.level === "warn").length;
  return (<>
    <div className={"aihead " + (!c ? "" : errs ? "error" : warns ? "warn" : "ok")}>{!c ? "Noch nicht geprüft" : `${errs ? `⛔ ${errs} Fehler` : warns ? `⚠️ ${warns} Hinweis${warns === 1 ? "" : "e"}` : "✅ Keine Beanstandungen"}`}
      {c && <small className="muted"> · {new Date(c.at).toLocaleString("de-AT", { dateStyle: "short", timeStyle: "short" })}{c.detail ? " · mit Einzelbuchungen" : " · nur Summen"}{fresh ? "" : " · Zahlen haben sich seither geändert"}</small>}</div>
    {c && <StbAiFindings res={c.res} />}
    <div className="actions"><button className="btn" onClick={() => stbGateUi?.({ Y, O, what: "", resolve: () => bump((n) => n + 1) })}>{c ? "Neu prüfen" : "🛡️ Jetzt prüfen"}</button></div>
    <small className="muted">Läuft automatisch vor jedem Export – neu geprüft wird nur, wenn sich die Zahlen geändert haben.</small>
  </>);
}
/* ======================= v0.99.33: Tätigkeitssuche + E 1kv (Kapitalerträge aus Depots) ======================= */
// eingebaute Liste häufiger Tätigkeiten in Österreich (Auswahl → KI recherchiert das genaue Profil)
const ACT_CATALOG = [
  ["trading", "Trading auf eigene Rechnung", "Aktien, ETFs, Futures, CFDs, Optionen, Forex", "kuenstler,trading,daytrading,börse,aktien,futures,cfd,optionen,forex,devisen,wertpapier,depot,broker,trader", "andere", true],
  ["krypto", "Krypto-Trading / Krypto-Investments", "Bitcoin, Ethereum, Staking", "krypto,crypto,bitcoin,btc,eth,coin,token,staking,mining", "andere", true],
  ["prop", "Prop-Trading (Funded Account)", "Auszahlungen von Prop-Firmen", "prop,funded,challenge,ftmo,apex,topstep", "andere", true],
  ["vermoegen", "Vermögensverwaltung für Kunden", "Konzession nötig (WAG/FMA)", "vermögensberatung,vermögensverwaltung,finanzberater,anlageberatung", "freiberuf", false],
  ["handel", "Handel mit Waren", "Handelsgewerbe (freies Gewerbe)", "handel,händler,verkauf,waren,import,export,großhandel", "handel", false],
  ["ecom", "Online-Handel / E-Commerce", "Onlineshop, Amazon, eBay, Etsy", "online,shop,ecommerce,amazon,ebay,etsy,dropshipping,versandhandel", "handel", false],
  ["elektro", "Elektrotechnik", "reglementiertes Gewerbe", "elektro,elektriker,elektroinstallation,photovoltaik,pv", "gewerbe", false],
  ["installateur", "Installateur (Gas, Wasser, Heizung)", "reglementiertes Gewerbe", "installateur,sanitär,heizung,klima,gas,wasser", "gewerbe", false],
  ["bau", "Bau- und Baunebengewerbe", "Maurer, Trockenbau, Fliesen, Maler", "bau,maurer,trockenbau,fliesen,maler,anstreicher,bodenleger", "gewerbe", false],
  ["kfz", "Kfz-Technik / Werkstatt", "reglementiertes Gewerbe", "kfz,auto,werkstatt,mechaniker,reifen", "gewerbe", false],
  ["tischler", "Tischler / Holzbau", "reglementiertes Gewerbe", "tischler,schreiner,holz,zimmerei", "gewerbe", false],
  ["friseur", "Friseur / Kosmetik / Fußpflege", "reglementiertes Gewerbe", "friseur,kosmetik,nagel,fußpflege,massage", "dienst", false],
  ["gastro", "Gastronomie / Imbiss / Catering", "Gastgewerbe, Gastgewerbepauschalierung", "gastro,restaurant,imbiss,catering,café,bar,lokal", "gewerbe", false],
  ["transport", "Transport / Taxi / Kurier", "Konzession für Güter-/Personenbeförderung", "transport,taxi,kurier,lieferdienst,spedition,umzug", "dienst", false],
  ["reinigung", "Reinigung / Hausbetreuung", "Denkmal-, Fassaden- und Gebäudereinigung", "reinigung,putzen,hausbetreuung,hausmeister,winterdienst", "dienst", false],
  ["it", "IT-Dienstleistung / Softwareentwicklung", "freies Gewerbe Dienstleistungen in der IT", "it,software,programmierer,entwickler,app,web,edv,computer,dev", "dienst", false],
  ["design", "Grafik- / Webdesign", "freies Gewerbe", "grafik,design,webdesign,ux,logo", "dienst", false],
  ["marketing", "Werbung / Social Media / Marketing", "Werbeagentur", "marketing,werbung,social,influencer,content,seo", "dienst", false],
  ["influencer", "Influencer / Content Creator / YouTube", "Werbeeinnahmen, Kooperationen", "influencer,youtube,tiktok,instagram,creator,streamer,twitch", "dienst", false],
  ["fotograf", "Fotografie / Video", "Berufsfotograf (reglementiert) oder Pressefotograf", "foto,fotograf,video,film,drohne", "dienst", false],
  ["berater", "Unternehmensberatung / Coaching", "Basispauschalierung 6 % möglich", "berater,beratung,consulting,coach,coaching,trainer", "freiberuf", false],
  ["vortrag", "Vortragende / Lehrende / Nachhilfe", "neue Selbständige, 6 % Pauschalierung", "vortrag,lehrer,nachhilfe,kurs,schulung,trainer,dozent", "vortrag", false],
  ["schriftsteller", "Schriftsteller / Journalist / Übersetzer", "freiberuflich, Basispauschalierung 6 %", "autor,schriftsteller,journalist,übersetzer,texter,blogger", "kuenstler", false],
  ["kuenstler", "Künstler / Musiker", "freiberuflich, Künstler-Sozialversicherungsfonds", "künstler,musiker,maler,dj,band,bildhauer", "kuenstler", false],
  ["arzt", "Ärztin / Arzt", "freier Beruf, Ärztekammer", "arzt,ärztin,ordination,wahlarzt", "freiberuf", false],
  ["therapie", "Psychotherapie / Physiotherapie / Gesundheitsberufe", "freier Beruf / neue Selbständige", "therapie,therapeut,physio,psycho,ergo,logo,hebamme,pflege", "freiberuf", false],
  ["anwalt", "Rechtsanwalt / Notar / Steuerberater", "freier Beruf mit Kammer", "anwalt,notar,steuerberater,wirtschaftsprüfer", "freiberuf", false],
  ["architekt", "Architekt / Ziviltechniker / Ingenieurbüro", "Kammer bzw. reglementiert", "architekt,ziviltechniker,ingenieur,planer,statiker", "freiberuf", false],
  ["vermietung", "Vermietung (Wohnungen, Airbnb)", "Einkünfte aus Vermietung und Verpachtung", "vermietung,vermieten,airbnb,wohnung,miete,ferienwohnung", "andere", false],
  ["landwirtschaft", "Land- und Forstwirtschaft", "LuF-Pauschalierung", "landwirt,bauer,forst,landwirtschaft,imker,wein", "land_forst", false],
  ["pflege", "24-Stunden-Betreuung / Personenbetreuung", "freies Gewerbe Personenbetreuung", "24h,betreuung,personenbetreuung,pflegekraft", "dienst", false],
  ["handelsvertreter", "Handelsvertreter", "Handelsvertreterpauschalierung", "handelsvertreter,vertreter,außendienst,provision", "gewerbe", false],
  ["makler", "Immobilienmakler / Versicherungsmakler", "reglementiertes Gewerbe", "makler,immobilien,versicherung,vermittlung", "gewerbe", false],
  ["sport", "Sportler / Trainer", "Sportlerpauschalierung möglich", "sport,sportler,fitness,personal trainer,yoga", "dienst", false],
  ["hausverwaltung", "Hausverwaltung / Facility Management", "Immobilientreuhänder", "hausverwaltung,facility,verwaltung", "dienst", false]
].map(([id, name, sub, kw, kind, capital]) => ({ id, name, sub, kw: kw.split(","), kind, capital }));
const actSearch = (q) => { const n = norm(q).trim(); if (!n) return ACT_CATALOG.slice(0, 8);
  return ACT_CATALOG.map((a) => ({ a, s: (norm(a.name).includes(n) ? 3 : 0) + a.kw.filter((k) => norm(k).startsWith(n) || n.split(/\s+/).some((w) => w.length > 2 && norm(k).startsWith(w))).length + (norm(a.sub).includes(n) ? 1 : 0) }))
    .filter((x) => x.s > 0).sort((x, y) => y.s - x.s).slice(0, 8).map((x) => x.a); };
const CAP_OPTS = { form: [["eu", "Einzelunternehmen / privat"], ["gmbh", "GmbH"]], inst: [["aktien", "Aktien/ETFs"], ["futures", "Futures"], ["cfd", "CFDs"], ["optionen", "Optionen"], ["forex", "Forex"], ["krypto", "Krypto"]], broker: [["ausland", "Broker im Ausland"], ["inland", "Österreichische Bank (KESt-Abzug)"]] };
function StbE1kv({ txs, accounts, year }) {
  const [dep, setDep] = useLsState("e1kvDepot", {}), [cls, setCls] = useLsState("e1kvClass", {});
  const K = useMemo(() => e1kvData(year, txs, accounts), [year, txs, accounts, JSON.stringify(dep), JSON.stringify(cls)]);
  const secs = useMemo(() => { const m = new Map(); for (const t of txs) if (t.kind === "broker" && (t.isin || t.security) && t.date.startsWith(year)) { const k = t.isin || t.security; if (!m.has(k)) m.set(k, { k, name: t.security || t.isin, guess: e1kvGuess(t) }); } return [...m.values()]; }, [txs, year]);
  if (!K.depots.length) return <p className="muted small">Keine Depots mit Buchungen. Importiere die Jahresauszüge deiner Broker in den Konten (Depot) – dann wird hier die E 1kv berechnet.</p>;
  return (<>
    <div className="stbrkpis"><div><small className="muted">Saldo 27,5 %-Topf</small><b className={K.pot >= 0 ? "pos" : "neg"}>{fmtMoney(K.pot)}</b></div><div><small className="muted">Quellensteuer anrechenbar</small><b>{fmtMoney(K.kz["998"])}</b></div><div><small className="muted">geschätzte Steuer</small><b>{fmtMoney(K.tax)}</b></div><div><small className="muted">Buchungen {year}</small><b>{K.count}</b></div></div>
    <div className="stbkz">{E1KV_KZ.filter(([k]) => K.kz[k]).map(([k, l]) => <div key={k} className="stbkzr tot" style={{ fontWeight: 400 }}><span className="kz">{k}</span><span className="grow">{l}</span><b>{fmtMoney(K.kz[k])}</b></div>)}
      {!E1KV_KZ.some(([k]) => K.kz[k]) && <small className="muted">Keine Werte für {year}.</small>}</div>
    {K.nv.length > 0 && <p className="small warn">⚠ {K.nv.length} Abrechnungen aus nicht verbrieften Derivaten (CFDs/Futures): ohne KESt-Abzug gilt grundsätzlich der Tarif, laut VwGH-Rechtsprechung ist 27,5 % möglich – unbedingt mit dem Steuerberater klären.</p>}
    {K.warn.length > 0 && <details className="airules"><summary>{K.warn.length} Hinweise (z. B. fehlende Käufe)</summary>{K.warn.slice(0, 30).map((w, i) => <div key={i} className="small">{w}</div>)}</details>}
    <small className="muted">Depots – automatischer KESt-Abzug?</small>
    <div className="stbmap">{K.depots.map((d) => <div key={d.id} className="stbmapr"><span className="grow">{d.name}</span>
      <PSelect value={d.mode} onChange={(e) => setDep({ ...dep, [d.id]: e.target.value })}><option value="ausland">Ausland / ohne KESt-Abzug → E 1kv</option><option value="inland">Inland, KESt wird abgezogen (endbesteuert)</option></PSelect></div>)}</div>
    {secs.length > 0 && <details className="airules"><summary>Wertpapier-Klassen ({secs.length}) – automatisch erkannt, bei Bedarf ändern</summary>
      <div className="stbmap">{secs.map((s) => <div key={s.k} className="stbmapr"><span className="grow one">{s.name}</span>
        <PSelect value={cls[s.k] || ls.get("e1kvClassAi", {})[s.k] || s.guess} onChange={(e) => setCls({ ...cls, [s.k]: e.target.value })}>{E1KV_CLS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</PSelect></div>)}</div></details>}
    <small className="muted">Gleitender Durchschnittspreis, Spesen nicht abzugsfähig, Quellensteuer max. 15 % anrechenbar. Ausschüttungsgleiche Erträge (KZ 937) thesaurierender Fonds sind nicht berechnet.</small>
  </>);
}
const STB_TABS = [["monate", "🚦", "Monate"], ["ruecklage", "💰", "Rücklage"], ["auszuege", "📄", "Kontoauszüge"], ["pruefen", "🔎", "Prüfen"], ["fragen", "❓", "Klärungsliste"], ["berichte", "📑", "Berichte"], ["paket", "📦", "Paket"], ["setup", "⚙︎", "Einstellungen"]];
const stmtNeeded = (a, need) => (need[a.id] != null ? !!need[a.id] : a.use === "firma" || a.use === "gemischt");
function stbMonth(m, D, need, X = null) {
  const rows = D.rows.filter((r) => r.t.date.startsWith(m));
  const accs = [...new Set(rows.map((r) => r.t.accountId))].map((id) => D.accMap.get(id)).filter((a) => a && !["cash", "broker"].includes(a.kind));
  const stm = accs.map((a) => ({ a, need: stmtNeeded(a, need), doc: D.stmts.find((d) => d.stmt.accountId === a.id && (d.stmt.months || []).includes(m)) })).filter((x) => x.need || x.doc);
  const noBeleg = rows.filter((r) => r.scope === "firma" && r.t.amount < 0 && !r.t.docId && !r.transfer);
  const unklar = rows.filter((r) => r.scope === "unklar" && !r.transfer);
  const asks = rows.filter((r) => r.t.ask && r.t.ask.state !== "geklärt");
  const missStmt = stm.filter((s) => s.need && !s.doc);
  const firma = rows.filter((r) => r.scope === "firma" && !r.transfer);
  // v0.99.43: Belege ohne Buchung · Ausgangsrechnungen · Kassabuch
  const inM = (d) => (d || "").startsWith(m);
  const docsNoTx = X ? X.docs.filter((d) => !d.deletedAt && d.scope === "firma" && d.direction === "ausgabe" && d.docType !== "Kontoauszug" && !d.stmt && inM(d.documentDate || d.createdAt) && !X.linked.has(d.id) && !X.okDocs[d.id]) : [];
  const invM = X ? X.inv.filter((x) => x.kind === "rechnung" && inM(x.date) && !["entwurf", "storniert"].includes(invState(x))) : [];
  const invOpen = invM.filter((x) => ["offen", "überfällig"].includes(invState(x)));
  const invLate = invOpen.filter((x) => invState(x) === "überfällig" && !(x.reminders || []).length);
  const kE = X ? X.kassa.entries.filter((e) => inM(e.date)) : [];
  const kNoBeleg = kE.filter((e) => !e.beleg && !e.eigen && !e.docId && !e.stornoBy && !/^Storno/.test(e.text || ""));
  const kNeg = X ? X.kassa.kassen.some((k) => { const n = kbRun(X.kassa.entries, k).neg; return n && inM(n.date); }) : false;
  const checks = [...stm.map((s) => !s.need || !!s.doc), !noBeleg.length, !unklar.length, ...(asks.length ? [false] : []), !docsNoTx.length, ...(invM.length ? [!invLate.length] : []), ...(kE.length ? [!kNoBeleg.length && !kNeg] : [])];
  const issues = missStmt.length + noBeleg.length + unklar.length + asks.length + docsNoTx.length + invLate.length + kNoBeleg.length + (kNeg ? 1 : 0);
  return { m, rows, stm, noBeleg, unklar, asks, missStmt, firma, issues, docsNoTx, invM, invOpen, invLate, kE, kNoBeleg, kNeg, nChk: checks.length, nOk: checks.filter(Boolean).length, inc: firma.filter((r) => r.biz > 0).reduce((s, r) => s + r.biz, 0), out: firma.filter((r) => r.biz < 0).reduce((s, r) => s - r.biz, 0) };
}   // in App gesetzt: { withFile(file, cb) } – Zuschneiden/Verbessern eines Fotos
function StbItemsWin({ req, x, docs, txs, updateTx, openTx, onOpenDoc, onClose, setTab }) {
  const [beleg, setBeleg] = useState(null), kbFile = useRef(null), [kbFor, setKbFor] = useState(null), [pv, setPv] = useState(null);
  const kind = req.kind, title = { beleg: "Firmenausgaben ohne Beleg", unklar: "Privat/Firma unklar", asks: "Offene Fragen an den Steuerberater", inv: "Ausgangsrechnungen", kassa: "Kassabuch" }[kind];
  const txRow = (r, extra) => (<div key={r.t.id} className="sbrow click" onClick={() => openTx?.(r.t)}>
    <span className="grow"><b className="one">{r.t.counterparty || r.t.purpose || "Buchung"}</b><small className="muted block one">{fmtDate(r.t.date)}{r.t.purpose && r.t.counterparty ? " · " + r.t.purpose : ""}{r.t.category ? " · " + r.t.category : ""}</small></span>
    <b className={r.t.amount < 0 ? "neg" : "pos"}>{fmtMoney(r.t.amount)}</b>{extra}</div>);
  const st = (f) => (e) => { e.stopPropagation(); f(); };
  const co = { ...CO_DEFAULT, ...ls.get("company", {}) };
  const kbSet = (e, id) => lsSetEv("kassaEntries", ls.get("kassaEntries", []).map((y) => (y.id === e.id ? { ...y, docId: id } : y)));
  const invL = [...(x.invLate || []), ...(x.invOpen || []).filter((i) => !(x.invLate || []).includes(i))];
  return createPortal(<Win id="stbitems" onClose={onClose} small defW={600} stay>
    <div className="panelhead"><b className="clamp">{title} · {monthLabel(req.m)}</b><XBtn /></div>
    <div className="sblist">
      {kind === "beleg" && x.noBeleg.map((r) => txRow(r, <button className="btn sm bzbtn" onClick={st(() => setBeleg({ t: r.t, cp: r.t.counterparty, purpose: r.t.purpose, date: r.t.date, amount: r.t.amount }))}>📎 Beleg zuordnen</button>))}
      {kind === "unklar" && x.unklar.map((r) => txRow(r, <span className="seg sm" onClick={(e) => e.stopPropagation()}><button onClick={() => updateTx({ ...r.t, scope: "firma", scopeSrc: undefined })}>🏢 Firma</button><button onClick={() => updateTx({ ...r.t, scope: "privat", scopeSrc: undefined })}>👤 Privat</button></span>))}
      {kind === "asks" && x.asks.map((r) => txRow(r, <small className="muted">{r.t.ask?.q || ""}</small>))}
      {kind === "inv" && invL.map((i) => (<div key={i.id} className="sbrow click" onClick={async () => openPdf(await buildInvoicePdf(i, co), invFileName(i), "", i.customer?.email)}>
        <span className="grow"><b className="one">{i.number} · {i.customer?.name || "Kunde"}</b><small className="muted block one">{fmtDate(i.date)} · fällig {fmtDate(invDueEff(i))}{(i.reminders || []).length ? ` · ${remindName(i.reminders.length - 1)} versendet` : ""}</small></span>
        <b>{fmtInv(i)}</b>{(x.invLate || []).includes(i) ? <span className="stpill st-over">überfällig</span> : <span className="stpill st-open">offen</span>}</div>))}
      {kind === "kassa" && x.kE.filter((e) => !e.stornoBy && !e.stornoOf).map((e) => { const d = e.docId && docs.find((y) => y.id === e.docId);
        return (<div key={e.id} className="sbrow"><span className="grow"><b className="one">{e.text}</b><small className="muted block one">{kbNo(e)} · {fmtDate(e.date)} · {e.cat}{!d && !e.beleg && !e.eigen ? " · Beleg fehlt" : ""}</small></span>
          <b className={e.kind === "ein" ? "pos" : "neg"}>{(e.kind === "ein" ? "+" : "−") + fmtMoney(e.amount)}</b>
          {d ? <button className="iconbtn" title="Beleg ansehen" onClick={() => setPv(d)}><IcoEye /></button> : !e.beleg && !e.eigen && <button className="btn sm" onClick={() => { setKbFor(e); kbFile.current?.click(); }}>📎 Beleg</button>}</div>); })}
    </div>
    <div className="actions">
      {kind === "inv" && <button className="link" onClick={() => { onClose(); setTab?.("mahnungen"); }}>Zu den Mahnungen ›</button>}
      {kind === "kassa" && <button className="link" onClick={() => { onClose(); setTab?.("kassa"); }}>Kassabuch öffnen ›</button>}
    </div>
    <input ref={kbFile} type="file" accept="image/*,application/pdf" hidden onChange={async (ev) => { const f = ev.target.files[0]; ev.target.value = ""; if (!f || !kbFor || !fileUi) return; const ids = await fileUi.add(f, { stay: true, receipt: true }); if (ids?.[0]) kbSet(kbFor, ids[0]); }} />
    {beleg && <StmtBelegWin r={beleg} docs={docs} txs={txs} onClose={() => setBeleg(null)} onOpenDoc={onOpenDoc} />}
    {pv && createPortal(<Win id="docprev" onClose={() => setPv(null)} dirty={false} className="docprevwin" fitDoc={pv}>
      <div className="panelhead"><b className="clamp">{pv.title}</b><XBtn /></div><SidePreview d={pv} noPrint /></Win>, document.querySelector(".app") || document.body)}
  </Win>, document.querySelector(".app") || document.body);
}
function StbPage({ txs, accounts, docs, saveDoc, updateTx, updateTxs, importTxs, getTxs, categories, token, notify, setTab, onOpen, openTx, setAccounts, only, stmtFromDocs }) {
  const mob = useMobileBeta();
  const [sec0, setSec] = useLsState("stbSec", "monate");
  const sec = only || sec0;
  const [accF, setAccF] = useLsState("stmtAccF", ""), [stmBusy, setStmBusy] = useState("");
  const thisYear = todayISO().slice(0, 4);
  const [year, setYear] = useState(thisYear);
  const [done, setDone] = useLsState("stbDone", {});
  const [need, setNeed] = useLsState("stbStmtNeed", {});
  const [bizDesc, setBizDesc] = useLsState("stbBizDesc", "");
  const [stbMail, setStbMail] = useLsState("stbMail", "");
  const [stmtOpen, setStmtOpen] = useState(null), [impFiles, setImpFiles] = useState([]);
  const [filt, setFilt] = useState({ m: todayISO().slice(0, 4), kind: "offen" });
  const fileRef = useRef();
  const D = useMemo(() => stbData(txs, accounts, docs), [txs, accounts, docs]);
  const years = [...new Set([thisYear, ...txs.map((t) => t.date.slice(0, 4))])].sort().reverse().slice(0, 6);
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`).filter((m) => m <= todayISO().slice(0, 7)).reverse();
  const [invList] = useLsState("invoices", []);
  const kassa = useKassa();
  const [okDocs, setOkDocs] = useLsState("stbNoTxOk", {});
  const [nbMonth, setNbMonth] = useState(null), [items, setItems] = useState(null);
  const [mOpen, setMOpen] = useLsState("stbMonOpen", {});
  const linked = useMemo(() => new Set([...txs.map((t) => t.docId), ...kassa.entries.map((e) => e.docId)].filter(Boolean)), [txs, kassa.entries]);
  const M = useMemo(() => months.map((m) => stbMonth(m, D, need, { docs, inv: invList, kassa, linked, okDocs })), [D, year, need, docs, invList, kassa.entries, kassa.kassen, linked, okDocs]);
  const sendMonth = (m) => { lsSetEv("stbPer", m); setSec("paket"); };
  const openAsks = D.rows.filter((r) => r.t.ask && r.t.ask.state !== "geklärt");
  const goCheck = (m, kind) => { setFilt({ m, kind }); setSec("pruefen"); };
  const curStmt = stmtOpen && docs.find((d) => d.id === stmtOpen);

  const head = (
    <div className="anahead stbhead">
      {!only && <div className="chips anaaccs">{STB_TABS.map(([k, i, l]) => <button key={k} className={"chip" + (sec === k ? " on" : "")} onClick={() => setSec(k)}>{i} {l}{k === "fragen" && openAsks.length ? <span className="cnt">{openAsks.length}</span> : null}</button>)}</div>}
      {["monate", "auszuege"].includes(sec) && <div className="chips">{years.map((y) => <button key={y} className={"chip" + (year === y ? " on" : "")} onClick={() => setYear(y)}>{y}</button>)}</div>}
    </div>
  );
  // v0.99.49: denselben Kontoauszug nicht doppelt einlesen (spart auch die KI)
  const addStmtFiles = async (l) => {
    const keep = [], mode = dupCfgGet().stmtMode;
    for (const f of l) { const h = await sha256Hex(f), ex = mode !== "keep" ? dupByHash([h]) : null; f.__hash = h;
      if (!ex) { keep.push(f); continue; }
      const act = mode === "skip" ? "skip" : (await dupCtx.ask({ kind: "stmt", name: f.name, existing: ex })).act;
      if (act === "keep") keep.push(f); else { if (act === "open") (ex.stmt ? setStmtOpen(ex.id) : onOpen?.(ex.id)); notify?.(`${f.name}: schon vorhanden – übersprungen`); } }
    if (keep.length) setImpFiles(keep);
  };
  const uploadInput = <input ref={fileRef} type="file" accept="application/pdf,image/*" multiple hidden onChange={(e) => { const l = [...e.target.files]; e.target.value = ""; if (l.length) addStmtFiles(l); }} />;
  const upload = (<>
    {uploadInput}
    <button className="btn primary" onClick={() => fileRef.current.click()}>＋ Kontoauszug hochladen</button>
  </>);

  /* ---------- 3 Monatsabschluss-Ampel ---------- */
  /* v0.99.54: Monatsansicht wählbar – Karten · Liste · Tabelle · Zeitleiste · Jahr · Nur Offene (Einstellungen → Design) */
  const [monView, setMonView] = useLsState("stbMonView", "karten");
  const [selM, setSelM] = useState(null), [mShowRest, setMShowRest] = useState(false);
  const mInfo = (x) => { const any = x.rows.length || x.docsNoTx.length || x.invM.length || x.kE.length;
    const st = done[x.m] ? "done" : !any ? "empty" : x.missStmt.length ? "bad" : x.issues ? "warn" : "ok";
    const label = { done: "abgeschlossen ✓", empty: "keine Buchungen", bad: x.missStmt.length === 1 ? "Auszug fehlt" : `${x.missStmt.length} Auszüge fehlen`, warn: `${x.issues} offen`, ok: "bereit ✓" }[st];
    return { any, st, label, pill: { done: "st-paid", ok: "st-paid", bad: "st-over", warn: "st-open", empty: "st-draft" }[st] }; };
  const mBody = (x) => { const { any } = mInfo(x); return (<>
            {any > 0 && <div className="stbprog" title={`${x.nOk} von ${x.nChk} Punkten erledigt`}><span className="stbtrack"><i style={{ width: `${x.nChk ? Math.round(x.nOk / x.nChk * 100) : 0}%` }} /></span><small className="muted">{x.nOk} von {x.nChk} erledigt</small></div>}
            {any > 0 && <div className="stbchecks">
              {x.stm.map(({ a, need, doc }) => (
                <div key={a.id} className="stbcheck">{doc ? "✅" : need ? "⚠️" : "➖"} Auszug {a.name}
                  {doc ? <button className="link small" onClick={() => setStmtOpen(doc.id)}>ansehen</button> : need ? <button className="link small" onClick={() => fileRef.current.click()}>hochladen</button> : <small className="muted"> nicht nötig</small>}</div>
              ))}
              <div className={"stbcheck" + (x.noBeleg.length ? " click" : "")} onClick={() => x.noBeleg.length && setItems({ m: x.m, kind: "beleg" })}>{x.noBeleg.length ? "⚠️" : "✅"} {x.noBeleg.length ? `${x.noBeleg.length} Firmenausgabe${x.noBeleg.length > 1 ? "n" : ""} ohne Beleg` : "Belege zu Firmenausgaben vollständig"}{x.noBeleg.length > 0 && <span className="muted"> ›</span>}</div>
              <div className={"stbcheck" + (x.unklar.length ? " click" : "")} onClick={() => x.unklar.length && setItems({ m: x.m, kind: "unklar" })}>{x.unklar.length ? "⚠️" : "✅"} {x.unklar.length ? `${x.unklar.length} Buchung${x.unklar.length > 1 ? "en" : ""} Privat/Firma unklar` : "Alle Buchungen zugeordnet"}{x.unklar.length > 0 && <span className="muted"> ›</span>}</div>
              <div className={"stbcheck" + (x.docsNoTx.length ? " click" : "")} onClick={() => x.docsNoTx.length && setNbMonth(x.m)}>{x.docsNoTx.length ? "⚠️" : "✅"} {x.docsNoTx.length ? `${x.docsNoTx.length} Firmenbeleg${x.docsNoTx.length > 1 ? "e" : ""} ohne Buchung (bar bezahlt?)` : "Alle Firmenbelege einer Buchung zugeordnet"}{x.docsNoTx.length > 0 && <span className="muted"> ›</span>}</div>
              {x.invM.length > 0 && <div className="stbcheck click" onClick={() => setItems({ m: x.m, kind: "inv" })}>{x.invLate.length ? "⚠️" : "✅"} <span className="grow">{x.invLate.length ? `${x.invLate.length} Ausgangsrechnung${x.invLate.length > 1 ? "en" : ""} überfällig, noch nicht gemahnt` : x.invOpen.length ? `Ausgangsrechnungen: ${x.invOpen.length} offen, noch nicht fällig` : `Ausgangsrechnungen bezahlt (${x.invM.length})`}</span><span className="muted">›</span></div>}
              {x.kE.length > 0 && <div className="stbcheck click" onClick={() => setItems({ m: x.m, kind: "kassa" })}>{x.kNoBeleg.length || x.kNeg ? "⚠️" : "✅"} <span className="grow">{x.kNeg ? "Kassabuch: Kassastand wird negativ" : x.kNoBeleg.length ? `Kassabuch: ${x.kNoBeleg.length} Buchung${x.kNoBeleg.length > 1 ? "en" : ""} ohne Beleg` : `Kassabuch in Ordnung (${x.kE.length} Buchungen)`}</span><span className="muted">›</span></div>}
              {x.asks.length > 0 && <div className="stbcheck click" onClick={() => setItems({ m: x.m, kind: "asks" })}>❓ {x.asks.length} offene Frage{x.asks.length > 1 ? "n" : ""} an den Steuerberater <span className="muted">›</span></div>}
              <div className="row stbmacts">
                <button className="link small" onClick={() => goCheck(x.m, "firma")}>Firmenbuchungen ({x.firma.length})</button>
                <button className="link small" title={x.issues ? "Es sind noch Punkte offen – Paket kann trotzdem erstellt werden" : "Paket für diesen Monat erstellen"} onClick={() => sendMonth(x.m)}>📦 An Steuerberater senden</button>
                {done[x.m] ? <button className="link small" onClick={() => setDone((d) => { const n = { ...d }; delete n[x.m]; return n; })}>Abschluss aufheben</button>
                  : <button className="link small" onClick={async () => (!x.issues || (await uiAsk(`Im ${monthLabel(x.m)} sind noch ${x.issues} Punkte offen. Trotzdem als abgeschlossen markieren?`))) && setDone((d) => ({ ...d, [x.m]: todayISO() }))}>Als abgeschlossen markieren</button>}
              </div>
            </div>}
  </>); };
  const mDefOpen = (x, st) => x.m === todayISO().slice(0, 7) || st === "warn" || st === "bad";
  const mCard = (x, force) => { const { any, st, label, pill } = mInfo(x); const open = force ?? mOpen[x.m] ?? mDefOpen(x, st);
    return (<section key={x.m} className={"tile stbmonth st-" + st + (open ? "" : " shut")}>
      <div className={"stbmh" + (force == null ? " click" : "")} onClick={() => force == null && setMOpen((o) => ({ ...o, [x.m]: !open }))} title={force == null ? (open ? "Zuklappen" : "Aufklappen") : undefined}>{force == null && <span className="stbchev">{open ? "▾" : "▸"}</span>}<span className={"stbdot " + st} /><b>{monthLabel(x.m)}</b><span className="grow" />
        <small className="muted">{x.firma.length ? `Firma: +${fmtMoney(x.inc)} / −${fmtMoney(x.out)}` : ""}</small>
        <span className={"stpill " + pill}>{label}</span></div>
      {open && any > 0 && mBody(x)}
    </section>); };
  const mRow = (x) => { const { any, st, label, pill } = mInfo(x); const open = mOpen["l:" + x.m] ?? false;
    return (<div key={x.m} className={"stbmrow st-" + st + (open ? " open" : "")}>
      <div className="stbmrh click" onClick={() => setMOpen((o) => ({ ...o, ["l:" + x.m]: !open }))}><span className="stbchev">{open ? "▾" : "▸"}</span><span className={"stbdot " + st} /><b>{monthLabel(x.m)}</b>
        {any > 0 && <span className="stbtrack mini" title={`${x.nOk} von ${x.nChk} erledigt`}><i style={{ width: `${x.nChk ? Math.round(x.nOk / x.nChk * 100) : 0}%` }} /></span>}<span className="grow" />
        <small className="muted stbmrf">{x.firma.length ? `+${fmtMoney(x.inc)} / −${fmtMoney(x.out)}` : ""}</small><span className={"stpill " + pill}>{label}</span></div>
      {open && any > 0 && <div className="stbmrb">{mBody(x)}</div>}
    </div>); };
  // offene Punkte als kurze Liste (Zeitleiste)
  const mIssues = (x) => [
    ...x.stm.filter(({ need, doc }) => need && !doc).map(({ a }) => [`Auszug ${a.name} fehlt`, () => fileRef.current.click()]),
    x.noBeleg.length && [`${x.noBeleg.length}× Firmenausgabe ohne Beleg`, () => setItems({ m: x.m, kind: "beleg" })],
    x.unklar.length && [`${x.unklar.length}× Privat/Firma unklar`, () => setItems({ m: x.m, kind: "unklar" })],
    x.docsNoTx.length && [`${x.docsNoTx.length}× Beleg ohne Buchung`, () => setNbMonth(x.m)],
    x.invLate.length && [`${x.invLate.length}× Rechnung überfällig`, () => setItems({ m: x.m, kind: "inv" })],
    (x.kNoBeleg.length || x.kNeg) && [x.kNeg ? "Kassastand negativ" : `${x.kNoBeleg.length}× Kassabuch ohne Beleg`, () => setItems({ m: x.m, kind: "kassa" })],
    x.asks.length && [`${x.asks.length}× offene Frage`, () => setItems({ m: x.m, kind: "asks" })]].filter(Boolean);
  // Tabellen-Zelle: Symbol + Klick
  const MX_COLS = [["Auszüge", (x) => { const miss = x.stm.filter((s) => s.need && !s.doc).length; return [!x.stm.length || !x.stm.some((s) => s.need) ? "➖" : miss ? "❌" : "✅", miss ? () => fileRef.current.click() : null, miss ? `${miss} fehlt` : ""]; }],
    ["Belege", (x) => [x.noBeleg.length ? "⚠️" : "✅", x.noBeleg.length ? () => setItems({ m: x.m, kind: "beleg" }) : null, x.noBeleg.length || ""]],
    ["Firma/Privat", (x) => [x.unklar.length ? "⚠️" : "✅", x.unklar.length ? () => setItems({ m: x.m, kind: "unklar" }) : null, x.unklar.length || ""]],
    ["Ohne Buchung", (x) => [x.docsNoTx.length ? "⚠️" : "✅", x.docsNoTx.length ? () => setNbMonth(x.m) : null, x.docsNoTx.length || ""]],
    ["Rechnungen", (x) => [!x.invM.length ? "➖" : x.invLate.length ? "⚠️" : "✅", x.invM.length ? () => setItems({ m: x.m, kind: "inv" }) : null, x.invLate.length || ""]],
    ["Kassa", (x) => [!x.kE.length ? "➖" : x.kNoBeleg.length || x.kNeg ? "⚠️" : "✅", x.kE.length ? () => setItems({ m: x.m, kind: "kassa" }) : null, x.kNoBeleg.length || ""]],
    ["Fragen", (x) => [x.asks.length ? "❓" : "➖", x.asks.length ? () => setItems({ m: x.m, kind: "asks" }) : null, x.asks.length || ""]]];
  const selX = M.find((x) => x.m === selM);
  const monViews = {
    karten: () => <div className="stbmonths">{M.map((x) => mCard(x))}</div>,
    liste: () => <div className="tile stbmlist">{M.map(mRow)}</div>,
    matrix: () => (<>
      <div className="tile stbmx"><table><thead><tr><th>Monat</th>{MX_COLS.map(([h]) => <th key={h}>{h}</th>)}<th>Status</th></tr></thead>
        <tbody>{M.map((x) => { const { st, label, pill } = mInfo(x); return (<tr key={x.m} className={"st-" + st + (selM === x.m ? " on" : "")}>
          <td><button type="button" className="link" onClick={() => setSelM(selM === x.m ? null : x.m)}><span className={"stbdot " + st} /> {monthLabel(x.m)}</button></td>
          {MX_COLS.map(([h, f]) => { const [ic, run, n] = f(x); return <td key={h}>{run ? <button type="button" className="stbmxc" title={h} onClick={run}>{ic}{n ? <small>{n}</small> : null}</button> : <span className="stbmxc">{ic}</span>}</td>; })}
          <td><span className={"stpill " + pill}>{label}</span></td></tr>); })}</tbody></table></div>
      {selX && mCard(selX, true)}</>),
    zeit: () => <div className="tile stbtl">{M.map((x) => { const { any, st, label } = mInfo(x), iss = mIssues(x), open = mOpen["t:" + x.m] ?? false;
      return (<div key={x.m} className={"stbtli st-" + st}><span className={"stbdot " + st} />
        <div className="stbtlh click" onClick={() => setMOpen((o) => ({ ...o, ["t:" + x.m]: !open }))}><b>{monthLabel(x.m)}</b> <small className="muted">· {label}</small>{any > 0 && <span className="muted"> {open ? "▾" : "▸"}</span>}</div>
        {!open && iss.length > 0 && <div className="stbtliss">{iss.map(([t, run], i) => <button key={i} type="button" className="link small" onClick={run}>{t} ›</button>)}</div>}
        {open && any > 0 && <div className="stbtlb">{mBody(x)}</div>}
      </div>); })}</div>,
    jahr: () => { const sorted = [...M].sort((a, b) => a.m.localeCompare(b.m)), cur = selX || M.find((x) => ["warn", "bad"].includes(mInfo(x).st)) || M[0];
      return (<>
        <div className="tile stbyear">{sorted.map((x) => { const { st, label } = mInfo(x); return <button key={x.m} type="button" className={"stbyt st-" + st + (cur?.m === x.m ? " on" : "")} title={label} onClick={() => setSelM(x.m)}><span className={"stbdot " + st} /><b>{MONTHS_DE[+x.m.slice(5, 7) - 1].slice(0, 3)}</b><small>{st === "warn" ? x.issues : st === "bad" ? "!" : st === "empty" ? "–" : "✓"}</small></button>; })}</div>
        {cur && mCard(cur, true)}</>); },
    fokus: () => { const hot = M.filter((x) => ["warn", "bad"].includes(mInfo(x).st)), rest = M.filter((x) => !hot.includes(x));
      return (<div className="stbmonths stbfocus">
        {hot.map((x) => mCard(x, true))}
        {!hot.length && <div className="tile stbcheck">✅ Alle Monate sind bereit oder abgeschlossen.</div>}
        {rest.length > 0 && <button type="button" className="stbfrest" onClick={() => setMShowRest(!mShowRest)}><span className="stbdot ok" /> {rest.length} Monat{rest.length > 1 ? "e" : ""} fertig oder ohne Buchungen – {mShowRest ? "ausblenden" : "anzeigen"} {mShowRest ? "▾" : "›"}</button>}
        {mShowRest && <div className="tile stbmlist">{rest.map(mRow)}</div>}
      </div>); } };
  const monate = (
    <div className="stbmwrap">
      {(monViews[monView] || monViews.karten)()}
      {!M.length && <MEmpty>Für {year} gibt es noch keine Monate.</MEmpty>}
      {items && (() => { const x = M.find((y) => y.m === items.m); return x ? <StbItemsWin req={items} x={x} docs={docs} txs={txs} updateTx={updateTx} openTx={openTx} onOpenDoc={onOpen} setTab={setTab} onClose={() => setItems(null)} /> : null; })()}
      {nbMonth && (() => { const x = M.find((y) => y.m === nbMonth); const l = x?.docsNoTx || [];
        return createPortal(<Win id="stbnotx" onClose={() => setNbMonth(null)} small defW={560} stay>
          <div className="panelhead"><b className="clamp">Firmenbelege ohne Buchung · {monthLabel(nbMonth)}</b><XBtn /></div>
          <small className="muted block" style={{ margin: "0 0 8px" }}>Belege, die keiner Konto- oder Kassabuchung zugeordnet sind. Zuordnen im Kontoauszug oder in der Buchung – oder „Passt so“, wenn z. B. privat bar bezahlt.</small>
          <div className="sblist">{l.map((d) => (
            <div key={d.id} className="sbrow"><Thumb d={d} /><span className="grow"><b className="one">{d.title}</b><small className="muted block one">{[d.documentDate && fmtDate(d.documentDate), d.sender].filter(Boolean).join(" · ")}</small></span>
              <span className="sbr">{d.amount?.total != null && <b>{fmtMoney(-Math.abs(d.amount.total))}</b>}</span>
              <button className="btn sm" onClick={() => onOpen?.(d.id)}>Ansehen</button>
              <button className="btn sm" onClick={() => setOkDocs((o) => ({ ...o, [d.id]: todayISO() }))}>Passt so</button></div>))}
            {!l.length && <p className="muted">Alles erledigt ✓</p>}</div>
        </Win>, document.querySelector(".app") || document.body); })()}
    </div>
  );

  /* ---------- 1 + 2 Kontoauszüge ---------- */
  const stmtsY = D.stmts.filter((d) => (d.stmt.months || []).some((m) => m.startsWith(year)) || (d.stmt.to || "").startsWith(year)).sort((a, b) => (b.stmt.to || "").localeCompare(a.stmt.to || ""));
  const stmtsF = stmtsY.filter((d) => !accF || d.stmt.accountId === accF);
  const stmtAccs = bankAccs0().filter((a) => stmtNeeded(a, need) || D.stmts.some((d) => d.stmt.accountId === a.id));
  function bankAccs0() { return accounts.filter((a) => !["cash", "broker"].includes(a.kind)); }
  const markedOf = async (d, o) => { const b = await db.getFile(d.id); if (!b) throw new Error("Originaldatei nicht gefunden"); return stmtMarkedPdf(d, b, txs, accounts, docs, o); };
  const stmtName = (d) => (d.title || "Kontoauszug").replace(/[\\/:*?"<>|]/g, "-") + " markiert.pdf";
  const prevStmt = async (d) => { setStmBusy(d.id + "v"); try { await openPdf(await markedOf(d), stmtName(d), (d.title || "Kontoauszug") + " · markiert", "", { stay: true }); } catch (e) { notify(e.message); } finally { setStmBusy(""); } };
  const printStmt = async (d) => { setStmBusy(d.id + "p"); try { notify("Druck wird vorbereitet …"); await printBlobs([await markedOf(d)], d.title); } catch (e) { notify(e.message); } finally { setStmBusy(""); } };
  async function printAll() {
    if (!stmtsF.length) return;
    setStmBusy("all");
    try {
      const { PDFDocument } = await import("pdf-lib"), out = await PDFDocument.create(), co = { ...CO_DEFAULT, ...ls.get("company", {}) };
      const list = [...stmtsF].sort((x, y) => (D.accMap.get(x.stmt.accountId)?.name || "").localeCompare(D.accMap.get(y.stmt.accountId)?.name || "") || (x.stmt.from || "").localeCompare(y.stmt.from || ""));
      const info = list.map((d) => { const rows = stmtRows(d, txs, accounts, docs), f = rows.filter((r) => r.scope === "firma");
        return [D.accMap.get(d.stmt.accountId)?.name || "Konto", `${fmtDate(d.stmt.from)} – ${fmtDate(d.stmt.to)}`, rows.length, f.length, r2e(sumBy(f.filter((r) => r.biz > 0), (r) => r.biz)), r2e(-sumBy(f.filter((r) => r.biz < 0), (r) => r.biz)), rows.filter((r) => r.scope === "unklar").length, f.filter((r) => r.amount < 0 && !r.beleg).length]; });
      const cover = await tablePdf({ title: `Kontoauszüge ${year} – markiert`, subtitle: `${co.name || ""}${co.owner ? " · " + co.owner : ""}${accF ? " · " + (D.accMap.get(accF)?.name || "") : ""} · gedruckt am ${fmtDate(todayISO())}`, landscape: true,
        kpis: [["Auszüge", String(list.length)], ["Firma Einnahmen", fmtMoney(sumBy(info, (x) => x[4]))], ["Firma Ausgaben", fmtMoney(sumBy(info, (x) => x[5]))], ["ohne Beleg", String(sumBy(info, (x) => x[7]))]],
        columns: [{ label: "Konto", w: 2.2 }, { label: "Zeitraum", w: 2.2 }, { label: "Zeilen", w: 0.8, align: "right" }, { label: "Firma", w: 0.8, align: "right" }, { label: "Firma Einnahmen €", w: 1.5, align: "right" }, { label: "Firma Ausgaben €", w: 1.5, align: "right" }, { label: "unklar", w: 0.8, align: "right" }, { label: "ohne Beleg", w: 1, align: "right" }],
        rows: info, totals: ["Summe", "", sumBy(info, (x) => x[2]), sumBy(info, (x) => x[3]), sumBy(info, (x) => x[4]), sumBy(info, (x) => x[5]), sumBy(info, (x) => x[6]), sumBy(info, (x) => x[7])],
        note: "Markierung: " + stmtLegendTxt() + ". Neben den Firmenzeilen stehen Kategorie und Beleg-Status, unten auf jeder Seite die Firmensumme.\nZuordnung mit KI-Unterstützung erstellt und in FinDocu geprüft – keine Steuerberatung." });
      const add = async (blob) => { const src = await PDFDocument.load(await blob.arrayBuffer(), { ignoreEncryption: true }); (await out.copyPages(src, src.getPageIndices())).forEach((pg) => out.addPage(pg)); };
      await add(cover);
      for (const d of list) { setStmBusy("all:" + (d.title || "")); try { await add(await markedOf(d, { summary: false })); } catch {} }
      await openPdf(new Blob([await out.save()], { type: "application/pdf" }), `Kontoauszüge ${year} markiert.pdf`, `Kontoauszüge ${year} – markiert`, "", { stay: true });
    } catch (e) { notify("Drucken fehlgeschlagen: " + e.message); } finally { setStmBusy(""); }
  }
  const nowM = todayISO().slice(0, 7);
  const stmtTodo = stmtFromDocs ? docs.filter((d) => !d.deletedAt && !d.stmt && d.docType === "Kontoauszug" && d.status !== "processing" && /pdf|image/.test(d.mimeType || "")) : [];
  const auszuege = (
    <div className="stbstmts">
      {uploadInput}
      {stmtTodo.length > 0 && <div className="fwbanner"><span>🏦 <b>{stmtTodo.length} Kontoauszug{stmtTodo.length > 1 ? "e" : ""}</b> unter Dokumente {stmtTodo.length > 1 ? "sind" : "ist"} noch nicht ausgewertet</span><span className="grow" />
        <button className="btn sm" onClick={() => stmtFromDocs(stmtTodo)}>Jetzt übernehmen</button></div>}
      <DropField onFiles={(l) => addStmtFiles(l)} title="Kontoauszüge hierher ziehen" what="PDF & Fotos" />
      <div className="row stbtoolbar">
        {stmtAccs.length > 1 && <PSelect value={accF} onChange={(e) => setAccF(e.target.value)}><option value="">Alle Konten</option>{stmtAccs.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</PSelect>}
        <span className="grow" />
        {stmtsF.length > 0 && <button className="btn" disabled={!!stmBusy} onClick={printAll}>{stmBusy.startsWith("all") ? "Wird erstellt …" : `🖨️ Alle drucken (${stmtsF.length})`}</button>}
      </div>
      <small className="muted block">Heruntergeladenen Kontoauszug (PDF) hochladen – die KI erkennt die Buchungen und markiert die Firmenzeilen. Mit <span className="inlico"><IcoEye /></span> ansehen, mit 🖨️ für den Steuerberater drucken.</small>
      {stmtAccs.filter((a) => !accF || a.id === accF).map((a) => (
        <div key={a.id} className="tile stmtgrid">
          <b className="one">{a.name}</b>
          <div className="stmtmonths">{Array.from({ length: 12 }, (_, i) => { const m = `${year}-${String(i + 1).padStart(2, "0")}`;
            const ds = D.stmts.filter((d) => d.stmt.accountId === a.id && ((d.stmt.months || []).includes(m) || ((d.stmt.from || "").slice(0, 7) <= m && (d.stmt.to || "").slice(0, 7) >= m)));
            const un = ds.some((d) => stmtRows(d, txs, accounts, docs).some((r) => r.scope === "unklar"));
            const st = ds.length ? (un ? "warn" : "ok") : m > nowM ? "future" : stmtNeeded(a, need) ? "miss" : "none";
            return <button key={m} type="button" className={"smc " + st} title={`${monthLabel(m)}: ${{ ok: "Auszug vorhanden", warn: "Auszug vorhanden, unklare Zeilen", miss: "Auszug fehlt", none: "kein Auszug", future: "" }[st]}`}
              onClick={() => (ds[0] ? setStmtOpen(ds[0].id) : st === "miss" ? fileRef.current.click() : null)}>{monthLabel(m).slice(0, 3)}</button>; })}</div>
        </div>))}
      {stmtsF.map((d) => {
        const rows = stmtRows(d, txs, accounts, docs), c = (s) => rows.filter((r) => r.scope === s).length, nb = rows.filter((r) => r.scope === "firma" && r.amount < 0 && !r.beleg).length;
        return (
          <div key={d.id} className="tile stbstmt click" onClick={() => setStmtOpen(d.id)}>
            <Thumb d={d} />
            <div className="grow"><b className="one">{d.title}</b>
              <small className="muted block">{D.accMap.get(d.stmt.accountId)?.name || "Konto"} · {rows.length} Zeilen · {rows.filter((r) => r.t).length} mit Buchung</small>
              <div className="stbbar">{["firma", "privat", "unklar"].map((s) => c(s) ? <span key={s} className={"sc-" + s} style={{ flex: c(s) }} title={`${c(s)} ${s}`} /> : null)}</div>
              <small className="block"><span className="scf">■ {c("firma")} Firma</span> · <span className="scp">■ {c("privat")} Privat</span> · <span className="scu">■ {c("unklar")} unklar</span>{nb ? <span className="red"> · {nb} Beleg fehlt</span> : null}</small>
            </div>
            <div className="stmtacts" onClick={(e) => e.stopPropagation()}>
              <button className="iconbtn" disabled={!!stmBusy} title="Drucken" aria-label="Markierten Auszug drucken" onClick={() => printStmt(d)}>{stmBusy === d.id + "p" ? "…" : "🖨️"}</button>
              <button className="iconbtn" disabled={!!stmBusy} title="Vorschau" aria-label="Markierten Auszug ansehen" onClick={() => prevStmt(d)}>{stmBusy === d.id + "v" ? "…" : <IcoEye />}</button>
            </div>
          </div>
        );
      })}
      {!stmtsF.length && <MEmpty>Noch keine Kontoauszüge für {year}. Lade die heruntergeladenen PDFs deiner Bank hoch – sie werden unter Dokumente abgelegt und hier mit den Buchungen verbunden.</MEmpty>}
    </div>
  );

  /* ---------- Prüfen (Zuordnen, Belege, KI) ---------- */
  const allMonths = [...new Set(D.rows.map((r) => r.t.date.slice(0, 7)))].sort().reverse();
  const KINDS = [["offen", "Offen"], ["unklar", "❓ Unklar"], ["beleg", "📎 Beleg fehlt"], ["firma", "🏢 Firma"], ["privat", "👤 Privat"], ["alle", "Alle"]];
  const pr = D.rows.filter((r) => !r.transfer && (!filt.m || r.t.date.startsWith(filt.m)) && ({
    offen: r.scope === "unklar" || (r.scope === "firma" && r.t.amount < 0 && !r.t.docId), unklar: r.scope === "unklar", beleg: r.scope === "firma" && r.t.amount < 0 && !r.t.docId,
    firma: r.scope === "firma", privat: r.scope === "privat", alle: true }[filt.kind])).sort((a, b) => b.t.date.localeCompare(a.t.date));
  const [aiBusy, setAiBusy] = useState(false), [askFor, setAskFor] = useState(null), [askTxt, setAskTxt] = useState("");
  const [stbPrev, setStbPrev] = useState(null);   // v1.0.25: Beleg-Vorschau als eigenes Fenster
  async function aiCheck() {
    const open = pr.filter((r) => !(r.t.scope && !r.t.scopeSrc)).slice(0, 300);
    if (!open.length) return notify("Alle angezeigten Buchungen sind schon selbst zugeordnet");
    setAiBusy(true);
    try {
      const res = await classifyItems(open.map((r, i) => ({ i, date: r.t.date, amount: r.t.amount, counterparty: r.t.counterparty, purpose: (r.t.purpose || "").slice(0, 140), category: r.t.category, account: r.acc?.name || "", accountUse: r.acc?.use || "" })), token);
      const upd = open.map((r, i) => res[i] && { ...r.t, scope: res[i].scope, scopeSrc: "ki", scopeWhy: res[i].reason || undefined }).filter(Boolean);
      if (upd.length) await updateTxs(upd);
      notify(`KI hat ${upd.length} Buchungen eingeschätzt`);
    } catch (e) { notify("KI-Zuordnung nicht möglich: " + e.message); }
    finally { setAiBusy(false); }
  }
  const setSc = (r, scope) => updateTx({ ...r.t, scope, scopeSrc: undefined });
  const pruefen = (
    <div className="stbcheckpage">
      <div className="row stbtoolbar">
        <PSelect value={filt.m} onChange={(e) => setFilt({ ...filt, m: e.target.value })}><option value="">Gesamter Zeitraum</option>{[...new Set(allMonths.map((m) => m.slice(0, 4)))].map((y) => <option key={y} value={y}>Jahr {y}</option>)}{allMonths.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</PSelect>
        <div className="chips">{KINDS.map(([k, l]) => <button key={k} className={"chip" + (filt.kind === k ? " on" : "")} onClick={() => setFilt({ ...filt, kind: k })}>{l}</button>)}</div>
        <span className="grow" />
        <button className="btn sm" disabled={aiBusy || !pr.length} onClick={aiCheck}>{aiBusy ? "KI prüft …" : `✨ KI einschätzen (${Math.min(300, pr.filter((r) => !(r.t.scope && !r.t.scopeSrc)).length)})`}</button>
      </div>
      <small className="muted block">{pr.length} Buchungen · Firma-Summe {fmtMoney(pr.filter((r) => r.scope === "firma").reduce((s, r) => s + r.biz, 0))}</small>
      <div className="stmtlist">
        {pr.slice(0, 400).map((r) => (
          <div key={r.t.id} className={"stmtrow sc-" + r.scope}>
            <div className="grow click" onClick={() => openTx(r.t)}>
              <b className="one">{r.t.counterparty || r.t.purpose || "Buchung"}</b>
              <small className="muted block one">{fmtDate(r.t.date)} · {r.acc?.name || "Konto"} · {r.t.category}</small>
              <div className="stmtflags">
                {r.t.docId ? <button type="button" className="stpill st-paid stbbeleg" title="Beleg ansehen" onClick={(e) => { e.stopPropagation(); const d = docs.find((x) => x.id === r.t.docId); if (d) setStbPrev(d); }}>📎 Beleg <IcoEye /></button> : r.scope === "firma" && r.t.amount < 0 ? <span className="stpill st-over">Beleg fehlt</span> : null}
                {r.scope === "firma" && bizPctOf(r.t, "firma") < 100 && <span className="stpill st-open">✂️ {bizPctOf(r.t, "firma")} % Firma</span>}
                {r.t.ask && <span className={"stpill " + (r.t.ask.state === "geklärt" ? "st-paid" : "st-open")}>❓ Frage</span>}
                {r.src && <small className="muted">{r.src}</small>}{r.t.scopeWhy && <small className="muted one">· {r.t.scopeWhy}</small>}
              </div>
            </div>
            <div className="stmtright">
              <b className={r.t.amount > 0 ? "pos" : ""}>{fmtMoney(r.t.amount)}</b>
              <div className="row stmtctl"><ScopePick scope={r.scope} onPick={(k) => setSc(r, k)} onSplit={() => openTx(r.t)} />
                <MoreMenu items={[{ icon: "↗", title: "Buchung öffnen", run: () => openTx(r.t) }, { icon: "❓", title: r.t.ask ? "Frage ansehen" : "Frage an den Steuerberater", run: () => (r.t.ask ? openTx(r.t) : (setAskFor(r.t), setAskTxt(""))) }]} /></div>
            </div>
          </div>
        ))}
        {!pr.length && <MEmpty>{filt.kind === "offen" ? "Nichts offen 🎉 – alle Buchungen sind zugeordnet und alle Firmenausgaben haben einen Beleg." : "Keine Buchungen für diese Auswahl."}</MEmpty>}
        {pr.length > 400 && <p className="muted small center-text">Die ersten 400 von {pr.length} – Monat wählen, um einzuschränken.</p>}
      </div>
      {stbPrev && createPortal(
        <Win id="docprev" onClose={() => setStbPrev(null)} dirty={false} className="docprevwin" fitDoc={stbPrev}>
          <div className="panelhead"><b className="clamp">{stbPrev.title}</b><button className="iconbtn" title="Drucken" aria-label="Drucken" onClick={() => printDoc(stbPrev)}><IcoPrint /></button><XBtn /></div>
          <SidePreview d={stbPrev} noPrint />
        </Win>, document.querySelector(".app") || document.body)}
      {askFor && createPortal(<Win id="stbask" onClose={() => setAskFor(null)} small defW={480}>
        <div className="panelhead"><b>Frage an den Steuerberater</b><button className="btn primary" disabled={!askTxt.trim()} onClick={async () => { await updateTx({ ...askFor, ask: { q: askTxt.trim(), state: "offen", at: todayISO() } }); setAskFor(null); notify("Zur Klärungsliste hinzugefügt"); }}>Hinzufügen</button><XBtn /></div>
        <p className="small"><b>{askFor.counterparty || askFor.purpose}</b> · {fmtDate(askFor.date)} · {fmtMoney(askFor.amount)}</p>
        <textarea rows={3} autoFocus value={askTxt} onChange={(e) => setAskTxt(e.target.value)} placeholder="z. B. Bürostuhl – kann ich den als Firmenausgabe absetzen?" />
      </Win>, document.querySelector(".app") || document.body)}
    </div>
  );

  /* ---------- 5 Klärungsliste ---------- */
  const [showDone, setShowDone] = useState(false);
  const asks = D.rows.filter((r) => r.t.ask && (showDone || r.t.ask.state !== "geklärt")).sort((a, b) => b.t.date.localeCompare(a.t.date));
  const askRows = (l) => l.map((r) => [r.t.date, r.t.counterparty || r.t.purpose || "", r.t.amount, (TX_SCOPES.find((s) => s[0] === r.scope) || [])[2], r.t.ask.q, r.t.ask.a || "", r.t.ask.state]);
  const askPdf = async (l) => tablePdf({ title: "Klärungsliste für den Steuerberater", subtitle: `${({ ...CO_DEFAULT, ...ls.get("company", {}) }).name || ""} · Stand ${fmtDate(todayISO())}`, landscape: true,
    columns: [{ label: "Datum", w: 1 }, { label: "Empfänger", w: 2.2 }, { label: "Betrag €", w: 1, align: "right" }, { label: "derzeit", w: 1 }, { label: "Frage", w: 4 }, { label: "Antwort", w: 3.2 }, { label: "Status", w: 1 }],
    rows: askRows(l), note: "Bitte die Antworten in die Spalte „Antwort“ schreiben oder per Mail zurückschicken." });
  const askText = (l) => l.map((r, i) => `${i + 1}. ${fmtDate(r.t.date)} · ${r.t.counterparty || r.t.purpose} · ${fmtMoney(r.t.amount)}\n   Frage: ${r.t.ask.q}${r.t.ask.a ? `\n   Antwort: ${r.t.ask.a}` : ""}`).join("\n\n");
  const fragen = (
    <div className="stbasks">
      <div className="row stbtoolbar">
        <label className="check"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> auch geklärte anzeigen</label>
        <span className="grow" />
        <ExportMenu label="↗︎ Senden" className="btn" items={[{ head: `${openAsks.length} offene Fragen` },
          { label: "🖨 Als PDF speichern", run: async () => saveBlob(await askPdf(openAsks), `Klaerungsliste-${todayISO()}.pdf`) },
          { label: "↗︎ PDF teilen", run: async () => sharePdf(await askPdf(openAsks), `Klaerungsliste-${todayISO()}.pdf`, "Klärungsliste", stbMail) },
          { label: "✉️ Als Mail-Text", sub: stbMail || "Adresse unter Einstellungen hinterlegen", run: () => { location.href = `mailto:${encodeURIComponent(stbMail)}?subject=${encodeURIComponent("Fragen zu meinen Buchungen")}&body=${encodeURIComponent("Hallo,\n\nich habe folgende Fragen zu meinen Buchungen:\n\n" + askText(openAsks) + "\n\nDanke!")}`; } }]} />
      </div>
      {asks.map((r) => <AskCard key={r.t.id} r={r} updateTx={updateTx} openTx={openTx} />)}
      {!asks.length && <MEmpty>Keine offenen Fragen. Fragen legst du in einer Buchung über „❓ Frage an den Steuerberater“ an oder unter „Prüfen“.</MEmpty>}
    </div>
  );

  /* ---------- 4 Steuerberater-Paket ---------- */
  const paket = <StbPackage D={D} txs={txs} accounts={accounts} docs={docs} notify={notify} openAsks={openAsks} />;

  /* ---------- Einstellungen ---------- */
  const bankAccs = accounts.filter((a) => !["cash", "broker"].includes(a.kind));
  const setup = (
    <div className="stbsetup">
      <section className="tile">
        <div className="tilehead"><b>Konten: wofür werden sie verwendet?</b></div>
        <small className="muted block">Bestimmt den Vorschlag für Firma/Privat je Buchung – einzelne Buchungen kannst du jederzeit umstellen. Für Firmenkonten und gemischte Konten wird standardmäßig jeden Monat ein Auszug erwartet.</small>
        {bankAccs.map((a) => (
          <div key={a.id} className="stbaccrow">
            <b className="grow one">{a.name}</b>
            <span className="stbusesel"><PSelect title="Verwendung" value={a.use || "privat"} onChange={(e) => { const k = e.target.value; setAccounts((x) => x.map((y) => (y.id === a.id ? { ...y, use: k } : y))); }}><option value="privat">👤 Privat</option><option value="firma">🏢 Firma</option><option value="gemischt">🔀 Beides (gemischt)</option></PSelect></span>
            <label className="check small"><input type="checkbox" checked={stmtNeeded(a, need)} onChange={(e) => setNeed((n) => ({ ...n, [a.id]: e.target.checked }))} /> Auszug je Monat nötig</label>
          </div>
        ))}
      </section>
      <section className="tile">
        <div className="tilehead"><b>💰 Rücklage & Kleinunternehmergrenze</b></div>
        <small className="muted block">Zeigt, wie viel du für Einkommensteuer und SVS zurücklegen solltest – im Bereich „Rücklage“.</small>
        <RlShowToggles />
        <button className="link small" onClick={() => setSec("ruecklage")}>Zur Rücklage ›</button>
      </section>
      <section className="tile">
        <div className="tilehead"><b>Für die KI</b></div>
        <label>Was macht deine Firma?<textarea rows={3} value={bizDesc} onChange={(e) => setBizDesc(e.target.value)} placeholder="z. B. Elektro-Kleinbetrieb, Kunden in OÖ, Material vom Großhandel, Firmenauto" /></label>
        <small className="muted">Hilft der KI, Firmenausgaben richtig zu erkennen. Wird nur beim Einschätzen mitgeschickt.</small>
      </section>
      <section className="tile">
        <div className="tilehead"><b>Steuerberater</b></div>
        <label>E-Mail-Adresse<input type="email" value={stbMail} onChange={(e) => setStbMail(e.target.value.trim())} placeholder="kanzlei@beispiel.at" /></label>
      </section>
      <small className="muted block">Die Zuordnungen sind eine Hilfe für die Zusammenarbeit mit deinem Steuerberater – keine Steuerberatung.</small>
    </div>
  );

  return (
    <div className="anapage stbpage">
      {head}
      {sec === "monate" && <>{<div className="row stbtoolbar">{upload}<span className="grow" /><small className="muted">{openAsks.length ? `${openAsks.length} offene Fragen · ` : ""}Grün = bereit für den Steuerberater</small><PickMenu icon="▦" label={(MON_VIEWS.find((v) => v[0] === monView) || MON_VIEWS[0])[1]} title="Monatsansicht (auch unter Einstellungen → Design)" items={MON_VIEWS.map(([k, t, sub]) => ({ k, title: t, sub, on: monView === k, run: () => setMonView(k) }))} />
          {["karten", "liste", "zeit"].includes(monView) && <><button className="btn sm" onClick={() => { const pf = { karten: "", liste: "l:", zeit: "t:" }[monView]; setMOpen((o) => ({ ...o, ...Object.fromEntries(M.map((x) => [pf + x.m, true])) })); }}>Alle aufklappen</button><button className="btn sm" onClick={() => { const pf = { karten: "", liste: "l:", zeit: "t:" }[monView]; setMOpen((o) => ({ ...o, ...Object.fromEntries(M.map((x) => [pf + x.m, false])) })); }}>Alle zuklappen</button></>}</div>}{monate}</>}
      {sec === "auszuege" && auszuege}
      {sec === "pruefen" && pruefen}
      {sec === "fragen" && fragen}
      {sec === "berichte" && <StbReports D={D} notify={notify} setTab={setTab} accounts={accounts} txs={txs} />}
      <StbAiGateHost />
      {sec === "ruecklage" && <RlPanel txs={txs} accounts={accounts} docs={docs} setTab={setTab} notify={notify} />}
      {sec === "paket" && paket}
      {sec === "setup" && setup}
      {impFiles[0] && <StmtImportWin key={impFiles[0].name + impFiles.length} file={impFiles[0]} accounts={accounts} txs={txs} getTxs={getTxs} importTxs={importTxs} saveDoc={saveDoc} updateTxs={updateTxs} categories={categories} token={token} notify={notify}
        onClose={() => setImpFiles((l) => l.slice(1))} onDone={(d) => { setImpFiles((l) => { if (l.length === 1) setStmtOpen(d.id); return l.slice(1); }); }} />}
      {curStmt && <StmtWin doc={curStmt} txs={txs} accounts={accounts} docs={docs} saveDoc={saveDoc} updateTx={updateTx} updateTxs={updateTxs} openTx={(t) => openTx(t)} notify={notify} token={token} onClose={() => setStmtOpen(null)} onOpenDoc={onOpen} />}
    </div>
  );
}
function AskCard({ r, updateTx, openTx }) {
  const [a, setA] = useState(r.t.ask.a || ""), [q, setQ] = useState(r.t.ask.q || "");
  const save = (patch) => updateTx({ ...r.t, ask: { ...r.t.ask, ...patch } });
  const dirty = a !== (r.t.ask.a || "") || q !== r.t.ask.q;
  return (
    <section className={"tile stbask" + (r.t.ask.state === "geklärt" ? " done" : "")}>
      <div className="stbmh click" onClick={() => openTx(r.t)}><b className="grow one">{r.t.counterparty || r.t.purpose || "Buchung"}</b><small className="muted">{fmtDate(r.t.date)}</small><b className={r.t.amount > 0 ? "pos" : ""}>{fmtMoney(r.t.amount)}</b><span className="muted">›</span></div>
      <label className="small">Frage<textarea rows={2} value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <label className="small">Antwort vom Steuerberater<textarea rows={2} value={a} onChange={(e) => setA(e.target.value)} placeholder="z. B. 60/40 passt" /></label>
      <div className="row">
        {dirty && <button className="btn sm primary" onClick={() => save({ q: q.trim() || r.t.ask.q, a: a.trim() })}>Speichern</button>}
        {r.t.ask.state !== "geklärt"
          ? <button className="btn sm" onClick={() => save({ q: q.trim() || r.t.ask.q, a: a.trim(), state: "geklärt", doneAt: todayISO() })}>✓ Geklärt</button>
          : <button className="btn sm" onClick={() => save({ state: "offen" })}>Wieder öffnen</button>}
        <span className="grow" />
        <button className="link small red" onClick={async () => (await uiAsk("Frage entfernen?")) && updateTx({ ...r.t, ask: undefined })}>Entfernen</button>
      </div>
    </section>
  );
}
/* Steuerberater-Paket: alles für einen Zeitraum in einer ZIP-Datei */
const STB_PARTS = [["uebersicht", "📋 Übersicht (erste Seite)"], ["auszuege", "📄 Kontoauszüge, markiert"], ["buchungen", "📊 Buchungsliste Firma (Excel + CSV)"], ["belege", "🧾 Belege zu Firmenbuchungen"],
  ["rechnungen", "📤 Ausgangsrechnungen + offene Posten"], ["ear", "📈 Einnahmen-Ausgaben-Rechnung (Jahr)"], ["fahrtenbuch", "🚗 Fahrtenbuch"], ["kassa", "💶 Kassabuch"], ["anlagen", "🛡️ Anlagen (Besitz „Firma“)"], ["klaerung", "❓ Klärungsliste + fehlende Belege"], ["kanzlei", "🏛️ Buchungsexport BMD + DATEV/RZL (Jahr)"], ["berichte", "📑 Jahresbericht + E1a-Kennzahlen"]];
function stbPeriods() {
  const y = +todayISO().slice(0, 4), out = [];
  for (const yy of [y, y - 1]) { out.push([String(yy), `Jahr ${yy}`]); for (let q = 4; q >= 1; q--) out.push([`${yy}-Q${q}`, `${q}. Quartal ${yy}`]); }
  for (let i = 0; i < 14; i++) { const m = addMon(todayISO().slice(0, 7), -i); out.push([m, monthLabel(m)]); }
  return out.filter(([k]) => !/Q/.test(k) || (() => { const [yy, q] = k.split("-Q"); return `${yy}-${String((q - 1) * 3 + 1).padStart(2, "0")}` <= todayISO().slice(0, 7); })());
}
function periodRange(p) {
  if (/^\d{4}$/.test(p)) return [p + "-01-01", p + "-12-31"];
  if (/Q/.test(p)) { const [y, q] = p.split("-Q"); const m1 = (q - 1) * 3 + 1; return [`${y}-${String(m1).padStart(2, "0")}-01`, `${y}-${String(m1 + 2).padStart(2, "0")}-31`]; }
  return [p + "-01", p + "-31"];
}
function StbPackage({ D, txs, accounts, docs, notify, openAsks }) {
  const per = stbPeriods();
  const [p, setP] = useLsState("stbPer", String(+todayISO().slice(0, 4)));
  const [parts, setParts] = useLsState("stbParts", Object.fromEntries(STB_PARTS.map(([k]) => [k, true])));
  const [busy, setBusy] = useState("");
  const [from, to] = periodRange(p), inP = (d) => (d || "") >= from && (d || "") <= to, year = from.slice(0, 4);
  const rowsP = D.rows.filter((r) => inP(r.t.date) && !r.transfer);
  const firma = rowsP.filter((r) => r.scope === "firma"), unklar = rowsP.filter((r) => r.scope === "unklar"), noBeleg = firma.filter((r) => r.t.amount < 0 && !r.t.docId);
  const stm = D.stmts.filter((d) => (d.stmt.from || "") <= to && (d.stmt.to || "") >= from);
  const label = per.find((x) => x[0] === p)?.[1] || p, tag = p.replace(/\s/g, "");
  async function build() {
    const O = stbOpt(), Yp = stbYearData(year, D, O, ls.get("stbKzMap", {}));
    if (!(await stbAiGate(Yp, O, `Steuerberater-Paket ${label}`))) return;
    setBusy("Paket wird erstellt …");
    try {
      const files = [], co = { ...CO_DEFAULT, ...ls.get("company", {}) }, list = ls.get("invoices", []), fb = ls.get("fbook", FB_EMPTY);
      const txRow = (r) => [r.t.date, r.acc?.name || "", r.t.counterparty || "", (r.t.purpose || "").slice(0, 200), r.t.category || "", r.t.amount, (TX_SCOPES.find((s) => s[0] === r.scope) || [])[2], bizPctOf(r.t, r.scope), r.biz, r.doc ? docFileName(r.doc) : r.scope === "firma" && r.t.amount < 0 ? "FEHLT" : "", r.t.ask ? `${r.t.ask.q}${r.t.ask.a ? " → " + r.t.ask.a : ""}` : r.t.scopeWhy || r.t.note || ""];
      const TXH = ["Datum", "Konto", "Empfänger / Auftraggeber", "Zweck", "Kategorie", "Betrag €", "Zuordnung", "Firmenanteil %", "Firmenanteil €", "Beleg-Datei", "Hinweis"];
      const sum = (l) => l.reduce((s, r) => s + r.biz, 0);
      if (parts.uebersicht) {
        const months = monthsRange(from.slice(0, 7), to.slice(0, 7) > todayISO().slice(0, 7) ? todayISO().slice(0, 7) : to.slice(0, 7));
        files.push({ name: "00 Übersicht.pdf", data: await tablePdf({ title: `Unterlagen für den Steuerberater – ${label}`, subtitle: `${co.name || ""}${co.owner ? " · " + co.owner : ""} · erstellt am ${fmtDate(todayISO())} mit FinDocu`,
          kpis: [["Firmen-Einnahmen", fmtMoney(sum(firma.filter((r) => r.biz > 0)))], ["Firmen-Ausgaben", fmtMoney(-sum(firma.filter((r) => r.biz < 0)))], ["Firmenbuchungen", String(firma.length)], ["ohne Beleg", String(noBeleg.length)]],
          columns: [{ label: "Monat", w: 1.6 }, { label: "Auszüge", w: 2.6 }, { label: "Firma €", w: 1.2, align: "right" }, { label: "ohne Beleg", w: 1, align: "right" }, { label: "unklar", w: 0.9, align: "right" }, { label: "Status", w: 1.3 }],
          rows: months.map((m) => { const x = stbMonth(m, D, ls.get("stbStmtNeed", {})); return [monthLabel(m), x.stm.length ? x.stm.map((s) => `${s.a.name}: ${s.doc ? "ja" : s.need ? "FEHLT" : "–"}`).join(", ") : "–", x.inc - x.out, x.noBeleg.length, x.unklar.length, ls.get("stbDone", {})[m] ? "abgeschlossen" : x.issues ? `${x.issues} offen` : x.rows.length ? "bereit" : "–"]; }),
          note: "Inhalt:\n" + STB_PARTS.filter(([k]) => parts[k]).map(([, l]) => "– " + l.replace(/^\S+\s/, "")).join("\n") + `\nUnklare Buchungen: ${unklar.length} · offene Fragen: ${openAsks.length}\nZuordnung Firma/Privat mit KI-Unterstützung erstellt und in FinDocu geprüft – keine Steuerberatung.` }) });
      }
      if (parts.auszuege) for (const d of stm) { setBusy(`Markiere ${d.title} …`); const b = await db.getFile(d.id); if (b) files.push({ name: `01 Kontoauszüge/${(d.title || "Kontoauszug").replace(/[\\/:*?"<>|]/g, "-")} markiert.pdf`, data: await stmtMarkedPdf(d, b, txs, accounts, docs) }); }
      if (parts.buchungen) {
        files.push({ name: `02 Buchungen Firma ${tag}.xlsx`, data: xlsxBlob([{ name: "Firma", head: TXH, rows: firma.map(txRow) }, { name: "Unklar", head: TXH, rows: unklar.map(txRow) }, { name: "Alle Buchungen", head: TXH, rows: rowsP.map(txRow) }]) });
        files.push({ name: `02 Buchungen Firma ${tag}.csv`, data: csvBlob(TXH, firma.map(txRow)) });
      }
      if (parts.belege) { setBusy("Sammle Belege …"); const seen = new Set();
        for (const r of firma) { if (!r.doc || seen.has(r.doc.id)) continue; seen.add(r.doc.id); const b = await db.getFile(r.doc.id); if (b) files.push({ name: `03 Belege/${r.t.date.slice(0, 7)}/${r.t.date} ${fileSafe(r.t.counterparty || r.doc.title).slice(0, 40)} ${String(Math.abs(r.t.amount).toFixed(2)).replace(".", ",")}${docFileName(r.doc).match(/\.[a-z0-9]+$/i)?.[0] || ".pdf"}`, data: b }); }
        for (const d of docs.filter((d) => d.scope === "firma" && d.direction === "ausgabe" && !d.deletedAt && !seen.has(d.id) && inP(d.documentDate || d.createdAt))) { const b = await db.getFile(d.id); if (b) { seen.add(d.id); files.push({ name: `03 Belege/ohne Buchung/${docFileName(d)}`, data: b }); } }
      }
      if (parts.rechnungen) { setBusy("Erstelle Rechnungen …");
        const yi = list.filter((x) => x.kind === "rechnung" && x.number && invState(x) !== "entwurf" && inP(x.date));
        files.push({ name: `04 Ausgangsrechnungen/Rechnungsausgangsbuch ${tag}.csv`, data: csvBlob(INV_HEAD, yi.map(invRow)) });
        files.push({ name: `04 Ausgangsrechnungen/Offene Posten ${todayISO()}.pdf`, data: await openItemsPdf(list) });
        for (const x of yi) files.push({ name: "04 Ausgangsrechnungen/" + invFileName(x), data: await buildInvoicePdf(x, co) });
      }
      if (parts.ear) { const E = earData(year, list, docs, fb); files.push({ name: `05 EAR ${year}.xlsx`, data: xlsxBlob(earSheets(year, E)) }); files.push({ name: `05 EAR ${year}.pdf`, data: await earPdf(year, E, co.name) }); }
      if (parts.fahrtenbuch) { const rate = +(fb.settings?.kmRate ?? 0.5);
        for (const v of fb.vehicles || []) { const e = (fb.entries || []).filter((x) => x.vid === v.id); if (!e.some((x) => inP(x.date))) continue;
          files.push({ name: `06 Fahrtenbuch/${fileSafe(v.name)} ${year}.pdf`, data: await fbPdf(v, e, year, rate) });
          files.push({ name: `06 Fahrtenbuch/${fileSafe(v.name)} ${tag}.xlsx`, data: xlsxBlob(fbSheets(v, e.filter((x) => inP(x.date)), rate)) }); } }
      if (parts.kassa) { const kassen = ls.get("kassen", []), ent = ls.get("kassaEntries", []);
        for (const k of kassen) { const l = ent.filter((e) => e.kasse === k.id && inP(e.date)).sort((a, b) => a.date.localeCompare(b.date) || (a.no || 0) - (b.no || 0)); if (!l.length) continue;
          const open = kbBalAt(ent, k, from, true); let bal = open; const rows = l.map((e) => { bal = kbR2(bal + kbSigned(e)); return [kbNo(e), e.date, e.beleg || (e.eigen ? "Eigenbeleg" : e.docId ? "Dokument" : ""), e.text + (e.stornoBy ? " (storniert)" : ""), e.cat, e.vat ?? "", e.kind === "ein" ? e.amount : "", e.kind === "aus" ? e.amount : "", bal]; });
          files.push({ name: `07 Kassabuch/${fileSafe(k.name)} ${tag}.pdf`, data: await tablePdf({ title: `Kassabuch ${k.name} – ${label}`, subtitle: co.name || "", landscape: true, kpis: [["Anfangsbestand", fmtMoney(open)], ["Endbestand", fmtMoney(bal)]],
            columns: [{ label: "Nr.", w: 1 }, { label: "Datum", w: 1 }, { label: "Beleg", w: 1.3 }, { label: "Text", w: 4 }, { label: "Kategorie", w: 2 }, { label: "USt %", w: 0.7, align: "right" }, { label: "Einnahmen €", w: 1.2, align: "right" }, { label: "Ausgaben €", w: 1.2, align: "right" }, { label: "Saldo €", w: 1.2, align: "right" }], rows }) }); } }
      if (parts.anlagen) { const as = ls.get("assets", []).filter((a) => (a.scope || "privat") === "firma");
        if (as.length) files.push({ name: "08 Anlagen Firma.xlsx", data: xlsxBlob([{ name: "Anlagen", head: ["Bezeichnung", "Marke", "Kategorie", "Kaufdatum", "Preis €", "Händler", "Seriennummer", "Notiz"], rows: as.map((a) => [a.name, a.brand || "", a.cat || "", a.date || "", toNum(a.price) || "", a.dealer || "", a.serial || "", a.note || ""]) }]) }); }
      if (parts.klaerung) {
        if (noBeleg.length) files.push({ name: "09 Fehlende Belege.pdf", data: await tablePdf({ title: `Firmenausgaben ohne Beleg – ${label}`, landscape: true, columns: [{ label: "Datum", w: 1 }, { label: "Konto", w: 1.6 }, { label: "Empfänger", w: 2.4 }, { label: "Zweck", w: 3.4 }, { label: "Betrag €", w: 1.1, align: "right" }], rows: noBeleg.map((r) => [r.t.date, r.acc?.name || "", r.t.counterparty || "", (r.t.purpose || "").slice(0, 120), r.t.amount]) }) });
        const ql = D.rows.filter((r) => r.t.ask && (r.t.ask.state !== "geklärt" || inP(r.t.date)));
        if (ql.length) files.push({ name: "10 Klärungsliste.pdf", data: await tablePdf({ title: "Klärungsliste", landscape: true, columns: [{ label: "Datum", w: 1 }, { label: "Empfänger", w: 2.2 }, { label: "Betrag €", w: 1, align: "right" }, { label: "Frage", w: 4 }, { label: "Antwort", w: 3.2 }, { label: "Status", w: 1 }], rows: ql.map((r) => [r.t.date, r.t.counterparty || "", r.t.amount, r.t.ask.q, r.t.ask.a || "", r.t.ask.state]) }) });
      }
      if (parts.kanzlei) { files.push({ name: `11 Buchungsexport/BMD Buchungsimport ${year}.csv`, data: bmdCsv(Yp) }, { name: `11 Buchungsexport/EXTF_Buchungsstapel_${year}.csv`, data: datevCsv(Yp) }); }
      if (parts.berichte) { files.push({ name: `12 Jahresbericht ${year}.pdf`, data: await stbReport("gesamt", "pdf", Yp, co) }, { name: `12 E1a Kennzahlen ${year}.xlsx`, data: await stbReport("e1a", "xlsx", Yp, co) }); }
      setBusy("Packe ZIP …");
      saveBlob(await zipBlob(files), `Steuerberater ${fileSafe(co.name || "")} ${tag}.zip`.replace(/\s+/g, " "));
      notify(`Paket mit ${files.length} Dateien erstellt`);
    } catch (e) { notify("Paket fehlgeschlagen: " + e.message); }
    finally { setBusy(""); }
  }
  return (
    <div className="stbpkg">
      <section className="tile">
        <div className="tilehead"><b>Zeitraum</b></div>
        <PSelect value={p} onChange={(e) => setP(e.target.value)}>{per.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</PSelect>
        <div className="stbkpis">
          <div><small className="muted">Firmenbuchungen</small><b>{firma.length}</b></div>
          <div><small className="muted">ohne Beleg</small><b className={noBeleg.length ? "red" : ""}>{noBeleg.length}</b></div>
          <div><small className="muted">unklar</small><b className={unklar.length ? "warnc" : ""}>{unklar.length}</b></div>
          <div><small className="muted">Kontoauszüge</small><b>{stm.length}</b></div>
        </div>
      </section>
      <section className="tile">
        <div className="tilehead"><b>Inhalt</b></div>
        {STB_PARTS.map(([k, l]) => <label key={k} className="check"><input type="checkbox" checked={!!parts[k]} onChange={(e) => setParts({ ...parts, [k]: e.target.checked })} /> {l}</label>)}
      </section>
      {(unklar.length > 0 || noBeleg.length > 0) && <div className="lookbox warn">Noch {unklar.length} unklare Buchungen und {noBeleg.length} Firmenausgaben ohne Beleg – sie kommen als Liste ins Paket.</div>}
      <button className="btn primary big" disabled={!!busy} onClick={build}>{busy || "⬇︎ ZIP erstellen"}</button>
      <small className="muted block">Die Datei wird auf diesem Gerät gespeichert. Von dort kannst du sie per Mail, Cloud oder USB-Stick an den Steuerberater weitergeben.</small>
    </div>
  );
}

/* ---------- Scanner (Docutain-Stil) ---------- */
const SCAN_FILTERS = [["original", "Original"], ["farbe", "Farbe"], ["dokument", "Dokument"], ["sw", "S/W"]];
const tick = () => new Promise((r) => setTimeout(r, 30));

function Scanner({ onDone, onClose, initial = null }) {
  const camRef = useRef(), galRef = useRef();
  const [pages, setPages] = useState([]);   // { src, corners, blob, url }
  const [edit, setEdit] = useState(null);   // { src, url, corners, idx }
  const [busy, setBusy] = useState("");
  const [filter, setFilter] = useState(() => ls.get("scanFilter", "dokument"));
  const [cash, setCash] = useState(false);

  // v1.5.0: Vorschau-Adressen wieder freigeben (vorher blieb bei jedem Filterwechsel ein Satz Bilder im Speicher)
  const urlsRef = useRef(new Map());
  useEffect(() => { const live = new Set(pages.map((p) => p.url)); for (const [u, at] of urlsRef.current) if (!live.has(u) && Date.now() - at > 5000) { URL.revokeObjectURL(u); urlsRef.current.delete(u); } }, [pages]);
  useEffect(() => () => { for (const u of urlsRef.current.keys()) URL.revokeObjectURL(u); }, []);
  async function render(src, corners, f) {
    const out = applyFilter(warp(src, corners), f);
    const blob = await toJpeg(out);
    const url = URL.createObjectURL(blob); urlsRef.current.set(url, Date.now()); return { blob, url };
  }
  const rawRef = useRef([]);
  async function onShot(file, idx = pages.length) {
    if (!file) return;
    rawRef.current[idx] = file;
    setBusy("Foto wird geladen …"); await tick();
    try { const src = await loadImage(file); setEdit({ src, url: src.toDataURL("image/jpeg", 0.75), corners: detectCorners(src), idx }); }
    catch (e) {
      // Bearbeitung nicht möglich (z. B. Speicher am Handy) → Foto unverändert übernehmen
      if ((await uiAsk(`Das Foto konnte nicht zum Zuschneiden geladen werden (${e.message}).\n\nFoto unverändert als Beleg übernehmen?`))) onDone(file, { cash });
    }
    finally { setBusy(""); }
  }
  useEffect(() => { if (initial) onShot(initial, 0); }, []);
  function rotate() {
    const s = edit.src, c = document.createElement("canvas");
    c.width = s.height; c.height = s.width;
    const ctx = c.getContext("2d"); ctx.translate(c.width, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(s, 0, 0);
    setEdit({ ...edit, src: c, url: c.toDataURL("image/jpeg", 0.75), corners: detectCorners(c) });
  }
  async function confirmCrop() {
    setBusy("Wird entzerrt …"); await tick();
    try {
      const r = await render(edit.src, edit.corners, filter);
      setPages((p) => { const n = [...p]; n[edit.idx] = { src: edit.src, corners: edit.corners, ...r }; return n; });
      setEdit(null);
    } catch (e) {
      const raw = rawRef.current[edit.idx];
      if (raw && (await uiAsk(`Entzerren fehlgeschlagen (${e.message}).\n\nFoto unverändert als Beleg übernehmen?`))) onDone(raw, { cash });
    } finally { setBusy(""); }
  }
  async function changeFilter(f) {
    setFilter(f); ls.set("scanFilter", f);
    setBusy("Filter …"); await tick();
    const np = []; for (const p of pages) np.push({ ...p, ...(await render(p.src, p.corners, f)) });
    setPages(np); setBusy("");
  }
  async function finish() {
    setBusy("Wird gespeichert …"); await tick();
    try {
    const stamp = new Date().toLocaleString("sv-SE").replace(" ", "_").replace(/:/g, "-").slice(0, 16);
    const file = pages.length === 1
      ? new File([pages[0].blob], `Scan_${stamp}.jpg`, { type: "image/jpeg" })
      : new File([await pagesToPdf(pages.map((p) => p.blob))], `Scan_${stamp}.pdf`, { type: "application/pdf" });
    onDone(file, { cash });
    } catch (e) { uiAlert("Speichern fehlgeschlagen: " + e.message); setBusy(""); }
  }

  return (
    <Win id="scanner" onClose={onClose} className="scanner" dirty={pages.length > 0} saveLabel="Fertig">
        <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onShot(e.target.files[0], edit?.idx ?? pages.length); e.target.value = ""; }} />
        <input ref={galRef} type="file" accept="image/*" hidden onChange={(e) => { onShot(e.target.files[0], edit?.idx ?? pages.length); e.target.value = ""; }} />
        <div className="panelhead">
          <b>{edit ? "Ecken anpassen" : "Scannen"}</b>
          {edit ? <button className="btn primary" onClick={confirmCrop}>Weiter</button>
            : <button className="btn primary" disabled={!pages.length} onClick={finish}>Fertig{pages.length > 1 ? ` (${pages.length})` : ""}</button>}
          <XBtn />
        </div>

        {!edit && !pages.length && (
          <div className="scanstart">
            <div style={{ fontSize: 56 }}>📷</div>
            <p>Bon, Rechnung oder Brief flach hinlegen – am besten auf dunklem Untergrund und mit gutem Licht.</p>
            <button className="btn primary big" onClick={() => camRef.current.click()}>📷 Foto aufnehmen</button>
            <button className="btn big" onClick={() => galRef.current.click()}>🖼 Aus Fotos wählen</button>
            <p className="muted small">Ränder werden automatisch erkannt und das Bild gerade gerückt. Mehrere Seiten werden zu einem PDF.</p>
          </div>
        )}

        {edit && (
          <>
            <CropEditor src={edit.src} url={edit.url} corners={edit.corners} onChange={(c) => setEdit({ ...edit, corners: c })} />
            <div className="actions center">
              <button className="btn" onClick={rotate}>↻ Drehen</button>
              <button className="btn" onClick={() => setEdit({ ...edit, corners: [[0, 0], [edit.src.width, 0], [edit.src.width, edit.src.height], [0, edit.src.height]] })}>⤢ Ganzes Bild</button>
              <button className="btn" onClick={() => camRef.current.click()}>📷 Neu</button>
            </div>
            <p className="muted small center-text">Ziehe die Ecken auf die Ränder des Dokuments.</p>
          </>
        )}

        {!edit && !!pages.length && (
          <>
            <div className="seg" style={{ marginTop: 8 }}>
              {SCAN_FILTERS.map(([k, l]) => <button key={k} className={filter === k ? "on" : ""} onClick={() => changeFilter(k)}>{l}</button>)}
            </div>
            <div className="scanpages">
              {pages.map((p, i) => (
                <div key={i} className="scanpage">
                  <img src={p.url} alt={`Seite ${i + 1}`} onClick={() => setEdit({ src: p.src, url: p.src.toDataURL("image/jpeg", 0.75), corners: p.corners, idx: i })} />
                  <div className="row1"><small className="muted">Seite {i + 1} · tippen zum Zuschneiden</small>
                    <button className="link red" onClick={() => setPages(pages.filter((_, j) => j !== i))}>Entfernen</button></div>
                </div>
              ))}
              <button className="scanadd" onClick={() => camRef.current.click()}><span>＋</span>Seite hinzufügen</button>
            </div>
            <label className="check cashcheck"><input type="checkbox" checked={cash} onChange={(e) => setCash(e.target.checked)} /> 💶 Bar bezahlt – nach dem Auslesen als Barausgabe buchen</label>
          </>
        )}
        {busy && <div className="busy"><div className="spinner" />{busy}</div>}
    </Win>
  );
}

function CropEditor({ src, url, corners, onChange }) {
  const svgRef = useRef(); const drag = useRef(-1);
  const W = src.width, H = src.height, r = Math.max(W, H) / 32;
  const pos = (e) => {
    const b = svgRef.current.getBoundingClientRect();
    return [Math.min(W, Math.max(0, ((e.clientX - b.left) / b.width) * W)), Math.min(H, Math.max(0, ((e.clientY - b.top) / b.height) * H))];
  };
  const down = (i) => (e) => { e.preventDefault(); drag.current = i; svgRef.current.setPointerCapture(e.pointerId); };
  const move = (e) => { if (drag.current < 0) return; const n = corners.map((c) => [...c]); n[drag.current] = pos(e); onChange(n); };
  const up = () => { drag.current = -1; };
  const poly = corners.map((c) => c.join(",")).join(" ");
  return (
    <div className="crop" style={{ aspectRatio: `${W} / ${H}`, width: `min(100%, calc(62dvh * ${W / H}))` }}>
      <img src={url} alt="" draggable={false} />
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <path d={`M0 0H${W}V${H}H0Z M${corners.map((c) => c.join(" ")).join(" L")}Z`} fill="#0009" fillRule="evenodd" />
        <polygon points={poly} fill="none" stroke="#0b63f6" strokeWidth={r / 5} />
        {corners.map((c, i) => (
          <circle key={i} cx={c[0]} cy={c[1]} r={r} fill="#ffffffdd" stroke="#0b63f6" strokeWidth={r / 5} onPointerDown={down(i)} style={{ cursor: "grab", touchAction: "none" }} />
        ))}
      </svg>
    </div>
  );
}

/* Bargeld / Buchung schnell erfassen – im Fenster, als Übersichts-Widget und im Reiter „Barausgabe“ */
function CashForm({ init, accounts, categories, onSave, onScan, addCategory, compact = false, autoFocus = false }) {
  const cashAcc = accounts.find((a) => a.kind === "cash");
  const [accountId, setAccountId] = useState(init?.accountId || cashAcc?.id || accounts[0]?.id || "new-cash");
  const [dir, setDir] = useState("out");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayISO());
  const [text, setText] = useState("");
  const [category, setCategory] = useState("Lebensmittel & Haushalt");
  const [extra, setExtra] = useState([]);
  const [att, setAtt] = useState(null); // { file, opts, url }
  const [busy, setBusy] = useState(false);
  const fileRef = useRef();
  const val = parseAmt(amount);
  const ok = val > 0 && date && text.trim() && !busy;
  const setFile = (file, opts = {}) => setAtt((old) => { if (old?.url) URL.revokeObjectURL(old.url); return file ? { file, opts, url: file.type.startsWith("image/") ? URL.createObjectURL(file) : null } : null; });
  useEffect(() => () => att?.url && URL.revokeObjectURL(att.url), []);
  const save = async () => {
    if (!ok) return; setBusy(true);
    try {
      await onSave({ accountId, date, amount: dir === "out" ? -val : val, counterparty: text.trim(), purpose: "", category: dir === "in" && category === "Lebensmittel & Haushalt" ? "Einnahmen" : category }, att);
      setAmount(""); setText(""); setFile(null);
    } finally { setBusy(false); }
  };
  const cats = [...new Set([...categories, ...extra, category])];
  return (
    <div className={"cashform" + (compact ? " compact" : "")}>
      <div className="seg">
        <button className={dir === "out" ? "on" : ""} onClick={() => setDir("out")}>Ausgabe</button>
        <button className={dir === "in" ? "on" : ""} onClick={() => setDir("in")}>Einnahme</button>
      </div>
      <input className="bigamount" inputMode="decimal" placeholder="0,00 €" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus={autoFocus}
        onKeyDown={(e) => e.key === "Enter" && save()} />
      <label>Wofür / bei wem<input value={text} onChange={(e) => setText(e.target.value)} placeholder="z. B. Bäckerei, Trinkgeld, Flohmarkt" onKeyDown={(e) => e.key === "Enter" && save()} /></label>
      <div className="grid2">
        <label>Datum<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label>Konto
          <PSelect value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.icon && a.icon !== "none" ? a.icon : kindIcon(a.kind)} {a.name}</option>)}
            {!cashAcc && <option value="new-cash">💶 Geldbörse (neu)</option>}
          </PSelect>
        </label>
      </div>
      <label>Kategorie
        <PSelect value={category} onChange={async (e) => {
          if (e.target.value !== "__new") return setCategory(e.target.value);
          const n = ((await uiPrompt("Name der neuen Kategorie:")) || "").trim(); if (!n) return;
          addCategory?.(n); setExtra((x) => [...x, n]); setCategory(n);
        }}>
          {cats.map((c) => <option key={c}>{c}</option>)}
          {addCategory && <option value="__new">＋ Neue Kategorie …</option>}
        </PSelect>
      </label>
      <div className="cashatt">
        <small className="muted">Beleg (optional)</small>
        {att ? (
          <div className="attchip">
            {att.url ? <img src={att.url} alt="" /> : <span className="attpdf">PDF</span>}
            <span className="grow">{att.opts?.scanned ? "Gescannter Beleg" : att.file.name}</span>
            <button className="iconbtn" title="Entfernen" aria-label="Beleg entfernen" onClick={() => setFile(null)}>✕</button>
          </div>
        ) : (
          <div className="attbtns">
            {onScan && <button className="btn" onClick={() => onScan((f, o) => setFile(f, { ...o, scanned: true }))}>📷 Scannen</button>}
            <button className="btn" onClick={() => fileRef.current.click()}>🖼 Foto / Datei</button>
            <input ref={fileRef} type="file" accept="image/*,application/pdf" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) setFile(f); }} />
          </div>
        )}
      </div>
      <button className="btn primary cashsave" disabled={!ok} onClick={save}>{busy ? "Speichert …" : "Speichern"}</button>
    </div>
  );
}

/* ---------- Detailansicht ---------- */
function PayQR({ doc, notify }) {
  const [src, setSrc] = useState("");
  const payload = epcPayload(doc);
  useEffect(() => { QRCode.toDataURL(payload, { errorCorrectionLevel: "M", margin: 2, width: 260 }).then(setSrc).catch(() => setSrc("")); }, [payload]);
  return (
    <div className="qr">
      {src && <img src={src} alt="Zahlen-mit-Code QR" />}
      <div>
        <p className="small muted">Mit der Banking-App (z. B. George → „Scannen“) einlesen.</p>
        <button className="link" onClick={() => copy(doc.payment.iban, notify)}>IBAN kopieren</button><br />
        {doc.payment.reference && <button className="link" onClick={() => copy(doc.payment.reference, notify)}>Referenz kopieren</button>}
      </div>
    </div>
  );
}
function Detail({ doc, categories, docGroups = [], addCategoryEx, onClose, saveDoc, trashDoc, reanalyze, notify, bookCash, txs = [], accounts = [], linkTx }) {
  useEffect(() => { markSeen(doc?.id); }, [doc?.id]);
  const [linkOpen, setLinkOpen] = useState(false), [prevOpen, setPrevOpen] = useState(false);
  // v1.0.6: am Computer öffnet die Vorschau direkt neben dem Dialog (Zustand wird gemerkt), am Handy/iPad wie bisher als eigenes Fenster
  const wideDet = useMedia("(min-width:1000px)") && !IS_TABLET;
  const [sideOpen, setSideOpen] = useState(() => !!ls.get("detSidePrev", false));
  const dockedDet = useDocked("doc");   // v1.0.25: rechts angedockt → Vorschau als eigenes Fenster, als Popup → rechts angehängt
  const side = wideDet && sideOpen && !dockedDet;
  const toggleSide = () => setSideOpen((v) => { ls.set("detSidePrev", !v); return !v; });
  const [sideW, setSideW] = useState(() => ls.get("detSidePrevW", 560));
  useEffect(() => { const t = setTimeout(() => ls.set("detSidePrevW", sideW), 200); return () => clearTimeout(t); }, [sideW]);
  const [newCat, setNewCat] = useState(false);
  const [lq, setLq] = useState("");
  const [url, setUrl] = useState(null);
  const [blob, setBlob] = useState(null);
  const [d, setD] = useState(doc);
  const [showText, setShowText] = useState(false);

  // v1.5.0: ändert sich das Dokument im Hintergrund (KI-Auslesen fertig, Abgleich), bleiben die Felder erhalten, die man gerade selbst geändert hat –
  // vorher wurden ungespeicherte Eingaben überschrieben
  const docBase = useRef(doc);
  useEffect(() => {
    const base = docBase.current; docBase.current = doc;
    if (!base || base.id !== doc.id) return setD(doc);
    setD((cur) => { const mine = {}; for (const k of Object.keys(cur)) if (JSON.stringify(cur[k]) !== JSON.stringify(base[k])) mine[k] = cur[k]; return { ...doc, ...mine }; });
  }, [doc]);
  useEffect(() => {
    let u;
    db.getFile(doc.id).then((b) => { if (b) { setBlob(b); u = URL.createObjectURL(b); setUrl(u); } });
    return () => u && URL.revokeObjectURL(u);
  }, [doc.id]);

  const set = (patch) => setD((x) => ({ ...x, ...patch }));
  const setC = (patch) => set({ contract: { provider: d.sender || "", active: true, ...d.contract, ...patch } });
  const setP = (patch) => set({ payment: { recipient: d.sender || "", ...d.payment, ...patch } });
  const dirty = JSON.stringify(d) !== JSON.stringify(doc);
  const setDl = (id, patch) => set({ deadlines: d.deadlines.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  const ext = doc.mimeType === "application/pdf" ? "pdf" : "jpg";
  const safeName = (d.title || "dokument").replace(/[\\/:*?"<>|]/g, "-");

  return (
    <Win dock="doc" tint={tintOf(d)} id="detail" onClose={onClose} center dirty={dirty} className={side ? "detsplit" : ""} extraW={side ? sideW : 0} onExtraW={setSideW}>
        <div className="detbody"><div className="detcol">
        <div className="panelhead">
          <b>Dokument</b>
          {wideDet && !dockedDet
            ? <button className={"btn detprevbtn" + (side ? " on" : "")} title={side ? "Vorschau ausblenden" : "Vorschau daneben anzeigen"} aria-pressed={side} onClick={toggleSide}><IcoEye /> <span>Vorschau</span></button>
            : <button className="btn detprevbtn" title="Vorschau öffnen" onClick={() => setPrevOpen(true)}><IcoEye /> <span>Vorschau</span></button>}
          <button className="btn primary" disabled={!dirty} onClick={() => saveDoc(d)}>Speichern</button>
          <XBtn />
        </div>
        <div className="detform">

        {url && (doc.mimeType.startsWith("image/")
          ? <img className="preview" src={url} alt="" onClick={() => window.open(url)} />
          : <div className="pdfbox"><Thumb d={doc} /><div className="grow"><b className="clamp">{doc.fileName || doc.title}</b></div></div>)}
        <div data-dockhead="" className="dochead2"><ScopeSelect obj={d} onPick={(p) => set({ ...p, scopeManual: true })} /><AreaSelect d={d} onPick={(k) => set({ areaManual: k })} /></div>
        <div className="labels" style={{ marginBottom: 4 }}><Label c={d.category} sub={d.subcategory} />{d.taxRelevant && <span className="label tax">Steuer</span>}{d.contract && <span className="label">Vertrag</span>}</div>

        {doc.status === "error" && <div className="err">Analyse fehlgeschlagen: {doc.error}</div>}
        {doc.status === "processing" && <div className="muted">Wird analysiert …</div>}

        <label>Titel<input value={d.title || ""} onChange={(e) => set({ title: e.target.value })} /></label>
        <div className="grid2">
          <label>Kategorie
            <PSelect value={d.category} onChange={(e) => (e.target.value === "__new" ? setNewCat(true) : set({ category: e.target.value, ...(e.target.value !== d.category ? { subcategory: null } : {}) }))}>
              {[...new Set([...categories, d.category])].map((c) => <option key={c}>{c}</option>)}
              {addCategoryEx && <option value="__new">＋ Neue Kategorie …</option>}
            </PSelect>
          </label>
          <SubSelect cat={d.category} value={d.subcategory} onChange={(v) => set({ subcategory: v })} />
          {newCat && createPortal(<NewCategoryWin groups={docGroups} existing={categories} defGroup={docGroups.find((g) => g.cats.includes(d.category))?.id}
            onClose={() => setNewCat(false)} onCreate={(n, gid, st) => { addCategoryEx(n, gid, st); set({ category: n, subcategory: null }); }} />, document.querySelector(".app") || document.body)}
          <label>Typ<input value={d.docType || ""} onChange={(e) => set({ docType: e.target.value })} /></label>
          <label>Absender<input value={d.sender || ""} onChange={(e) => set({ sender: e.target.value })} /></label>
          <label>Datum<input type="date" value={d.documentDate || ""} onChange={(e) => set({ documentDate: e.target.value })} /></label>
        </div>
        <label className="check"><input type="checkbox" checked={!!d.taxRelevant} onChange={(e) => set({ taxRelevant: e.target.checked })} /> 🧾 Steuerrelevant</label>

        <fieldset>
          <legend>Betrag</legend>
          <div className="row fxhead"><div className="seg">
            {[["ausgabe", "Ausgabe"], ["einnahme", "Einnahme"], ["keine", "Nur Info"]].map(([k, l]) => (
              <button key={k} className={(d.direction || "keine") === k ? "on" : ""} onClick={() => set({ direction: k })}>{l}</button>
            ))}
          </div><CurSelect value={d.amount?.currency} onChange={(c) => set({ amount: { ...(d.amount || {}), currency: c, fx: null, fxDate: null, fxSrc: null, eur: null } })} /></div>
          <div className="grid4 amtgrid">
            {[["total", "Brutto"], ["net", "Netto"], ["vat", "USt"], ["payout", "Zahlbetrag"]].map(([k, l]) => (
              <label key={k} title={k === "payout" ? "Ausbezahlt / Zahlbetrag – z. B. Netto-Auszahlung beim Lohnzettel" : undefined}>{l}
                <AmtInput value={d.amount?.[k]} placeholder={k === "payout" && d.amount && payAmt(d) != null ? amtStr(payAmt(d)) : ""}
                  onChange={(n) => set({ amount: { currency: "EUR", ...d.amount, [k]: n } })} />
              </label>
            ))}
          </div>
          {d.amount && docCur(d) !== "EUR" && <FxRow cur={docCur(d)} date={d.documentDate} amount={d.amount.total} fx={d.amount.fx} fxDate={d.amount.fxDate} fxSrc={d.amount.fxSrc} eur={d.amount.eur} onPatch={(x) => set({ amount: { ...d.amount, ...x } })} />}
          {d.amount && payAmt(d) !== d.amount.total && <p className="muted small">Gerechnet wird mit dem ausbezahlten Betrag {fmtMoney(payAmt(d), docCur(d))} (z. B. Netto-Auszahlung beim Lohnzettel).</p>}
          {d.amount?.total != null && d.direction === "ausgabe" && (
            <div className="row1" style={{ alignItems: "center" }}>
              <label className="check"><input type="checkbox" checked={!!d.paid} onChange={(e) => set({ paid: e.target.checked })} /> Bezahlt{doc.paidCash ? " (bar)" : ""}</label>
              {!doc.paid && <button className="btn" style={{ marginTop: 8 }} onClick={() => bookCash({ ...doc, ...d })}>💶 Bar bezahlt</button>}
            </div>
          )}
        </fieldset>


        {(() => {
          const linked = txs.find((t) => t.docId === doc.id);
          const accN = (id) => accounts.find((a) => a.id === id)?.name || "";
          const target = docCur(d) !== "EUR" && canEur(d) ? payEur(d) : payAmt(d), dd = d.documentDate || doc.createdAt?.slice(0, 10) || todayISO();
          const days = (x) => Math.abs((new Date(x) - new Date(dd)) / 864e5);
          const qn = norm(lq);
          const cands = !linkOpen ? [] : txs.filter((t) => t.id !== linked?.id && t.kind !== "broker")
            .filter((t) => !qn || norm(`${t.counterparty} ${t.purpose} ${t.amount}`).includes(qn))
            .map((t) => ({ t, score: (target ? Math.abs(Math.abs(t.amount) - target) : 0) * 10 + days(t.date) }))
            .sort((a, b) => a.score - b.score).slice(0, 8).map((x) => x.t);
          return (
            <fieldset>
              <legend>Buchung</legend>
              {linked ? (
                <div className="frow">
                  <CatIcon c={linked.category} />
                  <div className="grow"><b>{linked.counterparty || linked.purpose || "Buchung"}</b><small className="muted block">{fmtDate(linked.date)} · {accN(linked.accountId)}</small></div>
                  <b className={linked.amount > 0 ? "pos" : ""}>{fmtMoney(linked.amount, linked.currency)}</b>
                  <button className="link red" onClick={() => linkTx(linked.id, null)}>Lösen</button>
                </div>
              ) : <p className="muted small">Noch keiner Kontobuchung zugeordnet.</p>}
              {!linkOpen ? <button className="btn" onClick={() => setLinkOpen(true)}>🔗 {linked ? "Andere Buchung wählen" : "Mit Buchung verknüpfen"}</button> : (
                <div className="linkpick">
                  <SearchBox className="sbplain" icon={false} placeholder="Buchung suchen (Empfänger, Betrag …)" value={lq} onChange={setLq} />
                  {cands.map((t) => (
                    <button key={t.id} className="frow click linkopt" onClick={() => { linkTx(t.id, doc.id); setLinkOpen(false); notify("Beleg mit Buchung verknüpft"); }}>
                      <CatIcon c={t.category} size={32} />
                      <span className="grow"><b className="one">{t.counterparty || t.purpose || "Buchung"}</b><small className="muted block">{fmtDate(t.date)} · {accN(t.accountId)}{t.docId ? " · hat schon Beleg" : ""}</small></span>
                      <b className={t.amount > 0 ? "pos" : ""}>{fmtMoney(t.amount, t.currency)}</b>
                    </button>
                  ))}
                  {!cands.length && <p className="muted small">Keine passenden Buchungen – erst Umsätze importieren.</p>}
                  <button className="link" onClick={() => setLinkOpen(false)}>Abbrechen</button>
                </div>
              )}
            </fieldset>
          );
        })()}

        {(d.direction === "ausgabe" || d.payment) && (
          <fieldset>
            <legend>Bezahlen</legend>
            <div className="grid2">
              <label>Empfänger<input value={d.payment?.recipient ?? ""} onChange={(e) => setP({ recipient: e.target.value })} /></label>
              <label>IBAN<input value={d.payment?.iban ?? ""} onChange={(e) => setP({ iban: e.target.value.replace(/\s/g, "").toUpperCase() })} /></label>
              <label>BIC<input value={d.payment?.bic ?? ""} onChange={(e) => setP({ bic: e.target.value })} /></label>
              <label>Referenz<input value={d.payment?.reference ?? ""} onChange={(e) => setP({ reference: e.target.value })} /></label>
            </div>
            {d.payment?.iban && !d.paid && <PayQR doc={d} notify={notify} />}
          </fieldset>
        )}

        <fieldset>
          <legend>Vertrag / Abo</legend>
          <label className="check"><input type="checkbox" checked={!!d.contract && d.contract.active !== false}
            onChange={(e) => (e.target.checked ? setC({ active: true }) : d.contract && setC({ active: false }))} /> Laufender Vertrag (zählt zu Fixkosten)</label>
          {d.contract && (
            <div className="grid2">
              <label>Anbieter<input value={d.contract.provider || ""} onChange={(e) => setC({ provider: e.target.value })} /></label>
              <label>Kundennr.<input value={d.contract.customerNumber || ""} onChange={(e) => setC({ customerNumber: e.target.value })} /></label>
              <label>Betrag<AmtInput value={d.contract.amount} onChange={(n) => setC({ amount: n })} /></label>
              <label>Intervall
                <PSelect value={d.contract.interval || ""} onChange={(e) => setC({ interval: e.target.value })}>
                  <option value="">–</option>{Object.keys(INTERVAL_FACTOR).map((k) => <option key={k}>{k}</option>)}
                </PSelect>
              </label>
              <label>Vertragsende<input type="date" value={d.contract.endDate || ""} onChange={(e) => setC({ endDate: e.target.value })} /></label>
              <label>Kündigen bis<input type="date" value={d.contract.cancelBy || ""} onChange={(e) => setC({ cancelBy: e.target.value })} /></label>
            </div>
          )}
        </fieldset>

        <label>Tags (mit Komma trennen)
          <ListInput value={d.tags || []} clean={(t) => norm(t).trim()} onChange={(tags) => set({ tags })} />
        </label>

        <fieldset>
          <legend>Fristen</legend>
          {(d.deadlines || []).map((x) => (
            <div key={x.id} className="dlrow">
              <input type="checkbox" checked={x.done} onChange={(e) => setDl(x.id, { done: e.target.checked })} />
              <input value={x.label} onChange={(e) => setDl(x.id, { label: e.target.value })} />
              <input type="date" value={x.date} onChange={(e) => setDl(x.id, { date: e.target.value })} />
              <button className="link" onClick={() => downloadIcs([[x, d]], "frist.ics")}>📅</button>
              <button className="link red" onClick={() => set({ deadlines: d.deadlines.filter((y) => y.id !== x.id) })}>✕</button>
            </div>
          ))}
          <button className="link" onClick={() => set({ deadlines: [...(d.deadlines || []), { id: uid(), label: "Frist", date: todayISO(), done: false }] })}>＋ Frist hinzufügen</button>
        </fieldset>

        {d.dupOf && dupCtx.docs().some((x) => x.id === d.dupOf && !x.deletedAt) && (() => { const o = dupCtx.docs().find((x) => x.id === d.dupOf); return (<div className="dupbox">
          <span className="grow">⚠️ Mögliches Duplikat von „<b>{o.title}</b>“{d.dupWhy ? ` – ${d.dupWhy}` : ""}</span>
          <div className="row"><button className="link" onClick={() => dupCtx.open?.(o.id)}>Vergleichen</button><button className="link" onClick={() => set({ dupOf: undefined, dupWhy: undefined, dupOk: [...(d.dupOk || []), o.id] })}>Ist kein Duplikat</button><button className="link red" onClick={() => trashDoc(doc)}>In den Papierkorb</button></div></div>); })()}
        {(() => { const e = rtDocEnd(d); const on = e && e >= todayISO(); return (<div className={"rtbox" + (on ? " on" : "")}>
          <span className="grow">{on ? <>🔒 Aufbewahrungspflicht bis <b>{fmtDate(e)}</b></> : e ? <>Aufbewahrungsfrist abgelaufen ({fmtDate(e)}) – darf gelöscht werden</> : <>Keine Aufbewahrungspflicht</>}</span>
          <span className="rtsel"><PSelect title="Aufbewahrung" value={d.retainYears == null ? "" : String(d.retainYears)} onChange={(ev) => set({ retainYears: ev.target.value === "" ? undefined : +ev.target.value })}>{RT_YEARS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</PSelect></span></div>); })()}
        {d.einvoice && <div className="eibox"><b>🧾 E-Rechnung · {d.einvoice.format}</b><small className="muted block">Daten exakt aus dem eingebetteten XML übernommen{d.einvoice.source === "xml" ? " · aus XML-Datei erzeugte Ansicht, Original-XML ist im PDF enthalten" : ""}</small>
          <div className="row"><button className="link" onClick={async () => { const b = blob || (await db.getFile(doc.id)); const l = b ? await (await import("../einvoice.js")).pdfEmbeddedXml(new Uint8Array(await b.arrayBuffer())) : []; if (!l.length) return notify("Kein XML gefunden"); download(new Blob([l[0].xml], { type: "application/xml" }), l[0].name || `${safeName}.xml`); }}>⬇︎ XML herunterladen</button>
            <button className="link" onClick={() => reanalyze(doc, { ai: true })}>↻ Stattdessen mit KI auslesen</button></div></div>}
        {d.summary && <p className="summary">{d.summary}</p>}
        <label>Notizen<textarea rows={3} value={d.notes || ""} onChange={(e) => set({ notes: e.target.value })} /></label>

        <div className="textinfo">
          {d.fullText ? <>
            <span className="ok">✓ Text durchsuchbar</span><small className="muted">{d.fullText.length.toLocaleString("de-AT")} Zeichen – wird bei der Suche mit durchsucht</small>
            <span className="grow" />
            <button className="link" onClick={async () => { try { await navigator.clipboard.writeText(d.fullText); notify("Text kopiert"); } catch { setShowText(true); } }}>📋 Text kopieren</button>
            <button className="link" onClick={() => setShowText(!showText)}>{showText ? "Ausblenden" : "Anzeigen"}</button>
          </> : <>
            <span className="muted">Kein Text ausgelesen</span><span className="grow" />
            <button className="link" onClick={() => reanalyze(doc)}>↻ Mit Claude auslesen</button>
          </>}
        </div>
        {showText && d.fullText && <pre className="fulltext">{d.fullText}</pre>}

        <div className="actions">
          {blob && <button className="btn" onClick={() => download(blob, `${safeName}.${ext}`)}>⬇︎ Datei</button>}
          <button className="btn" onClick={() => reanalyze(doc)}>↻ Neu analysieren</button>
          <button className="btn danger" onClick={() => trashDoc(doc)}>🗑 Papierkorb</button>
        </div>
        <p className="muted small">{doc.fileName} · {(doc.size / 1024).toFixed(0)} KB · hinzugefügt {new Date(doc.createdAt).toLocaleString("de-AT")}</p>
        </div></div>
        {side && <SidePreview d={doc} blob={blob} onPrint={() => (blob ? printBlobs([blob], d.title || doc.title) : printDoc(doc))} />}
        </div>
        {!side && prevOpen && createPortal(
          <Win id="docprev" onClose={() => setPrevOpen(false)} dirty={false} className="docprevwin" fitDoc={doc}>
            <div className="panelhead"><b className="clamp">{doc.title}</b><button className="iconbtn" title="Drucken" aria-label="Drucken" onClick={() => printDoc(doc)}><IcoPrint /></button><XBtn /></div>
            <SidePreview d={doc} noPrint />
          </Win>, document.querySelector(".app") || document.body)}
    </Win>
  );
}

export { Detail, RlPanelIntl, Scanner, StbPage };
