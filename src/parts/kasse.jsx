// v1.5.0: aus App.jsx ausgelagert – wird erst geladen, wenn dieser Bereich geöffnet wird (schnellerer Start).
// Erzeugt mit dem Aufteil-Werkzeug; der Inhalt ist unverändert aus App.jsx übernommen.
import { createPortal } from "react-dom";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { parseReceiptQR, pastOrToday } from "../receipt.js";
import { saveBlob, downloadCsv, downloadXlsx, tablePdf } from "../exports.js";
import { Glyph } from "../icons.jsx";
import { CO_DEFAULT, CodeScanWin, ColRow, ColTable, CurSelect, ExportMenu, FirmaPill, FitScroll, FxRow, Ico, IcoClip, IcoEye, IcoPdf, IcoPrint, IcoShare, IcoXls, ListBar, MActs, MBar, MEmpty, MHead, MIco, MItem, MScroll, MStats, NO_NAS_MSG, PSelect, PickMenu, SORT_NEW, SearchBox, Thumb, UnitSelect, Win, WinHero, XBtn, addedOf, amtStr, artCfg, canEur, daysUntil, docCur, exp2pick, fmtDate, fmtFx, fmtMoney, isoToday, kbBalAt, kbNo, kbR2, kbRun, kbSort, lookupProduct, ls, mGroup, money, monthLabel, norm, numLoose, openPdf, parseAmt, payAmt, payEur, permWhere, printBlobs, printDoc, r2e, resizeImg, scanUi, serverNo, serverRecNo, shareDocs, sortList, tintOf, toEur, toNum, todayISO, uiAlert, uiAsk, uiPrompt, uid, useCols, useKassa, useLsState, useMobileBeta, useSortState } from "../App.jsx";

function ArticleEditor({ a: init, onSave, onDelete, onClose }) {
  const [a, setA] = useState(() => { const { autoLookup, ...x } = init; return x; });
  const set = (p) => setA((x) => ({ ...x, ...p }));
  const [scan, setScan] = useState(false), [look, setLook] = useState(null); // {busy}|{data}|{error}
  const photoRef = useRef();
  const wasStock = !!ls.get("articles", []).find((x) => x.id === init.id)?.stock;
  const doSave = () => {
    const { initQty, ...n } = a; const mv = [];
    for (const k of ["ek", "min", "max"]) if (n[k] != null && n[k] !== "") n[k] = toNum(n[k]);
    if (n.stock && !wasStock) { n.stockFrom = n.stockFrom || todayISO(); const q = toNum(initQty ?? "");
      if (q) mv.push({ id: uid(), art: n.id, type: "anfang", qty: q, date: n.stockFrom, note: "Anfangsbestand", created: new Date().toISOString() }); }
    onSave(n, mv); onClose();
  };
  const locList = [...new Set(ls.get("articles", []).map((x) => x.loc).filter(Boolean))], supList = [...new Set([...ls.get("articles", []).map((x) => x.supplier), ...ls.get("customers", []).filter((c) => c.type === "Lieferant").map((c) => c.name)].filter(Boolean))];
  const runLookup = async (code, fmt) => {
    set({ ean: code }); setLook({ busy: true });
    try {
      const d = await lookupProduct(code, fmt); setLook({ data: d });
      if (d.found) setA((x) => ({ ...x, ean: code, text: x.text || d.name || x.text, price: x.price !== "" && x.price != null ? x.price : d.price_eur ?? "", unit: d.unit && !x.text ? d.unit : x.unit,
        note: x.note || [d.brand && "Marke: " + d.brand, d.manufacturer_number && "Herst.-Nr.: " + d.manufacturer_number, d.description, d.price_source && "Preis lt. " + d.price_source, d.url].filter(Boolean).join("\n") }));
    } catch (e) { setLook({ error: e.message }); }
  };
  useEffect(() => { if (init.autoLookup && init.ean) runLookup(init.ean, init.eanFormat); }, []);
  const [fields] = useLsState("invoiceFields", []);
  const posFields = fields.filter((f) => f.scope === "position");
  const C = artCfg();
  return (
    <Win dock="artikel" tint={tintOf("firma")} id="artedit" onClose={onClose} dirty={JSON.stringify(a) !== JSON.stringify(init)}>
      <div className="panelhead"><b>{init.text || "Neuer Artikel"}</b><button className="btn primary" disabled={!a.text?.trim()} onClick={doSave}>Speichern</button><XBtn /></div>
      <WinHero icon="📦" img={a.photo} title={a.text || "Neuer Artikel"} scope={<FirmaPill />} chip={[a.group, a.number].filter(Boolean).join(" · ") || null}
        hint={[a.price !== "" && a.price != null && fmtMoney(toNum(a.price)) + (a.unit ? " / " + a.unit : ""), a.stock && "Lagerartikel"].filter(Boolean).join(" · ") || null} />
      <div className="scanrow">
        <label className="grow">EAN / Strichcode<input value={a.ean || ""} inputMode="numeric" placeholder="scannen oder eintippen" onChange={(e) => set({ ean: e.target.value })} /></label>
        <button className="btn" onClick={() => setScan(true)}>📷 Scannen</button>
        <button className="btn" disabled={!a.ean || look?.busy} onClick={() => runLookup(a.ean, "manuell")}>🔎 Daten suchen</button>
      </div>
      {look?.busy && <div className="lookbox">🔎 Suche Artikeldaten zu {a.ean} … (Produktdatenbanken + Websuche, bis zu 30 s)</div>}
      {look?.error && <div className="lookbox err">Suche nicht möglich: {look.error}</div>}
      {look?.data && (look.data.found ? (
        <div className="lookbox ok"><b>Gefunden{look.data.source ? " · " + look.data.source : ""}:</b> {look.data.name}{look.data.price_eur ? ` · ca. € ${money(look.data.price_eur)}` : ""}
          <button className="link small" onClick={() => setA((x) => ({ ...x, text: look.data.name || x.text, price: look.data.price_eur ?? x.price, unit: look.data.unit || x.unit }))}>Alles übernehmen</button>
          <small className="muted block">Leere Felder wurden ausgefüllt – Preise bitte prüfen.</small></div>
      ) : <div className="lookbox">Zu diesem Code wurden keine Daten gefunden – bitte selbst ausfüllen.</div>)}
      <label>Bezeichnung<input value={a.text || ""} placeholder="z. B. Elektroinstallation, LED-Panel 60x60" onChange={(e) => set({ text: e.target.value })} /></label>
      <div className="grid2">
        <label>Artikelnummer<input value={a.number || ""} onChange={(e) => set({ number: e.target.value })} /></label>
        <label>Gruppe<PSelect value={a.group || ""} onChange={async (e) => {
          if (e.target.value !== "__new") return set({ group: e.target.value });
          const n = ((await uiPrompt("Neue Artikelgruppe:")) || "").trim(); if (!n) return;
          if (!C.groups.includes(n)) ls.set("articleCfg", { ...ls.get("articleCfg", {}), groups: [...C.groups, n] }); set({ group: n });
        }}><option value="">– keine –</option>{[...new Set([...C.groups, a.group].filter(Boolean))].map((g) => <option key={g}>{g}</option>)}<option value="__new">＋ Neue Gruppe …</option></PSelect></label>
      </div>
      <div className="grid2">
        <label>Preis €<input inputMode="decimal" value={String(a.price ?? "").replace(".", ",")} onChange={(e) => set({ price: e.target.value.replace(",", ".") })} /></label>
        <label>Einheit<UnitSelect value={a.unit || C.defUnit} onChange={(u) => set({ unit: u })} /></label>
      </div>
      {!!posFields.length && <div className="grid2">{posFields.map((f) => <label key={f.id}>{f.label}<input value={a.extra?.[f.id] || ""} onChange={(e) => set({ extra: { ...(a.extra || {}), [f.id]: e.target.value } })} /></label>)}</div>}
      <div className="artstock">
        <div className="row">
          <span className="click" onClick={() => photoRef.current.click()} title="Foto ändern"><ArtIco a={a} size={54} /></span>
          <div className="grow"><button className="btn sm" onClick={() => photoRef.current.click()}>📷 {a.photo ? "Foto ändern" : "Foto hinzufügen"}</button>{a.photo && <button className="link red small" onClick={() => set({ photo: "" })}> entfernen</button>}</div>
          <input ref={photoRef} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) try { set({ photo: await resizeImg(f) }); } catch {} }} />
        </div>
        <div className="grid2">
          <label>Einkaufspreis netto €<input inputMode="decimal" value={a.ek ?? ""} onChange={(e) => set({ ek: e.target.value })} /></label>
          <label>Lieferant<input list="artsup" value={a.supplier || ""} onChange={(e) => set({ supplier: e.target.value })} /><datalist id="artsup">{supList.map((x) => <option key={x} value={x} />)}</datalist></label>
        </div>
        {a.ek !== "" && a.ek != null && toNum(a.price) > 0 && <small className="muted">Marge: {fmtMoney(toNum(a.price) - numLoose(a.ek))} ({Math.round((1 - numLoose(a.ek) / toNum(a.price)) * 100)} %)</small>}
        <label className="check"><input type="checkbox" checked={!!a.stock} onChange={(e) => set({ stock: e.target.checked, autoSales: a.autoSales ?? true })} /> <b>Lagerartikel</b> – Bestand in „Lager & Inventur“ führen</label>
        {a.stock && <>
          <div className="grid2">
            {!wasStock && <label>Anfangsbestand<input inputMode="decimal" value={a.initQty ?? ""} placeholder="0" onChange={(e) => set({ initQty: e.target.value })} /></label>}
            <label>Lagerort<input list="artloc" value={a.loc || ""} placeholder="z. B. Regal A3, Bus" onChange={(e) => set({ loc: e.target.value })} /><datalist id="artloc">{locList.map((x) => <option key={x} value={x} />)}</datalist></label>
            <label>Mindestbestand<input inputMode="decimal" value={a.min ?? ""} placeholder="Meldebestand" onChange={(e) => set({ min: e.target.value })} /></label>
            <label>Zielbestand<input inputMode="decimal" value={a.max ?? ""} placeholder="für Bestellvorschlag" onChange={(e) => set({ max: e.target.value })} /></label>
          </div>
          <label className="check"><input type="checkbox" checked={a.autoSales !== false} onChange={(e) => set({ autoSales: e.target.checked })} /> Verkäufe aus Rechnungen automatisch abbuchen</label>
        </>}
      </div>
      <label>Interne Notiz<textarea rows={2} value={a.note || ""} onChange={(e) => set({ note: e.target.value })} /></label>
      <label className="check"><input type="checkbox" checked={a.inactive !== true} onChange={(e) => set({ inactive: !e.target.checked })} /> Aktiv (in Rechnungen vorschlagen)</label>
      {init.text && <button className="link red" style={{ marginTop: 12 }} onClick={async () => (await uiAsk(`Artikel „${a.text}“ löschen?`)) && (onDelete(a), onClose())}>Artikel löschen</button>}
      {scan && createPortal(<CodeScanWin title="Artikel scannen" onClose={() => setScan(false)} onResult={(code, fmt) => { setScan(false); runLookup(code, fmt); }} />, document.querySelector(".app") || document.body)}
    </Win>
  );
}
function ArticlesPage({ setTab }) {
  const mob = useMobileBeta();
  const [list, setList] = useLsState("articles", []);
  const invoices = ls.get("invoices", []);
  const C = artCfg();
  const [edit, setEdit] = useState(null), [q, setQ] = useState(""), [grp, setGrp] = useState("alle");
  const [sort, setSort, sortDir] = useSortState("artikel", "name");
  const ART_SORTS = { name: ["Name", "A–Z", (x, y) => (x.a.text || "").localeCompare(y.a.text || "", "de")], neu: [SORT_NEW[0], SORT_NEW[1], (x, y) => addedOf(y.a) - addedOf(x.a)], preis: ["Preis", "höchster zuerst", (x, y) => toNum(y.a.price) - toNum(x.a.price)], umsatz: ["Umsatz", "meist verrechnet zuerst", (x, y) => y.u.sum - x.u.sum] };
  const [scan, setScan] = useState(false);
  const nextNo = () => C.prefix + String(list.reduce((m, a) => Math.max(m, String(a.number || "").startsWith(C.prefix) ? parseInt(a.number.slice(C.prefix.length), 10) || 0 : 0), 0) + 1).padStart(3, "0");
  const usage = (a) => { let n = 0, sum = 0; for (const i of invoices) if (i.kind === "rechnung" && !["entwurf", "storniert"].includes(i.status)) for (const it of i.items || []) if (it.text === a.text) { n++; sum += (Number(it.qty) || 0) * (Number(it.price) || 0); } return { n, sum }; };
  const save = async (a, mv) => {
    if (!list.some((x) => x.id === a.id) && C.autoNo) { const no = await serverRecNo("art:" + C.prefix, C.prefix, a.number); if (no === null) return; a = { ...a, number: no }; }
    setList((l) => (l.some((x) => x.id === a.id) ? l.map((x) => (x.id === a.id ? a : x)) : [...l, a])); if (mv?.length) ls.set("stockMoves", [...ls.get("stockMoves", []), ...mv]); };
  const allMoves = [...ls.get("stockMoves", []), ...stockSales(list, invoices)];
  const [artCols, setArtCols] = useCols("artikel", ART_COLS);
  const stInfo = (a) => { if (!a.stock) return null; const s = stockAt(a, allMoves); return { s, low: a.min !== "" && a.min != null && s <= Number(a.min), txt: `Bestand ${fmtQty(s)} ${a.unit || ""}` }; };
  const groups = [...new Set([...C.groups, ...list.map((a) => a.group).filter(Boolean)])];
  const shown = list.filter((a) => grp === "alle" || (grp === "ohne" ? !a.group : a.group === grp))
    .filter((a) => !q || norm(`${a.text} ${a.number} ${a.group} ${a.note} ${a.ean}`).includes(norm(q)))
    .map((a) => ({ a, u: usage(a) }))
    .sort((x, y) => sortDir * (ART_SORTS[sort] || ART_SORTS.name)[2](x, y));
  return (
    <div className="ctpage">
      {mob ? (
      <div className="mpage">
        <MActs items={[{ label: "＋ Artikel", primary: true, run: () => setEdit({ id: uid(), text: "", unit: C.defUnit, price: "", number: C.autoNo ? nextNo() : "", group: grp !== "alle" && grp !== "ohne" ? grp : "" }) }, { label: "📷 Scannen", run: () => setScan(true) }]} />
        <MBar q={q} setQ={setQ} placeholder="Bezeichnung, Nummer, Gruppe suchen"
          chips={[["alle", "Alle", list.length], ...groups.map((g) => [g, g, list.filter((a) => a.group === g).length]), ["ohne", "Ohne Gruppe", list.filter((a) => !a.group).length]]
            .filter(([k, , n]) => k === "alle" || n || C.groups.includes(k)).map(([k, l, n]) => [k, l, n, grp === k, () => setGrp(k)])} lk={{ sortBy: sort, setSortBy: setSort, dir: sortDir, sorts: ART_SORTS }} />
        <MScroll>
          {!shown.length && <MEmpty>{list.length ? "Keine Treffer." : "Noch keine Artikel – mit „＋ Artikel“ anlegen."}</MEmpty>}
          {(grp === "alle" && sort === "name" && sortDir === 1 ? mGroup([...shown].sort((x, y) => (x.a.group || "~").localeCompare(y.a.group || "~", "de") || (x.a.text || "").localeCompare(y.a.text || "", "de")), ({ a }) => a.group || "Ohne Gruppe") : [["", shown]]).map(([g, l]) => (
            <React.Fragment key={g || "all"}>
              {g && <MHead right={l.length}>{g}</MHead>}
              {l.map(({ a, u }) => (
                <MItem key={a.id} icon={<ArtIco a={a} />} title={a.text || "Ohne Bezeichnung"} dim={a.inactive} tags={[a.inactive && "inaktiv", stInfo(a) && { label: stInfo(a).txt, color: stInfo(a).low ? "var(--red)" : undefined }]}
                  sub={[a.number, u.n ? `${u.n}× · ${fmtMoney(u.sum)}` : "noch nicht verrechnet"].filter(Boolean).join(" · ")}
                  amount={a.price !== "" && a.price != null ? fmtMoney(toNum(a.price)) : "—"} amountSub={"pro " + (a.unit || C.defUnit)} onClick={() => setEdit(a)}
                  swipe={{ left: [{ icon: "⧉", label: "Kopie", bg: "#8b5cf6", run: () => setEdit({ ...a, id: uid(), number: C.autoNo ? nextNo() : "", text: (a.text || "") + " (Kopie)" }) }],
                    right: [{ icon: a.inactive ? "▶" : "⏸", label: a.inactive ? "Aktiv" : "Inaktiv", bg: "#64748b", run: () => save({ ...a, inactive: !a.inactive }) }] }} />
              ))}
            </React.Fragment>
          ))}
        </MScroll>
      </div>
      ) : (<>
      <ListBar q={q} setQ={setQ} placeholder="Bezeichnung, Nummer, Gruppe suchen" id="artikel" hits={shown.length}
        tabs={[["alle", "Alle", list.length], ...groups.map((g) => [g, g, list.filter((a) => a.group === g).length]), ["ohne", "Ohne Gruppe", list.filter((a) => !a.group).length]].filter(([k, , n]) => k === "alle" || n || C.groups.includes(k))} tab={grp} setTab={setGrp}
        lk={{ sortBy: sort, setSortBy: setSort, dir: sortDir, sorts: ART_SORTS }}
        actions={[{ k: "new", icon: "＋", title: "Neuer Artikel", run: () => setEdit({ id: uid(), text: "", unit: C.defUnit, price: "", number: C.autoNo ? nextNo() : "", group: grp !== "alle" && grp !== "ohne" ? grp : "" }) }, { k: "scan", icon: "📷", title: "Artikel scannen", run: () => setScan(true) },
          setTab && { k: "lager", icon: "📋", title: "Lager & Inventur", run: () => setTab("inventur") }, setTab && { k: "set", icon: "⚙︎", title: "Artikel-Einstellungen", run: () => { ls.set("openSettingsSec", "artikel"); setTab("settings"); } },
          { head: "Export" }, ...exp2pick([{ head: `${shown.length} Artikel (aktueller Filter)` },
          { label: "🖨 Preisliste PDF", run: async () => { const by = {}; shown.filter(({ a }) => !a.inactive).forEach(({ a }) => (by[a.group || "Ohne Gruppe"] = by[a.group || "Ohne Gruppe"] || []).push(a));
            const co = { ...CO_DEFAULT, ...ls.get("company", {}) };
            saveBlob(await tablePdf({ title: "Preisliste", subtitle: `${co.name || ""} · gültig ab ${fmtDate(isoToday())}${co.uid ? "" : " · Kleinunternehmer, Preise ohne USt"}`,
              columns: [{ label: "Art.-Nr.", w: 1.2 }, { label: "Bezeichnung", w: 5 }, { label: "Einheit", w: 1 }, { label: "Preis €", w: 1.3, align: "right" }],
              sections: Object.entries(by).map(([g, l]) => ({ heading: g, rows: l.map((a) => [a.number || "", a.text || "", a.unit || "", r2e(a.price)]) })) }), `preisliste-${isoToday()}.pdf`); } },
          { label: "📊 Excel (.xlsx)", sub: "mit Umsatz und Anzahl aus Rechnungen", run: () => downloadXlsx(`artikel-${isoToday()}.xlsx`, [{ name: "Artikel", head: ["Art.-Nr.", "Bezeichnung", "Gruppe", "Einheit", "Preis €", "EAN", "Aktiv", "Rechnungspositionen", "Umsatz €", "Notiz"], rows: shown.map(({ a, u }) => [a.number || "", a.text || "", a.group || "", a.unit || "", r2e(a.price), a.ean || "", a.inactive ? "nein" : "ja", u.n, r2e(u.sum), a.note || ""]) }]) },
          { label: "📄 CSV", run: () => downloadCsv(`artikel-${isoToday()}.csv`, ["Art.-Nr.", "Bezeichnung", "Gruppe", "Einheit", "Preis €", "EAN", "Aktiv"], shown.map(({ a }) => [a.number || "", a.text || "", a.group || "", a.unit || "", r2e(a.price), a.ean || "", a.inactive ? "nein" : "ja"])) }].filter((x) => !x.head))]} />
      <FitScroll card cols={["Bezeichnung", "Nummer · Gruppe", "Preis"]}>
      <section className="tile ctlist">
        {!shown.length && <p className="muted small">{list.length ? "Keine Treffer." : "Noch keine Artikel. Mit „＋ Artikel“ anlegen oder beim Schreiben einer Rechnung mit ☆ merken – beim Tippen der Bezeichnung werden sie vorgeschlagen."}</p>}
        <ColTable DEF={ART_COLS} cfg={artCols} setCfg={setArtCols} list={() => <>
        {shown.map(({ a, u }) => (
            <div key={a.id} className={"frow click" + (a.inactive ? " ended" : "")} onClick={() => setEdit(a)}>
              <ArtIco a={a} size={42} />
              <div className="grow"><b>{a.text || "Ohne Bezeichnung"}</b>{stInfo(a) && <span className={"stpill " + (stInfo(a).low ? "st-over" : "st-open")} style={{ marginLeft: 8 }}>{stInfo(a).txt}</span>}
                <small className="muted block">{[a.number, a.group, a.loc && "📍 " + a.loc, a.inactive && "inaktiv", u.n ? `${u.n}× verrechnet · ${fmtMoney(u.sum)}` : "noch nicht verrechnet"].filter(Boolean).join(" · ")}</small></div>
              <div className="right"><b>{a.price !== "" && a.price != null ? fmtMoney(toNum(a.price)) : "—"}</b><small className="muted block">pro {a.unit || C.defUnit}</small></div>
            </div>
          ))}
        </>} table={() => shown.map(({ a, u }) => { const si = stInfo(a); return (
          <ColRow key={a.id} DEF={ART_COLS} cfg={artCols} className={a.inactive ? "ended" : ""} onClick={() => setEdit(a)} lead={<ArtIco a={a} size={34} />}
            cells={{ text: <><b className="invname">{a.text || "Ohne Bezeichnung"}</b><small className="muted block">{[a.inactive && "inaktiv", u.n ? `${u.n}× verrechnet · ${fmtMoney(u.sum)}` : "noch nicht verrechnet"].filter(Boolean).join(" · ")}</small></>,
              nr: <span className="muted">{a.number || "–"}</span>, grp: a.group || <span className="muted">–</span>,
              stock: si ? <span className={"stpill " + (si.low ? "st-over" : "st-open")}>{fmtQty(si.s)} {a.unit || ""}</span> : <span className="muted">–</span>,
              loc: a.loc ? "📍 " + a.loc : <span className="muted">–</span>,
              price: <><b className="invamt">{a.price !== "" && a.price != null ? fmtMoney(toNum(a.price)) : "—"}</b><small className="muted block">pro {a.unit || C.defUnit}</small></> }} />); })} />
      </section>
      </FitScroll>
      </>)}
      {scan && <CodeScanWin title="Artikel scannen" onClose={() => setScan(false)} onResult={(code, fmt) => {
        setScan(false);
        const hit = list.find((a) => a.ean && a.ean === code);
        setEdit(hit || { id: uid(), text: "", unit: C.defUnit, price: "", number: C.autoNo ? nextNo() : "", group: "", ean: code, eanFormat: fmt, autoLookup: true });
      }} />}
      {edit && <ArticleEditor key={edit.id || "neu"} a={edit} onSave={save} onDelete={(a) => setList((l) => l.filter((x) => x.id !== a.id))} onClose={() => setEdit(null)} />}
    </div>
  );
}
const ART_COLS = { lead: 40, flex: "text", cols: [["text", "Bezeichnung"], ["nr", "Nummer", 100], ["grp", "Gruppe", 130], ["stock", "Bestand", 110, "r"], ["loc", "Lagerort", 140], ["price", "Preis", 120, "r"]] };

