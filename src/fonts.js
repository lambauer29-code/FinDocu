// v1.5.0: Schriften kommen aus der App selbst (vorher bei jedem Start von Google Fonts geladen).
// Vorteil: kein Abruf bei Google, die gewählte Schrift ist auch ohne Internet und in der Mac-/Windows-/iPhone-App da.
// Geladen wird nur, was die gewählte Schrift braucht (je Schnitt eine kleine Datei).
const FILES = import.meta.glob("../node_modules/@fontsource/*/latin-{400,500,600,700,800,900}.css");
const done = new Set();
/** spec wie früher für Google Fonts: "Inter:wght@400;500;600" · "DM+Sans:opsz,wght@9..40,400;9..40,500" · "Archivo+Black" */
export function loadFontSpec(spec) {
  if (!spec) return;
  const [name, rest = ""] = String(spec).split(":");
  const pkg = name.replace(/\+/g, "-").toLowerCase();
  const weights = [...new Set((rest.split("@")[1] || "400").split(";").map((p) => p.split(",").pop()).filter((w) => /^\d{3}$/.test(w)))];
  for (const w of weights.length ? weights : ["400"]) {
    const k = `../node_modules/@fontsource/${pkg}/latin-${w}.css`;
    if (done.has(k) || !FILES[k]) continue;
    done.add(k); FILES[k]().catch(() => done.delete(k));
  }
}
export const loadFontSpecs = (list) => { for (const s of list || []) loadFontSpec(s); };
