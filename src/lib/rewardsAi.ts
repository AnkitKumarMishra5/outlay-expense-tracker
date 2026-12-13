import { errorText, log } from "./log";

export type ModelAnswer = { status: "ok"; data: unknown } | { status: "unreachable" } | { status: "unusable" };

/** The JSON object in a model reply, which may come wrapped in prose or a code fence. */
function jsonIn(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

/**
 * One call to Gemini that should answer with a JSON object. With search on, the model may look things up on Google
 * first; that cannot be combined with a JSON response type, so the object is read out of the reply text instead.
 */
export async function askModel(system: string, prompt: string, opts: { search: boolean; event: string }): Promise<ModelAnswer> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return { status: "unreachable" };
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const started = Date.now();
  let res: Response;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        ...(opts.search ? { tools: [{ google_search: {} }] } : {}),
        generationConfig: { temperature: 0.2, ...(opts.search ? {} : { responseMimeType: "application/json" }) },
      }),
      signal: AbortSignal.timeout(55_000),
    });
  } catch (err) {
    log.error(`${opts.event}_failed`, { model, ms: Date.now() - started, error: errorText(err) });
    return { status: "unreachable" };
  }
  if (!res.ok) {
    let message = "";
    try {
      message = String((await res.json())?.error?.message ?? "");
    } catch {}
    log.error(`${opts.event}_failed`, { model, ms: Date.now() - started, status: res.status, error: message });
    return { status: "unreachable" };
  }
  try {
    const data = await res.json();
    const text = (data.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
    log.info(opts.event, {
      model,
      ms: Date.now() - started,
      inputTokens: data.usageMetadata?.promptTokenCount,
      outputTokens: data.usageMetadata?.candidatesTokenCount,
      searched: Boolean(data.candidates?.[0]?.groundingMetadata),
    });
    const parsed = jsonIn(text);
    return parsed && typeof parsed === "object" ? { status: "ok", data: parsed } : { status: "unusable" };
  } catch (err) {
    log.warn(`${opts.event}_unusable`, { model, error: err instanceof Error ? err.name : "unknown" });
    return { status: "unusable" };
  }
}
