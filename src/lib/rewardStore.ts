import type { Query } from "./db";
import { aiConfigured, aiState } from "./aiQuota";
import { SEED_BOOK } from "./rewardBook";
import type { RewardBook } from "./rewards";

/** Rule refreshes, which search the web, an account gets per calendar month. */
export const REFRESH_LIMIT = 4;
/** Questions about a purchase an account can ask the model per calendar month. */
export const ASK_LIMIT = 30;
export const REFRESH_SCOPE = "__rewards_refresh__";
export const ASK_SCOPE = "__rewards_ask__";

/** The account's own copy of the rules once refreshed, unless the copy that ships with the app is newer. */
export async function bookFor(q: Query, userId: string): Promise<RewardBook> {
  const rs = await q("SELECT book, checked_on FROM reward_books WHERE user_id = $1", [userId]);
  const row = rs.rows[0] as { book: string; checked_on: string } | undefined;
  if (!row || row.checked_on < SEED_BOOK.checkedOn) return SEED_BOOK;
  try {
    return JSON.parse(row.book) as RewardBook;
  } catch {
    return SEED_BOOK;
  }
}

export async function saveBook(q: Query, userId: string, book: RewardBook) {
  await q(
    `INSERT INTO reward_books (user_id, book, checked_on, updated_at) VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id) DO UPDATE SET book = $2, checked_on = $3, updated_at = $4`,
    [userId, JSON.stringify(book), book.checkedOn, new Date().toISOString()]
  );
}

export async function rewardQuota(q: Query, userId: string) {
  const [refresh, ask] = await Promise.all([
    aiState(q, userId, REFRESH_SCOPE, REFRESH_LIMIT),
    aiState(q, userId, ASK_SCOPE, ASK_LIMIT),
  ]);
  return { configured: aiConfigured(), refresh, ask };
}
