// Gemeinsamer Aufruf der Claude-API mit strukturierter Antwort über ein Tool.
// Manche Modelle unterstützen kein erzwungenes tool_choice ("tool"/"any") –
// dann wird automatisch mit tool_choice "auto" + klarer Anweisung wiederholt.
// v1.5.0: Zeitlimit je Aufruf, Wiederholung bei „überlastet“ (429/529/5xx), und fällt das eingestellte Modell weg (404), wird das vorherige Standardmodell genommen.
const DEFAULT_MODEL = "claude-sonnet-5-6", FALLBACK_MODEL = "claude-sonnet-5-5";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function callTool({ tool, content, maxTokens = 8000, timeoutMs = 150000 }) {
  let model = process.env.CLAUDE_MODEL || DEFAULT_MODEL;
  const once = (choice) => fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", signal: AbortSignal.timeout(timeoutMs),
    headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model, max_tokens: maxTokens, tools: [tool], tool_choice: choice,
      messages: [{ role: "user", content: choice.type === "auto"
        ? [...content, { type: "text", text: `Antworte ausschließlich, indem du das Tool ${tool.name} genau einmal aufrufst.` }]
        : content }]
    })
  });
  const send = async (choice) => {
    for (let n = 0; ; n++) {
      let r;
      try { r = await once(choice); }
      catch (e) { if (n < 1 && e.name !== "TimeoutError") { await sleep(1500); continue; } return new Response(JSON.stringify({ error: { message: e.name === "TimeoutError" ? "Claude hat nicht rechtzeitig geantwortet – bitte noch einmal versuchen" : "Claude-API nicht erreichbar: " + e.message } }), { status: 504 }); }
      if ((r.status === 429 || r.status === 529 || (r.status >= 500 && r.status < 600)) && n < 2) { await sleep(Math.min(8000, (+r.headers.get("retry-after") || 2 * (n + 1)) * 1000)); continue; }
      if (r.status === 404 && model !== FALLBACK_MODEL && !process.env.CLAUDE_MODEL) { model = FALLBACK_MODEL; continue; }
      return r;
    }
  };
  let r = await send({ type: "tool", name: tool.name });
  let json = await r.json();
  if (!r.ok && /tool_choice/i.test(json?.error?.message || "")) { r = await send({ type: "auto" }); json = await r.json(); }
  if (!r.ok) return { status: r.status, error: json?.error?.message || "Claude-API-Fehler" };
  const use = json.content?.find((c) => c.type === "tool_use");
  if (use) return { data: use.input };
  // Notfall: JSON aus Textantwort lesen
  const text = (json.content || []).filter((c) => c.type === "text").map((c) => c.text).join("\n");
  const m = text.match(/\{[\s\S]*\}/);
  if (m) { try { return { data: JSON.parse(m[0]) }; } catch {} }
  return { status: 502, error: "Keine strukturierte Antwort erhalten" };
}
