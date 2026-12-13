import { createHash, randomBytes } from "node:crypto";

/** Largest PDF the inbox takes. Base64 in JSON grows it by a third, and the host caps a request at 4.5 MB. */
export const INBOX_MAX_BYTES = 3 * 1024 * 1024;
/** Files one user can send in an hour, and keep waiting at once. */
export const INBOX_HOURLY_LIMIT = 30;
export const INBOX_PENDING_LIMIT = 50;

export const TOKEN_PREFIX = "outlaybyakm_";

export function newImportToken(): string {
  return TOKEN_PREFIX + randomBytes(32).toString("base64url");
}

export function hashImportToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