/* ======================= Kassabuch (BAO § 131: Einzelaufzeichnung, unveränderbar, Storno, Kassensturz) ======================= */
const KB_CATS = {
  ein: ["Barverkauf / Erlös", "Privateinlage", "Bankabhebung (Geldtransit)", "Sonstige Einnahme"],
  aus: ["Wareneinkauf", "Büromaterial", "Porto & Versand", "Bewirtung", "Reise & Fahrt", "Kfz", "Sonstiger Aufwand", "Privatentnahme", "Bankeinzahlung (Geldtransit)", "Kassendifferenz"]
};
const KB_COLS = { flex: "text", trail: 110, trailLbl: "Beleg", cols: [["no", "Nr.", 96], ["date", "Datum", 104], ["text", "Text"], ["cat", "Kategorie", 170], ["in", "Einnahme", 110], ["out", "Ausgabe", 110], ["saldo", "Saldo", 120]] };
const KB_DENOMS = [500, 200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01];
const kbServerNo = (entries, kasse, date) => serverNo(`kb:${kasse.id}:${date.slice(0, 4)}`, kbNextNo(entries, kasse, date));
const kbNextNo = (entries, kasse, date) => entries.filter((e) => e.kasse === kasse.id && (e.date || "").slice(0, 4) === date.slice(0, 4)).reduce((m, e) => Math.max(m, e.no || 0), 0) + 1;
const kbNet = (e) => (e.vat ? kbR2(e.amount / (1 + e.vat / 100)) : kbR2(e.amount));

function KassaEntryWin({ init, kasse, entries, lastCount, docs, onUpload, onScan, onOpen, notify, onSave, onClose }) {
  const [e, setE] = useState(init);
  const set = (p) => setE((x) => ({ ...x, ...p }));
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), [qrOpen, setQrOpen] = useState(false), [touched, setTouched] = useState({});
  const fileRef = useRef(), filled = useRef(null);
  const minDate = lastCount?.date || kasse.startDate || "";
  const tset = (p) => { set(p); setTouched((t) => ({ ...t, ...Object.fromEntries(Object.keys(p).map((k) => [k, true])) })); };
  const clampDate = (d) => { const x = pastOrToday(d, todayISO()); return minDate && x < minDate ? minDate : x; };
  const attach = async (file, opts = {}) => { setBusy(true); filled.current = null; try { const id = await onUpload(file, opts); if (id) set({ docId: id, eigen: false }); } finally { setBusy(false); } };
  const sdoc = e.docId ? (docs || []).find((d) => d.id === e.docId) : null;
  useEffect(() => {
    if (!sdoc || sdoc.status !== "done" || filled.current === sdoc.id) return;
    filled.current = sdoc.id;
    setE((x) => ({ ...x, amount: touched.amount && x.amount ? x.amount : sdoc.amount?.total != null ? amtStr(sdoc.amount.total) : x.amount,
      ...(!touched.fxCur && sdoc.amount?.currency && sdoc.amount.currency !== (x.fxCur || "EUR") ? { fxCur: sdoc.amount.currency, fx: sdoc.amount.fx || null, fxDate: sdoc.amount.fxDate || null, fxSrc: sdoc.amount.fxSrc || null, eurAmt: null } : {}),
      date: touched.date ? x.date : clampDate(sdoc.purchaseDate || sdoc.documentDate),
      text: touched.text && x.text ? x.text : sdoc.merchant || sdoc.sender || sdoc.title || x.text,
      ...(sdoc.direction === "einnahme" && !touched.kind ? { kind: "ein", cat: KB_CATS.ein[0] } : {}) }));
    notify?.("Beleg ausgelesen" + (sdoc.amount?.total != null ? ": " + fmtMoney(sdoc.amount.total) : ""));
  }, [sdoc?.status, sdoc?.id]);
  const onQr = (text) => { setQrOpen(false); const q = parseReceiptQR(text);
    if (!q) return notify?.("Kein Kassenbon-QR erkannt (RKSV/TSE). Tipp: Beleg stattdessen scannen – die KI liest ihn aus.");
    setE((x) => ({ ...x, amount: touched.amount && x.amount ? x.amount : amtStr(q.total), date: touched.date ? x.date : clampDate(q.date), beleg: x.beleg || q.receiptNo || "" }));
    notify?.(`QR-Code gelesen: ${fmtMoney(q.total)}${q.date ? " · " + fmtDate(q.date) : ""}`); };
  // v1.5.0: richtige Feldnamen (Papierkorb und Kontoauszüge ausblenden), das bereits verknüpfte Dokument bleibt immer wählbar
  const receipts = (docs || []).filter((d) => !d.deletedAt && d.docType !== "Kontoauszug").sort((a, b) => (b.documentDate || b.createdAt || "").localeCompare(a.documentDate || a.createdAt || "")).slice(0, 300);
  const linked = docs?.find((d) => d.id === e.docId);
  const fxOn = (e.fxCur || "EUR") !== "EUR", amt0 = kbR2(String(e.amount).replace(",", ".")), eurV = fxOn ? (e.eurAmt > 0 ? kbR2(e.eurAmt) : toEur(amt0, e.fxCur, e.fx)) : amt0;
  const save = async () => {
    const amount = eurV;   // v0.99.80: Fremdwährung → in Euro in die Kassa, Originalbetrag bleibt gespeichert
    if (!(amt0 > 0)) return setErr("Bitte einen Betrag größer 0 eingeben.");
    if (fxOn && !(amount > 0)) return setErr("Für die Fremdwährung fehlt noch der Kurs bzw. der Euro-Betrag.");
    if (!e.text?.trim()) return setErr("Bitte einen Buchungstext eingeben (Einzelaufzeichnung).");
    if (!e.date || e.date > todayISO()) return setErr("Das Datum darf nicht in der Zukunft liegen.");
    if (minDate && e.date < minDate) return setErr(`Vor dem ${fmtDate(minDate)} kann nicht mehr gebucht werden (${lastCount ? "letzter Kassensturz" : "Anfangsbestand"}).`);
    if (!e.docId && !e.beleg?.trim() && !e.eigen) return setErr("Keine Buchung ohne Beleg: Beleg verknüpfen, Belegnummer eintragen oder „Eigenbeleg“ ankreuzen.");
    const n = { ...e, amount, ...(fxOn ? { fxAmt: amt0, fxCur: e.fxCur, fxRate: Math.round((amt0 / amount) * 10000) / 10000 } : { fxCur: undefined, fx: undefined, fxDate: undefined, fxSrc: undefined, eurAmt: undefined }), text: e.text.trim(), kasse: kasse.id, no: kbNextNo(entries, kasse, e.date), created: new Date().toISOString() };
    const { neg } = kbRun([...entries, n], kasse);
    if (neg) return setErr(`Der Kassenstand würde am ${fmtDate(neg.date)} negativ werden – ein Kassenminus ist nicht zulässig. Fehlt eine Einnahme?`);
    try { n.no = await kbServerNo(entries, kasse, e.date); } catch { return setErr(NO_NAS_MSG); }
    onSave(n); onClose();
  };
  return (
    <Win id="kbentry" onClose={onClose} small dirty={!!(e.amount || e.text)}>
      <div className="panelhead"><b>{e.kind === "ein" ? "Bareinnahme" : "Barausgabe"} buchen</b><button className="btn primary" disabled={busy} onClick={save}>Buchen</button><XBtn /></div>
      <div className="kbkind">
        <button className={"chip" + (e.kind === "ein" ? " on pos" : "")} onClick={() => tset({ kind: "ein", cat: KB_CATS.ein[0] })}>＋ Einnahme</button>
        <button className={"chip" + (e.kind === "aus" ? " on neg" : "")} onClick={() => tset({ kind: "aus", cat: KB_CATS.aus[0] })}>− Ausgabe</button>
        <span className="muted small grow right">{kasse.name}</span>
      </div>
      {onUpload && (e.docId || busy ? (
        <div className="expatt">
          {sdoc?.thumb ? <img src={sdoc.thumb} alt="" /> : <span className="attpdf">📄</span>}
          <div className="grow"><b>{busy ? "Beleg wird hochgeladen …" : sdoc?.status === "processing" ? "KI liest den Beleg …" : sdoc?.status === "error" ? "Auslesen fehlgeschlagen" : "Beleg angehängt"}</b>
            <small className="muted block">{sdoc?.status === "processing" ? "Felder werden gleich automatisch ausgefüllt" : sdoc?.status === "done" ? (sdoc.merchant || sdoc.sender || sdoc.title || "") + (sdoc.amount?.total ? " · " + fmtMoney(sdoc.amount.total) : "") : ""}</small></div>
          {sdoc?.status === "processing" && <span className="spin" />}
          {sdoc && onOpen && <button className="btn sm" onClick={() => onOpen(sdoc.id)}>Öffnen</button>}
          <button className="iconbtn" title="Beleg entfernen" aria-label="Beleg entfernen" onClick={() => set({ docId: null })}>✕</button>
        </div>
      ) : (
        <div className="expscan">
          <button className="expbig" onClick={() => onScan((f, o) => attach(f, { ...o, scanned: true }))}><span className="expico">📷</span><b>Beleg scannen</b><small>KI liest Firma, Betrag & Datum</small></button>
          <button className="expbig" onClick={() => setQrOpen(true)}><span className="expico">▦</span><b>QR-Code</b><small>Registrierkassen-QR (RKSV)</small></button>
          <button className="expbig" onClick={() => fileRef.current.click()}><span className="expico">🖼</span><b>Foto / PDF</b><small>aus Galerie oder Dateien</small></button>
          <input ref={fileRef} type="file" accept="image/*,application/pdf" hidden onChange={(ev) => { const f = ev.target.files[0]; ev.target.value = ""; if (f) attach(f); }} />
        </div>
      ))}
      <div className="grid2">
        <label>Betrag<span className="row expcur"><input autoFocus inputMode="decimal" value={e.amount} placeholder="0,00" onChange={(ev) => tset({ amount: ev.target.value })} /><CurSelect value={e.fxCur || "EUR"} onChange={(v) => tset({ fxCur: v === "EUR" ? undefined : v, fx: null, fxDate: null, fxSrc: null, eurAmt: null })} /></span></label>
        <label>Datum<input type="date" value={e.date} min={minDate || undefined} max={todayISO()} onChange={(ev) => tset({ date: ev.target.value })} /></label>
      </div>
      {fxOn && <FxRow cur={e.fxCur} date={e.date} amount={amt0 > 0 ? amt0 : null} fx={e.fx} fxDate={e.fxDate} fxSrc={e.fxSrc} eur={e.eurAmt} onPatch={(x) => set({ ...x, eurAmt: x.eur !== undefined ? x.eur : e.eurAmt, eur: undefined })} />}
      {fxOn && <small className="muted block">In die Kassa (Euro) wird {eurV > 0 ? fmtMoney(eurV) : "der umgerechnete Betrag"} gebucht.</small>}
      <label>Buchungstext<input value={e.text} placeholder={e.kind === "ein" ? "z. B. Barverkauf Tagesumsatz" : "z. B. Briefmarken Post"} onChange={(ev) => tset({ text: ev.target.value })} /></label>
      <div className="grid2">
        <label>Kategorie<PSelect value={e.cat} onChange={(ev) => set({ cat: ev.target.value })}>{KB_CATS[e.kind].map((c) => <option key={c}>{c}</option>)}</PSelect></label>
        <label>USt-Satz<PSelect value={e.vat ?? ""} onChange={(ev) => set({ vat: ev.target.value === "" ? null : Number(ev.target.value) })}><option value="">– keine –</option>{[20, 13, 10, 0].map((v) => <option key={v} value={v}>{v} %</option>)}</PSelect></label>
      </div>
      <div className="kbbeleg">
        <small className="muted">Beleg</small>
        <div className="grid2">
          <label>Belegnummer<input value={e.beleg || ""} placeholder="z. B. Rechnungs-Nr." onChange={(ev) => set({ beleg: ev.target.value })} /></label>
          <label>Dokument verknüpfen<PSelect value={e.docId || ""} onChange={(ev) => set({ docId: ev.target.value || null })}><option value="">– keines –</option>{(e.docId && !receipts.some((d) => d.id === e.docId) ? [...(docs || []).filter((d) => d.id === e.docId), ...receipts] : receipts).map((d) => <option key={d.id} value={d.id}>{fmtDate(d.documentDate || (d.createdAt || "").slice(0, 10))} · {d.title || d.fileName}</option>)}</PSelect></label>
        </div>
        <div className="kbbelegrow">
          <label className="check"><input type="checkbox" checked={!!e.eigen} onChange={(ev) => set({ eigen: ev.target.checked })} /> Eigenbeleg (kein Fremdbeleg vorhanden)</label>
        </div>
      </div>
      {err && <div className="lookbox err">{err}</div>}
      {qrOpen && createPortal(<CodeScanWin title="Kassenbon-QR scannen" onClose={() => setQrOpen(false)} onResult={(code) => onQr(code)} />, document.querySelector(".app") || document.body)}
      <p className="muted small">🔒 Nach dem Buchen ist der Eintrag unveränderbar. Fehler werden per <b>Storno</b> korrigiert – Original und Storno bleiben sichtbar (BAO § 131).</p>
    </Win>
  );
}

