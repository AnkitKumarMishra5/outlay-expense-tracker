import { NextRequest, NextResponse } from "next/server";
import { IDLE_MS, issueToken, sessionSecret } from "@/lib/session";
import { activeSession } from "@/lib/auth";
import { attachSession, clearSession } from "@/lib/authCookies";

export async function GET(req: NextRequest) {
  const session = await activeSession(req);
  if (!session) return clearSession(NextResponse.json({ active: false }));
  return NextResponse.json({ active: true, expiresAt: session.expiresAt, email: session.email });
}

export async function POST(req: NextRequest) {
  const secret = sessionSecret();
  const session = await activeSession(req);
  if (!secret || !session) return clearSession(NextResponse.json({ active: false }, { status: 401 }));
  const { token, expiresAt } = await issueToken(secret, session.userId);
  return attachSession(
    NextResponse.json({ active: true, expiresAt, idleMs: IDLE_MS }),
    token,
    expiresAt,
    req.nextUrl.protocol === "https:"
  );
}
