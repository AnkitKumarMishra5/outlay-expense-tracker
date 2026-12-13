import { NextRequest, NextResponse } from "next/server";
import { clearSession } from "@/lib/authCookies";
import { activeSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { log } from "@/lib/log";

export const runtime = "nodejs";

/** Clears this browser's cookies and ends every session issued so far, including any copied elsewhere. */
export async function POST(req: NextRequest) {
  const session = await activeSession(req);
  if (session) {
    const c = await db();
    await c.execute("UPDATE users SET sessions_valid_after = $1 WHERE id = $2", [Date.now(), session.userId]);
    log.info("auth.logout", { userId: session.userId });
  }
  return clearSession(NextResponse.json({ ok: true }));
}