function KassaCountWin({ kasse, entries, onSave, onClose }) {
  const [n, setN] = useState({}), [note, setNote] = useState(""), [book, setBook] = useState(true);
  const counted = kbR2(KB_DENOMS.reduce((s, d) => s + d * (Number(n[d]) || 0), 0));
  const soll = kbBalAt(entries, kasse, todayISO());
  const diff = kbR2(counted - soll);
  return (
    <Win id="kbcount" onClose={onClose} dirty={Object.values(n).some(Boolean)}>
      <div className="panelhead"><b>🧮 Kassensturz · {kasse.name}</b><button className="btn primary" onClick={() => { onSave({ id: uid(), kasse: kasse.id, date: todayISO(), created: new Date().toISOString(), denoms: n, counted, book: soll, diff, note, bookDiff: book && diff !== 0 }); onClose(); }}>Protokoll speichern</button><XBtn /></div>
      <p className="muted small">Bargeld nach Scheinen und Münzen zählen. Der Abgleich mit dem Buchbestand wird als Protokoll gespeichert – Buchungen vor heute sind danach gesperrt.</p>
      <div className="kbdenoms">
        {KB_DENOMS.map((d) => (
          <label key={d} className="kbden"><span>{d >= 5 ? "💶" : "🪙"} {d >= 1 ? d + " €" : Math.round(d * 100) + " ct"}</span>
            <input inputMode="numeric" value={n[d] || ""} placeholder="0" onChange={(e) => setN((x) => ({ ...x, [d]: e.target.value.replace(/\D/g, "") }))} />
            <small className="muted">{fmtMoney(d * (Number(n[d]) || 0))}</small></label>
        ))}
      </div>
      <div className="kbsum">
        <div><small className="muted">Buchbestand (Soll)</small><b>{fmtMoney(soll)}</b></div>
        <div><small className="muted">Gezählt (Ist)</small><b>{fmtMoney(counted)}</b></div>
        <div><small className="muted">Differenz</small><b className={diff < 0 ? "neg" : diff > 0 ? "pos" : ""}>{diff > 0 ? "+" : ""}{fmtMoney(diff)}</b></div>
      </div>
      {diff !== 0 && <label className="check"><input type="checkbox" checked={book} onChange={(e) => setBook(e.target.checked)} /> Differenz als Buchung „Kassendifferenz“ erfassen, damit Buch- und Istbestand übereinstimmen</label>}
      <label>Anmerkung<textarea rows={2} value={note} placeholder="z. B. Grund der Differenz, gezählt von …" onChange={(e) => setNote(e.target.value)} /></label>
    </Win>
  );
}

