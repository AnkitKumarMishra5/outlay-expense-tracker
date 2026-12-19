"use client";

import PaidToggle from "@/components/PaidToggle";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CardThumb from "@/components/CardThumb";
import { inr, isSettled, monthTitle } from "@/lib/format";
import MonthPicker from "@/components/MonthPicker";
import { Check } from "@/lib/types";
import { parseReviewed, withReviewed } from "@/lib/checks";
import { useReveal } from "@/lib/useReveal";
import { getJson } from "@/lib/api";
import { play } from "@/lib/sound";
import { Upload } from "lucide-react";

interface Row {
  id: string;
  card_label: string;
  bank_id: string;
  last4: string | null;
  period_start: string | null;
  period_end: string | null;
  due_date: string | null;
  total_due: number | null;
  statement_date: string | null;
  statement_month: string | null;
  paid_at: string | null;
  total_debits: number;
  total_credits: number;
  txn_count: number;
  checks_json: string;
  reviewed_checks: string | null;
  created_at: string;
}

/** A statement belongs to the month it was generated in. */
const dateOf = (s: Row) => s.statement_date ?? s.period_end ?? s.due_date ?? s.created_at.slice(0, 10);
const monthOf = (s: Row) => s.statement_month ?? dateOf(s).slice(0, 7);

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** 2026-11-12 as 12 Nov. */
const short = (iso: string) => `${Number(iso.slice(8, 10))} ${MON[Number(iso.slice(5, 7)) - 1] ?? ""}`;

/** The billing period as the statement gives it, in words. */
function periodOf(s: Row): string {
  if (s.period_start && s.period_end) return `${short(s.period_start)} – ${short(s.period_end)}`;
  if (s.statement_date) return `Billed ${short(s.statement_date)}`;
  return `Added ${short(s.created_at.slice(0, 10))}`;
}

