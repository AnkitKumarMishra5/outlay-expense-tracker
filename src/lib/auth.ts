import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, SessionClaims, sessionSecret, verifyToken } from "./session";
import { db } from "./db";

/**
 * The session on this request, if its signature holds, the account still exists and it was issued after the
 * account last signed out. Signing out moves that line forward, so copies of an older cookie stop working too.
 */
export async function activeSession(req: NextRequest): Promise<(SessionClaims & { email: string }) | null> {
  const secret = sessionSecret();
  if (!secret) return null;
  const claims = await verifyToken(secret, req.cookies.get(SESSION_COOKIE)?.value);
  if (!claims) return null;
  const c = await db();
  const rs = await c.execute("SELECT email, sessions_valid_after FROM users WHERE id = $1", [claims.userId]);
  const row = rs.rows[0] as { email: string; sessions_valid_after: string | number } | undefined;
  if (!row || claims.issuedAt <= Number(row.sessions_valid_after)) return null;
  return { ...claims, email: row.email };
}

export async function currentUserId(req: NextRequest): Promise<string | null> {
  return (await activeSession(req))?.userId ?? null;
}

export function unauthorized() {
  return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
}