function KassaDetailWin({ e, kasse, saldo, entries, docs, onOpen, onStorno, onClose }) {
  const st = e.stornoBy && entries.find((x) => x.id === e.stornoBy), of = e.stornoOf && entries.find((x) => x.id === e.stornoOf);
  const doc = docs?.find((d) => d.id === e.docId);
  const Row = ({ l, v }) => v ? <div className="kbrow"><small className="muted">{l}</small><span>{v}</span></div> : null;
  return (
    <Win dock="kassa" tint={tintOf("firma")} id="kbdetail" onClose={onClose} small dirty={false}>
      <div className="panelhead"><b>Buchung {kbNo(e)}</b><XBtn /></div>
      <div className="kbhero"><span className={e.kind === "ein" ? "pos" : "neg"}>{e.kind === "ein" ? "+" : "−"}{fmtMoney(e.amount)}</span><small className="muted">{e.text}</small>
        {e.stornoBy && <span className="stpill st-over">storniert</span>}{e.stornoOf && <span className="stpill st-draft">Storno</span>}</div>
      <Row l="Kasse" v={kasse.name} /><Row l="Datum" v={fmtDate(e.date)} /><Row l="Kategorie" v={e.cat} />
      <Row l="Originalbetrag" v={e.fxCur && e.fxAmt ? `${fmtMoney(e.fxAmt, e.fxCur)} · 1 EUR = ${fmtFx(e.fxRate)} ${e.fxCur}` : ""} />
      <Row l="USt" v={e.vat != null ? `${e.vat} % · netto ${fmtMoney(kbNet(e))} · USt ${fmtMoney(kbR2(e.amount - kbNet(e)))}` : ""} />
      <Row l="Saldo danach" v={fmtMoney(saldo)} /><Row l="Belegnummer" v={e.beleg} /><Row l="Eigenbeleg" v={e.eigen ? "ja" : ""} />
      <Row l="Erfasst am" v={new Date(e.created).toLocaleString("de-AT")} />
      {st && <Row l="Storniert durch" v={`${kbNo(st)} am ${fmtDate(st.date)}`} />}
      {of && <Row l="Storno zu" v={`${kbNo(of)} · ${of.text}`} />}
      {doc && <button className="btn" onClick={() => { onOpen?.(doc.id); onClose(); }}>📎 Beleg öffnen: {doc.title || doc.name}</button>}
      {!e.stornoBy && !e.stornoOf && <button className="btn danger" style={{ marginTop: 10 }} onClick={() => onStorno(e)}>↩︎ Stornieren</button>}
      <p className="muted small">Buchungen sind unveränderbar. Ein Storno erzeugt eine Gegenbuchung mit eigener Nummer.</p>
    </Win>
  );
}
const IcoCam = () => <Ico d={<><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13" r="3.5" /></>} />;
const kbDocAmt = (d) => Math.abs((docCur(d) !== "EUR" && canEur(d) ? payEur(d) : payAmt(d)) ?? d.amount?.total ?? NaN);
const kbMatches = (e, docs) => { const t = Date.parse(e.date);
  return docs.filter((d) => !d.deletedAt && Math.abs(kbDocAmt(d) - e.amount) < 0.015 && Math.abs((Date.parse(d.documentDate || d.createdAt || "") - t) / 864e5) <= 7)
    .sort((a, b) => Math.abs(Date.parse(a.documentDate || a.createdAt) - t) - Math.abs(Date.parse(b.documentDate || b.createdAt) - t)); };
function KbActs({ e, d, style, n, a }) {
  const st = (f) => (ev) => { ev.stopPropagation(); f(); };
  if (e.stornoOf) return <span className="kbacts" />;
  const noItems = [{ icon: "📎", title: "Datei hochladen", sub: "PDF oder Bild vom Gerät", run: a.attach }, { icon: "📷", title: "Mit Kamera aufnehmen", sub: "Webcam, iPhone (Continuity-Kamera) oder Handy-Kamera", run: a.cam },
    { icon: "✨", title: "Passende Belege vorschlagen", sub: n ? `${n} Dokument${n > 1 ? "e" : ""} mit ${fmtMoney(e.amount)} ±7 Tage` : "gleicher Betrag, Datum ±7 Tage", run: a.suggest },
    { icon: "🗂", title: "Aus Dokumenten wählen", run: a.pick }, { icon: "📋", title: "Aus Zwischenablage einfügen", sub: "Screenshot oder kopiertes Bild / PDF", run: a.paste },
    { icon: "✍️", title: "Eigenbeleg erstellen", sub: "PDF aus den Buchungsdaten, wenn der Originalbeleg fehlt", run: a.eigen },
    { icon: "#", title: "Belegnummer / Ablageort", sub: e.beleg ? `aktuell: ${e.beleg}` : "z. B. „Ordner 3, Nr. 47“ – ohne Datei", run: a.ref }];
  const hasItems = [{ icon: <IcoEye />, title: "Beleg ansehen", run: () => a.open(d.id) }, { icon: <IcoPrint />, title: "Drucken", run: () => printDoc(d) }, { icon: <IcoShare />, title: "Teilen", run: () => shareDocs([d]) },
    { head: "Beleg ändern" }, { icon: "📎", title: "Durch Datei ersetzen", run: a.attach }, { icon: "📷", title: "Mit Kamera ersetzen", run: a.cam }, { icon: "🗂", title: "Anderes Dokument wählen", run: a.pick }, { icon: "📋", title: "Aus Zwischenablage ersetzen", run: a.paste },
    { icon: "✕", title: "Beleg lösen", sub: "Dokument bleibt in „Dokumente“", run: a.detach }];
  const menu = (items, btnClass, label, title) => <PickMenu btnClass={btnClass} label={label} title={title} wide items={items.map((x, i) => x.head ? x : { k: "k" + i, ...x })} />;
  const dots = <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>;
  return (<span className="kbacts dactions" onClick={(ev) => ev.stopPropagation()}>
    {style === "knopf" ? menu(d ? hasItems : noItems, "kbbtn " + (d ? "has" : e.beleg || e.eigen ? "ref" : "no"), d ? "📎 Beleg" : e.beleg ? "# " + e.beleg.slice(0, 8) : "＋ Beleg", "Beleg")
    : style === "status" ? (d ? <><button title="Beleg ansehen" aria-label="Beleg ansehen" onClick={st(() => a.open(d.id))}><IcoEye /></button>{menu(hasItems, "kbbtn has", "✓", "Beleg vorhanden")}</>
      : menu(noItems, "kbbtn " + (e.beleg || e.eigen ? "ref" : "no"), e.beleg ? "# " + e.beleg.slice(0, 8) : e.eigen ? "Eigenbeleg" : n ? `fehlt · ${n}✨` : "fehlt", "Beleg fehlt"))
    : d ? <>
      <button title="Beleg ansehen" aria-label="Beleg ansehen" onClick={st(() => a.open(d.id))}><IcoEye /></button>
      <button className="kbx" title="Beleg drucken" aria-label="Drucken" onClick={st(() => printDoc(d))}><IcoPrint /></button>
      <button className="kbx" title="Beleg teilen" aria-label="Teilen" onClick={st(() => shareDocs([d]))}><IcoShare /></button>
      {menu(hasItems.slice(3), "iconbtn morebtn rowmorebtn", dots, "Mehr")}
    </> : <>
      <button title="Beleg hinzufügen (Datei)" aria-label="Beleg hinzufügen" onClick={st(a.attach)}><IcoClip /></button>
      <button className="kbx" title="Mit Kamera aufnehmen" aria-label="Kamera" onClick={st(a.cam)}><IcoCam /></button>
      {menu(noItems.slice(2), "iconbtn morebtn rowmorebtn" + (n ? " kbhint" : ""), dots, n ? `${n} passende${n > 1 ? "" : "r"} Beleg${n > 1 ? "e" : ""} gefunden` : "Mehr")}
    </>}
  </span>);
}
// Kamera live (getUserMedia) – Mac: Webcam oder iPhone als Continuity-Kamera
function CamWin({ onShot, onFallback, onClose }) {
  const vid = useRef(null), [devs, setDevs] = useState([]), [dev, setDev] = useLsState("camDev", ""), [err, setErr] = useState("");
  useEffect(() => { let stream, dead = false;
    (async () => { try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Kamera wird hier nicht unterstützt");
      stream = await navigator.mediaDevices.getUserMedia({ video: dev ? { deviceId: { exact: dev }, width: { ideal: 2560 } } : { facingMode: "environment", width: { ideal: 2560 } }, audio: false });
      if (dead) return stream.getTracks().forEach((t) => t.stop());
      if (vid.current) { vid.current.srcObject = stream; await vid.current.play().catch(() => {}); }
      setDevs((await navigator.mediaDevices.enumerateDevices()).filter((x) => x.kind === "videoinput"));
    } catch (x) { setErr(x?.name === "NotAllowedError" ? "Kein Zugriff auf die Kamera – bitte " + permWhere("Kamera") + "." : x?.name === "NotFoundError" || x?.name === "OverconstrainedError" ? "Keine Kamera gefunden." : (x?.message || "Kamera nicht verfügbar")); } })();
    return () => { dead = true; stream?.getTracks().forEach((t) => t.stop()); }; }, [dev]);
  const shot = () => { const v = vid.current; if (!v?.videoWidth) return; const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d").drawImage(v, 0, 0);
    c.toBlob((b) => b && onShot(new File([b], `Beleg-${todayISO()}.jpg`, { type: "image/jpeg" })), "image/jpeg", 0.92); };
  return createPortal(<Win id="kbcam" onClose={onClose} defW={720} dirty={false} stay>
    <div className="panelhead"><b>Beleg fotografieren</b>{devs.length > 1 && <PSelect className="chip" value={dev} onChange={(ev) => setDev(ev.target.value)}><option value="">Standard-Kamera</option>{devs.map((x, i) => <option key={x.deviceId} value={x.deviceId}>{x.label || "Kamera " + (i + 1)}</option>)}</PSelect>}<XBtn /></div>
    {err ? <div className="kbcamerr"><p>{err}</p><button className="btn" onClick={onFallback}>📁 Stattdessen Foto-Datei wählen</button></div>
      : <div className="kbcamv"><video ref={vid} playsInline muted /><span className="kbcamframe" aria-hidden="true" /></div>}
    <div className="actions">{!err && <><small className="muted grow">Tipp Mac: iPhone in der Nähe → in der Liste oben als Kamera wählbar (Continuity-Kamera).</small><button className="btn primary" onClick={shot}>📸 Aufnehmen</button></>}</div>
  </Win>, document.querySelector(".app") || document.body);
}
// Zwischenablage: erst automatisch lesen, sonst auf ⌘V / Strg+V warten
function PasteWin({ onFile, onClose }) {
  const [msg, setMsg] = useState("Zwischenablage wird gelesen …");
  const take = (f) => { if (f && /^image\/|pdf/.test(f.type)) { onFile(f); return true; } return false; };
  useEffect(() => {
    const h = (ev) => { const f = [...(ev.clipboardData?.files || [])][0]; if (take(f)) ev.preventDefault(); else setMsg("In der Zwischenablage ist kein Bild und kein PDF."); };
    addEventListener("paste", h);
    (async () => { try { for (const it of await navigator.clipboard.read()) { const t = it.types.find((x) => /^image\/|pdf/.test(x)); if (t) { const b = await it.getType(t); take(new File([b], `Beleg-${todayISO()}.${t.includes("pdf") ? "pdf" : t.split("/")[1] || "png"}`, { type: t })); return; } }
      setMsg("Kein Bild gefunden – jetzt ⌘V bzw. Strg+V drücken."); } catch { setMsg("Jetzt ⌘V bzw. Strg+V drücken, um das Bild einzufügen."); } })();
    return () => removeEventListener("paste", h); }, []);
  return createPortal(<Win id="kbpaste" onClose={onClose} small defW={420} dirty={false} stay>
    <div className="panelhead"><b>Aus Zwischenablage einfügen</b><XBtn /></div>
    <div className="kbpaste" tabIndex={0} autoFocus>📋<p>{msg}</p><small className="muted">Screenshot (⇧⌘4 mit Ctrl) oder kopiertes Bild bzw. PDF</small></div>
  </Win>, document.querySelector(".app") || document.body);
}
async function kbEigenbelegPdf(e, kasse, grund) {
  const co = { ...CO_DEFAULT, ...ls.get("company", {}) }, net = e.vat ? e.amount / (1 + e.vat / 100) : null;
  const rows = [["Beleg-Nr.", kbNo(e)], ["Kasse", kasse?.name || ""], ["Datum", fmtDate(e.date)], ["Art", e.kind === "ein" ? "Einnahme" : "Ausgabe"], ["Gegenstand / Leistung", e.text || ""], ["Kategorie", e.cat || ""],
    ["Betrag brutto", fmtMoney(e.amount)], e.vat != null && ["USt", `${e.vat} % · netto ${fmtMoney(net)} · USt ${fmtMoney(e.amount - net)}`], ["Grund für Eigenbeleg", grund || "Originalbeleg nicht vorhanden"],
    ["Erstellt am", fmtDate(todayISO())], ["Unterschrift", "______________________________"]].filter(Boolean);
  return tablePdf({ title: "Eigenbeleg", subtitle: `${co.name || "Firma"}${co.street ? " · " + co.street : ""}${co.city ? " · " + (co.zip ? co.zip + " " : "") + co.city : ""}`, columns: [{ label: "Feld", w: 1.6 }, { label: "Angabe", w: 5 }], rows,
    note: "Eigenbeleg für eine Kassenbuchung ohne Fremdbeleg – mit Unterschrift aufbewahren." });
}
function DocPickWin({ docs, title = "Dokument wählen", onPick, onClose, suggest = [] }) {
  const [q, setQ] = useState("");
  const sugg = !q.trim() ? suggest.slice(0, 8) : [];
  const l = docs.filter((d) => !d.deletedAt && (!q.trim() || norm(`${d.title} ${d.sender || ""} ${d.category || ""}`).includes(norm(q)))).sort((a, b) => (b.documentDate || b.createdAt || "").localeCompare(a.documentDate || a.createdAt || "")).slice(0, 40);
  return createPortal(<Win id="docpick" onClose={onClose} small defW={540} dirty={false} stay>
    <div className="panelhead"><b>{title}</b><XBtn /></div>
    <input className="sbsearch" autoFocus value={q} placeholder="Dokumente durchsuchen …" onChange={(e) => setQ(e.target.value)} />
    {sugg.length > 0 && <><small className="muted pickhead">✨ Passende Belege (gleicher Betrag, Datum ±7 Tage)</small><div className="sblist kbsugg">{sugg.map((d) => <button key={"s" + d.id} type="button" className="sbrow" onClick={() => onPick(d)}><Thumb d={d} /><span className="grow"><b className="one">{d.title}</b><small className="muted block one">{[d.documentDate && fmtDate(d.documentDate), d.sender, d.amount?.total != null && fmtMoney(d.amount.total)].filter(Boolean).join(" · ")}</small></span></button>)}</div><small className="muted pickhead">Alle Dokumente</small></>}
    <div className="sblist">{l.map((d) => <button key={d.id} type="button" className="sbrow" onClick={() => onPick(d)}><Thumb d={d} /><span className="grow"><b className="one">{d.title}</b><small className="muted block one">{[d.documentDate && fmtDate(d.documentDate), d.sender, d.amount?.total != null && fmtMoney(d.amount.total)].filter(Boolean).join(" · ")}</small></span></button>)}</div>
  </Win>, document.querySelector(".app") || document.body);
}
function KassaPage({ docs, onOpen, onUpload, onScan, notify }) {
  const kbFile = useRef(null), [kbFor, setKbFor] = useState(null), [kbPick, setKbPick] = useState(null);
  const mob = useMobileBeta();
  const { kassen, setKassen, entries, setEntries, counts, setCounts } = useKassa();
  const [sel, setSel] = useLsState("kassaSel", "k1");
  const kasse = kassen.find((k) => k.id === sel) || kassen[0];
  const [per, setPer] = useState(todayISO().slice(0, 7)), [q, setQ] = useState("");
  const [form, setForm] = useState(null), [countOpen, setCountOpen] = useState(false), [det, setDet] = useState(null), [showCounts, setShowCounts] = useState(false), [setup, setSetup] = useState(false);
  const mine = entries.filter((e) => e.kasse === kasse.id);
  const { saldo, bal } = kbRun(entries, kasse);
  const kbSetDoc = (e, id) => { setEntries((l) => l.map((x) => (x.id === e.id ? { ...x, docId: id || null } : x))); notify?.(id ? `Beleg bei ${kbNo(e)} hinterlegt` : `Beleg bei ${kbNo(e)} gelöst`); };
  const kbAttach = async (e, file, o) => { const id = await onUpload?.(file, o); if (id) kbSetDoc(e, id); };
  const [kbStyle] = useLsState("kbBelegStyle", "icons"), [kbCam, setKbCam] = useState(null), [kbPaste, setKbPaste] = useState(null), [kbDrop, setKbDrop] = useState(null);
  const kbFileFor = (e) => { setKbFor(e); kbFile.current?.click(); };
  const kbScanOld = (e) => onScan?.((file, o) => kbAttach(e, file, { ...(o || {}), scanned: true }));
  const kbEigen = async (e) => { const g = (await uiPrompt(`Eigenbeleg für ${kbNo(e)} („${e.text}“, ${fmtMoney(e.amount)})\nGrund, warum der Originalbeleg fehlt:`, e.kind === "ein" ? "Barverkauf ohne Rechnung" : "Beleg verloren / nicht ausgestellt")); if (g == null) return;
    const blob = await kbEigenbelegPdf(e, kasse, g); const id = await onUpload?.(new File([blob], `Eigenbeleg-${kbNo(e).replace("/", "-")}.pdf`, { type: "application/pdf" }), {});
    if (id) { setEntries((l) => l.map((x) => (x.id === e.id ? { ...x, docId: id, eigen: true } : x))); notify?.(`Eigenbeleg für ${kbNo(e)} erstellt`); } };
  const [kbCols, setKbCols] = useCols("kassabuch", KB_COLS);
  const kbActs = (e) => { const d = e.docId && docs.find((x) => x.id === e.docId), sug = d ? [] : kbMatches(e, docs);
    return <KbActs e={e} d={d} style={kbStyle} n={sug.length} a={{ open: (id) => onOpen?.(id), attach: () => kbFileFor(e), cam: () => setKbCam(e), suggest: () => setKbPick({ e, sug }), pick: () => setKbPick({ e, sug }), paste: () => setKbPaste(e), eigen: () => kbEigen(e),
      ref: async () => { const v = (await uiPrompt(`Belegnummer oder Ablageort für ${kbNo(e)}:`, e.beleg || "")); if (v != null) setEntries((l) => l.map((x) => (x.id === e.id ? { ...x, beleg: v.trim() } : x))); },
      detach: async () => (await uiAsk(`Beleg von ${kbNo(e)} lösen? Das Dokument bleibt in „Dokumente“.`)) && kbSetDoc(e, null) }} />; };
  const kbDnD = (e) => e.stornoOf ? {} : { onDragOver: (ev) => { if ([...(ev.dataTransfer?.types || [])].includes("Files")) { ev.preventDefault(); ev.stopPropagation(); setKbDrop(e.id); } }, onDragLeave: () => setKbDrop((x) => (x === e.id ? null : x)),
    onDrop: (ev) => { const f = ev.dataTransfer?.files?.[0]; if (!f) return; ev.preventDefault(); ev.stopPropagation(); setKbDrop(null); kbAttach(e, f); } };
  const kbModals = (<>
    <input ref={kbFile} type="file" accept="image/*,application/pdf" hidden onChange={(ev) => { const f = ev.target.files[0]; ev.target.value = ""; if (f && kbFor) kbAttach(kbFor, f); }} />
    {kbPick && <DocPickWin docs={docs} suggest={kbPick.sug} title={`Beleg für ${kbNo(kbPick.e)} wählen`} onClose={() => setKbPick(null)} onPick={(d) => { kbSetDoc(kbPick.e, d.id); setKbPick(null); }} />}
    {kbCam && <CamWin onClose={() => setKbCam(null)} onFallback={() => { const e = kbCam; setKbCam(null); kbScanOld(e); }} onShot={(f) => { const e = kbCam; setKbCam(null); if (scanUi) scanUi.withFile(f, (file, o) => kbAttach(e, file, { ...(o || {}), scanned: true })); else kbAttach(e, f, { scanned: true }); }} />}
    {kbPaste && <PasteWin onClose={() => setKbPaste(null)} onFile={(f) => { const e = kbPaste; setKbPaste(null); kbAttach(e, f); }} />}
  </>);
  const kCounts = counts.filter((c) => c.kasse === kasse.id).sort((a, b) => (b.created || "").localeCompare(a.created || ""));
  const lastCount = kCounts[0];
  const months = [...new Set([todayISO().slice(0, 7), ...mine.map((e) => e.date.slice(0, 7))])].sort().reverse();
  const years = [...new Set(months.map((m) => m.slice(0, 4)))];
  const inPer = (e) => per === "alle" || e.date.startsWith(per);
  const perEntries = mine.filter(inPer).sort(kbSort);
  const [kbS, setKbS, kbDir] = useSortState("kassa", "datum");
  const KB_SORTS = { datum: ["Datum", "Kassabuch-Reihenfolge", kbSort], neu: SORT_NEW, betrag: ["Betrag", "höchster zuerst", (a, b) => b.amount - a.amount], text: ["Text", "A–Z", (a, b) => (a.text || "").localeCompare(b.text || "", "de")] };
  const shown = sortList(perEntries.filter((e) => !q || norm(`${e.text} ${e.cat} ${e.beleg} ${kbNo(e)} ${e.amount}`).includes(norm(q))), KB_SORTS, kbS, kbDir);
  const kbLk = { sortBy: kbS, setSortBy: setKbS, dir: kbDir, sorts: KB_SORTS };
  const sumIn = kbR2(perEntries.filter((e) => e.kind === "ein").reduce((s, e) => s + e.amount, 0)), sumOut = kbR2(perEntries.filter((e) => e.kind === "aus").reduce((s, e) => s + e.amount, 0));
  const first = per === "alle" ? "" : per.length === 4 ? per + "-01-01" : per + "-01";
  const opening = first ? kbBalAt(entries, kasse, first, true) : Number(kasse.start) || 0;
  const perLabel = per === "alle" ? "gesamt" : per.length === 4 ? per : monthLabel(per);
  const newEntry = (kind) => setForm({ id: uid(), kind, amount: "", date: todayISO(), text: "", cat: KB_CATS[kind][0], vat: null, beleg: "", docId: null, eigen: false });
  const doStorno = async (e) => {
    if (!(await uiAsk(`Buchung ${kbNo(e)} („${e.text}“, ${fmtMoney(e.amount)}) stornieren?\nEs wird eine Gegenbuchung mit heutigem Datum erstellt.`))) return;
    const date = todayISO();
    const s = { id: uid(), kasse: kasse.id, kind: e.kind === "ein" ? "aus" : "ein", amount: e.amount, date, text: `Storno ${kbNo(e)}: ${e.text}`, cat: e.cat, vat: e.vat, beleg: e.beleg, docId: e.docId, eigen: e.eigen, stornoOf: e.id, no: kbNextNo(entries, kasse, date), created: new Date().toISOString() };
    const { neg } = kbRun([...entries, s], kasse);
    if (neg) return uiAlert("Storno nicht möglich: Der Kassenstand würde negativ werden.");
    try { s.no = await kbServerNo(entries, kasse, date); } catch { return uiAlert(NO_NAS_MSG); }
    setEntries((l) => [...l.map((x) => (x.id === e.id ? { ...x, stornoBy: s.id } : x)), s]); setDet(null); notify?.("Storno gebucht");
  };
  const saveCount = async (c) => {
    let diffNo = null;
    if (c.bookDiff) { try { diffNo = await kbServerNo(entries, kasse, todayISO()); } catch { return uiAlert(NO_NAS_MSG); } }
    setCounts((l) => [...l, c]);
    if (c.bookDiff) { const date = todayISO(); setEntries((l) => [...l, { id: uid(), kasse: kasse.id, kind: c.diff > 0 ? "ein" : "aus", amount: Math.abs(c.diff), date, text: "Kassendifferenz lt. Kassensturz", cat: c.diff > 0 ? "Sonstige Einnahme" : "Kassendifferenz", eigen: true, no: Math.max(diffNo || 0, kbNextNo(l, kasse, date)), created: new Date().toISOString(), countId: c.id }]); }
    notify?.(c.diff ? `Kassensturz gespeichert · Differenz ${fmtMoney(c.diff)}` : "Kassensturz gespeichert · stimmt ✓");
  };
  const rows = () => perEntries.map((e) => [kbNo(e), fmtDate(e.date), e.beleg || (e.eigen ? "Eigenbeleg" : e.docId ? "Dokument" : ""), e.text + (e.stornoBy ? " (storniert)" : ""), e.cat, e.vat ?? "", e.kind === "ein" ? e.amount : "", e.kind === "aus" ? e.amount : "", saldo[e.id]]);
  const head = ["Nr.", "Datum", "Beleg", "Text", "Kategorie", "USt %", "Einnahmen €", "Ausgaben €", "Saldo €"];
  const exportItems = [{ head: `${kasse.name} · ${perLabel}` },
    { label: "🖨 Kassabuch PDF", sub: "mit Anfangs- und Endbestand", run: async () => saveBlob(await tablePdf({ title: `Kassabuch ${kasse.name} – ${perLabel}`, subtitle: `${({ ...CO_DEFAULT, ...ls.get("company", {}) }).name || ""} · Stand ${fmtDate(todayISO())}`, landscape: true,
      kpis: [["Anfangsbestand", fmtMoney(opening)], ["Einnahmen", fmtMoney(sumIn)], ["Ausgaben", fmtMoney(sumOut)], ["Endbestand", fmtMoney(kbR2(opening + sumIn - sumOut))]],
      columns: [{ label: "Nr.", w: 1 }, { label: "Datum", w: 1 }, { label: "Beleg", w: 1.3 }, { label: "Text", w: 4 }, { label: "Kategorie", w: 2 }, { label: "USt %", w: 0.7, align: "right" }, { label: "Einnahmen €", w: 1.2, align: "right" }, { label: "Ausgaben €", w: 1.2, align: "right" }, { label: "Saldo €", w: 1.2, align: "right" }],
      rows: rows(), totals: ["", "", "", "Summe", "", "", sumIn, sumOut, kbR2(opening + sumIn - sumOut)],
      note: "Einzelaufzeichnung gem. § 131 BAO. Buchungen sind unveränderbar, Korrekturen erfolgen per Storno-Gegenbuchung.\nHinweis: Dieses Kassabuch ersetzt keine Registrierkasse nach RKSV (Pflicht ab 15.000 € Jahresumsatz und 7.500 € Barumsatz)." }), `kassabuch-${kasse.name}-${per}.pdf`) },
    { label: "📊 Excel (.xlsx)", sub: "Buchungen + Kassenstürze", run: () => downloadXlsx(`kassabuch-${kasse.name}-${per}.xlsx`, [{ name: "Kassabuch", head, rows: rows() },
      { name: "Kassensturz", head: ["Datum", "Buchbestand €", "Gezählt €", "Differenz €", "Anmerkung"], rows: kCounts.filter((c) => per === "alle" || c.date.startsWith(per)).map((c) => [fmtDate(c.date), c.book, c.counted, c.diff, c.note || ""]) }]) },
    { label: "📄 CSV", run: () => downloadCsv(`kassabuch-${kasse.name}-${per}.csv`, head, rows()) }];
  const countBlob = async (c) => (await tablePdf({ title: `Kassensturz-Protokoll ${kasse.name}`, subtitle: `${new Date(c.created).toLocaleString("de-AT")}`,
    kpis: [["Buchbestand", fmtMoney(c.book)], ["Gezählt", fmtMoney(c.counted)], ["Differenz", fmtMoney(c.diff)]],
    columns: [{ label: "Stückelung", w: 2 }, { label: "Anzahl", w: 1, align: "right" }, { label: "Summe €", w: 1.5, align: "right" }],
    rows: KB_DENOMS.filter((d) => Number(c.denoms?.[d])).map((d) => [d >= 1 ? d + " €" : Math.round(d * 100) + " ct", Number(c.denoms[d]), kbR2(d * c.denoms[d])]), totals: ["Gesamt", "", c.counted],
    note: (c.note ? "Anmerkung: " + c.note + "\n" : "") + "\n\n______________________________   Unterschrift" }));
  const countName = (c) => `Kassensturz ${kasse.name} ${fmtDate(c.date)}`;
  const countShow = async (c) => openPdf(await countBlob(c), `kassensturz-${c.date}.pdf`, countName(c));
  const countPrint = async (c) => { notify?.("Druck wird vorbereitet …"); await printBlobs([await countBlob(c)], countName(c)); };
  const perStat = (pre) => { const l = mine.filter((e) => pre === "alle" || e.date.startsWith(pre)); const i = l.filter((e) => e.kind === "ein").reduce((t, e) => t + e.amount, 0), o = l.filter((e) => e.kind === "aus").reduce((t, e) => t + e.amount, 0);
    return l.length ? `${l.length} Buchung${l.length === 1 ? "" : "en"} · +${fmtMoney(i)} / −${fmtMoney(o)}` : "keine Buchungen"; };
  const perSel = <PickMenu icon="📅" label={per === "alle" ? "Alle" : per.length === 4 ? "Jahr " + per : perLabel} title="Zeitraum" wide items={[{ head: "Monat" }, ...months.map((m) => ({ k: m, title: monthLabel(m), sub: perStat(m), on: per === m, run: () => setPer(m) })),
    { head: "Jahr" }, ...years.map((y) => ({ k: "y" + y, title: "Jahr " + y, sub: perStat(y), on: per === y, run: () => setPer(y) })), { k: "alle", title: "Alle Buchungen", sub: perStat("alle"), on: per === "alle", run: () => setPer("alle") }]} />;
  const kassaSel = <PickMenu icon="💶" label={kasse.name} title="Kasse wählen" items={kassen.map((k) => { const b = kbRun(entries, k).bal; return { k: k.id, icon: "💶", title: k.name, sub: `Kassenstand ${fmtMoney(b)} · ${entries.filter((e) => e.kasse === k.id).length} Buchungen`, on: k.id === kasse.id, run: () => setSel(k.id) }; })}
    extra={[{ label: `✎ „${kasse.name}“ bearbeiten`, run: () => setSetup(true) }, { label: "＋ Kasse hinzufügen", run: () => setSetup("neu") }]} />;
  const stats = [{ label: "Kassenstand", value: fmtMoney(bal), vcls: bal < 0 ? "neg" : "", sub: kasse.name },
    { label: "Einnahmen", value: fmtMoney(sumIn), vcls: "pos", sub: perLabel }, { label: "Ausgaben", value: fmtMoney(sumOut), vcls: "neg", sub: perLabel },
    { label: "Kassensturz", value: lastCount ? fmtDate(lastCount.date) : "noch keiner", sub: lastCount ? (lastCount.diff ? "Differenz " + fmtMoney(lastCount.diff) : "stimmte ✓") : "jetzt zählen", alert: !lastCount || daysUntil(lastCount.date) < -7, onClick: () => setCountOpen(true) }];
  const countsList = (
    <section className="tile">
      <div className="row"><b className="grow">Kassensturz-Protokolle<span className="muted small kbcnt">{kCounts.length}</span></b></div>
      {!kCounts.length && <p className="muted small">Noch kein Kassensturz. Empfehlung: mindestens wöchentlich, besser täglich zählen.</p>}
      {kCounts.map((c) => <div key={c.id} className="frow"><span className="grow"><b>{new Date(c.created).toLocaleString("de-AT", { dateStyle: "short", timeStyle: "short" })}</b><small className="muted block">Soll {fmtMoney(c.book)} · Ist {fmtMoney(c.counted)}{c.note ? " · " + c.note : ""}</small></span>
        <b className={c.diff < 0 ? "neg" : c.diff > 0 ? "pos" : ""}>{c.diff ? fmtMoney(c.diff) : "✓"}</b>
        <span className="invacts kbacts"><button className="iconbtn" title="Protokoll anzeigen" aria-label="Protokoll anzeigen" onClick={() => countShow(c)}><IcoEye /></button><button className="iconbtn" title="Drucken" aria-label="Drucken" onClick={() => countPrint(c)}><IcoPrint /></button></span></div>)}
    </section>
  );
  const modals = (<>{kbModals}
    {form && <KassaEntryWin init={form} kasse={kasse} entries={entries} lastCount={lastCount} docs={docs} onUpload={onUpload} onScan={onScan} onOpen={onOpen} notify={notify} onSave={(n) => { setEntries((l) => [...l, n]); notify?.(`Gebucht: ${kbNo(n)}`); }} onClose={() => setForm(null)} />}
    {countOpen && <KassaCountWin kasse={kasse} entries={entries} onSave={saveCount} onClose={() => setCountOpen(false)} />}
    {det && <KassaDetailWin key={det} e={entries.find((x) => x.id === det) || {}} kasse={kasse} saldo={saldo[det]} entries={entries} docs={docs} onOpen={onOpen} onStorno={doStorno} onClose={() => setDet(null)} />}
    {setup && <KassaSetupWin addNew={setup === "neu"} kassen={kassen} setKassen={setKassen} entries={entries} sel={kasse.id} setSel={setSel} onClose={() => setSetup(false)} />}
  </>);
  const rowCls = (e) => (e.stornoBy || e.stornoOf ? " kbstorno" : "");
  return (
    <div className="ctpage kbpage">
      {mob ? (
      <div className="mpage">
        <MStats items={stats} />
        <MActs items={[{ label: "＋ Einnahme", primary: true, run: () => newEntry("ein") }, { label: "− Ausgabe", run: () => newEntry("aus") }, { label: "🧮 Kassensturz", run: () => setCountOpen(true) }]} />
        <MBar q={q} setQ={setQ} placeholder="Text, Kategorie, Beleg suchen" lk={kbLk}>
        </MBar>
        <div className="mchips">{kassaSel}{perSel}<ExportMenu items={exportItems} /><button className="chip" onClick={() => setSetup(true)}>⚙︎</button><button className={"chip" + (showCounts ? " on" : "")} onClick={() => setShowCounts(!showCounts)}>Protokolle</button></div>
        {showCounts && countsList}
        <MScroll>
          {!shown.length && <MEmpty>{mine.length ? "Keine Buchungen in diesem Zeitraum." : "Noch keine Buchungen – mit „＋ Einnahme“ oder „− Ausgabe“ beginnen."}</MEmpty>}
          {mGroup(kbS === "datum" && kbDir === 1 ? [...shown].reverse() : shown, (e) => e.date).map(([d, l]) => (
            <React.Fragment key={d}>
              <MHead right={"Saldo " + fmtMoney(saldo[l[0].id])}>{fmtDate(d)}</MHead>
              {l.map((e) => <MItem key={e.id} dim={!!(e.stornoBy || e.stornoOf)} icon={<MIco e={e.kind === "ein" ? "💶" : "🧾"} />} title={e.text}
                tags={[e.stornoBy && "storniert", e.stornoOf && "Storno", !e.docId && !e.beleg && e.eigen && "Eigenbeleg"]}
                sub={`${kbNo(e)} · ${e.cat}${e.fxCur && e.fxAmt ? " · " + fmtMoney(e.fxAmt, e.fxCur) : ""}${e.docId ? " · 📎" : ""}`} amount={(e.kind === "ein" ? "+" : "−") + fmtMoney(e.amount)} amountCls={e.kind === "ein" ? "pos" : "neg"}
                onClick={() => setDet(e.id)} swipe={{ left: e.stornoOf ? [] : e.docId ? [{ icon: <IcoEye />, label: "Beleg", bg: "#3b82f6", run: () => onOpen?.(e.docId) }] : [{ icon: "📎", label: "Beleg", bg: "#3b82f6", run: () => { setKbFor(e); kbFile.current?.click(); } }, { icon: "📷", label: "Kamera", bg: "#8b5cf6", run: () => kbScanOld(e) }, { icon: "⋯", label: "Mehr", bg: "#64748b", run: () => setKbPick({ e, sug: kbMatches(e, docs) }) }], right: !e.stornoBy && !e.stornoOf ? [{ icon: "↩︎", label: "Storno", bg: "#ef4444", run: () => doStorno(e) }] : [] }} />)}
            </React.Fragment>
          ))}
        </MScroll>
      </div>
      ) : (<>
      <div className="kbstats">{stats.map((s, i) => <div key={i} className={"tile kbstat" + (s.onClick ? " click" : "") + (s.alert ? " mwarn" : "")} onClick={s.onClick}><small className="muted">{s.label}</small><b className={s.vcls || ""}>{s.value}</b><small className="muted">{s.sub}</small></div>)}</div>
      <div className="invbar">
        <button className="btn primary" onClick={() => newEntry("ein")}>＋ Einnahme</button>
        <button className="btn" onClick={() => newEntry("aus")}>− Ausgabe</button>
        <button className="btn" onClick={() => setCountOpen(true)}>🧮 Kassensturz</button>
        <span className="grow" />
        {kassaSel}
        {perSel}
        <ExportMenu items={exportItems} />
        <button className={"chip" + (showCounts ? " on" : "")} onClick={() => setShowCounts(!showCounts)}>Protokolle ({kCounts.length})</button>
        <button className="chip" title="Kassen verwalten" onClick={() => setSetup(true)}>⚙︎</button>
      </div>
      <ListBar q={q} setQ={setQ} placeholder="Text, Kategorie, Beleg, Nummer suchen" id="kassa" hits={shown.length} lk={kbLk} />
      {showCounts && countsList}
      <FitScroll card>
      <section className="tile kbtable">
        {!shown.length && <p className="muted small" style={{ padding: 12 }}>{mine.length ? "Keine Buchungen in diesem Zeitraum." : "Noch keine Buchungen. Jede Bareinnahme und -ausgabe einzeln mit Beleg erfassen."}</p>}
        <ColTable DEF={KB_COLS} cfg={kbCols} setCfg={setKbCols} min={760} list={() => <>
        <div className="kbr kbh"><span>Nr.</span><span>Datum</span><span>Text</span><span>Kategorie</span><span className="r">Einnahme</span><span className="r">Ausgabe</span><span className="r">Saldo</span><span className="kbacth">Beleg</span></div>
        {per !== "alle" && <div className="kbr kbopen"><span /><span>{fmtDate(first)}</span><span>Anfangsbestand</span><span /><span /><span /><span className="r">{fmtMoney(opening)}</span><span /></div>}
        {shown.map((e) => (
          <div key={e.id} className={"kbr click" + rowCls(e) + (kbDrop === e.id ? " kbdrop" : "")} onClick={() => setDet(e.id)} {...kbDnD(e)}>
            <span className="muted kbcno">{kbNo(e)}</span><span className="kbcdate">{fmtDate(e.date)}<small className="muted kbsub">{kbNo(e)}</small></span>
            <span className="one kbctext"><b>{e.text}</b>{e.fxCur && e.fxAmt ? <small className="muted"> ({fmtMoney(e.fxAmt, e.fxCur)})</small> : null}{e.docId && " 📎"}{e.stornoBy && <span className="stpill st-over">storniert</span>}{e.stornoOf && <span className="stpill st-draft">Storno</span>}<small className="muted kbsub one">{e.cat}</small></span>
            <span className="muted one kbccat">{e.cat}</span>
            <span className="r pos">{e.kind === "ein" ? fmtMoney(e.amount) : ""}</span><span className="r neg">{e.kind === "aus" ? fmtMoney(e.amount) : ""}</span><span className="r"><b>{fmtMoney(saldo[e.id])}</b></span>
            {kbActs(e)}
          </div>
        ))}
        {!!shown.length && <div className="kbr kbh kbfoot"><span /><span /><span>Summe {perLabel}</span><span /><span className="r pos">{fmtMoney(sumIn)}</span><span className="r neg">{fmtMoney(sumOut)}</span><span className="r">{fmtMoney(kbR2(opening + sumIn - sumOut))}</span><span /></div>}
        </>} table={() => shown.length ? <>
          {per !== "alle" && <ColRow DEF={KB_COLS} cfg={kbCols} className="kbopenrow" cells={{ date: fmtDate(first), text: <span className="muted">Anfangsbestand</span>, saldo: <b>{fmtMoney(opening)}</b> }} />}
          {shown.map((e) => (
            <ColRow key={e.id} DEF={KB_COLS} cfg={kbCols} className={"kbrt" + rowCls(e) + (kbDrop === e.id ? " kbdrop" : "")} onClick={() => setDet(e.id)} {...kbDnD(e)}
              cells={{ no: <span className="muted">{kbNo(e)}</span>, date: fmtDate(e.date),
                text: <><b className="invname">{e.text}</b>{e.fxCur && e.fxAmt ? <small className="muted"> ({fmtMoney(e.fxAmt, e.fxCur)})</small> : null}{e.docId && " 📎"}{e.stornoBy && <span className="stpill st-over">storniert</span>}{e.stornoOf && <span className="stpill st-draft">Storno</span>}</>,
                cat: <span className="muted">{e.cat}</span>, in: <span className="pos">{e.kind === "ein" ? fmtMoney(e.amount) : ""}</span>, out: <span className="neg">{e.kind === "aus" ? fmtMoney(e.amount) : ""}</span>, saldo: <b className="invamt">{fmtMoney(saldo[e.id])}</b> }}
              trail={kbActs(e)} />
          ))}
          <ColRow DEF={KB_COLS} cfg={kbCols} className="kbfootrow" cells={{ text: <b>Summe {perLabel}</b>, in: <b className="pos">{fmtMoney(sumIn)}</b>, out: <b className="neg">{fmtMoney(sumOut)}</b>, saldo: <b>{fmtMoney(kbR2(opening + sumIn - sumOut))}</b> }} />
        </> : null} />
      </section>
      <p className="muted small fsnote">🔒 Unveränderbare Einzelaufzeichnung mit fortlaufender Nummer je Jahr, Storno statt Löschen, Kassenminus wird verhindert. Ersetzt keine Registrierkasse (RKSV).</p>
      </FitScroll>
      </>)}
      {modals}
    </div>
  );
}

