import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currentUserId, unauthorized } from "@/lib/auth";
import { releaseAi, reserveAi } from "@/lib/aiQuota";
import { askModel } from "@/lib/rewardsAi";
import { liveOffers, rulesFor } from "@/lib/rewards";
import { ASK_LIMIT, ASK_SCOPE, bookFor, rewardQuota } from "@/lib/rewardStore";

export const runtime = "nodejs";
export const maxDuration = 60;

const SYSTEM = `You pick which of a cardholder's Indian credit cards to use for a purchase.
You get the purchase in their words and the reward rules of the cards they hold. Use only those cards and rules.
Work out exact rupees back: spend at the rule's rate up to its cap, the rest at the base rate. A discount or a
waiver gives nothing past its cap. Note minimum transaction sizes. For international spends subtract the forex
markup plus 18% GST on it. When splitting the purchase across cards gives more back, say how.
Answer with ONLY a JSON object:
{"summary":string,"picks":[{"key":string,"value":number,"why":string}],"split":string|null,"tips":[string]}
picks: up to 3, best first, key exactly as given. summary and why under 25 words each. tips: up to 3 short lines.`;

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n) : "");

/** Asks the model which card to use for a purchase described in plain words. */
export async function POST(req: NextRequest) {
  const userId = await currentUserId(req);
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => ({}));
  const query = clip(body.query, 300);
  if (query.length < 3) return NextResponse.json({ error: "Describe the purchase first." }, { status: 400 });

  const c = await db();
  const quota = await rewardQuota(c.execute, userId);
  if (!quota.configured) return NextResponse.json({ error: "Gemini is not set up on this server." }, { status: 503 });

  const owned = await c.execute("SELECT bank_id, card_label FROM cards WHERE user_id = $1", [userId]);
  const book = await bookFor(c.execute, userId);
  const mine = owned.rows
    .map((r) => rulesFor(book, r.bank_id as string, r.card_label as string))
    .filter((x, i, all): x is NonNullable<typeof x> => !!x && all.indexOf(x) === i);
  if (!mine.length) return NextResponse.json({ error: "None of your cards have rules yet." }, { status: 400 });

  const reserved = await reserveAi(c.execute, userId, ASK_SCOPE, ASK_LIMIT);
  if (!reserved) return NextResponse.json({ error: `You have asked ${ASK_LIMIT} times this month. The ranking above still works.` }, { status: 429 });

  const keys = new Set(mine.map((m) => m.key));
  const today = new Date().toISOString().slice(0, 10);
  const offers = liveOffers(book.offers, today).filter((o) => keys.has(o.card));
  const prompt = JSON.stringify({
    purchase: query,
    cards: mine.map(({ key, name, base, excluded, rules, forexMarkup }) => ({ key, name, base, excluded, rules, forexMarkup })),
    offers,
  });

  const answer = await askModel(SYSTEM, prompt, { search: false, event: "ai.rewards_ask" });
  if (answer.status !== "ok") {
    await releaseAi(c.execute, userId, ASK_SCOPE);
    return NextResponse.json({ error: "Could not get an answer right now. Try again in a moment." }, { status: 502 });
  }
  const a = answer.data as Record<string, unknown>;
  const picks = (Array.isArray(a.picks) ? a.picks : [])
    .map((p) => (p && typeof p === "object" ? (p as Record<string, unknown>) : null))
    .filter((p): p is Record<string, unknown> => !!p && keys.has(String(p.key)))
    .slice(0, 3)
    .map((p) => {
      const value = Number(p.value);
      return { key: String(p.key), value: Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null, why: clip(p.why, 200) };
    });
  return NextResponse.json({
    summary: clip(a.summary, 240),
    picks,
    split: clip(a.split, 300) || null,
    tips: (Array.isArray(a.tips) ? a.tips : []).map((t) => clip(t, 160)).filter(Boolean).slice(0, 3),
    quota: await rewardQuota(c.execute, userId),
  });
}
