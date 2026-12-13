import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currentUserId, unauthorized } from "@/lib/auth";
import { releaseAi, reserveAi } from "@/lib/aiQuota";
import { askModel } from "@/lib/rewardsAi";
import { CATEGORY_IDS, mergeBook, rulesFor } from "@/lib/rewards";
import { REFRESH_LIMIT, REFRESH_SCOPE, bookFor, rewardQuota, saveBook } from "@/lib/rewardStore";
import { log } from "@/lib/log";

export const runtime = "nodejs";
export const maxDuration = 60;

const SYSTEM = `You keep a reference of Indian credit card reward rules up to date.
Search official bank and card pages first, then reputable trackers, for the rules in force today.
Rates are percent of spend returned as value in rupees at the usual redemption. Caps are rupees of value back.
Answer with ONLY one JSON object, no prose:
{"cards":[{"key":string,"annualFee":number,"feeWaiver":string,"forexMarkup":number,
 "base":{"rate":number,"cap":{"amount":number,"per":"txn|month|cycle|quarter|year"}|null,"note":string},
 "excluded":[category],
 "rules":[{"category":category,"rate":number,"cap":{...}|null,"minTxn":number|null,"merchants":[string],"note":string,"kind":"reward|discount|waiver","from":"YYYY-MM-DD"|null,"until":"YYYY-MM-DD"|null}]}],
 "offers":[{"card":string,"category":category,"merchant":string,"offer":string,"validTill":"YYYY-MM-DD"|null,"code":string|null}]}
category is one of: ${CATEGORY_IDS.join(", ")}.
When a rule is announced to change on a date, give both versions with until and from dates.
Use each card's key exactly as given. Leave out a card you could not verify rather than guessing.
Offers: current merchant and app offers for these cards. Leave out any offer that depends on the cardholder's location, and leave out OneCard offers entirely, since its app picks them by pincode.
Keep notes under 20 words. No links.`;

/** Searches the web for each card's current rules and offers, then saves what checks out to this account. */
export async function POST(req: NextRequest) {
  const userId = await currentUserId(req);
  if (!userId) return unauthorized();

  const c = await db();
  const quota = await rewardQuota(c.execute, userId);
  if (!quota.configured) return NextResponse.json({ error: "Gemini is not set up on this server." }, { status: 503 });

  const owned = await c.execute("SELECT bank_id, card_label FROM cards WHERE user_id = $1", [userId]);
  const book = await bookFor(c.execute, userId);
  const mine = owned.rows
    .map((r) => rulesFor(book, r.bank_id as string, r.card_label as string))
    .filter((x, i, all): x is NonNullable<typeof x> => !!x && all.indexOf(x) === i);
  if (!mine.length) return NextResponse.json({ error: "None of your cards have rules to check yet." }, { status: 400 });

  const reserved = await reserveAi(c.execute, userId, REFRESH_SCOPE, REFRESH_LIMIT);
  if (!reserved) return NextResponse.json({ error: `You have used all ${REFRESH_LIMIT} refreshes this month.` }, { status: 429 });

  const today = new Date().toISOString().slice(0, 10);
  const prompt = [
    `Today is ${today}. Check these cards:`,
    JSON.stringify(mine.map((m) => ({ key: m.key, name: m.name, current: { base: m.base, rules: m.rules, forexMarkup: m.forexMarkup, annualFee: m.annualFee } }))),
  ].join("\n");

  const answer = await askModel(SYSTEM, prompt, { search: true, event: "ai.rewards_refresh" });
  if (answer.status !== "ok") {
    await releaseAi(c.execute, userId, REFRESH_SCOPE);
    return NextResponse.json({ error: "Could not get updated rules right now. Nothing was changed; try again later." }, { status: 502 });
  }
  const next = mergeBook(book, answer.data, today);
  await saveBook(c.execute, userId, next);
  log.info("rewards.refreshed", { userId, cards: mine.length, offers: next.offers.length });
  return NextResponse.json({ book: next, quota: await rewardQuota(c.execute, userId) });
}
