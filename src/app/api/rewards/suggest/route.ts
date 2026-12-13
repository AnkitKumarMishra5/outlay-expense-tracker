import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currentUserId, unauthorized } from "@/lib/auth";
import { aiConfigured, reserveAi } from "@/lib/aiQuota";
import { askModel } from "@/lib/rewardsAi";
import { CATEGORY_IDS, rank, rulesFor } from "@/lib/rewards";
import { bookFor } from "@/lib/rewardStore";
import { SEED_BOOK } from "@/lib/rewardBook";
import {
  SUGGEST_COOLDOWN_MS,
  SUGGEST_LIMIT,
  SUGGEST_SCOPE,
  cleanSuggestions,
  markSuggestTried,
  saveSuggestions,
  skippedCards,
  storedSuggestions,
  suggestTriedAt,
} from "@/lib/cardSuggestions";
import { log } from "@/lib/log";

export const runtime = "nodejs";
export const maxDuration = 60;

const SYSTEM = `You advise an Indian cardholder on which credit cards to add for a well-rounded wallet.
Search the web for cards open to new applicants in India today, and their current fees and rewards.
Prefer lifetime-free cards. Suggest a paid card only when its value clearly beats the fee for a gap the wallet has.
Never suggest a card the cardholder already holds, or one closed to new applicants.
Answer with ONLY one JSON object, no prose:
{"summary":string,"cards":[{"name":string,"issuer":string,"annualFee":number,"lifetimeFree":boolean,"bestFor":[category],"gap":string,"why":string}]}
category is one of: ${CATEGORY_IDS.join(", ")}.
Give 4 to 6 cards, best first. summary under 40 words; gap under 15 words; why under 35 words with the reward rate. No links.`;

/** Today's suggestions of cards to add; the web is searched at most once a day per account. */
export async function POST(req: NextRequest) {
  const userId = await currentUserId(req);
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => ({}));
  const today = typeof body.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.today) ? body.today : new Date().toISOString().slice(0, 10);

  const c = await db();
  const previous = await storedSuggestions(c.execute, userId);
  const force = body.force === true;
  if (previous?.checkedOn === today && !force) return NextResponse.json({ suggestions: previous });
  if (!aiConfigured()) return NextResponse.json({ error: "Gemini is not set up on this server." }, { status: 503 });
  if (!force && Date.now() - (await suggestTriedAt(c.execute, userId)) < SUGGEST_COOLDOWN_MS) {
    return NextResponse.json({ suggestions: previous });
  }

  const skipped = await skippedCards(c.execute, userId);
  const owned = await c.execute("SELECT bank_id, bank_name, card_label, fee_type FROM cards WHERE user_id = $1", [userId]);
  const book = await bookFor(c.execute, userId);
  const rules = owned.rows
    .map((r) => rulesFor(book, r.bank_id as string, r.card_label as string))
    .filter((x, i, all): x is NonNullable<typeof x> => !!x && all.indexOf(x) === i);
  const best = CATEGORY_IDS.map((cat) => {
    const top = rank(rules, cat)[0];
    return { category: cat, bestRate: top && top.rate > 0 ? top.rate : 0, card: top && top.rate > 0 ? top.rules.name : null };
  });

  const reserved = await reserveAi(c.execute, userId, SUGGEST_SCOPE, SUGGEST_LIMIT);
  if (!reserved) {
    return previous
      ? NextResponse.json({ suggestions: previous })
      : NextResponse.json({ error: "No more suggestion checks this month." }, { status: 429 });
  }

  await markSuggestTried(c.execute, userId, JSON.stringify(SEED_BOOK));

  const prompt = [
    `Today is ${today}.`,
    `Cards held: ${JSON.stringify(owned.rows.map((r) => ({ card: `${r.bank_name} ${r.card_label}`, fee: r.fee_type ?? "unknown" })))}`,
    `Best rate the wallet gets now, per category: ${JSON.stringify(best)}`,
    skipped.length ? `Never suggest these, the cardholder declined them: ${JSON.stringify(skipped)}` : "",
  ].join("\n");

  // Web search has its own, smaller allowance on some Gemini plans; without it the model still knows most cards.
  let answer = await askModel(SYSTEM, prompt, { search: true, event: "ai.rewards_suggest" });
  if (answer.status !== "ok") answer = await askModel(SYSTEM, prompt, { search: false, event: "ai.rewards_suggest_nosearch" });
  if (answer.status !== "ok") {
    if (previous) return NextResponse.json({ suggestions: previous });
    return NextResponse.json({ error: "Could not get suggestions right now. Try again later." }, { status: 502 });
  }
  const names = [...owned.rows.flatMap((r) => [r.card_label as string, `${r.bank_name} ${r.card_label}`]), ...skipped];
  const next = cleanSuggestions(answer.data, names, previous, today);
  if (!next.cards.length) {
    if (previous) return NextResponse.json({ suggestions: previous });
    return NextResponse.json({ error: "Could not get suggestions right now. Try again later." }, { status: 502 });
  }
  await saveSuggestions(c.execute, userId, next, JSON.stringify(SEED_BOOK), "0000-00-00");
  log.info("rewards.suggested", { userId, cards: next.cards.length, fresh: next.cards.filter((x) => x.isNew).length });
  return NextResponse.json({ suggestions: next });
}
