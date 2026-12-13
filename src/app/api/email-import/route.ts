import { NextRequest, NextResponse } from "next/server";
import { db, now } from "@/lib/db";
import { currentUserId, unauthorized } from "@/lib/auth";
import { hashImportToken, newImportToken } from "@/lib/emailImport";
import { log } from "@/lib/log";

/** Whether email import is on, without ever returning the token. */
export async function GET(req: NextRequest) {
  const userId = await currentUserId(req);
  if (!userId) return unauthorized();
  const c = await db();
  const rs = await c.execute("SELECT created_at, last_used_at, last_checked_at FROM email_import WHERE user_id = $1", [userId]);
  const row = rs.rows[0];
  return NextResponse.json({
    enabled: Boolean(row),
    createdAt: row?.created_at ?? null,
    lastUsedAt: row?.last_used_at ?? null,
    lastCheckedAt: row?.last_checked_at ?? null,
  });
}

/** A new token, shown this once. Any earlier token stops working. */
export async function POST(req: NextRequest) {
  const userId = await currentUserId(req);
  if (!userId) return unauthorized();
  const token = newImportToken();
  const c = await db();
  await c.execute(
    `INSERT INTO email_import (user_id, token_hash, created_at) VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO UPDATE SET token_hash = EXCLUDED.token_hash, created_at = EXCLUDED.created_at, last_used_at = NULL, last_checked_at = NULL`,
    [userId, hashImportToken(token), now()]
  );
  log.info("email_import.token_created");
  return NextResponse.json({ token });
}

/** Turns email sync off. With ?purge=1, statements still waiting for review are dropped too. */
export async function DELETE(req: NextRequest) {
  const userId = await currentUserId(req);
  if (!userId) return unauthorized();
  const purge = req.nextUrl.searchParams.get("purge") === "1";
  const c = await db();
  await c.tx(async (q) => {
    await q("DELETE FROM email_import WHERE user_id = $1", [userId]);
    if (purge)
      await q(
        `UPDATE inbox_files SET status = 'dismissed', pdf_enc = NULL, filename_enc = NULL, context_enc = NULL
          WHERE user_id = $1 AND status = 'pending'`,
        [userId]
      );
  });
  log.info("email_import.token_revoked", { purge });
  return NextResponse.json({ ok: true });
}
