import { NextRequest, NextResponse } from "next/server";
import { db, now } from "@/lib/db";
import { currentUserId, unauthorized } from "@/lib/auth";
import { decryptOrNull, encrypt } from "@/lib/crypto";
import { feedPath, hashCalendarToken, newCalendarToken } from "@/lib/calendarFeed";

const urlFor = (req: NextRequest, token: string) => `${req.nextUrl.origin}${feedPath(token)}`;

/** The signed-in user's calendar link, or null when they have none. */
export async function GET(req: NextRequest) {
  const userId = await currentUserId(req);
  if (!userId) return unauthorized();
  const c = await db();
  const rs = await c.execute("SELECT token_enc FROM calendar_feeds WHERE user_id = $1", [userId]);
  const token = decryptOrNull(rs.rows[0]?.token_enc as string | null, userId);
  return NextResponse.json({ url: token ? urlFor(req, token) : null }, { headers: { "Cache-Control": "no-store" } });
}

/** Makes a calendar link, or a new one in place of the old, which then stops working. */
export async function POST(req: NextRequest) {
  const userId = await currentUserId(req);
  if (!userId) return unauthorized();
  const token = newCalendarToken();
  const c = await db();
  await c.execute(
    `INSERT INTO calendar_feeds (user_id, token_hash, token_enc, created_at) VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id) DO UPDATE SET token_hash = EXCLUDED.token_hash, token_enc = EXCLUDED.token_enc, created_at = EXCLUDED.created_at`,
    [userId, hashCalendarToken(token), encrypt(token, userId), now()]
  );
  return NextResponse.json({ url: urlFor(req, token) });
}

/** Turns the calendar link off. */
export async function DELETE(req: NextRequest) {
  const userId = await currentUserId(req);
  if (!userId) return unauthorized();
  const c = await db();
  await c.execute("DELETE FROM calendar_feeds WHERE user_id = $1", [userId]);
  return NextResponse.json({ ok: true });
}
