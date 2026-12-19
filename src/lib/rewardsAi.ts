import { errorText, log } from "./log";

export type ModelAnswer =
  | { status: "ok"; data: unknown }
  | { status: "unreachable" }
  | { status: "unusable" }
  /** The key's plan does not allow Google Search. */
  | { status: "no_search" };

/** The JSON object in a model reply, which may come wrapped in prose, reasoning or a code fence. */
function jsonIn(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/g)?.map((f) => f.replace(/^```(?:json)?\s*|```$/g, "")) ?? [];
  const end = text.lastIndexOf("}");
  const tries = [...fenced];
  for (let i = text.indexOf("{"); i >= 0 && i < end; i = text.indexOf("{", i + 1)) tries.push(text.slice(i, end + 1));
  for (const t of tries) {
    try {
      const v = JSON.parse(t);
      if (v && typeof v === "object") return v;
    } catch {}
  }
  return null;
}

/** When Gemini last refused search for this key; remembered so later calls do not spend a request finding out again. */
let searchRefusedAt = 0;
const SEARCH_REFUSAL_MS = 6 * 60 * 60_000;

type Call = { model: string; system: string; prompt: string; search: boolean; json: boolean; event: string; deadline: number };
type Reply = { ok: true; text: string } | { ok: false; status: number };

async function call({ model, system, prompt, search, json, event, deadline }: Call, key: string): Promise<Reply> {
  const started = Date.now();
  let res: Response;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        ...(search ? { tools: [{ google_search: {} }] } : {}),
        generationConfig: { temperature: 0.2, ...(json ? { responseMimeType: "application/json" } : {}) },
      }),
      signal: AbortSignal.timeout(Math.max(1_000, deadline - Date.now())),
    });
  } catch (err) {
    log.error(`${event}_failed`, { model, ms: Date.now() - started, error: errorText(err) });
    return { ok: false, status: 0 };
  }
  if (!res.ok) {
    let message = "";
    try {
      message = String((await res.json())?.error?.message ?? "");
    } catch {}
    log.error(`${event}_failed`, { model, ms: Date.now() - started, status: res.status, error: message });
    return { ok: false, status: res.status };
  }
  try {
    const data = await res.json();
    const parts: { text?: string; thought?: boolean }[] = data.candidates?.[0]?.content?.parts ?? [];
    log.info(event, {
      model,
      ms: Date.now() - started,
      inputTokens: data.usageMetadata?.promptTokenCount,
      outputTokens: data.usageMetadata?.candidatesTokenCount,
      searched: Boolean(data.candidates?.[0]?.groundingMetadata),
    });
    return { ok: true, text: parts.filter((p) => !p.thought).map((p) => p.text ?? "").join("") };
  } catch (err) {
    log.warn(`${event}_unusable`, { model, error: errorText(err) });
    return { ok: false, status: 0 };
  }
}

/**
 * One call to Gemini that should answer with a JSON object. With search on, the model may look things up on Google
 * first; that cannot be combined with a JSON response type, so the object is read out of the reply text instead.
 */
export async function askModel(system: string, prompt: string, opts: { search: boolean; event: string }): Promise<ModelAnswer> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return { status: "unreachable" };
  if (opts.search && Date.now() - searchRefusedAt < SEARCH_REFUSAL_MS) return { status: "no_search" };
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const reply = await call(
    { model, system, prompt, search: opts.search, json: !opts.search, event: opts.event, deadline: Date.now() + 55_000 },
    key
  );
  if (!reply.ok) {
    // A plan without search refuses it outright, while plain requests on the same key still work.
    if (opts.search && (reply.status === 429 || reply.status === 403)) {
      searchRefusedAt = Date.now();
      return { status: "no_search" };
    }
    return { status: "unreachable" };
  }
  const parsed = jsonIn(reply.text);
  if (parsed && typeof parsed === "object") return { status: "ok", data: parsed };
  log.warn(`${opts.event}_unusable`, { model });
  return { status: "unusable" };
}
