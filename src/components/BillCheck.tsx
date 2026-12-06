import type { LucideIcon } from "lucide-react";
import { inr, signedInr } from "@/lib/format";
import { FIGURE_ICONS } from "./figureIcons";

export interface BillCheckData {
  printed: number;
  printedText: string;
  refunds: number;
  matchesAlone: boolean;
  carriedIn: { id: string; label: string; amount: number }[];
  carried: number;
  withCarried: number;
  net: number;
  off: number;
  slack: number;
  rounders: string[];
  roundingGap: boolean;
  single: boolean;
}

interface Cell {
  label: string;
  icon: LucideIcon;
  value: string;
  detail?: string;
  detailTone?: "good" | "bad";
  tone?: "quiet" | "spend" | "good" | "bad" | "accent";
  op?: string;
  opLabel?: string;
  hint?: string;
  lead?: boolean;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const TONE = { quiet: "stat-quiet", spend: "stat-spend", good: "text-good", bad: "text-bad", accent: "stat-accent" } as const;

/**
 * The rows of the statements in view, added up the way the bank built the bill,
 * set against the amount the bank printed.
 */
export default function BillCheck({
  r,
  spends,
  payments,
  counts,
}: {
  r: BillCheckData;
  spends: number;
  payments: number;
  counts: { total: number; spends: number; payments: number };
}) {
  const withCarry = !r.matchesAlone;
  const total = withCarry ? r.withCarried : r.net;
  const matches = withCarry ? r.off < r.slack : true;
  // Printed less what the rows add up to: positive when the bank rounded up.
  const rounded = r.printed - total;
  const gap = Math.abs(rounded);
  const roundingNote = r.single
    ? "This bank prints its bill in whole rupees, so the rows differ by paise."
    : `${r.rounders.join(", ")} print${r.rounders.length === 1 ? "s" : ""} the bill in whole rupees, so the rows differ by paise.`;
  const refundCount = Math.max(0, counts.total - counts.spends - counts.payments);

  // Same order as the dashboard: the bill, then what it is made of.
  const cells: Cell[] = [
    {
      label: r.single ? "Statement due" : "Statements due",
      icon: FIGURE_ICONS.due,
      value: r.printedText,
      tone: "accent",
      lead: true,
      op: "=",
      opLabel: "equals",
      detail: matches
        ? r.roundingGap && gap >= 0.005
          ? `\u2713 matches, ${signedInr(rounded)} rounding`
          : "\u2713 matches the rows"
        : `\u2717 rows are off by ${inr(r.off)}`,
      detailTone: matches ? "good" : "bad",
      hint: matches
        ? `The rows add up to ${inr(total)}.${
            r.roundingGap && gap >= 0.005
              ? ` The bank rounded ${rounded > 0 ? "up" : "down"} by ${inr(gap)}. ${roundingNote}`
              : ""
          }`
        : `The rows add up to ${inr(total)}. A transaction may be missing or read wrongly.`,
    },
    {
      label: "Spends",
      icon: FIGURE_ICONS.spends,
      value: inr(spends),
      tone: "spend",
      op: "\u2212",
      opLabel: "minus",
      hint: "Every charge on these statements, fees included.",
    },
    {
      label: "Refunds",
      icon: FIGURE_ICONS.refunds,
      value: inr(r.refunds),
      tone: r.refunds > 0 ? "good" : undefined,
      detail: payments > 0 ? `excl. ${inr(payments)} payments` : undefined,
      op: withCarry ? (r.carried >= 0 ? "+" : "\u2212") : undefined,
      opLabel: withCarry ? (r.carried >= 0 ? "plus" : "minus") : undefined,
      hint:
        payments > 0
          ? `What the cards gave back: refunds, reversals and cashback. Card payments of ${inr(payments)} are left out: they paid earlier bills, not this one.`
          : "What the cards gave back: refunds, reversals and cashback.",
    },
  ];
  if (withCarry)
    cells.push({
      label: r.carried >= 0 ? "Unpaid from last bill" : "In credit from last bill",
      icon: FIGURE_ICONS.carried,
      value: inr(Math.abs(r.carried)),
      tone: r.carried >= 0 ? "bad" : "good",
      detail: r.carriedIn.length ? `from ${r.carriedIn.map((c) => c.label).join(", ")}` : undefined,
      hint: [
        r.carried >= 0
          ? "Part of the previous bill was not paid, so the bank added it to this one."
          : "The previous bill was overpaid, and the credit comes off this one.",
        ...r.carriedIn.map((c) => `${c.label}: ${inr(c.amount)}`),
      ].join("\n"),
    });
  cells.push({
    label: "Transactions",
    icon: FIGURE_ICONS.txns,
    value: String(counts.total),
    tone: "quiet",
    detail: [
      plural(counts.spends, "spend"),
      plural(refundCount, "refund"),
      counts.payments > 0 ? plural(counts.payments, "payment") : "",
    ]
      .filter(Boolean)
      .join(" \u00b7 "),
  });

  return (
    <div
      className="card rise stat-strip is-check"
      style={{ "--n": cells.length } as React.CSSProperties}
      aria-label="How the bill adds up"
    >
      {cells.map((c) => (
        <div key={c.label} className={`stat-cell ${c.lead ? "is-lead" : ""}`} title={c.hint}>
          <p className="stat-cell-label">
            <c.icon size={13} strokeWidth={1.9} aria-hidden />
            <span>{c.label}</span>
          </p>
          <p className={`stat-cell-value tabular ${c.tone ? TONE[c.tone] : ""}`}>{c.value}</p>
          {c.detail && (
            <p
              className={`stat-cell-detail ${
                c.detailTone === "good" ? "text-good" : c.detailTone === "bad" ? "text-bad" : "text-muted"
              }`}
            >
              {c.detail}
            </p>
          )}
          {c.op && (
            <span className="stat-op" role="img" aria-label={c.opLabel}>
              {c.op}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