export default function Statements() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Row | null>(null);
  /** The month picked, null for all of them, undefined until someone picks. */
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const months = [...new Set((rows ?? []).map(monthOf))].sort().reverse();
  // Opens on the latest statement month, and falls back to it if the month on
  // screen empties out, say after its last statement is deleted.
  const month = picked === undefined || (picked !== null && !months.includes(picked)) ? months[0] ?? null : picked;
  const listRef = useReveal<HTMLDivElement>([rows, month]);
  const router = useRouter();
  const load = useCallback(() => {
    getJson<{ statements: Row[] }>("/api/statements", () => router.replace("/login?expired=1")).then(
      (d) => d && setRows(d.statements ?? [])
    );
  }, [router]);
  useEffect(() => {
    load();
  }, [load]);
  // Statements that arrived by email and still wait for review on Import.
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    void getJson<{ files: unknown[] }>("/api/inbox").then((d) => setWaiting(d?.files?.length ?? 0));
  }, []);

  // Deleting takes the statement's transactions with it, so it asks first and
  // says exactly what is going.
  async function remove(s: Row): Promise<string | void> {
    const res = await fetch(`/api/statements/${s.id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return "That statement could not be deleted. Reload and try again.";
    play("delete");
    setPendingDelete(null);
    setRows((prev) => prev?.filter((r) => r.id !== s.id) ?? prev);
  }

  if (!rows)
    return (
      <div className="space-y-2" aria-busy="true" aria-label="Loading statements">
        <div className="shimmer mb-5 h-9 w-40" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="shimmer h-[72px]" />
        ))}
      </div>
    );

  const shown = rows
    .filter((s) => !month || monthOf(s) === month)
    .sort(
      (x, y) =>
        monthOf(y).localeCompare(monthOf(x)) ||
        (x.due_date ?? "9999").localeCompare(y.due_date ?? "9999") ||
        Number(y.total_due ?? y.total_debits) - Number(x.total_due ?? x.total_debits) ||
        x.card_label.localeCompare(y.card_label)
    );
  const groups: { month: string; items: Row[]; due: number }[] = [];
  for (const s of shown) {
    const last = groups[groups.length - 1];
    const due = Number(s.total_due ?? s.total_debits);
    if (last?.month === monthOf(s)) {
      last.items.push(s);
      last.due += due;
    } else {
      groups.push({ month: monthOf(s), items: [s], due });
    }
  }

  return (
    <div className="space-y-5">
      {pendingDelete && (
        <ConfirmDialog
          title="Delete this statement?"
          confirmLabel="Delete statement"
          busyLabel="Deleting…"
          onConfirm={() => remove(pendingDelete)}
          onCancel={() => setPendingDelete(null)}
        >
          <p>
            {pendingDelete.card_label}
            {pendingDelete.last4 && <span className="tabular"> •••• {pendingDelete.last4}</span>} ·{" "}
            {pendingDelete.txn_count} transaction{pendingDelete.txn_count === 1 ? "" : "s"}
          </p>
          <p className="mt-2 text-xs text-warn">
            Its transactions are deleted too. The PDF on your computer is untouched, so you can upload it again.
          </p>
        </ConfirmDialog>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Statements</h1>
        {months.length > 0 && <MonthPicker value={month} months={months} onChange={setPicked} />}
        <Link
          href="/upload"
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
        >
          <Upload size={14} strokeWidth={2} aria-hidden />
          Import
          {waiting > 0 && (
            <span className="rounded-full bg-white/20 px-1.5 text-[11px] font-semibold leading-[18px] tabular">
              {waiting} to review
            </span>
          )}
        </Link>
      </div>
      {rows.length === 0 ? (
        <div className="card p-14 text-center text-sm text-ink2">No statements saved yet.</div>
      ) : (
        <div ref={listRef} className="space-y-8">
          {groups.map((group) => {
            const settled = group.items.filter((s) => isSettled(s.paid_at, s.total_due));
            const settledDue = settled.reduce((sum, s) => sum + Math.max(0, Number(s.total_due ?? 0)), 0);
            const share = group.due > 0 ? Math.min(100, (settledDue / group.due) * 100) : 0;
            return (
              <section key={group.month} aria-label={`${monthTitle(group.month)} statements`} className="space-y-3">
                <div className="card stmt-summary p-4 sm:p-5">
                  <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
                    <div>
                      <p className="text-xs text-muted">{monthTitle(group.month)}</p>
                      <p className="mt-0.5 text-2xl font-semibold tracking-tight tabular">{inr(group.due)}</p>
                      <p className="text-xs text-ink2">
                        due across {group.items.length} statement{group.items.length === 1 ? "" : "s"}
                      </p>
                    </div>
                    <p className="text-xs text-ink2">
                      <span className="font-medium text-ink tabular">{settled.length}</span> of{" "}
                      <span className="tabular">{group.items.length}</span> settled
                    </p>
                  </div>
                  <div className="stmt-progress mt-3" role="img" aria-label={`${Math.round(share)}% of the amount due is settled`}>
                    <span style={{ width: `${share}%` }} />
                  </div>
                </div>
                <ul className="space-y-2">
                  {group.items.map((s, i) => {
                    const checks = withReviewed(JSON.parse(s.checks_json || "[]") as Check[], parseReviewed(s.reviewed_checks));
                    const issues = checks.filter((c) => c.status !== "pass" && !c.reviewed);
                    const warns = issues.filter((c) => c.status === "warn").length;
                    const fails = issues.filter((c) => c.status === "fail").length;
                    const reviewedCount = checks.filter((c) => c.reviewed).length;
                    const checkHint = issues.length
                      ? issues.map((c) => `${c.status === "fail" ? "Failed" : "Warning"}: ${c.label}`).join("\n")
                      : reviewedCount
                        ? `All ${checks.length} checks passed or reviewed`
                        : `All ${checks.length} checks passed`;
                    const due = Number(s.total_due ?? s.total_debits);
                    return (
                      <li key={s.id} data-reveal style={{ "--d": `${Math.min(i, 8) * 45}ms` } as React.CSSProperties}>
                        <Link href={`/statements/${s.id}`} className="card card-hover stmt-row group">
                          <CardThumb bankId={s.bank_id} label={s.card_label} width={52} />
                          <div className="stmt-main min-w-0">
                            <p className="truncate text-sm font-medium">
                              {s.card_label}
                              {s.last4 && <span className="ml-1.5 text-xs font-normal text-muted tabular">•• {s.last4}</span>}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-muted">
                              {periodOf(s)} · {s.txn_count} txn{s.txn_count === 1 ? "" : "s"}
                            </p>
                          </div>
                          <div className="stmt-amount text-right">
                            <p className="text-[15px] font-semibold tabular">{inr(Math.abs(due))}</p>
                            {due < 0 && !s.paid_at ? (
                              <p className="text-[11px] font-medium text-good">In credit</p>
                            ) : s.total_due == null && !s.paid_at ? (
                              <p className="text-[11px] text-muted">Spends</p>
                            ) : (
                              <PaidToggle
                                part="status"
                                compact
                                statementId={s.id}
                                paidAt={s.paid_at}
                                dueDate={s.due_date}
                                totalDue={s.total_due}
                                onChanged={load}
                              />
                            )}
                          </div>
                          <div className="stmt-foot">
                              {/* How the reading checked out. Blue rather than green, so it never reads as paid. */}
                              <span
                                role="img"
                                aria-label={checkHint}
                                data-hint={checkHint}
                                className={`hint stmt-checks ${fails ? "is-bad" : warns ? "is-warn" : "is-ok"}`}
                              >
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden>
                                  {fails ? (
                                    <>
                                      <circle cx="12" cy="12" r="8.6" stroke="currentColor" strokeWidth="2" />
                                      <path d="M12 7.8v5m0 3.2h.01" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                                    </>
                                  ) : warns ? (
                                    <>
                                      <path d="M12 4.2 2.9 19.5h18.2L12 4.2z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                                      <path d="M12 10v4.2m0 2.6h.01" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
                                    </>
                                  ) : (
                                    <>
                                      <path d="M12 3.2 19 6v5.2c0 4.4-2.9 8.1-7 9.6-4.1-1.5-7-5.2-7-9.6V6l7-2.8z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                                      <path d="m8.8 12.1 2.2 2.2 4.3-4.4" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
                                    </>
                                  )}
                                </svg>
                                {fails
                                  ? `${fails} issue${fails === 1 ? "" : "s"}${warns ? ` · ${warns} warning${warns === 1 ? "" : "s"}` : ""}`
                                  : warns
                                    ? `${warns} warning${warns === 1 ? "" : "s"}`
                                    : "Verified"}
                              </span>
                              <span className="stmt-actions">
                                <PaidToggle
                                  part="action"
                                  compact
                                  statementId={s.id}
                                  paidAt={s.paid_at}
                                  dueDate={s.due_date}
                                  totalDue={s.total_due}
                                  onChanged={load}
                                  card={{ bankId: s.bank_id, label: s.card_label, last4: s.last4 }}
                                />
                              <button
                                type="button"
                                aria-label={`Delete the ${s.card_label} statement`}
                                title="Delete this statement"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setPendingDelete(s);
                                }}
                                className="stmt-icon is-delete"
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
                                  <path
                                    d="M4 7h16M10 4h4M9 7v12m6-12v12M6 7l1 13h10l1-13"
                                    stroke="currentColor"
                                    strokeWidth="1.7"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                </svg>
                              </button>
                              </span>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
