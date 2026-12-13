import type { Query } from "./db";
import { CATEGORY_IDS, clip, type RewardCategory } from "./rewards";

/** One card worth adding, as the model suggested it and after it was checked. */
export interface CardSuggestion {
  name: string;
  issuer: string;
  annualFee: number | null;
  lifetimeFree: boolean;
  bestFor: RewardCategory[];
  /** The gap in the cardholder's wallet this card fills. */
  gap: string;
  why: string;
  /** True when the card was not in the previous day's list. */
  isNew: boolean;
}

export interface CardSuggestions {
  checkedOn: string;
  summary: string;
  cards: CardSuggestion[];
}

/** Suggestion checks an account gets per calendar month, failed ones included. Each check is at most two model calls. */
export const SUGGEST_LIMIT = 20;
/** After any check, opening the page does not check again for this long; the refresh button still can. */
export const SUGGEST_COOLDOWN_MS = 6 * 60 * 60_000;
export const SUGGEST_SCOPE = "__rewards_suggest__";

const key = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Keeps only well-formed suggestions that the cardholder does not already hold, flagging ones new since last time. */
export function cleanSuggestions(raw: unknown, owned: string[], previous: CardSuggestions | null, checkedOn: string): CardSuggestions {
  const u = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const list = Array.isArray(u.cards) ? u.cards : [];
  const ownedKeys = owned.map(key);
  const before = new Set((previous?.cards ?? []).map((c) => key(c.name)));
  const seen = new Set<string>();
  const cards: CardSuggestion[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const name = clip(o.name, 60);
    const k = key(name);
    if (!name || seen.has(k) || ownedKeys.some((own) => own && (k.includes(own) || own.includes(k)))) continue;
    seen.add(k);
    const fee = typeof o.annualFee === "number" && Number.isFinite(o.annualFee) ? Math.min(100000, Math.max(0, Math.round(o.annualFee))) : null;
    cards.push({
      name,
      issuer: clip(o.issuer, 40),
      annualFee: fee,
      lifetimeFree: o.lifetimeFree === true || fee === 0,
      bestFor: (Array.isArray(o.bestFor) ? o.bestFor : []).filter((c): c is RewardCategory => CATEGORY_IDS.includes(c as RewardCategory)).slice(0, 4),
      gap: clip(o.gap, 120),
      why: clip(o.why, 220),
      isNew: previous ? !before.has(k) : false,
    });
    if (cards.length >= 6) break;
  }
  return { checkedOn, summary: clip(u.summary, 260), cards };
}

/** Cards the cardholder said no to; they are never suggested again. */
export async function skippedCards(q: Query, userId: string): Promise<string[]> {
  const rs = await q("SELECT skipped_cards FROM reward_books WHERE user_id = $1", [userId]);
  try {
    const list = JSON.parse((rs.rows[0]?.skipped_cards as string | null) ?? "[]");
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Remembers a skipped card and drops it from the saved suggestions. */
export async function skipCard(q: Query, userId: string, name: string, seedBook: string) {
  const skipped = [...new Set([...(await skippedCards(q, userId)), name])].slice(-100);
  const current = await storedSuggestions(q, userId);
  const kept = current ? { ...current, cards: current.cards.filter((c) => key(c.name) !== key(name)) } : null;
  await q(
    `INSERT INTO reward_books (user_id, book, checked_on, updated_at, skipped_cards, suggestions) VALUES ($1, $2, '0000-00-00', $3, $4, $5)
     ON CONFLICT (user_id) DO UPDATE SET skipped_cards = $4, suggestions = $5`,
    [userId, seedBook, new Date().toISOString(), JSON.stringify(skipped), kept ? JSON.stringify(kept) : null]
  );
  return kept;
}

export async function storedSuggestions(q: Query, userId: string): Promise<CardSuggestions | null> {
  const rs = await q("SELECT suggestions FROM reward_books WHERE user_id = $1", [userId]);
  const raw = rs.rows[0]?.suggestions as string | null | undefined;
  if (!raw) return null;
  try {
    return JSON.parse(raw) as CardSuggestions;
  } catch {
    return null;
  }
}

export async function saveSuggestions(q: Query, userId: string, s: CardSuggestions, seedBook: string, seedCheckedOn: string) {
  await q(
    `INSERT INTO reward_books (user_id, book, checked_on, updated_at, suggestions) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id) DO UPDATE SET suggestions = $5`,
    [userId, seedBook, seedCheckedOn, new Date().toISOString(), JSON.stringify(s)]
  );
}

/** When suggestions were last checked, successful or not, so revisits do not call the model again. */
export async function suggestTriedAt(q: Query, userId: string): Promise<number> {
  const rs = await q("SELECT suggest_tried_at FROM reward_books WHERE user_id = $1", [userId]);
  return Number(rs.rows[0]?.suggest_tried_at ?? 0);
}

export async function markSuggestTried(q: Query, userId: string, seedBook: string) {
  await q(
    `INSERT INTO reward_books (user_id, book, checked_on, updated_at, suggest_tried_at) VALUES ($1, $2, '0000-00-00', $3, $4)
     ON CONFLICT (user_id) DO UPDATE SET suggest_tried_at = $4`,
    [userId, seedBook, new Date().toISOString(), Date.now()]
  );
}
