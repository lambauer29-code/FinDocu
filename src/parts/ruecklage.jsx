// v1.5.0: aus App.jsx ausgelagert – wird erst geladen, wenn dieser Bereich geöffnet wird (schnellerer Start).
// Erzeugt mit dem Aufteil-Werkzeug; der Inhalt ist unverändert aus App.jsx übernommen.
import { useState } from "react";
import { PSelect, RL_TRADE, RL_TRADE_TXT, RlKuBar, RlShowToggles, fmtDate, fmtMoney, fmtStamp, ls, lsSetEv, r2e, rlCfgGet, rlCompute, rlGo, rlSalaryData, stbAiCall, stbOpt, todayISO, useRl } from "../App.jsx";

const RL_SAL = [["ki", "🤖 KI schätzt aus den Gehaltseingängen"], ["lz", "📄 Lohnzettel (Kennzahl 245) eintragen"], ["brutto", "💶 Brutto-Monatsgehalt eintragen"], ["keine", "Kein Gehalt / keine Anstellung"]];
const RL_SVS = [["ki", "🤖 KI entscheidet"], ["gewerbe", "Gewerbeschein (GSVG, Mindestbeitrag)"], ["neu", "Neue Selbständige (Versicherungsgrenze)"], ["ausnahme", "Kleinstunternehmer-Ausnahme (nur Unfallvers.)"], ["keine", "Keine SVS"]];
const RL_SVS_TXT = { gewerbe: "Gewerbeschein (GSVG)", neu: "Neue Selbständige", ausnahme: "Kleinstunternehmer-Ausnahme", keine: "keine SVS" };
async function rlRunAi(year, D, txs, cfg, notify) {
  const y = String(year), O = stbOpt(), r = rlCompute(y, D, txs, cfg, {});
  const cats = {}; for (const l of r.Y.used) { const k = (l.amount > 0 ? "+" : "-") + (l.cat || "Sonstiges"); cats[k] = r2e((cats[k] || 0) + l.amount); }
  const data = { jahr: y, stand: todayISO(), gewinnBisher: r.profitY, gewinnVorSvsHochgerechnet: r.P, svsGebuchtAlsAusgabe: r.sv9225, svsGezahlt: r.svPaid, estGezahlt: r.estPaid,
    umsatzBisher: r.umsY, umsatzHochrechnung: r.umsP, umsatzVorjahr: r.umsPrev, kleinunternehmer: r.ku,
    taetigkeit: ls.get("stbActivity", {}), beschreibung: ls.get("stbBizDesc", ""), kiEinordnung: O.ai ? { activity: O.ai.activity, incomeType: O.ai.incomeType, socialInsurance: O.ai.socialInsurance, kind: O.ai.kind, capital: O.ai.profile?.capital } : null,
    depots: O.depots || null, kategorien: Object.entries(cats).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 25),
    gehalt: { modus: cfg.salary, lohnzettelKz245: cfg.lz?.[y] || null, bruttoMonat: cfg.gross || null, eingaenge: rlSalaryData(D, y) } };
  const res = await stbAiCall({ mode: "reserve", year: y, data });
  const m = { ...ls.get("rlAi", {}), [y]: { ...res, year: y } }; lsSetEv("rlAi", m);
  notify?.("KI-Auswertung übernommen");
  return res;
}
function RlPanelAT({ txs, accounts, docs, year: year0, compact = false, setTab, notify }) {
  const [year, setYear] = useState(year0 || todayISO().slice(0, 4));
  const { r, D, cfg, aiMap } = useRl(txs, accounts, docs, year);
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const setCfg = (p) => lsSetEv("rlCfg", { ...rlCfgGet(), ...p });
  if (!r) return <section className="tile"><p className="muted">Rücklage konnte nicht berechnet werden.</p></section>;
  const runAi = async () => { setBusy(true); setErr(""); try { await rlRunAi(year, D, txs, cfg, notify); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  const ai = aiMap?.[r.y];
  if (compact) return (<section className="tile rlcard click" onClick={() => rlGo(setTab)}>
    <div className="tilehead"><b>💰 Rücklage {r.y}</b><small>{r.cur && r.f > 1 ? "hochgerechnet" : ""}</small></div>
    <div className="rlkpis sm"><div><small>Zurücklegen</small><b>{fmtMoney(r.total)}</b></div><div><small>Einkommensteuer</small><b>{fmtMoney(r.estOwed)}</b></div><div><small>SVS</small><b>{fmtMoney(r.svsOwed)}</b></div></div>
    <small className="muted block">≈ {fmtMoney(r.monthly)} pro Monat{r.salNeedAi ? " · Gehalt fehlt noch (KI-Auswertung starten)" : ""}</small>
    {r.ku && <RlKuBar r={r} small />}
  </section>);
  const years = [...new Set([todayISO().slice(0, 4), String(+todayISO().slice(0, 4) - 1), ...txs.map((t) => (t.date || "").slice(0, 4))])].filter(Boolean).sort().reverse().slice(0, 4);
  const row = (l, v, sub) => <div><span>{l}{sub && <small className="muted block">{sub}</small>}</span><b>{v}</b></div>;
  const pctTxt = (v) => String(+(v * 100).toFixed(2)).replace(".", ",") + " %";
  return (<div className="rlpage">
    <div className="row stbtoolbar"><div className="chips">{years.map((y) => <button key={y} className={"chip" + (year === y ? " on" : "")} onClick={() => setYear(y)}>{y}</button>)}</div><span className="grow" />
      <button className="btn" disabled={busy} onClick={runAi}>{busy ? "⏳ KI prüft …" : ai ? "🤖 KI neu auswerten" : "🤖 Mit KI auswerten"}</button></div>
    {err && <p className="red small">✕ {err}</p>}
    {r.salNeedAi && <div className="rlnote">Für die Einkommensteuer fehlt noch dein Einkommen aus der Anstellung. <button className="link" disabled={busy} onClick={runAi}>KI aus den Gehaltseingängen schätzen lassen</button> oder unten selbst eintragen.</div>}
    <section className="tile">
      <div className="tilehead"><b>💰 Rücklage {r.y}</b><small>{r.cur && r.f > 1 ? `Stand ${fmtDate(todayISO())} · aufs Jahr hochgerechnet` : "Gesamtjahr"}</small></div>
      <div className="rlkpis"><div><small>Zurücklegen gesamt</small><b>{fmtMoney(r.total)}</b></div><div><small>Einkommensteuer</small><b>{fmtMoney(r.estOwed)}</b></div><div><small>SVS</small><b>{fmtMoney(r.svsOwed)}</b></div></div>
      <div className="rlrows">
        {row("Gewinn Firma bisher", fmtMoney(r.profitY), "Einnahmen − Ausgaben laut Steuerberater-Auswertung")}
        {r.f > 1 && row("Gewinn vor SVS, hochgerechnet", fmtMoney(r.P))}
        {row("Einordnung", RL_TRADE_TXT[r.trade] || r.trade, cfg.trade === "ki" ? (ai?.tradeWhy || "aus der KI-Einordnung der Tätigkeit") : "selbst gewählt")}
        {r.Pb > 0 && row("SVS-Beiträge Jahr", fmtMoney(r.svsTotal), `${RL_SVS_TXT[r.svsT] || r.svsT}${r.svsBG ? ` · Beitragsgrundlage ${fmtMoney(r.svsBG)} × ${pctTxt(r.R.kv + r.R.pv + r.R.sv)}` : r.svsT === "neu" ? ` · unter der Versicherungsgrenze ${fmtMoney(r.R.vg)}` : ""}${cfg.svs === "ki" && ai?.svsWhy ? " · " + ai.svsWhy : ""}`)}
        {r.Pb > 0 && row("Gewinnfreibetrag", "− " + fmtMoney(r.gfb), `${pctTxt(r.R.gfbRate)} bis ${fmtMoney(r.R.gfbCap)} Gewinn`)}
        {r.Pb > 0 && row("Einkommen aus Anstellung", r.salNeedAi ? "fehlt" : fmtMoney(r.S), cfg.salary === "ki" ? ai?.salaryWhy || "KI-Schätzung" : (RL_SAL.find(([k]) => k === cfg.salary) || [])[1])}
        {r.Pb > 0 && row("Dein Grenzsteuersatz", pctTxt(r.marg), r.S > 0 && r.base - r.gfb <= r.R.vfb * 2 ? `Veranlagungsfreibetrag ${fmtMoney(r.R.vfb)} berücksichtigt` : "")}
        {r.Pb > 0 && row("Einkommensteuer auf den Firmengewinn", fmtMoney(r.estB), `Steuerbasis ${fmtMoney(r.T)} zusätzlich zum Gehalt`)}
        {r.Pk > 0 && row("Kapitalertragsteuer", r.kestInl ? "vom Broker abgezogen" : fmtMoney(r.estK), r.kestInl ? "inländisches Depot – KESt wird automatisch einbehalten" : `${pctTxt(r.R.kest)} auf ${fmtMoney(r.Pk)}`)}
        {row("Schon bezahlt", fmtMoney(r.estPaid + r.svPaid), `Finanzamt ${fmtMoney(r.estPaid)} · SVS ${fmtMoney(r.svPaid)} (aus den Buchungen erkannt, unten änderbar)${r.svPaid > r.svsTotal + 1 ? ` · SVS voraussichtlich Gutschrift ≈ ${fmtMoney(r.svPaid - r.svsTotal)}` : ""}${r.estPaid > r.estTotal + 1 ? ` · Finanzamt voraussichtlich Gutschrift ≈ ${fmtMoney(r.estPaid - r.estTotal)}` : ""}`)}
      </div>
      {r.total > 0 && <div className="rlhint">➜ Empfehlung: <b>{fmtMoney(r.monthly)} pro Monat</b> auf ein eigenes Sparkonto (Dauerauftrag)</div>}
      {r.svsOwed > 0 && <small className="muted block">SVS: Vorgeschrieben wird zunächst vorläufig, die Nachzahlung kommt meist erst 2–3 Jahre später (Nachbemessung) – das Geld bis dahin reserviert lassen.</small>}
      <small className="muted block">Schätzung für die Rücklage – keine Steuerberechnung. Maßgeblich sind Bescheid bzw. Steuerberater.</small>
    </section>
    {r.ku && <section className="tile"><RlKuBar r={r} /></section>}
    {ai && <section className="tile">
      <div className="tilehead"><b>🤖 KI-Auswertung</b><small>{fmtStamp(ai.at)}{r.R.src === "ki" ? " · Rechenwerte aus der Websuche" : ""}</small></div>
      {(ai.notes || []).length > 0 && <ul className="rlnotes">{ai.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
      {(ai.sources || []).length > 0 && <div className="small muted">Quellen: {ai.sources.slice(0, 6).map((s, i) => <a key={i} href={s.url} target="_blank" rel="noreferrer">{s.title || s.url}{i < Math.min(5, ai.sources.length - 1) ? " · " : ""}</a>)}</div>}
    </section>}
    <section className="tile rlset">
      <div className="tilehead"><b>⚙︎ Einstellungen Rücklage</b></div>
      <label>Einkommen aus der Anstellung<PSelect value={cfg.salary} onChange={(e) => setCfg({ salary: e.target.value })}>{RL_SAL.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</PSelect></label>
      {cfg.salary === "lz" && <label>Lohnzettel {r.y}, Kennzahl 245 (steuerpflichtige Bezüge)<input inputMode="decimal" value={cfg.lz?.[r.y] ?? ""} placeholder="z. B. 42000" onChange={(e) => setCfg({ lz: { ...cfg.lz, [r.y]: e.target.value.replace(",", ".") } })} /></label>}
      {cfg.salary === "brutto" && <label>Brutto-Monatsgehalt (14× im Jahr)<input inputMode="decimal" value={cfg.gross} placeholder="z. B. 3800" onChange={(e) => setCfg({ gross: e.target.value.replace(",", ".") })} /></label>}
      {cfg.salary === "ki" && <small className="muted block">{ai?.salaryKz245 != null ? `KI-Schätzung: ${fmtMoney(ai.salaryKz245)} steuerpflichtig` : "Noch keine Schätzung – „Mit KI auswerten“ tippen."}</small>}
      <label>Sozialversicherung<PSelect value={cfg.svs} onChange={(e) => setCfg({ svs: e.target.value })}>{RL_SVS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</PSelect></label>
      <label>Firmengewinn ist steuerlich<PSelect value={cfg.trade} onChange={(e) => setCfg({ trade: e.target.value })}>{RL_TRADE.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</PSelect></label>
      <div className="rlgrid2">
        <label>Schon an Finanzamt bezahlt {r.y}<input inputMode="decimal" value={cfg.paidEst?.[r.y] ?? ""} placeholder={`erkannt: ${fmtMoney(r.estPaidAuto)}`} onChange={(e) => setCfg({ paidEst: { ...cfg.paidEst, [r.y]: e.target.value.replace(",", ".") } })} /></label>
        <label>Schon an SVS bezahlt {r.y}<input inputMode="decimal" value={cfg.paidSvs?.[r.y] ?? ""} placeholder={`erkannt: ${fmtMoney(r.svPaidAuto)}`} onChange={(e) => setCfg({ paidSvs: { ...cfg.paidSvs, [r.y]: e.target.value.replace(",", ".") } })} /></label>
      </div>
      <label className="check"><input type="checkbox" checked={cfg.proj} onChange={(e) => setCfg({ proj: e.target.checked })} /> Laufendes Jahr aufs Gesamtjahr hochrechnen</label>
      <RlShowToggles />
    </section>
  </div>);
}

export { RlPanelAT };
