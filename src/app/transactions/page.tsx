"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import BankBadge from "@/components/BankBadge";
import { useToast } from "@/components/Toasts";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CATEGORIES } from "@/lib/categories";
import CategorySelect from "@/components/CategorySelect";
import AiSweep from "@/components/AiSweep";
import { inr, printedInr, wholeRupees } from "@/lib/format";
import MonthPicker from "@/components/MonthPicker";
import { CardRow } from "@/lib/types";
import { getJson } from "@/lib/api";

interface Row {
  id: string;
  txn_date: string;
  description: string;
  amount: number;
  type: string;
  category: string;
  is_fee: number;
  is_international: number;
  statement_id: string;
  card_id: string;
  card_label: string;
  bank_id: string;
  bank_name: string;
  last4: string | null;
}

interface StatementRow {
  id: string;
  card_id: string;
  card_label: string;
  last4: string | null;
  period_start: string | null;
  period_end: string | null;
  statement_date: string | null;
  due_date: string | null;
  statement_month: string | null;
  total_due: number | null;
  /** Left from the bill before, after its payments. */
  carried: number | null;
  total_debits: number | null;
  total_credits: number | null;
  txn_count: number;
}

const field =
  "h-9 w-full min-w-0 rounded-lg border border-line bg-surface px-3 text-sm text-ink2 outline-none transition-colors hover:border-muted focus:border-accent";

/** Why the paise differ: the bank printed its bill in whole rupees. */
function Rounded({ names, single }: { names: string[]; single: boolean }) {
  return (
    <span className="text-muted">
      {single ? "the bank rounds this bill to the rupee" : `rounded to the rupee by ${names.join(", ")}`}{" "}
    </span>
  );
}

function periodLabel(s: StatementRow) {
  if (s.period_start && s.period_end) return `${s.period_start} to ${s.period_end}`;
  return s.statement_date ?? "undated";
}

