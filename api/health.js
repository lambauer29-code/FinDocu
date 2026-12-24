// Vercel Function: prüft, ob die App richtig eingerichtet ist (verrät keine Geheimnisse)
export default function handler(req, res) {
  const token = process.env.APP_TOKEN;
  res.setHeader("cache-control", "no-store");
  const tokenOk = !token || req.headers["x-app-token"] === token;
  // v1.5.0: ohne gültigen App-Token nur noch „Token nötig“ – ob ein Schlüssel hinterlegt ist und welches Modell läuft, erfährt nur die eigene App
  res.status(200).json({ ok: true, tokenRequired: !!token, tokenOk,
    ...(tokenOk ? { key: !!process.env.ANTHROPIC_API_KEY, model: process.env.CLAUDE_MODEL || "claude-sonnet-5-6", calendar: !!process.env.BLOB_READ_WRITE_TOKEN } : {}) });
}
