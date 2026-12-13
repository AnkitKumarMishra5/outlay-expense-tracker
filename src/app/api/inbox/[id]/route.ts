import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currentUserId, unauthorized } from "@/lib/auth";
import { decryptBytes } from "@/lib/crypto";
import { errorText, log } from "@/lib/log";

type Ctx = { params: Promise<{ id: string }> };

/** The PDF itself, so the Import page can read it like a dropped file. */
export async function GET(req: NextRequest, { params }: Ctx) {
  const userId = await currentUserId(req);
  if (!userId) return unauthorized();
  const { id } = await params;
  const c = await db();
  const rs = await c.execute(
    "SELECT pdf_enc FROM inbox_files WHERE id = $1 AND user_id = $2 AND status = 'pending'",
    [id, userId]
  );
  const enc = rs.rows[0]?.pdf_enc as string | undefined;
  if (!enc) return NextResponse.json({ error: "That file is no longer waiting." }, { status: 404 });
  try {
    const pdf = decryptBytes(enc, userId);
    return new NextResponse(new Uint8Array(pdf), {
      headers: { "Content-Type": "application/pdf", "Cache-Control": "no-store" },
    });
  } catch (e) {
    log.error("inbox.read_failed", { error: errorText(e) });
    return NextResponse.json({ error: "Could not open that file." }, { status: 500 });
  }
}

/** Marks a file imported or dismissed and drops the PDF. The hash stays, so a resend is ignored. */
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const userId = await currentUserId(req);
  if (!userId) return unauthorized();
  const { id } = await params;
  const outcome = req.nextUrl.searchParams.get("outcome") === "imported" ? "imported" : "dismissed";
  const c = await db();
  const rs = await c.execute(
    `UPDATE inbox_files SET status = $3, pdf_enc = NULL, filename_enc = NULL, context_enc = NULL
      WHERE id = $1 AND user_id = $2 AND status = 'pending'`,
    [id, userId, outcome]
  );
  log.info("inbox.closed", { outcome, found: rs.rowsAffected > 0 });
  return NextResponse.json({ ok: true });
}
