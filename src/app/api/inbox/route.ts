import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currentUserId, unauthorized } from "@/lib/auth";
import { decryptOrNull } from "@/lib/crypto";

/** Statements that came by email and still wait for review, oldest first. */
export async function GET(req: NextRequest) {
  const userId = await currentUserId(req);
  if (!userId) return unauthorized();
  const c = await db();
  const rs = await c.execute(
    `SELECT id, filename_enc, context_enc, size, received_at FROM inbox_files
      WHERE user_id = $1 AND status = 'pending' ORDER BY received_at`,
    [userId]
  );
  return NextResponse.json({
    files: rs.rows.map((r) => {
      let context: { subject?: string | null; from?: string | null; sentAt?: string | null } = {};
      try {
        context = JSON.parse(decryptOrNull(r.context_enc as string | null, userId) ?? "{}");
      } catch {}
      return {
        id: r.id,
        filename: decryptOrNull(r.filename_enc as string | null, userId) ?? "statement.pdf",
        size: r.size,
        receivedAt: r.received_at,
        subject: context.subject ?? null,
        from: context.from ?? null,
        sentAt: context.sentAt ?? null,
      };
    }),
  });
}