export default function TransactionsPage() {
  const router = useRouter();
  const onExpired = useCallback(() => router.replace("/login?expired=1"), [router]);

  const [cards, setCards] = useState<CardRow[]>([]);
  const [statements, setStatements] = useState<StatementRow[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [summary, setSummary] = useState({ total: 0, debits: 0, credits: 0, payments: 0 });
  /** Which filters the summary above was counted for, so a stale one is never compared. */
  const [summaryFor, setSummaryFor] = useState<string | null>(null);
  const [statementsLoaded, setStatementsLoaded] = useState(false);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const toast = useToast();

  const [cardId, setCardId] = useState("");
  const [statementId, setStatementId] = useState("");
  const [category, setCategory] = useState("");
  const [type, setType] = useState("");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  /** Statement month. undefined until the list of months is known, null for all of them. */
  const [month, setMonth] = useState<string | null | undefined>(undefined);
  const [months, setMonths] = useState<string[]>([]);
  const [order, setOrder] = useState<"desc" | "asc">("desc");

  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(q.trim());
      setOffset(0);
    }, 300);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    getJson<{ cards: CardRow[] }>("/api/cards", onExpired).then((d) => d && setCards(d.cards ?? []));
    getJson<{ statements: StatementRow[] }>("/api/statements", onExpired).then(
      (d) => {
        if (!d) return;
        setStatements(d.statements ?? []);
        setStatementsLoaded(true);
      }
    );
    // A month means the statement month everywhere, and the page opens on the
    // latest one rather than on the whole history.
    getJson<{ months: string[] }>("/api/transactions?limit=1", onExpired).then((d) => {
      const list = d?.months ?? [];
      setMonths(list);
      setMonth(list[0] ?? null);
    });
  }, [onExpired]);

  const query = useMemo(() => {
    const p = new URLSearchParams();
    if (cardId) p.set("cardId", cardId);
    if (statementId) p.set("statementId", statementId);
    if (category) p.set("category", category);
    if (type) p.set("type", type);
    if (search) p.set("q", search);
    if (offset) p.set("offset", String(offset));
    if (month) p.set("month", month);
    if (order === "asc") p.set("sort", "asc");
    return p.toString();
  }, [cardId, statementId, category, type, search, offset, month, order]);
  const filterKey = `${cardId}|${statementId}|${category}|${type}|${search}|${month}`;

  const load = useCallback(() => {
    if (month === undefined) return;
    getJson<{
      transactions: Row[];
      more: boolean;
      offset: number;
      total: number;
      debits: number;
      credits: number;
      payments: number;
    }>(`/api/transactions?${query}`, onExpired).then((d) => {
      setLoading(false);
      if (!d) return;
      setRows((prev) => (d.offset > 0 ? [...prev, ...d.transactions] : d.transactions));
      setMore(d.more);
      setSummary({ total: d.total, debits: d.debits, credits: d.credits, payments: d.payments ?? 0 });
      setSummaryFor(filterKey);
    });
  }, [query, onExpired, month, filterKey]);

  useEffect(load, [load]);

  const visibleStatements = statements.filter(
    (s) =>
      (!cardId || s.card_id === cardId) &&
      (!month || (s.statement_month ?? (s.statement_date ?? s.period_end ?? s.due_date ?? "").slice(0, 7)) === month)
  );
  const latest = months[0] ?? null;

  const inView = statementId ? statements.filter((s) => s.id === statementId) : visibleStatements;
  const reconcile =
    statementsLoaded &&
    summaryFor === filterKey &&
    !category && !type && !search && month && inView.length > 0 && inView.every((s) => s.total_due != null)
      ? (() => {
          const printed = inView.reduce((a, s) => a + Number(s.total_due), 0);
          const refunds = summary.credits - summary.payments;
          const net = summary.debits - refunds;
          // Each bank rounds its own bill to the rupee.
          const slack = inView.length;
          const carriedIn = inView
            .filter((s) => s.carried != null && Math.abs(Number(s.carried)) >= 1)
            .map((s) => ({ id: s.id, label: s.card_label, amount: Number(s.carried) }));
          const carried = carriedIn.reduce((a, c) => a + c.amount, 0);
          // Banks that print the bill in whole rupees, so paise differ from the rows.
          const rounders = inView
            .filter(
              (s) =>
                wholeRupees(Number(s.total_due)) &&
                (!wholeRupees(Number(s.total_debits ?? 0)) || !wholeRupees(Number(s.total_credits ?? 0)))
            )
            .map((s) => s.card_label);
          const settled = Math.abs(net - printed) < slack ? net : net + carried;
          const roundingGap = Math.abs(printed - settled) >= 0.005 && rounders.length > 0;
          return {
            printed,
            refunds,
            net,
            matchesAlone: Math.abs(net - printed) < slack,
            carriedIn,
            carried,
            withCarried: net + carried,
            off: Math.abs(net + carried - printed),
            slack,
            rounders,
            roundingGap,
            printedText: inView.length === 1 ? printedInr(printed) : inr(printed, 2),
          };
        })()
      : null;

  async function setRowCategory(row: Row, next: string) {
    setBusy(row.id);
    setError("");
    const res = await fetch(`/api/transactions/${row.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: next }),
    });
    setBusy(null);
    if (!res.ok) {
      setError("Could not change that category.");
      toast.push("Could not change that category", { tone: "bad" });
      return;
    }
    toast.push(`Category set to ${next}`, { detail: row.description, tone: "good" });
    setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, category: next } : r)));
  }

  const filtered = Boolean(cardId || statementId || category || type || search) || (month !== undefined && month !== latest);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Transactions</h1>
        <p className="text-sm text-ink2">
          <span className="tabular">{summary.total}</span> row{summary.total === 1 ? "" : "s"}
          {type !== "credit" && (
            <>
              <span className="text-muted"> · </span>
              <span className="tabular">{inr(summary.debits)}</span> spends
            </>
          )}
          {summary.credits > 0 && (
            <>
              <span className="text-muted"> · </span>
              <span className="tabular text-good">{inr(summary.credits)}</span> credits
              {/* Both parts live inside credits, so they read as a breakdown of it. */}
              {summary.payments > 0 && summary.credits - summary.payments > 1 && (
                <span className="text-muted">
                  {" ("}
                  <span className="tabular text-ink2">{inr(summary.payments)}</span> payments +{" "}
                  <span className="tabular text-ink2">{inr(summary.credits - summary.payments)}</span> refunds &amp; cashbacks)
                </span>
              )}
              {summary.payments > 0 && summary.credits - summary.payments <= 1 && (
                <span className="text-muted"> (all payments)</span>
              )}
              {summary.payments === 0 && <span className="text-muted"> (all refunds &amp; cashbacks)</span>}
            </>
          )}
        </p>
        <span className="ml-auto flex flex-wrap items-center gap-3">
          <AiSweep onApplied={load} />
          <Link href="/statements" className="text-xs text-accent hover:underline">
            Statements
          </Link>
        </span>
      </div>
      {reconcile && (
        <div className="-mt-2 space-y-0.5 text-sm text-ink2">
          <p>
            Statement due <span className="tabular font-medium text-ink">{reconcile.printedText}</span>
            <span className="text-muted"> · </span>
            spends <span className="tabular">{inr(summary.debits, 2)}</span> − refunds &amp; cashbacks{" "}
            <span className="tabular">{inr(reconcile.refunds, 2)}</span> ={" "}
            <span className="tabular font-medium text-ink">{inr(reconcile.net, 2)}</span>{" "}
            {reconcile.matchesAlone && (
              <>
                {reconcile.roundingGap && <Rounded names={reconcile.rounders} single={inView.length === 1} />}
                <span className="text-good">✓ matches</span>
              </>
            )}
          </p>
          <p className="text-muted">
            Payments <span className="tabular text-ink2">{inr(summary.payments, 2)}</span> went to earlier bills, so they are not counted above.
            {!reconcile.matchesAlone && (
              <>
                {" "}
                {reconcile.carried >= 0 ? "Left unpaid" : "In credit"} from last bill{" "}
                <span className="tabular text-ink2">{inr(Math.abs(reconcile.carried), 2)}</span>
                {reconcile.carriedIn.length > 0 && (
                  <> ({reconcile.carriedIn.map((c) => `${c.label} ${inr(c.amount, 2)}`).join(", ")})</>
                )}
                : {inr(reconcile.net, 2)} {reconcile.carried >= 0 ? "+" : "−"} {inr(Math.abs(reconcile.carried), 2)} ={" "}
                <span className="tabular font-medium text-ink">{inr(reconcile.withCarried, 2)}</span>{" "}
                {reconcile.off < reconcile.slack ? (
                  <>
                    {reconcile.roundingGap && <Rounded names={reconcile.rounders} single={inView.length === 1} />}
                    <span className="text-good">✓ matches</span>
                  </>
                ) : (
                  <span className="text-bad">✗ off by {inr(reconcile.off, 2)}</span>
                )}
              </>
            )}
          </p>
        </div>
      )}

      <div className="card space-y-4 p-4 sm:p-5">
        {/* Which statement month, and which side of the ledger. The rest narrows within it. */}
        <div className="flex flex-wrap items-center gap-3">
          {month === undefined ? (
            <div className="shimmer h-9 w-[210px] rounded-[10px]" aria-hidden />
          ) : (
            <MonthPicker
              value={month}
              months={months}
              onChange={(m) => { setMonth(m); setStatementId(""); setOffset(0); }}
            />
          )}
          <div className="span-picker is-roomy" role="group" aria-label="Spends or credits">
            {[
              { v: "", l: "Everything" },
              { v: "debit", l: "Spends" },
              { v: "credit", l: "Credits" },
            ].map((o) => (
              <button
                key={o.v}
                type="button"
                onClick={() => { setType(o.v); setOffset(0); }}
                aria-pressed={type === o.v}
                className={type === o.v ? "is-on" : ""}
              >
                {o.l}
              </button>
            ))}
          </div>
          {filtered && (
            <button
              type="button"
              onClick={() => {
                setCardId("");
                setStatementId("");
                setCategory("");
                setType("");
                setQ("");
                setMonth(latest);
                setOffset(0);
              }}
              className="ml-auto text-xs text-muted underline underline-offset-2 hover:text-ink"
            >
              Clear filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))]">
          <label className="relative block">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            >
              <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="2" />
              <path d="m16 16 4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search description"
              className={`${field} pl-9`}
              aria-label="Search description"
            />
          </label>
          <select value={cardId} onChange={(e) => { setCardId(e.target.value); setStatementId(""); setOffset(0); }} className={field} aria-label="Card">
            <option value="">All cards</option>
            {cards.map((c) => (
              <option key={c.id} value={c.id}>
                {c.card_label} {c.last4 ? `•••• ${c.last4}` : ""}
              </option>
            ))}
          </select>
          <select value={statementId} onChange={(e) => { setStatementId(e.target.value); setOffset(0); }} className={field} aria-label="Statement">
            <option value="">All statements</option>
            {visibleStatements.map((s) => (
              <option key={s.id} value={s.id}>
                {s.card_label} · {periodLabel(s)}
              </option>
            ))}
          </select>
          <select value={category} onChange={(e) => { setCategory(e.target.value); setOffset(0); }} className={field} aria-label="Category">
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && <p className="text-xs text-bad">{error}</p>}

      <div className="card min-w-0 p-4">
        <div className="min-w-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                <th className="w-6 py-2 pr-2 text-right text-[10px] font-medium">#</th>
                <th className="py-2 pr-4 font-medium" aria-sort={order === "desc" ? "descending" : "ascending"}>
                  <button
                    type="button"
                    onClick={() => { setOrder((o) => (o === "desc" ? "asc" : "desc")); setOffset(0); }}
                    title={order === "desc" ? "Newest first. Click for oldest first" : "Oldest first. Click for newest first"}
                    className="inline-flex items-center gap-1 uppercase tracking-wide hover:text-ink"
                  >
                    Date
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden className={order === "asc" ? "rotate-180" : ""}>
                      <path d="M12 5v14m0 0-6-6m6 6 6-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </th>
                <th className="py-2 pr-4 font-medium">Description</th>
                <th className="hidden py-2 pr-4 font-medium md:table-cell">Card</th>
                <th className="py-2 pr-4 font-medium">Category</th>
                <th className="py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr
                  key={r.id}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest("select, button, a, input")) return;
                    router.push(`/statements/${r.statement_id}?txn=${r.id}`);
                  }}
                  title="Open it on its statement"
                  // A firmer rule where the date changes, so a day's charges read as one group.
                  className={`rise row-hover cursor-pointer border-b last:border-0 hover:bg-surface2/60 ${
                    rows[i + 1] && rows[i + 1].txn_date !== r.txn_date ? "border-muted/45" : "border-line/30"
                  }`}
                  style={{ "--d": `${Math.min(i, 20) * 20}ms` } as React.CSSProperties}
                >
                  <td className="py-2 pr-2 text-right text-[10px] text-muted tabular">{i + 1}</td>
                  <td className="whitespace-nowrap py-2 pr-4 text-ink2 tabular">
                    {r.txn_date}
                  </td>
                  <td className="max-w-[12rem] truncate py-2 pr-4 sm:max-w-[24rem]" title={r.description}>
                    <Link href={`/statements/${r.statement_id}?txn=${r.id}`} className="hover:underline">
                      {r.description}
                    </Link>
                    {r.is_fee === 1 && (
                      <span className="ml-2 rounded bg-warn/15 px-1.5 py-0.5 text-[10px] uppercase text-warn">fee</span>
                    )}
                    {r.is_international === 1 && (
                      <span className="ml-2 rounded bg-surface2 px-1.5 py-0.5 text-[10px] uppercase text-muted">intl</span>
                    )}
                  </td>
                  <td className="hidden whitespace-nowrap py-2 pr-4 text-xs md:table-cell">
                    <span className="inline-flex items-center gap-1.5">
                      <BankBadge bankId={r.bank_id} size={20} />
                      {r.card_label}
                      <span className="text-muted">•••• {r.last4 ?? "????"}</span>
                    </span>
                  </td>
                  <td className="py-2 pr-4">
                    <CategorySelect
                      value={r.category}
                      credit={r.type === "credit"}
                      disabled={busy === r.id}
                      onChange={(next) => setRowCategory(r, next)}
                      label={`Category for ${r.description}`}
                    />
                  </td>
                  <td className={`whitespace-nowrap py-2 text-right tabular ${r.type === "credit" ? "text-good" : ""}`}>
                    {r.type === "credit" ? "+" : ""}
                    {inr(r.amount, 2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {rows.length === 0 && !loading && (
          <p className="py-10 text-center text-sm text-muted">
            {filtered ? "No transactions match these filters." : "No transactions yet. Upload a statement to get started."}
          </p>
        )}

        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="text-[11px] text-muted">
            Showing {rows.length} of {summary.total}. Change a category from the dropdown, it saves immediately and the
            statement checks are recalculated.
          </p>
          {more && (
            <button
              onClick={() => { setLoading(true); setOffset(rows.length); }}
              disabled={loading}
              className="shrink-0 rounded-lg border border-line px-3 py-1.5 text-xs text-ink2 transition-colors hover:border-muted hover:text-ink disabled:opacity-40"
            >
              {loading ? "Loading" : "Load more"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
