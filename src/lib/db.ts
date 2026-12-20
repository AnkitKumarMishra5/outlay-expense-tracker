import { NOT_PAYMENT_PATTERN, PAYMENT_PATTERN } from "./categories";
import { createHash } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { errorText, log } from "./log";

export interface Row {
  [key: string]: unknown;
}
export interface Result {
  rows: Row[];
  rowsAffected: number;
}
export type Query = (text: string, values?: unknown[]) => Promise<Result>;

let pool: Pool | null = null;
let ready: Promise<void> | null = null;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS profile (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    name_enc TEXT NOT NULL,
    dob_enc TEXT NOT NULL,
    custom_patterns TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS cards (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    bank_id TEXT NOT NULL,
    bank_name TEXT NOT NULL,
    card_label TEXT NOT NULL,
    last4_enc TEXT,
    first4_enc TEXT,
    password_enc TEXT,
    position INTEGER,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS statements (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    period_start TEXT,
    period_end TEXT,
    statement_date TEXT,
    due_date TEXT,
    total_due DOUBLE PRECISION,
    min_due DOUBLE PRECISION,
    total_debits DOUBLE PRECISION NOT NULL DEFAULT 0,
    total_credits DOUBLE PRECISION NOT NULL DEFAULT 0,
    stated_debits DOUBLE PRECISION,
    stated_credits DOUBLE PRECISION,
    previous_balance DOUBLE PRECISION,
    statement_month TEXT,
    txn_count INTEGER NOT NULL DEFAULT 0,
    checks_json TEXT NOT NULL DEFAULT '[]',
    reviewed_checks TEXT NOT NULL DEFAULT '{}',
    paid_at TEXT,
    filename TEXT NOT NULL DEFAULT '',
    parser TEXT NOT NULL DEFAULT 'heuristic',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    statement_id TEXT NOT NULL REFERENCES statements(id) ON DELETE CASCADE,
    card_id TEXT NOT NULL,
    txn_date TEXT NOT NULL,
    description TEXT NOT NULL,
    amount DOUBLE PRECISION NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('debit','credit')),
    category TEXT NOT NULL DEFAULT 'Other',
    is_fee INTEGER NOT NULL DEFAULT 0,
    is_international INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS reward_books (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    book TEXT NOT NULL,
    checked_on TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS ai_usage (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    card_id TEXT NOT NULL,
    month TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, card_id, month)
  )`,
  `CREATE TABLE IF NOT EXISTS category_rules (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    keyword TEXT NOT NULL,
    category TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_category_rule_unique
     ON category_rules(user_id, lower(keyword))`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_stmt_period_unique
     ON statements(user_id, card_id, period_start, period_end)
     WHERE period_end IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS idx_txn_user_date ON transactions(user_id, txn_date)`,
  `CREATE INDEX IF NOT EXISTS idx_txn_user_card ON transactions(user_id, card_id)`,
  `CREATE INDEX IF NOT EXISTS idx_stmt_user_card ON statements(user_id, card_id)`,
  `CREATE INDEX IF NOT EXISTS idx_cards_user ON cards(user_id)`,
  // One import token per user, kept only as a hash.
  // A private calendar feed of unpaid bills. The secret is kept encrypted so the link can be shown again, and hashed
  // so a feed request can find its owner without decrypting every row.
  `CREATE TABLE IF NOT EXISTS calendar_feeds (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    token_enc TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS email_import (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    last_used_at TEXT,
    last_checked_at TEXT
  )`,
  // Statements that arrived by email and wait for review. The PDF is dropped
  // once it is imported or dismissed; the hash stays so a resend is ignored.
  `CREATE TABLE IF NOT EXISTS inbox_files (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sha256 TEXT NOT NULL,
    filename_enc TEXT,
    pdf_enc TEXT,
    context_enc TEXT,
    size INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','imported','dismissed')),
    received_at TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_inbox_sha ON inbox_files(user_id, sha256)`,
];

// CREATE TABLE IF NOT EXISTS is a no-op once a table exists, so every column added
// after a database was first created must also be stated here.
const MIGRATIONS = [
  // When the user's mail script last looked for statements, found any or not.
  `ALTER TABLE email_import ADD COLUMN IF NOT EXISTS last_checked_at TEXT`,
  // The subject, sender and date of the email a statement came in, to tell statements apart before they are read.
  `ALTER TABLE inbox_files ADD COLUMN IF NOT EXISTS context_enc TEXT`,
  `ALTER TABLE profile ADD COLUMN IF NOT EXISTS custom_patterns TEXT NOT NULL DEFAULT '[]'`,
  `ALTER TABLE cards ADD COLUMN IF NOT EXISTS last4_enc TEXT`,
  `ALTER TABLE cards ADD COLUMN IF NOT EXISTS first4_enc TEXT`,
  // Where the cardholder put the card in their list. Cards never arranged sort after, oldest first.
  `ALTER TABLE cards ADD COLUMN IF NOT EXISTS position INTEGER`,
  `ALTER TABLE cards ADD COLUMN IF NOT EXISTS fee_type TEXT`,
  `ALTER TABLE reward_books ADD COLUMN IF NOT EXISTS suggestions TEXT`,
  `ALTER TABLE reward_books ADD COLUMN IF NOT EXISTS skipped_cards TEXT`,
  `ALTER TABLE reward_books DROP COLUMN IF EXISTS nearby_place`,
  `ALTER TABLE reward_books ADD COLUMN IF NOT EXISTS suggest_tried_at BIGINT`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS sessions_valid_after BIGINT NOT NULL DEFAULT 0`,
  `ALTER TABLE statements ADD COLUMN IF NOT EXISTS stated_debits DOUBLE PRECISION`,
  `ALTER TABLE statements ADD COLUMN IF NOT EXISTS stated_credits DOUBLE PRECISION`,
  `ALTER TABLE statements ADD COLUMN IF NOT EXISTS paid_at TEXT`,
  `ALTER TABLE statements ADD COLUMN IF NOT EXISTS previous_balance DOUBLE PRECISION`,
  // The rewards the card held at the statement's close, as the statement printed them.
  `ALTER TABLE statements ADD COLUMN IF NOT EXISTS reward_balance DOUBLE PRECISION`,
  `ALTER TABLE statements ADD COLUMN IF NOT EXISTS reward_earned DOUBLE PRECISION`,
  `ALTER TABLE statements ADD COLUMN IF NOT EXISTS reward_unit TEXT`,
  // Findings the cardholder has looked at and accepted. Kept apart from
  // checks_json, which is rebuilt whenever a transaction changes.
  `ALTER TABLE statements ADD COLUMN IF NOT EXISTS reviewed_checks TEXT NOT NULL DEFAULT '{}'`,
  `ALTER TABLE transactions DROP COLUMN IF EXISTS txn_time`,
  // The month a statement belongs to, filled in for statements saved before it
  // existed. Same rule as statementMonthFor in bills.ts.
  `UPDATE cards SET bank_id = 'bobcard', bank_name = 'BOBCARD' WHERE bank_id = 'onecard'`,
  `ALTER TABLE statements ADD COLUMN IF NOT EXISTS statement_month TEXT`,
  `UPDATE statements s SET statement_month = substr(COALESCE(
     s.statement_date,
     s.period_end,
     CASE WHEN length(s.due_date) = 10 THEN GREATEST(
       to_char(s.due_date::date - 20, 'YYYY-MM-DD'),
       COALESCE((SELECT MAX(t.txn_date) FROM transactions t WHERE t.statement_id = s.id), '')
     ) END,
     (SELECT MAX(t.txn_date) FROM transactions t WHERE t.statement_id = s.id),
     s.created_at
   ), 1, 7)
   WHERE s.statement_month IS NULL`,
  `UPDATE transactions SET category = 'Other' WHERE type = 'debit' AND category IN ('Payments & Refunds', 'Credits', 'Payments')`,
  `UPDATE transactions SET category = 'Credits' WHERE type = 'credit' AND category NOT IN ('Credits', 'Payments')`,
  `DELETE FROM category_rules WHERE category IN ('Payments & Refunds', 'Credits', 'Payments')`,
  `CREATE TABLE IF NOT EXISTS app_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)`,
  `WITH first_run AS (
     INSERT INTO app_migrations (name, applied_at) VALUES ('payments-category', now()::text)
     ON CONFLICT (name) DO NOTHING RETURNING 1
   )
   UPDATE transactions SET category = 'Payments'
    WHERE type = 'credit' AND category = 'Credits'
      AND description ~* '${PAYMENT_PATTERN}' AND description !~* '${NOT_PAYMENT_PATTERN}'
      AND EXISTS (SELECT 1 FROM first_run)`,
];

function makePool(): Pool {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  const local = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url);
  return new Pool({
    connectionString: url.replace(/([?&]sslmode=)(?:prefer|require|verify-ca)\b/i, "$1verify-full"),
    ssl: local ? undefined : { rejectUnauthorized: true },
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });
}

function wrap(run: (text: string, values: unknown[]) => Promise<{ rows: unknown[]; rowCount: number | null }>): Query {
  return async (text, values = []) => {
    const r = await run(text, values);
    return { rows: r.rows as Row[], rowsAffected: r.rowCount ?? 0 };
  };
}

/**
 * Names this exact set of schema and migration statements. Once a run of them
 * has committed, later cold starts see the name and skip straight to serving,
 * one query instead of one per statement. Any edit to either list changes it.
 */
const SCHEMA_VERSION = `schema:${createHash("sha256").update([...SCHEMA, ...MIGRATIONS].join("\u0000")).digest("hex").slice(0, 16)}`;

async function init(p: Pool): Promise<void> {
  const started = Date.now();
  const c = await p.connect();
  try {
    const applied = await c
      .query("SELECT 1 FROM app_migrations WHERE name = $1", [SCHEMA_VERSION])
      .then((r) => (r.rowCount ?? 0) > 0)
      .catch(() => false);
    if (applied) {
      log.info("db.ready", { ms: Date.now() - started, migrated: false });
      return;
    }
    await c.query("BEGIN");
    await c.query("SELECT pg_advisory_xact_lock(7314289)");
    for (const stmt of SCHEMA) await c.query(stmt);
    for (const stmt of MIGRATIONS) await c.query(stmt);
    await c.query(
      "INSERT INTO app_migrations (name, applied_at) VALUES ($1, now()::text) ON CONFLICT (name) DO NOTHING",
      [SCHEMA_VERSION]
    );
    await c.query("COMMIT");
    log.info("db.ready", { ms: Date.now() - started, migrated: true });
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    log.error("db.init_failed", { error: errorText(e) });
    throw e;
  } finally {
    c.release();
  }
}

export async function db() {
  if (!pool) {
    const p = makePool();
    pool = p;
    ready = init(p).catch((e) => {
      pool = null;
      ready = null;
      void p.end().catch(() => {});
      throw e;
    });
  }
  await ready;
  const p = pool!;
  return {
    execute: wrap((text, values) => p.query(text, values)),
    async tx<T>(fn: (q: Query) => Promise<T>): Promise<T> {
      const c: PoolClient = await p.connect();
      try {
        await c.query("BEGIN");
        const out = await fn(wrap((text, values) => c.query(text, values)));
        await c.query("COMMIT");
        return out;
      } catch (e) {
        await c.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    },
  };
}

export const now = () => new Date().toISOString();
export const uid = () => crypto.randomUUID();

/**
 * What a statement brought in from the bill before it, once that bill's
 * payments are taken off: positive is still owed, negative is credit. The
 * opening balance is the printed one, or worked back from the printed totals
 * when the statement did not print it. Needs the statement aliased as s.
 */
export const CARRIED_SQL = `COALESCE(s.previous_balance, s.total_due - s.stated_debits + s.stated_credits)
  - COALESCE((SELECT SUM(p.amount) FROM transactions p
               WHERE p.statement_id = s.id AND p.type = 'credit' AND p.category = 'Payments'), 0)`;
