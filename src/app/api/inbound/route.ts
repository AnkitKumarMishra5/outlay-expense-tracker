import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { db, now, uid } from "@/lib/db";
import { encrypt, encryptBytes } from "@/lib/crypto";
import {
  INBOX_HOURLY_LIMIT,
  INBOX_MAX_BYTES,
  INBOX_PENDING_LIMIT,
  TOKEN_PREFIX,
  hashImportToken,
} from "@/lib/emailImport";
import { errorText, log } from "@/lib/log";

export const maxDuration = 30;

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/**
 * Takes one statement PDF from the user's mail script and keeps it, encrypted,
 * until they review it on the Import page. Nothing is read or saved here.
 */
export async function POST(req: NextRequest) {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token.startsWith(TOKEN_PREFIX)) return fail(401, "A valid import token is required.");

  try {
    const c = await db();
    const owner = await c.execute("SELECT user_id FROM email_import WHERE token_hash = $1", [hashImportToken(token)]);
    if (!owner.rows.length) {
      log.warn("inbound.rejected", { reason: "token" });
      return fail(401, "A valid import token is required.");
    }
    const userId = owner.rows[0].user_id as string;

    const body = (await req.json().catch(() => null)) as {
      checked?: unknown;
      filename?: unknown;
      pdf?: unknown;
      subject?: unknown;
      from?: unknown;
      sentAt?: unknown;
    } | null;
    // The script reports the end of each run, so the app can show when Gmail was last checked.
    if (body?.checked === true) {
      await c.execute("UPDATE email_import SET last_checked_at = $2 WHERE user_id = $1", [userId, now()]);
      return NextResponse.json({ ok: true });
    }

    const encoded = typeof body?.pdf === "string" ? body.pdf : "";
    if (!encoded || encoded.length > Math.ceil((INBOX_MAX_BYTES * 4) / 3) + 4) {
      log.warn("inbound.rejected", { reason: encoded ? "size" : "empty" });
      return fail(encoded ? 413 : 400, encoded ? "The PDF is larger than 3 MB. Upload it by hand instead." : "No PDF was sent.");
    }
    const pdf = Buffer.from(encoded, "base64");
    if (pdf.subarray(0, 5).toString("latin1") !== "%PDF-") {
      log.warn("inbound.rejected", { reason: "not_pdf" });
      return fail(415, "Only PDF files are accepted.");
    }
    const filename =
      typeof body?.filename === "string" && body.filename.trim() ? body.filename.trim().slice(0, 200) : "statement.pdf";
    const sha256 = createHash("sha256").update(pdf).digest("hex");
    const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
    const context = { subject: text(body?.subject, 300), from: text(body?.from, 200), sentAt: text(body?.sentAt, 40) };
    const hasContext = Boolean(context.subject || context.from || context.sentAt);

    const load = await c.execute(
      `SELECT COUNT(*) FILTER (WHERE received_at > $2)::int AS recent,
              COUNT(*) FILTER (WHERE status = 'pending')::int AS pending
         FROM inbox_files WHERE user_id = $1`,
      [userId, new Date(Date.now() - 3_600_000).toISOString()]
    );
    const { recent, pending } = load.rows[0] as { recent: number; pending: number };
    if (recent >= INBOX_HOURLY_LIMIT || pending >= INBOX_PENDING_LIMIT) {
      log.warn("inbound.rejected", { reason: "limit", recent, pending });
      return fail(429, "Too many files are waiting. Review them on the Import page first.");
    }

    const saved = await c.execute(
      `INSERT INTO inbox_files (id, user_id, sha256, filename_enc, pdf_enc, context_enc, size, received_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (user_id, sha256) DO NOTHING`,
      [
        uid(),
        userId,
        sha256,
        encrypt(filename, userId),
        encryptBytes(pdf, userId),
        hasContext ? encrypt(JSON.stringify(context), userId) : null,
        pdf.length,
        now(),
      ]
    );
    await c.execute("UPDATE email_import SET last_used_at = $2 WHERE user_id = $1", [userId, now()]);
    const duplicate = saved.rowsAffected === 0;
    log.info("inbound.received", { bytes: pdf.length, duplicate });
    return NextResponse.json({ ok: true, duplicate });
  } catch (e) {
    log.error("inbound.failed", { error: errorText(e) });
    return fail(500, "Could not take the file. Try again later.");
  }
}
