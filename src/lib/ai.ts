import { SPEND_CATEGORIES, matchRule, type CategoryRule } from "./categories";
import { redact } from "./parser";
import { errorText, log } from "./log";

const CATEGORY_SYSTEM = `You assign spending categories to Indian credit card statement rows.
Every row is a charge. Payments, refunds and cashbacks never reach you.
Input is a JSON array of {"i": number, "d": "merchant description"}.
Return STRICT JSON {"categories":[{"i":number,"c":"category"}]} covering every input row.
c must be exactly one of: ${SPEND_CATEGORIES.join(", ")}.
Statements abbreviate merchants and run words together ("RAZ*SWIGGYBengaluru" is Swiggy,
"PARSEKARCHEMISTSDRUGGIST" is a chemist). Read through that. Use "Other" only when the
description gives no hint at all of what was bought.
"EMI & Loans" is only for actual instalment or loan rows, never for a purchase that was
merely flagged as EMI eligible. Card fees and interest are "Fees & Charges".
Tax paid through the card (income tax, advance tax, GST payments, challans) is "Taxes";
GST charged on a card fee stays "Fees & Charges".`;

/**
  * Rows per model call. Set by the model's output ceiling, not by taste: one
  * answer is about a dozen tokens per row, so 400 rows lands near 5k output
  * tokens with plenty of headroom under Gemini Flash's 65k cap. Larger batches
  * are split across calls and still cost one review.
  */
const CHUNK = 400;

export type AiOutcome =
  | { status: "ok"; categories: Map<string, string> }
  | { status: "unreachable" }
  /** The model answered but the answer could not be read. */
  | { status: "unusable" };

async function callModel(
  key: string,
  payload: { i: number; d: string }[],
  system: string
): Promise<unknown[] | "unreachable" | "unusable"> {
  let res: Response;
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const started = Date.now();
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: JSON.stringify(payload) }] }],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
          ...(model.startsWith("gemini-2.5-flash") ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
        },
      }),
      signal: AbortSignal.timeout(45_000),
    });
  } catch (err) {
    log.error("ai.call_failed", { model, rows: payload.length, ms: Date.now() - started, error: errorText(err) });
    return "unreachable";
  }
  if (!res.ok) {
    let message = "";
    try {
      message = String((await res.json())?.error?.message ?? "");
    } catch {}
    log.error("ai.call_failed", { model, rows: payload.length, ms: Date.now() - started, status: res.status, error: message });
    return "unreachable";
  }
  try {
    const data = await res.json();
    log.info("ai.call", {
      model,
      rows: payload.length,
      ms: Date.now() - started,
      inputTokens: data.usageMetadata?.promptTokenCount,
      outputTokens: data.usageMetadata?.candidatesTokenCount,
    });
    const text = (data.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
    const parsed = JSON.parse(text || "{}");
    if (Array.isArray(parsed.categories)) return parsed.categories;
    log.warn("ai.answer_unusable", { model, rows: payload.length });
    return "unusable";
  } catch (err) {
    log.warn("ai.answer_unusable", { model, rows: payload.length, error: err instanceof Error ? err.name : "unknown" });
    return "unusable";
  }
}

/**
 * A category per charge. The reader's rules are applied here in code first,
 * and those rows never reach the model, so a rule cannot be argued with. Only
 * the redacted merchant description leaves the server, never amounts, dates,
 * names or card digits.
 */
export async function aiCategorize(
  rows: { id: string; description: string; category?: string }[],
  rules: CategoryRule[] = []
): Promise<AiOutcome> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    log.error("ai.not_configured", { reason: "GEMINI_API_KEY is not set" });
    return { status: "unreachable" };
  }
  if (rows.length === 0) return { status: "unreachable" };
  const out = new Map<string, string>();
  const spendRules = rules.filter((r) => (SPEND_CATEGORIES as readonly string[]).includes(r.category));

  const open: typeof rows = [];
  // Rows the model gave a valid answer for, whether or not that answer changed anything.
  let answered = 0;
  for (const row of rows) {
    const rule = matchRule(row.description, spendRules);
    if (rule) out.set(row.id, rule.category);
    else open.push(row);
  }

  for (let start = 0; start < open.length; start += CHUNK) {
    const slice = open.slice(start, start + CHUNK);
    const payload = slice.map((r, i) => ({ i, d: redact(r.description).slice(0, 120) }));
    const answer = await callModel(key, payload, CATEGORY_SYSTEM);
    if (answer === "unreachable") return start === 0 ? { status: "unreachable" } : { status: "unusable" };
    if (answer === "unusable") return { status: "unusable" };
    for (const entry of answer as { i?: number; c?: string }[]) {
      const row = slice[entry?.i ?? -1];
      if (!row || !(SPEND_CATEGORIES as readonly string[]).includes(entry?.c ?? "")) continue;
      answered++;
      // Other is where a guess goes to give up. It never replaces a category
      // that already says something.
      if (entry!.c === "Other" && row.category && row.category !== "Other") continue;
      out.set(row.id, entry!.c!);
    }
  }
  // An answer that keeps every category as it was is still an answer. Only a
  // reply with nothing usable in it is unreadable.
  return answered > 0 || open.length === 0 ? { status: "ok", categories: out } : { status: "unusable" };
}
