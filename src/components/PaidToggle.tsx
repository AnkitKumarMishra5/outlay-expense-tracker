"use client";

import { useState } from "react";
import { useToast } from "./Toasts";
import { celebrate } from "@/lib/celebrate";
import { daysUntil, localDay } from "@/lib/format";
import { play } from "@/lib/sound";

export default function PaidToggle({
  statementId,
  paidAt,
  dueDate,
  totalDue,
  onChanged,
  compact = false,
  part,
  card,
}: {
  statementId: string;
  paidAt: string | null;
  dueDate: string | null;
  totalDue?: number | null;
  onChanged: () => void;
  compact?: boolean;
  /** Just the status line or just the button, for a layout that places them apart. */
  part?: "status" | "action";
  /** Shown in the flourish when the bill is settled. */
  card?: { bankId: string; label: string; last4?: string | null };
}) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const paid = Boolean(paidAt);
  const nothingOwed = totalDue != null && totalDue <= 0;

  async function toggle() {
    setBusy(true);
    const res = await fetch(`/api/statements/${statementId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paid: !paid }),
    });
    setBusy(false);
    if (res.ok) {
      if (paid) {
        play("unsettle");
        toast.push("Back to outstanding", { tone: "info" });
      } else {
        celebrate({ kind: "settled", card, amount: totalDue ?? null, detail: dueDate ? `Was due ${dueDate}` : undefined });
      }
      onChanged();
    } else {
      toast.push("Could not update this statement", { tone: "bad" });
    }
  }

  const dayMonth = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const days = dueDate ? daysUntil(dueDate) : null;
  const overdue = !paid && !nothingOwed && days !== null && days < 0;

  const state = paid
    ? { text: `Settled${paidAt ? (compact ? ` ${dayMonth(localDay(paidAt))}` : ` on ${localDay(paidAt)}`) : ""}`, tone: "text-good" }
    : nothingOwed
      ? { text: "Settled, nothing was due", tone: "text-good" }
      : overdue
        ? { text: `Overdue by ${Math.abs(days!)} day${Math.abs(days!) === 1 ? "" : "s"}`, tone: "text-bad" }
        : days !== null
          ? { text: days === 0 ? "Due today" : days === 1 ? "Due tomorrow" : `Due in ${days} days`, tone: "text-warn" }
          : { text: "Not settled", tone: "text-ink2" };

  // Status reads as text, never as something to press.
  const statusLine = (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${state.tone}`}>
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden />
      {state.text}
    </span>
  );
  if (part === "status") return statusLine;
  if (part === "action" && nothingOwed) return null;
  // Undoing a settle is rare, so in a row it is a quiet icon beside delete.
  if (part === "action" && paid)
    return (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggle();
        }}
        disabled={busy}
        aria-label="Mark as not settled"
        title="Mark as not settled"
        className="stmt-icon"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M4 9h11a5 5 0 0 1 0 10H9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="m8 5-4 4 4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    );

  return (
    <span className={compact ? "flex items-center gap-2" : "flex flex-wrap items-center gap-2"}>
      {part !== "action" && statusLine}
      {!nothingOwed && (
      <button
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggle();
        }}
        disabled={busy}
        title={paid ? "Mark this bill as not settled" : undefined}
        className={`text-xs transition-colors disabled:opacity-40 ${
          paid
            ? "rounded px-1 text-muted underline-offset-2 hover:text-ink hover:underline"
            : "inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1 font-medium text-ink shadow-sm hover:border-good/60 hover:text-good"
        }`}
      >
        {!paid && !busy && (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        {busy ? "Saving…" : paid ? "Undo" : "Mark as settled"}
      </button>
      )}
    </span>
  );
}