function KassaSetupWin({ kassen, setKassen, entries, sel, setSel, onClose, addNew = false }) {
  const [list, setList] = useState(() => addNew ? [...kassen, { id: uid(), name: "Kasse " + (kassen.length + 1), start: 0, startDate: todayISO() }] : kassen);
  const used = (k) => entries.some((e) => e.kasse === k.id);
  const upd = (id, p) => setList((l) => l.map((k) => (k.id === id ? { ...k, ...p } : k)));
  return (
    <Win id="kbsetup" onClose={onClose} small dirty={JSON.stringify(list) !== JSON.stringify(kassen)}>
      <div className="panelhead"><b>Kassen verwalten</b><button className="btn primary" onClick={() => { setKassen(list.map((k) => ({ ...k, start: kbR2(parseAmt(k.start) || 0) }))); if (!list.some((k) => k.id === sel)) setSel(list[0].id); onClose(); }}>Speichern</button><XBtn /></div>
      <p className="muted small">Anfangsbestand und Startdatum können nur geändert werden, solange in der Kasse noch nichts gebucht ist.</p>
      {list.map((k) => (
        <div key={k.id} className="tile kbsetrow">
          <label>Name<input value={k.name} onChange={(e) => upd(k.id, { name: e.target.value })} /></label>
          <div className="grid2">
            <label>Anfangsbestand €<input inputMode="decimal" disabled={used(k)} value={k.start} onChange={(e) => upd(k.id, { start: e.target.value })} /></label>
            <label>ab Datum<input type="date" disabled={used(k)} value={k.startDate || ""} onChange={(e) => upd(k.id, { startDate: e.target.value })} /></label>
          </div>
          {!used(k) && list.length > 1 && <button className="link red small" onClick={() => setList((l) => l.filter((x) => x.id !== k.id))}>Kasse entfernen</button>}
        </div>
      ))}
      <button className="btn" onClick={() => setList((l) => [...l, { id: uid(), name: "Kasse " + (l.length + 1), start: 0, startDate: todayISO() }])}>＋ Weitere Kasse</button>
    </Win>
  );
}

