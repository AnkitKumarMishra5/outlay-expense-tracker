import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currentUserId, unauthorized } from "@/lib/auth";

/**
 * Each card's points balance as its latest statement that printed one left it. Cashback is left out: it is paid
 * against the bill within a cycle or two, so there is nothing to hold.
 */
export async function GET(req: NextRequest) {
  const userId = await currentUserId(req);
  if (!userId) return unauthorized();
  const c = await db();
  const rs = await c.execute(
    `SELECT DISTINCT ON (card_id) card_id, reward_balance, reward_earned, reward_unit,
            COALESCE(statement_date, period_end, due_date) AS as_of
       FROM statements
      WHERE user_id = $1 AND reward_balance IS NOT NULL AND COALESCE(reward_unit, 'points') <> 'cashback'
      ORDER BY card_id, COALESCE(statement_date, period_end, due_date) DESC NULLS LAST, created_at DESC`,
    [userId]
  );
  return NextResponse.json({
    points: rs.rows.map((r) => ({
      cardId: r.card_id as string,
      balance: Number(r.reward_balance),
      earned: r.reward_earned != null ? Number(r.reward_earned) : null,
      unit: (r.reward_unit as string | null) ?? "points",
      asOf: r.as_of as string | null,
    })),
  });
}
