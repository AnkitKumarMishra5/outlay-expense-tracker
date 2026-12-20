import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { decryptOrNull } from "@/lib/crypto";
import { CALENDAR_PREFIX, buildFeed, hashCalendarToken } from "@/lib/calendarFeed";

/** The private bills feed a calendar app subscribes to. The secret in the file name is the only key. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const token = file.replace(/\.ics$/i, "");
  if (!token.startsWith(CALENDAR_PREFIX)) return new NextResponse("Not found", { status: 404 });
  const c = await db();
  const owner = await c.execute("SELECT user_id FROM calendar_feeds WHERE token_hash = $1", [hashCalendarToken(token)]);
  if (!owner.rows.length) return new NextResponse("Not found", { status: 404 });
  const userId = owner.rows[0].user_id as string;

  const rs = await c.execute(
    `SELECT s.id, s.due_date, s.total_due, s.min_due, k.card_label, k.last4_enc
       FROM statements s JOIN cards k ON k.id = s.card_id
      WHERE s.user_id = $1 AND s.paid_at IS NULL AND s.total_due > 0 AND s.due_date IS NOT NULL
      ORDER BY s.due_date`,
    [userId]
  );
  const bills = rs.rows.map((r) => ({
    id: String(r.id),
    card: String(r.card_label),
    last4: decryptOrNull(r.last4_enc as string | null, userId),
    due: String(r.due_date),
    totalDue: Number(r.total_due),
    minDue: r.min_due != null ? Number(r.min_due) : null,
  }));
  return new NextResponse(buildFeed(bills, `${req.nextUrl.origin}/statements`), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="outlay-bills.ics"',
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