/* ======================= Lager & Inventur ======================= */
const MV_TYPES = { anfang: ["Anfangsbestand", "🏁"], eingang: ["Wareneingang", "📥"], entnahme: ["Entnahme / Verbrauch", "📤"], korrektur: ["Korrektur", "✏️"], inventur: ["Inventurdifferenz", "📋"], verkauf: ["Verkauf (Rechnung)", "🧾"] };
const fmtQty = (n) => (Number(n) || 0).toLocaleString("de-AT", { maximumFractionDigits: 3 });
// Verkäufe aus Rechnungen (ab Lagerstart) als abgeleitete Bewegungen
function stockSales(arts, invoices) {
  const byText = {}; for (const a of arts) if (a.stock && a.autoSales !== false) byText[norm(a.text || "")] = a;
  const out = [];
  for (const i of invoices) if (i.kind === "rechnung" && !["entwurf", "storniert"].includes(i.status)) for (const it of i.items || []) {
    const a = (it.articleId && arts.find((x) => x.id === it.articleId && x.stock && x.autoSales !== false)) || byText[norm(it.text || "")];
    if (a && i.date && i.date >= (a.stockFrom || "")) out.push({ id: "s:" + i.id + ":" + a.id + ":" + out.length, art: a.id, date: i.date, qty: -(Number(it.qty) || 0), type: "verkauf", note: `Rechnung ${i.number || ""} · ${i.customer?.name || ""}`, derived: true });
  }
  return out;
}
const stockAt = (a, moves, upTo) => moves.reduce((s, m) => (m.art === a.id && (!upTo || m.date <= upTo) ? s + (Number(m.qty) || 0) : s), 0);
const reorderQty = (a, st) => Math.max(0, Math.ceil((Number(a.max) || (Number(a.min) || 0) * 2) - st));
const ArtIco = ({ a, size = 46 }) => a.photo ? <img className="artphoto" src={a.photo} alt="" style={{ width: size, height: size }} /> : <span className="caticon" style={{ width: size, height: size, fontSize: size * 0.45 }}><Glyph e="📦" /></span>;

function StockMoveWin({ a, type: t0, st, onSave, onClose }) {
  const [m, setM] = useState({ type: t0 || "eingang", qty: "", date: todayISO(), note: "", ek: a.ek ?? "" });
  const set = (p) => setM((x) => ({ ...x, ...p }));
  const q = toNum(m.qty);
  const delta = m.type === "entnahme" ? -Math.abs(q) : m.type === "korrektur" ? q - st : Math.abs(q);
  return (
    <Win id="stockmove" onClose={onClose} small dirty={!!m.qty}>
      <div className="panelhead"><b>{a.text}</b><button className="btn primary" disabled={!m.qty || (m.type !== "korrektur" && !q)} onClick={() => { onSave({ id: uid(), art: a.id, type: m.type, qty: delta, date: m.date, note: m.note, ek: m.type === "eingang" && m.ek !== "" ? numLoose(m.ek) : undefined, created: new Date().toISOString() }); onClose(); }}>Buchen</button><XBtn /></div>
      <div className="kbkind">{["eingang", "entnahme", "korrektur"].map((k) => <button key={k} className={"chip" + (m.type === k ? " on" : "")} onClick={() => set({ type: k })}>{MV_TYPES[k][1]} {MV_TYPES[k][0]}</button>)}</div>
      <p className="muted small">Aktueller Bestand: <b>{fmtQty(st)} {a.unit || ""}</b>{a.loc ? " · Lagerort " + a.loc : ""}</p>
      <div className="grid2">
        <label>{m.type === "korrektur" ? "Neuer Bestand" : "Menge"}<input autoFocus inputMode="decimal" value={m.qty} onChange={(e) => set({ qty: e.target.value })} /></label>
        <label>Datum<input type="date" value={m.date} max={todayISO()} onChange={(e) => set({ date: e.target.value })} /></label>
      </div>
      {m.type === "eingang" && <label>Einkaufspreis netto je {a.unit || "Stk"} €<input inputMode="decimal" value={m.ek} onChange={(e) => set({ ek: e.target.value })} /></label>}
      <label>Notiz<input value={m.note} placeholder={m.type === "eingang" ? "z. B. Lieferschein-Nr." : "z. B. Projekt / Grund"} onChange={(e) => set({ note: e.target.value })} /></label>
      {!!m.qty && <p className="small">Bestand danach: <b>{fmtQty(st + delta)} {a.unit || ""}</b> ({delta >= 0 ? "+" : ""}{fmtQty(delta)})</p>}
    </Win>
  );
}

function CountWin({ count, arts, moves, onChange, onFinish, onDelete, onClose }) {
  const [q, setQ] = useState(""), [open, setOpen] = useState(false), [scan, setScan] = useState(false), [last, setLast] = useState("");
  const scope = arts.filter((a) => (!count.loc || a.loc === count.loc) && (!count.group || a.group === count.group));
  const L = count.lines || {};
  const setLine = (id, v) => onChange({ ...count, lines: { ...L, [id]: v } });
  const shown = scope.filter((a) => !open || L[a.id] == null || L[a.id] === "").filter((a) => !q || norm(`${a.text} ${a.number} ${a.ean} ${a.loc}`).includes(norm(q)))
    .sort((x, y) => (x.loc || "").localeCompare(y.loc || "", "de") || (x.text || "").localeCompare(y.text || "", "de"));
  const done = scope.filter((a) => L[a.id] != null && L[a.id] !== "").length;
  const diffs = scope.filter((a) => L[a.id] != null && L[a.id] !== "" && Number(L[a.id]) !== stockAt(a, moves, count.date));
  return (
    <Win id="invcount" onClose={onClose} dirty={false}>
      <div className="panelhead"><b>📋 {count.name}</b><button className="btn primary" disabled={!done} onClick={async () => {
        if ((await uiAsk(`Inventur abschließen?\n${done} von ${scope.length} Artikeln gezählt, ${diffs.length} Differenz${diffs.length === 1 ? "" : "en"} werden zum ${fmtDate(count.date)} gebucht.${done < scope.length ? `\n${scope.length - done} ungezählte Artikel bleiben unverändert.` : ""}`))) onFinish(count);
      }}>Abschließen</button><XBtn /></div>
      <div className="grid2">
        <label>Stichtag<input type="date" value={count.date} max={todayISO()} onChange={(e) => onChange({ ...count, date: e.target.value })} /></label>
        <label>Bezeichnung<input value={count.name} onChange={(e) => onChange({ ...count, name: e.target.value })} /></label>
      </div>
      <div className="cntprog"><div style={{ width: (scope.length ? (done / scope.length) * 100 : 0) + "%" }} /></div>
      <p className="muted small">{done} / {scope.length} gezählt · {diffs.length} Differenzen{count.loc ? " · Lagerort " + count.loc : ""}{count.group ? " · Gruppe " + count.group : ""} · wird automatisch gespeichert</p>
      <div className="row cntbar">
        <SearchBox className="searchbar grow" placeholder="Artikel suchen" value={q} onChange={setQ} />
        <button className={"chip" + (open ? " on" : "")} onClick={() => setOpen(!open)}>nur offene</button>
        <button className="btn" onClick={() => setScan(true)}>📷 Scan-Zählung</button>
      </div>
      {last && <div className="lookbox ok">{last}</div>}
      <div className="cntlist">
        {shown.map((a) => { const soll = stockAt(a, moves, count.date), v = L[a.id], has = v != null && v !== "", d = has ? Number(v) - soll : 0; return (
          <div key={a.id} className={"cntrow" + (has ? " done" : "")}>
            <ArtIco a={a} size={38} />
            <div className="grow"><b className="one">{a.text}</b><small className="muted block">{[a.number, a.loc, "Soll " + fmtQty(soll) + " " + (a.unit || "")].filter(Boolean).join(" · ")}</small></div>
            <button className="chip" onClick={() => setLine(a.id, String(Math.max(0, (Number(v) || 0) - 1)))}>−</button>
            <input className="cntin" inputMode="decimal" value={v ?? ""} placeholder="Ist" onChange={(e) => setLine(a.id, e.target.value.replace(",", "."))} />
            <button className="chip" onClick={() => setLine(a.id, String((Number(v) || 0) + 1))}>＋</button>
            <span className={"cntdiff " + (d < 0 ? "neg" : d > 0 ? "pos" : "")}>{has ? (d ? (d > 0 ? "+" : "") + fmtQty(d) : "✓") : ""}</span>
          </div>
        ); })}
        {!shown.length && <MEmpty>{scope.length ? "Alle Artikel gezählt 🎉" : "Keine Lagerartikel in diesem Bereich – im Artikel „Lagerartikel“ aktivieren."}</MEmpty>}
      </div>
      <button className="link red small" style={{ marginTop: 10 }} onClick={async () => (await uiAsk("Diese offene Inventur verwerfen?")) && (onDelete(count), onClose())}>Inventur verwerfen</button>
      {scan && createPortal(<CodeScanWin multi title="Scan-Zählung (jeder Scan +1)" onClose={() => setScan(false)} onResult={(code) => {
        const a = scope.find((x) => x.ean && x.ean === code);
        if (!a) { setLast(`Code ${code} ist keinem Artikel zugeordnet.`); return; }
        const n = (Number((count.lines || {})[a.id]) || 0) + 1; setLine(a.id, String(n)); setLast(`✓ ${a.text}: ${fmtQty(n)} ${a.unit || ""}`);
      }} />, document.querySelector(".app") || document.body)}
    </Win>
  );
}

function StockReceiptWin({ arts, docs, onScan, onUpload, onOpen, onBook, onClose }) {
  const [docId, setDocId] = useState(null), [busy, setBusy] = useState(false), [rows, setRows] = useState(null), [date, setDate] = useState(todayISO());
  const fileRef = useRef();
  const doc = docId ? (docs || []).find((d) => d.id === docId) : null;
  const attach = async (file, opts = {}) => { setBusy(true); setRows(null); try { const id = await onUpload(file, opts); if (id) setDocId(id); } finally { setBusy(false); } };
  const match = (name) => { const n = norm(name || ""); if (!n) return "";
    const hit = arts.find((a) => norm(a.text || "") === n) || arts.find((a) => { const t = norm(a.text || ""); return t.length > 3 && (n.includes(t) || t.includes(n)); });
    return hit ? hit.id : "__new"; };
  useEffect(() => {
    if (!doc || doc.status !== "done" || rows) return;
    setDate(pastOrToday(doc.purchaseDate || doc.documentDate, todayISO()));
    const li = (doc.lineItems || []).length ? doc.lineItems : [{ name: doc.title || doc.merchant || "", qty: 1, total: doc.amount?.total }];
    setRows(li.map((it) => { const q = Number(it.qty) || 1; return { id: uid(), on: true, name: it.name || "", art: match(it.name), qty: String(Math.round(q * 1000) / 1000).replace(".", ","), ek: it.total != null ? amtStr(it.total / q) : "" }; }));
  }, [doc?.status, doc?.id]);
  const upd = (id, p) => setRows((l) => l.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const sel = (rows || []).filter((r) => r.on && parseAmt(r.qty) > 0 && (r.art !== "__new" || r.name.trim()));
  const supplier = doc?.merchant || doc?.sender || "";
  return (
    <Win id="stockreceipt" onClose={onClose} dirty={!!rows}>
      <div className="panelhead"><b>🧾 Wareneingang per Beleg</b><button className="btn primary" disabled={!sel.length} onClick={() => { onBook(sel.map((r) => ({ art: r.art, name: r.name.trim(), qty: parseAmt(r.qty), ek: parseAmt(r.ek) })), { date, supplier, docId }); onClose(); }}>{sel.length ? `${sel.length} Position${sel.length === 1 ? "" : "en"} einbuchen` : "Einbuchen"}</button><XBtn /></div>
      {docId || busy ? (
        <div className="expatt">
          {doc?.thumb ? <img src={doc.thumb} alt="" /> : <span className="attpdf">📄</span>}
          <div className="grow"><b>{busy ? "Beleg wird hochgeladen …" : doc?.status === "processing" ? "KI liest den Beleg …" : doc?.status === "error" ? "Auslesen fehlgeschlagen" : "Beleg ausgelesen"}</b>
            <small className="muted block">{doc?.status === "done" ? [supplier, `${doc.lineItems?.length || 0} Positionen erkannt`].filter(Boolean).join(" · ") : doc?.status === "error" ? doc.error : "Positionen erscheinen gleich hier"}</small></div>
          {doc?.status === "processing" && <span className="spin" />}
          {doc && onOpen && <button className="btn sm" onClick={() => onOpen(doc.id)}>Öffnen</button>}
          <button className="iconbtn" title="Beleg entfernen" aria-label="Beleg entfernen" onClick={() => { setDocId(null); setRows(null); }}>✕</button>
        </div>
      ) : (<>
        <p className="muted small">Lieferschein, Rechnung oder Kassenbon scannen – die KI liest die Positionen aus. Du ordnest sie Lagerartikeln zu (oder legst neue an) und buchst alles in einem Schritt als Wareneingang.</p>
        <div className="expscan two">
          <button className="expbig" onClick={() => onScan((f, o) => attach(f, { ...o, scanned: true }))}><span className="expico">📷</span><b>Beleg scannen</b><small>KI liest Artikel, Menge & Preis</small></button>
          <button className="expbig" onClick={() => fileRef.current.click()}><span className="expico">🖼</span><b>Foto / PDF</b><small>aus Galerie oder Dateien</small></button>
          <input ref={fileRef} type="file" accept="image/*,application/pdf" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) attach(f); }} />
        </div>
      </>)}
      {rows && (<>
        <div className="grid2"><label>Eingangsdatum<input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} /></label><label>Lieferant<input value={supplier} disabled /></label></div>
        <div className="srlist">
          {rows.map((r) => (
            <div key={r.id} className={"srrow" + (r.on ? "" : " off")}>
              <input type="checkbox" checked={r.on} onChange={(e) => upd(r.id, { on: e.target.checked })} />
              <div className="grow srmain">
                <input value={r.name} placeholder="Bezeichnung" onChange={(e) => upd(r.id, { name: e.target.value })} />
                <PSelect value={r.art} onChange={(e) => upd(r.id, { art: e.target.value })}><option value="__new">＋ Neuen Lagerartikel anlegen</option>{arts.filter((a) => !a.inactive).map((a) => <option key={a.id} value={a.id}>→ {a.text}{a.stock ? "" : " (noch kein Lagerartikel)"}</option>)}</PSelect>
              </div>
              <label className="srnum">Menge<input inputMode="decimal" value={r.qty} onChange={(e) => upd(r.id, { qty: e.target.value })} /></label>
              <label className="srnum">Preis/Einh. €<input inputMode="decimal" value={r.ek} onChange={(e) => upd(r.id, { ek: e.target.value })} /></label>
            </div>
          ))}
        </div>
        <p className="muted small">Der Preis je Einheit wird als Einkaufspreis übernommen – so wie er am Beleg steht (bei Kassenbons meist brutto). Bitte prüfen.</p>
      </>)}
    </Win>
  );
}

