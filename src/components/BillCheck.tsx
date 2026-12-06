import { inr } from "@/lib/format";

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
  value: string;
  detail?: string;
  detailTone?: "good" | "bad";
  tone?: "spend" | "good" | "bad" | "accent";
  op?: string;
  opLabel?: string;
  hint?: string;
  lead?: boolean;
}

const TONE = { spend: "stat-spend", good: "text-good", bad: "text-bad", accent: "stat-accent" } as const;

/**
 * The rows of the statements in view, added up the way the bank built the bill,
 * set against the amount the bank printed.
 */
export default function BillCheck({ r, spends, payments }: { r: BillCheckData; spends: number; payments: number }) {
  const withCarry = !r.matchesAlone;
  const total = withCarry ? r.withCarried : r.net;
  const matches = withCarry ? r.off < r.slack : true;
  const gap = Math.abs(total - r.printed);
  const roundingNote = r.single
    ? "This bank prints its bill in whole rupees, so the rows differ by paise."
    : `${r.rounders.join(", ")} print${r.rounders.length === 1 ? "s" : ""} the bill in whole rupees, so the rows differ by paise.`;

  const cells: Cell[] = [
    {
      label: "Spends",
      value: inr(spends, 2),
      tone: "spend",
      op: "−",
      opLabel: "minus",
      hint: "Every charge on these statements, fees included.",
    },
    {
      label: "Refunds & cashbacks",
      value: inr(r.refunds, 2),
      tone: r.refunds > 0 ? "good" : undefined,
      detail: payments > 0 ? `excl. ${inr(payments)} payments` : undefined,
      op: withCarry ? (r.carried >= 0 ? "+" : "−") : "=",
      opLabel: withCarry ? (r.carried >= 0 ? "plus" : "minus") : "equals",
      hint:
        payments > 0
          ? `What the cards gave back. Card payments of ${inr(payments, 2)} are left out: they paid earlier bills, not this one.`
          : "What the cards gave back: refunds, reversals and cashback.",
    },
  ];
  if (withCarry)
    cells.push({
      label: r.carried >= 0 ? "Unpaid from last bill" : "In credit from last bill",
      value: inr(Math.abs(r.carried), 2),
      tone: r.carried >= 0 ? "bad" : "good",
      detail: r.carriedIn.length ? `from ${r.carriedIn.map((c) => c.label).join(", ")}` : undefined,
      op: "=",
      opLabel: "equals",
      hint: [
        r.carried >= 0
          ? "Part of the previous bill was not paid, so the bank added it to this one."
          : "The previous bill was overpaid, and the credit comes off this one.",
        ...r.carriedIn.map((c) => `${c.label}: ${inr(c.amount, 2)}`),
      ].join("\n"),
    });
  cells.push({
    label: r.single ? "Statement due" : "Statements due",
    value: r.printedText,
    tone: "accent",
    lead: true,
    detail: matches
      ? r.roundingGap && gap >= 0.005
        ? `✓ matches, ${inr(gap, 2)} rounding`
        : "✓ matches the rows"
      : `✗ rows are off by ${inr(r.off, 2)}`,
    detailTone: matches ? "good" : "bad",
    hint: matches
      ? `The rows add up to ${inr(total, 2)}.${r.roundingGap ? ` ${roundingNote}` : ""}`
      : `The rows add up to ${inr(total, 2)}. A transaction may be missing or read wrongly.`,
  });

  return (
    <div
      className="card rise stat-strip is-check"
      style={{ "--n": cells.length } as React.CSSProperties}
      aria-label="How the bill adds up"
    >
      {cells.map((c) => (
        <div key={c.label} className={`stat-cell ${c.lead ? "is-lead" : ""}`} title={c.hint}>
          <p className="stat-cell-label">{c.label}</p>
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
