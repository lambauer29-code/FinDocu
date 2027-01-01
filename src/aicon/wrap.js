// Ersetzt im Stil „Apple“ ein Emoji am Anfang eines Textes durch ein Linien-Symbol – beim Erzeugen des Elements,
// also ohne nachträglich ins Seitengerüst zu greifen. In allen anderen Stilen bleibt alles wie es ist.
import { AICON } from "./icons.js";
const SKIP = new Set(["title", "style", "script", "textarea", "text", "tspan", "svg", "path", "input", "select"]);
const SEQ = /(\p{Extended_Pictographic})\uFE0F?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*/gu;
const HAS = /\p{Extended_Pictographic}/u;
// Reine Textzeichen bleiben Text (Pfeile, Haken, Sterne …); 🎉 bleibt als Feier-Zeichen.
const KEEP = new Set(["✓", "✔", "✕", "✖", "☆", "★", "☑", "✎", "♻", "▶", "◀", "⏸", "©", "®", "™", "🎉", "↔", "↕", "‼", "↗", "↖", "↩", "⤴", "➖", "➕", "⁉"]);
const on = () => typeof document !== "undefined" && document.documentElement.classList.contains("sty-apple");
const strip = (s) => (typeof s === "string" && HAS.test(s) ? s.replace(SEQ, (m, c) => (KEEP.has(c) ? m : "")).replace(/^[ \u00A0]+/, "").replace(/ {2,}/g, " ") : s);
export function makeWrap(R) {
  const icon = (paths) => R.jsxs("svg", { className: "aic", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true",
    children: paths.map((d, i) => R.jsx("path", { d }, i)) });
  // Zerlegt einen Text in Stücke: Text, Symbol, Text … (Emojis am Anfang, mittendrin und am Ende)
  const one = (s) => {
    if (typeof s !== "string" || !s || !HAS.test(s)) return null;
    const parts = []; let last = 0;
    for (const m of s.matchAll(SEQ)) {
      if (KEEP.has(m[1])) continue;
      if (m.index > last) parts.push(s.slice(last, m.index));
      const p = AICON[m[1]];
      parts.push(p ? icon(p) : R.jsx("span", { className: "aiemo", "aria-hidden": "true", children: m[0] }));
      last = m.index + m[0].length;
    }
    if (!parts.length) return null;
    if (last < s.length) parts.push(s.slice(last));
    return parts.length === 1 ? parts[0] : R.jsxs(R.Fragment, { children: parts });
  };
  const fix = (type, props) => {
    if (!props || !on()) return props;
    if (type === R.Fragment) {   // <>{icon} Text</> – auch hier Emojis ersetzen
      const ch = props.children;
      if (typeof ch === "string") { const r = one(ch); return r ? { ...props, children: r } : props; }
      if (Array.isArray(ch)) { let out = null; for (let i = 0; i < ch.length; i++) { const r = one(ch[i]); if (r) { out = out || ch.slice(); out[i] = r; } } return out ? { ...props, children: out } : props; }
      return props;
    }
    if (typeof type !== "string") return props;
    if (type === "option") {   // Auswahllisten können keine Symbole zeigen: dort nur der Text
      const ch = props.children;
      if (typeof ch === "string") { const t = strip(ch); return t === ch ? props : { ...props, children: t }; }
      if (Array.isArray(ch) && ch.some((c) => typeof c === "string" && HAS.test(c))) return { ...props, children: strip(ch.map((c) => (typeof c === "string" || typeof c === "number" ? c : "")).join("")) };
      return props;
    }
    if ((type === "input" || type === "textarea") && typeof props.placeholder === "string" && HAS.test(props.placeholder)) return { ...props, placeholder: strip(props.placeholder) };
    // Die Symbole der Einstellungs-Liste bleiben die gewohnten Emojis (Wunsch vom 01.01.2027).
    if (SKIP.has(type) || props.dangerouslySetInnerHTML || props.contentEditable || (typeof props.className === "string" && props.className.includes("setico"))) return props;
    const ch = props.children;
    if (typeof ch === "string") { const r = one(ch); return r ? { ...props, children: r } : props; }
    if (Array.isArray(ch)) {
      let out = null;
      for (let i = 0; i < ch.length; i++) { const r = one(ch[i]); if (r) { out = out || ch.slice(); out[i] = r; } }
      return out ? { ...props, children: out } : props;
    }
    return props;
  };
  return fix;
}