function InventoryPage({ setTab, notify, docs, onOpen, onScan, onUpload }) {
  const mob = useMobileBeta();
  const [arts, setArts] = useLsState("articles", []);
  const [moves, setMoves] = useLsState("stockMoves", []);
  const [counts, setCounts] = useLsState("stockCounts", []);
  const [view, setView] = useLsState("invView", "bestand");
  const [q, setQ] = useState(""), [loc, setLoc] = useState("alle");
  const [mv, setMv] = useState(null), [scan, setScan] = useState(false), [cnt, setCnt] = useState(null), [edit, setEdit] = useState(null), [newCnt, setNewCnt] = useState(null), [rcpt, setRcpt] = useState(false);
  const bookReceipt = (lines, { date, supplier, docId }) => {
    const created = [], patch = {}, mvs = [];
    for (const l of lines) {
      let id = l.art;
      if (id === "__new") { id = uid(); created.push({ id, text: l.name, unit: "Stk", price: "", number: "", group: "", stock: true, autoSales: true, stockFrom: date, supplier, ...(l.ek > 0 ? { ek: l.ek } : {}) }); }
      else patch[id] = { stock: true, ...(l.ek > 0 ? { ek: l.ek } : {}) };
      mvs.push({ id: uid(), art: id, type: "eingang", qty: l.qty, date, note: "Beleg" + (supplier ? " · " + supplier : ""), docId, ...(l.ek > 0 ? { ek: l.ek } : {}), created: new Date().toISOString() });
    }
    setArts((l) => [...l.map((a) => (patch[a.id] ? { ...a, ...patch[a.id], stockFrom: a.stock ? a.stockFrom : a.stockFrom || date, autoSales: a.autoSales ?? true, supplier: a.supplier || supplier } : a)), ...created]);
    setMoves((l) => [...l, ...mvs]);
    notify?.(`Wareneingang gebucht: ${mvs.length} Position${mvs.length === 1 ? "" : "en"}${created.length ? ` · ${created.length} neue Artikel` : ""}`);
  };
  const invoices = ls.get("invoices", []);
  const stockArts = arts.filter((a) => a.stock && !a.inactive);
  const allMoves = useMemo(() => [...moves, ...stockSales(arts, invoices)], [moves, arts]);
  const st = (a) => stockAt(a, allMoves);
  const [ivS, setIvS, ivDir] = useSortState("inventur", "name");
  const INV_SORTS2 = { name: ["Name", "A–Z", (x, y) => (x.text || "").localeCompare(y.text || "", "de")], neu: SORT_NEW, bestand: ["Bestand", "niedrigster zuerst", (x, y) => st(x) - st(y)], wert: ["Lagerwert", "höchster zuerst", (x, y) => st(y) * (Number(y.ek) || 0) - st(x) * (Number(x.ek) || 0)] };
  const ivLk = ["bewegungen", "inventur"].includes(view) ? null : { sortBy: ivS, setSortBy: setIvS, dir: ivDir, sorts: INV_SORTS2 };
  const locs = [...new Set(stockArts.map((a) => a.loc).filter(Boolean))].sort();
  const low = stockArts.filter((a) => a.min !== "" && a.min != null && st(a) <= Number(a.min));
  const value = kbR2(stockArts.reduce((s, a) => s + Math.max(0, st(a)) * (Number(a.ek) || 0), 0));
  const lastInv = counts.filter((c) => c.status === "abgeschlossen").sort((a, b) => (b.date || "").localeCompare(a.date || ""))[0];
  const openCounts = counts.filter((c) => c.status !== "abgeschlossen");
  const filt = (l) => l.filter((a) => loc === "alle" || (loc === "ohne" ? !a.loc : a.loc === loc)).filter((a) => !q || norm(`${a.text} ${a.number} ${a.ean} ${a.loc} ${a.supplier}`).includes(norm(q)));
  const saveArt = (a) => setArts((l) => (l.some((x) => x.id === a.id) ? l.map((x) => (x.id === a.id ? a : x)) : [...l, a]));
  const addMove = (m) => { setMoves((l) => [...l, m]); if (m.ek != null) setArts((l) => l.map((x) => (x.id === m.art ? { ...x, ek: m.ek } : x))); notify?.(`${MV_TYPES[m.type][0]}: ${m.qty > 0 ? "+" : ""}${fmtQty(m.qty)}`); };
  const finish = (c) => {
    const scope = stockArts.filter((a) => (!c.loc || a.loc === c.loc) && (!c.group || a.group === c.group));
    const lines = scope.filter((a) => c.lines?.[a.id] != null && c.lines[a.id] !== "").map((a) => ({ art: a.id, number: a.number || "", text: a.text, unit: a.unit || "", loc: a.loc || "", soll: stockAt(a, allMoves, c.date), ist: Number(c.lines[a.id]) || 0, ek: Number(a.ek) || 0 }));
    const mvNew = lines.filter((l) => l.ist !== l.soll).map((l) => ({ id: uid(), art: l.art, type: "inventur", qty: kbR2(l.ist - l.soll), date: c.date, note: c.name, countId: c.id, created: new Date().toISOString() }));
    setMoves((l) => [...l, ...mvNew]);
    setCounts((l) => l.map((x) => (x.id === c.id ? { ...c, status: "abgeschlossen", closedAt: new Date().toISOString(), snapshot: lines } : x)));
    setCnt(null); setView("inventur"); notify?.(`Inventur abgeschlossen · ${mvNew.length} Differenzen gebucht`);
  };
  const invPdf = async (c) => saveBlob(await invBlob(c), `inventur-${c.date}.pdf`);
  const invPrint = async (c) => { notify?.("Druck wird vorbereitet …"); await printBlobs([await invBlob(c)], `Inventurliste – ${c.name}`); };
  const invShow = async (c) => openPdf(await invBlob(c), `inventur-${c.date}.pdf`, `Inventurliste – ${c.name}`);
  const invBlob = async (c) => { const L = c.snapshot || []; const tot = kbR2(L.reduce((s, l) => s + l.ist * l.ek, 0));
    return await tablePdf({ title: `Inventurliste – ${c.name}`, subtitle: `Stichtag ${fmtDate(c.date)} · ${({ ...CO_DEFAULT, ...ls.get("company", {}) }).name || ""} · Bewertung zu Einstandspreisen (netto)`, landscape: true,
      kpis: [["Positionen", String(L.length)], ["Differenzen", String(L.filter((l) => l.ist !== l.soll).length)], ["Inventurwert", fmtMoney(tot)]],
      columns: [{ label: "Art.-Nr.", w: 1.1 }, { label: "Bezeichnung", w: 4 }, { label: "Lagerort", w: 1.5 }, { label: "Soll", w: 0.8, align: "right" }, { label: "Ist", w: 0.8, align: "right" }, { label: "Diff.", w: 0.8, align: "right" }, { label: "Einheit", w: 0.8 }, { label: "EK €", w: 1, align: "right" }, { label: "Wert €", w: 1.2, align: "right" }],
      rows: L.map((l) => [l.number, l.text, l.loc, fmtQty(l.soll), fmtQty(l.ist), fmtQty(l.ist - l.soll), l.unit, l.ek, kbR2(l.ist * l.ek)]), totals: ["", "Summe", "", "", "", "", "", "", tot],
      note: "\n\n______________________________   Gezählt von / Datum            ______________________________   Geprüft von" }); };
  const invXlsx = (c) => downloadXlsx(`inventur-${c.date}.xlsx`, [{ name: "Inventur", head: ["Art.-Nr.", "Bezeichnung", "Lagerort", "Soll", "Ist", "Differenz", "Einheit", "EK €", "Wert €"], rows: (c.snapshot || []).map((l) => [l.number, l.text, l.loc, l.soll, l.ist, kbR2(l.ist - l.soll), l.unit, l.ek, kbR2(l.ist * l.ek)]) }]);
  const listPdf = async (c) => { const scope = stockArts.filter((a) => (!c.loc || a.loc === c.loc) && (!c.group || a.group === c.group)); const by = {};
    scope.forEach((a) => (by[a.loc || "Ohne Lagerort"] = by[a.loc || "Ohne Lagerort"] || []).push(a));
    saveBlob(await tablePdf({ title: `Zählliste – ${c.name}`, subtitle: `Stichtag ${fmtDate(c.date)} · zum Ausfüllen`, columns: [{ label: "Art.-Nr.", w: 1.2 }, { label: "Bezeichnung", w: 4.5 }, { label: "Einheit", w: 1 }, { label: "Gezählt", w: 1.6 }],
      sections: Object.entries(by).map(([h, l]) => ({ heading: h, rows: l.sort((x, y) => (x.text || "").localeCompare(y.text || "", "de")).map((a) => [a.number || "", a.text, a.unit || "", "________"]) })) }), `zaehlliste-${c.date}.pdf`); };
  const orderPdf = async () => { const by = {}; low.forEach((a) => (by[a.supplier || "Ohne Lieferant"] = by[a.supplier || "Ohne Lieferant"] || []).push(a));
    saveBlob(await tablePdf({ title: "Bestellvorschlag", subtitle: `Stand ${fmtDate(todayISO())} · Artikel auf/unter Mindestbestand`, columns: [{ label: "Art.-Nr.", w: 1.2 }, { label: "Bezeichnung", w: 4 }, { label: "Bestand", w: 1, align: "right" }, { label: "Mindest", w: 1, align: "right" }, { label: "Bestellen", w: 1.1, align: "right" }, { label: "Einheit", w: 0.9 }, { label: "EK €", w: 1, align: "right" }],
      sections: Object.entries(by).map(([h, l]) => ({ heading: h, rows: l.map((a) => [a.number || "", a.text, fmtQty(st(a)), fmtQty(a.min), fmtQty(reorderQty(a, st(a))), a.unit || "", Number(a.ek) || ""]) })) }), `bestellvorschlag-${todayISO()}.pdf`); };
  const stockXlsx = () => downloadXlsx(`lagerbestand-${todayISO()}.xlsx`, [{ name: "Bestand", head: ["Art.-Nr.", "Bezeichnung", "Gruppe", "Lagerort", "Lieferant", "Bestand", "Einheit", "Mindestbestand", "EK €", "Wert €", "EAN"], rows: filt(stockArts).map((a) => [a.number || "", a.text, a.group || "", a.loc || "", a.supplier || "", st(a), a.unit || "", a.min ?? "", Number(a.ek) || "", kbR2(Math.max(0, st(a)) * (Number(a.ek) || 0)), a.ean || ""]) },
    { name: "Bewegungen", head: ["Datum", "Art.-Nr.", "Bezeichnung", "Art", "Menge", "Notiz"], rows: [...allMoves].sort((a, b) => b.date.localeCompare(a.date)).map((m) => { const a = arts.find((x) => x.id === m.art) || {}; return [fmtDate(m.date), a.number || "", a.text || "?", MV_TYPES[m.type]?.[0] || m.type, m.qty, m.note || ""]; }) }]);
  const startCount = (c) => { const n = { id: uid(), name: `Inventur ${fmtDate(todayISO())}`, date: todayISO(), status: "offen", lines: {}, ...c }; setCounts((l) => [...l, n]); setCnt(n.id); setNewCnt(null); };
  const exportItems = [{ head: "Lager & Inventur" }, { label: "📊 Lagerbestand Excel", sub: "Bestand + alle Bewegungen", run: stockXlsx },
    { label: "📄 Lagerbestand CSV", run: () => downloadCsv(`lagerbestand-${todayISO()}.csv`, ["Art.-Nr.", "Bezeichnung", "Lagerort", "Bestand", "Einheit", "Mindestbestand", "EK €"], filt(stockArts).map((a) => [a.number || "", a.text, a.loc || "", st(a), a.unit || "", a.min ?? "", Number(a.ek) || ""])) },
    { label: "🛒 Bestellvorschlag PDF", sub: `${low.length} Artikel`, run: orderPdf }];
  const VIEWS = [["bestand", "Bestand", stockArts.length], ["nachbestellen", "Nachbestellen", low.length], ["bewegungen", "Bewegungen"], ["inventur", "Inventuren", openCounts.length || null]];
  const stats = [{ label: "Lagerwert (EK)", value: fmtMoney(value), sub: `${stockArts.length} Lagerartikel` }, { label: "Nachbestellen", value: low.length, vcls: low.length ? "neg" : "", alert: !!low.length, sub: "auf/unter Mindestbestand", onClick: () => setView("nachbestellen") },
    { label: "Letzte Inventur", value: lastInv ? fmtDate(lastInv.date) : "noch keine", sub: openCounts.length ? `${openCounts.length} offen` : "Stichtag", onClick: () => setView("inventur") }];
  const [lgCols, setLgCols] = useCols("lager", LAGER_COLS), [mvCols, setMvCols] = useCols("lagerbew", LGMV_COLS);
  const artRow = (a) => { const s = st(a), isLow = a.min !== "" && a.min != null && s <= Number(a.min); return mob ? (
    <MItem key={a.id} icon={<ArtIco a={a} />} title={a.text} tags={[isLow && { label: "nachbestellen", color: "var(--red)" }]} sub={[a.number, a.loc, a.min != null && a.min !== "" && "min " + fmtQty(a.min)].filter(Boolean).join(" · ")}
      amount={fmtQty(s)} amountCls={isLow ? "neg" : ""} amountSub={a.unit || ""} onClick={() => setMv({ a })}
      swipe={{ left: [{ icon: "✎", label: "Artikel", bg: "#64748b", run: () => setEdit(a) }], right: [{ icon: "📥", label: "Zugang", bg: "#16a34a", run: () => setMv({ a, type: "eingang" }) }, { icon: "📤", label: "Abgang", bg: "#ef4444", run: () => setMv({ a, type: "entnahme" }) }] }} />
  ) : (
    <div key={a.id} className="frow">
      <ArtIco a={a} size={42} />
      <div className="grow click" onClick={() => setEdit(a)}><b>{a.text}</b><small className="muted block">{[a.number, a.loc && "📍 " + a.loc, a.supplier && "🚚 " + a.supplier, a.ek && "EK " + fmtMoney(Number(a.ek))].filter(Boolean).join(" · ")}</small></div>
      {view === "nachbestellen" && <span className="small">bestellen: <b>{fmtQty(reorderQty(a, s))}</b></span>}
      <div className="right invqty"><b className={isLow ? "neg" : ""}>{fmtQty(s)} <small>{a.unit || ""}</small></b><small className="muted block">{a.min != null && a.min !== "" ? "min " + fmtQty(a.min) : ""}</small></div>
      <button className="chip" title="Zugang" onClick={() => setMv({ a, type: "eingang" })}>＋</button>
      <button className="chip" title="Abgang" onClick={() => setMv({ a, type: "entnahme" })}>−</button>
    </div>
  ); };
  const moveList = [...allMoves].filter((m) => { const a = arts.find((x) => x.id === m.art); return a && (!q || norm(`${a.text} ${a.number} ${m.note}`).includes(norm(q))); }).sort((a, b) => b.date.localeCompare(a.date) || (b.created || "").localeCompare(a.created || "")).slice(0, 300);
  const body = view === "bewegungen" ? (
    mob ? mGroup(moveList, (m) => m.date).map(([d, l]) => <React.Fragment key={d}><MHead>{fmtDate(d)}</MHead>{l.map((m) => { const a = arts.find((x) => x.id === m.art); return (
      <MItem key={m.id} icon={<MIco e={MV_TYPES[m.type]?.[1] || "•"} />} title={a.text} sub={[MV_TYPES[m.type]?.[0], m.note].filter(Boolean).join(" · ")} amount={(m.qty > 0 ? "+" : "") + fmtQty(m.qty)} amountCls={m.qty < 0 ? "neg" : "pos"} amountSub={a.unit || ""}
        swipe={!m.derived ? { right: [{ icon: "🗑", label: "Löschen", bg: "#ef4444", run: async () => (await uiAsk("Bewegung löschen?")) && setMoves((x) => x.filter((y) => y.id !== m.id)) }] } : undefined} />); })}</React.Fragment>)
    : <ColTable DEF={LGMV_COLS} cfg={mvCols} setCfg={setMvCols} list={() => moveList.map((m) => { const a = arts.find((x) => x.id === m.art); return (
      <div key={m.id} className="frow"><span className="caticon" style={{ width: 36, height: 36 }}><Glyph e={MV_TYPES[m.type]?.[1]} /></span>
        <div className="grow"><b>{a.text}</b><small className="muted block">{fmtDate(m.date)} · {MV_TYPES[m.type]?.[0]}{m.note ? " · " + m.note : ""}</small></div>
        <b className={m.qty < 0 ? "neg" : "pos"}>{m.qty > 0 ? "+" : ""}{fmtQty(m.qty)} <small>{a.unit || ""}</small></b>
        {!m.derived ? <button className="chip" title="Löschen" onClick={async () => (await uiAsk("Bewegung löschen?")) && setMoves((x) => x.filter((y) => y.id !== m.id))}>✕</button> : <span style={{ width: 34 }} />}</div>); })} table={() => moveList.map((m) => { const a = arts.find((x) => x.id === m.art); return (
      <ColRow key={m.id} DEF={LGMV_COLS} cfg={mvCols} lead={<span className="caticon" style={{ width: 32, height: 32 }}><Glyph e={MV_TYPES[m.type]?.[1]} /></span>}
        cells={{ art: <b className="invname">{a.text}</b>, date: fmtDate(m.date), type: MV_TYPES[m.type]?.[0] || "", note: m.note || <span className="muted">–</span>, qty: <b className={"invamt " + (m.qty < 0 ? "neg" : "pos")}>{m.qty > 0 ? "+" : ""}{fmtQty(m.qty)} <small>{a.unit || ""}</small></b> }}
        trail={!m.derived ? <button className="chip" title="Löschen" onClick={async () => (await uiAsk("Bewegung löschen?")) && setMoves((x) => x.filter((y) => y.id !== m.id))}>✕</button> : null} />); })} />
  ) : view === "inventur" ? (<>
    <div className="row"><button className="btn primary" onClick={() => setNewCnt({ loc: "", group: "" })}>＋ Neue Inventur</button><span className="muted small grow invhint">Stichtagsinventur oder permanente Teil-Inventur je Lagerort/Gruppe</span></div>
    {!counts.length && <MEmpty>Noch keine Inventur. Starte eine Zählung – am Handy auch per Strichcode-Scan.</MEmpty>}
    {[...counts].sort((a, b) => (b.date || "").localeCompare(a.date || "")).map((c) => { const closed = c.status === "abgeschlossen", L = c.snapshot || [], tot = kbR2(L.reduce((s, l) => s + l.ist * l.ek, 0)); return (
      <div key={c.id} className={"frow" + (closed ? "" : " click")} onClick={() => !closed && setCnt(c.id)}>
        <span className="caticon" style={{ width: 40, height: 40 }}><Glyph e={closed ? "✅" : "📝"} /></span>
        <div className="grow"><b>{c.name}</b><small className="muted block">Stichtag {fmtDate(c.date)}{c.loc ? " · " + c.loc : ""}{c.group ? " · " + c.group : ""} · {closed ? `${L.length} Pos. · ${L.filter((l) => l.ist !== l.soll).length} Diff. · Wert ${fmtMoney(tot)}` : `${Object.values(c.lines || {}).filter((v) => v !== "").length} gezählt`}</small></div>
        {closed ? <span className="invacts kbacts" onClick={(e) => e.stopPropagation()}><button className="iconbtn" title="Bericht anzeigen" aria-label="Bericht anzeigen" onClick={() => invShow(c)}><IcoEye /></button><button className="iconbtn" title="Drucken" aria-label="Drucken" onClick={() => invPrint(c)}><IcoPrint /></button><button className="iconbtn" title="PDF herunterladen" aria-label="PDF herunterladen" onClick={() => invPdf(c)}><IcoPdf /></button><button className="iconbtn" title="Excel herunterladen" aria-label="Excel herunterladen" onClick={() => invXlsx(c)}><IcoXls /></button></span>
          : <><span className="stpill st-open">offen</span><span className="invacts kbacts" onClick={(e) => e.stopPropagation()}><button className="iconbtn" title="Zählliste drucken" aria-label="Zählliste drucken" onClick={() => listPdf(c)}><IcoPrint /></button></span></>}
      </div>); })}
  </>) : (() => { const l = sortList(filt(view === "nachbestellen" ? low : stockArts), INV_SORTS2, ivS, ivDir);
    if (!stockArts.length) return <MEmpty>Noch keine Lagerartikel. Öffne einen Artikel und aktiviere „Lagerartikel“ – oder lege direkt einen neuen an.</MEmpty>;
    if (!l.length) return <MEmpty>{view === "nachbestellen" ? "Alles ausreichend auf Lager 👍" : "Keine Treffer."}</MEmpty>;
    return mob && loc === "alle" && ivS === "name" && ivDir === 1 ? mGroup([...l].sort((x, y) => (x.loc || "~").localeCompare(y.loc || "~", "de")), (a) => a.loc || "Ohne Lagerort").map(([g, x]) => <React.Fragment key={g}><MHead right={x.length}>{g}</MHead>{x.map(artRow)}</React.Fragment>) : mob ? l.map(artRow) : <ColTable DEF={LAGER_COLS} cfg={lgCols} setCfg={setLgCols} list={() => l.map(artRow)} table={() => l.map((a) => { const s = st(a), isLow = a.min !== "" && a.min != null && s <= Number(a.min); return (
      <ColRow key={a.id} DEF={LAGER_COLS} cfg={lgCols} onClick={() => setEdit(a)} lead={<ArtIco a={a} size={34} />}
        cells={{ text: <b className="invname">{a.text}</b>, nr: a.number || <span className="muted">–</span>, loc: a.loc ? "📍 " + a.loc : <span className="muted">–</span>, sup: a.supplier || <span className="muted">–</span>,
          ek: a.ek ? fmtMoney(Number(a.ek)) : <span className="muted">–</span>, stock: <b className={"invamt " + (isLow ? "neg" : "")}>{fmtQty(s)} <small>{a.unit || ""}</small></b>,
          min: a.min != null && a.min !== "" ? fmtQty(a.min) : <span className="muted">–</span>, order: isLow ? <b className="neg">{fmtQty(reorderQty(a, s))}</b> : <span className="muted">–</span>,
          val: a.ek ? fmtMoney(kbR2(s * Number(a.ek))) : <span className="muted">–</span> }}
        trail={<span className="invacts"><button className="chip" title="Zugang" onClick={() => setMv({ a, type: "eingang" })}>＋</button><button className="chip" title="Abgang" onClick={() => setMv({ a, type: "entnahme" })}>−</button></span>} />); })} />; })();
  const newArt = () => setEdit({ id: uid(), text: "", unit: "Stk", price: "", number: "", group: "", stock: true, autoSales: true, initQty: "" });
  const scanHit = (code) => { setScan(false); const a = arts.find((x) => x.ean === code); if (a?.stock) setMv({ a }); else if (a) setEdit({ ...a, stock: true }); else setEdit({ id: uid(), text: "", unit: "Stk", price: "", number: "", group: "", ean: code, stock: true, autoSales: true, initQty: "", autoLookup: true }); };
  const locChips = locs.length ? [["alle", "Alle Orte"], ...locs.map((l) => [l, l]), ["ohne", "Ohne Ort"]] : [];
  const viewChips = VIEWS.map(([k, l, n]) => <button key={k} className={"chip" + (view === k ? " on" : "")} onClick={() => setView(k)}>{l}{n ? <small> {n}</small> : ""}</button>);
  return (
    <div className="ctpage invstock">
      {mob ? (
      <div className="mpage">
        <MStats items={stats} />
        <MActs items={[{ label: "📷 Scannen", primary: true, run: () => setScan(true) }, onUpload && { label: "🧾 Beleg (KI)", run: () => setRcpt(true) }, { label: "＋ Lagerartikel", run: newArt }, { label: "📋 Inventur", run: () => setView("inventur") }]} />
        <MBar q={q} setQ={setQ} placeholder="Artikel, Nummer, Lagerort suchen" lk={ivLk}>{null}</MBar>
        <div className="mchips">{viewChips}<ExportMenu items={exportItems} /></div>
        {!!locChips.length && (view === "bestand" || view === "nachbestellen") && <div className="mchips">{locChips.map(([k, l]) => <button key={k} className={"chip" + (loc === k ? " on" : "")} onClick={() => setLoc(k)}>{l}</button>)}</div>}
        <MScroll>{body}</MScroll>
      </div>
      ) : (<>
      <div className="kbstats">{stats.map((s, i) => <div key={i} className={"tile kbstat" + (s.onClick ? " click" : "") + (s.alert ? " mwarn" : "")} onClick={s.onClick}><small className="muted">{s.label}</small><b className={s.vcls || ""}>{s.value}</b><small className="muted">{s.sub}</small></div>)}</div>
      <div className="invbar">
        <button className="btn primary" onClick={() => setScan(true)}>📷 Scannen & buchen</button>
        {onUpload && <button className="btn" onClick={() => setRcpt(true)}>🧾 Wareneingang per Beleg (KI)</button>}
        <button className="btn" onClick={newArt}>＋ Lagerartikel</button>
        <button className="btn" onClick={() => setNewCnt({ loc: "", group: "" })}>📋 Neue Inventur</button>
        <span className="grow" />
        <ExportMenu items={exportItems} />
        {setTab && <button className="chip" onClick={() => setTab("artikel")}>📦 Artikel</button>}
      </div>
      <ListBar q={q} setQ={setQ} placeholder="Artikel, Nummer, Lagerort, Lieferant suchen" id="inventur" lk={ivLk} tabs={VIEWS.map(([k, l, n]) => [k, l, n || null])} tab={view} setTab={setView}
        tokens={[loc !== "alle" && [loc === "ohne" ? "📍 ohne Ort" : "📍 " + loc, () => setLoc("alle")]]} smart={locs.map((l) => ({ label: "📍 " + l, kind: "Lagerort", words: [l.toLowerCase()], run: () => setLoc(l) }))}
        sheet={!!locChips.length && <><h4 className="lbh">Lagerort</h4><div className="lbchips">{locChips.map(([k, l]) => <button key={k} className={"chip" + (loc === k ? " on" : "")} onClick={() => setLoc(k)}>{l}</button>)}</div></>} />
      <FitScroll card cols={view === "inventur" ? ["Inventur", "Stichtag · Umfang", "Status"] : view === "bewegungen" ? ["Artikel", "Datum · Art", "Menge"] : ["Artikel", "Lagerort · Lieferant", "Bestand"]}><section className="tile ctlist">{body}</section></FitScroll>
      </>)}
      {mv && <StockMoveWin a={mv.a} type={mv.type} st={st(mv.a)} onSave={addMove} onClose={() => setMv(null)} />}
      {scan && <CodeScanWin title="Lagerartikel scannen" onClose={() => setScan(false)} onResult={scanHit} />}
      {rcpt && <StockReceiptWin arts={arts} docs={docs} onScan={onScan} onUpload={onUpload} onOpen={onOpen} onBook={bookReceipt} onClose={() => setRcpt(false)} />}
      {edit && <ArticleEditor key={edit.id || "neu"} a={edit} onSave={(a, mvs) => { saveArt(a); if (mvs?.length) setMoves((l) => [...l, ...mvs]); }} onDelete={(a) => setArts((l) => l.filter((x) => x.id !== a.id))} onClose={() => setEdit(null)} />}
      {cnt && counts.find((c) => c.id === cnt) && <CountWin count={counts.find((c) => c.id === cnt)} arts={stockArts} moves={allMoves} onChange={(c) => setCounts((l) => l.map((x) => (x.id === c.id ? c : x)))}
        onFinish={finish} onDelete={(c) => setCounts((l) => l.filter((x) => x.id !== c.id))} onClose={() => setCnt(null)} />}
      {newCnt && <Win id="newcount" onClose={() => setNewCnt(null)} small dirty={false}>
        <div className="panelhead"><b>Neue Inventur</b><button className="btn primary" onClick={() => startCount(newCnt)}>Zählung starten</button><XBtn /></div>
        <label>Umfang – Lagerort<PSelect value={newCnt.loc} onChange={(e) => setNewCnt({ ...newCnt, loc: e.target.value })}><option value="">Alle Lagerorte (Stichtagsinventur)</option>{locs.map((l) => <option key={l}>{l}</option>)}</PSelect></label>
        <label>Artikelgruppe<PSelect value={newCnt.group} onChange={(e) => setNewCnt({ ...newCnt, group: e.target.value })}><option value="">Alle Gruppen</option>{[...new Set(stockArts.map((a) => a.group).filter(Boolean))].map((g) => <option key={g}>{g}</option>)}</PSelect></label>
        <p className="muted small">Gezählt wird gegen den Sollbestand zum Stichtag. Beim Abschließen werden Differenzen als „Inventurdifferenz“ gebucht und eine Inventurliste mit Bewertung (Einstandspreis) erstellt.</p>
      </Win>}
    </div>
  );
}

const LAGER_COLS = { lead: 40, flex: "text", trail: 90, cols: [["text", "Artikel"], ["nr", "Nummer", 100], ["loc", "Lagerort", 140], ["sup", "Lieferant", 140], ["ek", "EK", 96], ["stock", "Bestand", 100], ["min", "Mindest", 84], ["order", "Bestellen", 90], ["val", "Lagerwert", 110]] };
const LGMV_COLS = { lead: 40, flex: "art", trail: 56, cols: [["art", "Artikel"], ["date", "Datum", 104], ["type", "Art", 140], ["note", "Notiz", 220], ["qty", "Menge", 110]] };

export { ArticlesPage, InventoryPage, KassaPage };
