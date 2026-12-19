import { Check, ParsedStatement } from "./types";
import { FEE_RE, INTEREST_RE } from "./categories";

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(n);

export interface PriorStatementInfo {
  periodEnd: string | null;
  periodStart: string | null;
  statementDate?: string | null;
  dueDate?: string | null;
  totalDue?: number | null;
}

export interface StatementIdentity {
  periodStart?: string | null;
  periodEnd?: string | null;
  statementDate?: string | null;
  dueDate?: string | null;
  totalDue?: number | null;
}

/**
 * Whether two readings are the same bill. The period decides when both print
 * one; otherwise the statement date; otherwise the due date and its amount.
 * The save route refuses a second copy by the same rule, so a duplicate is
 * flagged while reading for exactly the cases saving would stop.
 */
export function sameStatement(a: StatementIdentity, b: StatementIdentity): boolean {
  if (a.periodEnd && b.periodEnd) return a.periodEnd === b.periodEnd && (a.periodStart ?? null) === (b.periodStart ?? null);
  if (a.statementDate && b.statementDate) return a.statementDate === b.statementDate;
  if (a.dueDate && b.dueDate) return a.dueDate === b.dueDate && Math.abs((a.totalDue ?? 0) - (b.totalDue ?? 0)) < 0.01;
  return false;
}

/** Check id to the detail that was reviewed, so a finding that changes asks again. */
export type ReviewedChecks = Record<string, string>;

export function parseReviewed(json: string | null | undefined): ReviewedChecks {
  try {
    const v = JSON.parse(json || "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

export function withReviewed(checks: Check[], reviewed: ReviewedChecks): Check[] {
  return checks.map((c) => (c.status !== "pass" && reviewed[c.id] === c.detail ? { ...c, reviewed: true } : c));
}

/**
 * @param paidAt ISO timestamp when the bill was settled, when it has been.
 *   A settled bill is not overdue, so the due check reports that instead.
 */
/**
 * @param feeType The yearly fee the cardholder marked the card with, so a fee charged on a lifetime free card is
 *   called out on its own.
 */
export function runChecks(
  parsed: ParsedStatement,
  priors: PriorStatementInfo[],
  paidAt?: string | null,
  feeType?: "paid" | "ltf" | null,
): Check[] {
  const { transactions: txns, summary } = parsed;
  const checks: Check[] = [];
  const debits = txns.filter((t) => t.type === "debit");
  const credits = txns.filter((t) => t.type === "credit");
  const sum = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 100) / 100;
  const totalDebits = sum(debits.map((t) => t.amount));
  const totalCredits = sum(credits.map((t) => t.amount));

  checks.push(
    txns.length > 0
      ? {
          id: "extraction", label: "Transactions extracted", status: "pass",
          detail: `${txns.length} transactions (${debits.length} debits, ${credits.length} credits) via the ${parsed.parser} parser.`,
        }
      : { id: "extraction", label: "Transactions extracted", status: "fail", detail: "No transactions could be read from this PDF." }
  );

  for (const [id, label, computed, stated] of [
    ["debit-tally", "Debits tally with statement total", totalDebits, summary.statedDebits],
    ["credit-tally", "Credits tally with statement total", totalCredits, summary.statedCredits],
  ] as const) {
    if (stated === undefined) {
      checks.push({ id, label, status: "warn", detail: `Computed ${inr(computed)}. No printed total was found on the statement to verify against.` });
    } else if (Math.abs(computed - stated) < 1) {
      checks.push({ id, label, status: "pass", detail: `Computed ${inr(computed)} matches the printed total ${inr(stated)}.` });
    } else {
      checks.push({ id, label, status: "fail", detail: `Computed ${inr(computed)} vs printed ${inr(stated)}, a difference of ${inr(Math.abs(computed - stated))}. Rows may be missing or misread.` });
    }
  }

  // The statement's own arithmetic. If the figures read off the summary do not
  // add up to the due it printed, one of them was misread, however well the
  // rows tally.
  // When the statement prints no spends or credits totals, the rows themselves
  // stand in, so a pass proves no transaction was dropped or misread.
  const { previousBalance: prev, totalDue: due } = summary;
  const fromRows = summary.statedDebits === undefined || summary.statedCredits === undefined;
  const sd = summary.statedDebits ?? totalDebits;
  const sc = summary.statedCredits ?? totalCredits;
  if (prev !== undefined && due !== undefined) {
    const expected = Math.round((prev - sc + sd) * 100) / 100;
    const sumText = `Previous balance ${inr(prev)} − credits ${inr(sc)} + spends ${inr(sd)} = ${inr(expected)}`;
    checks.push(
      Math.abs(expected - due) < 1
        ? {
            id: "balance",
            label: "Balance adds up",
            status: "pass",
            detail:
              Math.abs(expected - due) < 0.01
                ? `${sumText}, the total due printed.`
                : `${sumText}, which matches the ${inr(due)} printed once rounded to the rupee.`,
          }
        : {
            id: "balance",
            label: "Balance adds up",
            status: "fail",
            detail: `${sumText}, but the statement says ${inr(due)} is due. ${fromRows ? "A transaction may be missing or misread." : "A summary figure was misread."}`,
          }
    );
  }

  const fees = txns.filter((t) => t.type === "debit" && FEE_RE.test(t.description));
  checks.push(
    fees.length
      ? { id: "fees", label: "Fee charges", status: "warn", detail: `${fees.length} fee(s) detected totalling ${inr(sum(fees.map((f) => f.amount)))}: ${fees.map((f) => `${f.description} (${inr(f.amount)})`).join("; ")}. Banks often reverse annual and joining fees on request or on crossing a spend milestone.` }
      : { id: "fees", label: "Fee charges", status: "pass", detail: "No annual, joining, renewal, late or over-limit fees found." }
  );
  const yearly = fees.filter((t) => /annual|joining|membership|renewal/i.test(t.description));
  if (feeType === "ltf" && yearly.length) {
    checks.push({
      id: "ltf-fee",
      label: "Yearly fee on a lifetime free card",
      status: "fail",
      detail: `This card is marked lifetime free, yet ${inr(sum(yearly.map((t) => t.amount)))} was charged as ${yearly.map((t) => t.description).join("; ")}. Ask the bank to reverse it along with the GST on it, or change the card to Paid if its terms have changed.`,
    });
  }

  const interest = txns.filter(
    (t) =>
      t.type === "debit" &&
      INTEREST_RE.test(t.description) &&
      !FEE_RE.test(t.description) &&
      !/\bemi\b|equated monthly|\binstal?lment\b/i.test(t.description)
  );
  checks.push(
    interest.length
      ? { id: "interest", label: "Interest / finance charges", status: "warn", detail: `${inr(sum(interest.map((t) => t.amount)))} charged as interest, which indicates the previous statement was not paid in full. Revolving credit card debt typically costs 36 to 48% APR.` }
      : { id: "interest", label: "Interest / finance charges", status: "pass", detail: "No revolving interest on this statement, so the previous bill was cleared in full by its due date." }
  );

  const gst = txns.filter((t) => t.type === "debit" && /\bgst|igst|cgst|sgst\b/i.test(t.description));
  if (gst.length)
    checks.push({ id: "gst", label: "GST on charges", status: "warn", detail: `${inr(sum(gst.map((t) => t.amount)))} of GST levied on fees or interest. If the underlying fee is reversed, request reversal of the GST as well.` });

  // Only charges count: two refunds of the same amount on one day are routine.
  const seen = new Map<string, { label: string; date: string; amount: number; count: number }>();
  for (const t of txns) {
    if (t.type !== "debit") continue;
    const k = `${t.date}|${t.description.toLowerCase()}|${t.amount}`;
    const hit = seen.get(k);
    if (hit) hit.count++;
    else seen.set(k, { label: t.description, date: t.date, amount: t.amount, count: 1 });
  }
  const dupes = [...seen.values()].filter((d) => d.count > 1);
  const extra = sum(dupes.map((d) => d.amount * (d.count - 1)));
  checks.push(
    dupes.length
      ? {
          id: "duplicates",
          label: "Duplicate charges",
          status: "warn",
          detail: `${dupes.length === 1 ? "1 charge appears" : `${dupes.length} charges appear`} more than once on the same day, ${inr(extra).replace(/\.00$/, "")} in repeats. A repeated charge may be a double swipe and can be disputed.`,
          items: dupes,
        }
      : { id: "duplicates", label: "Duplicate charges", status: "pass", detail: "No charge appears twice on the same day." }
  );

  const cash = txns.filter((t) => /cash advance|atm wdl|atm withdrawal/i.test(t.description));
  if (cash.length)
    checks.push({ id: "cash", label: "Cash advances", status: "warn", detail: `${cash.length} cash advance(s). Cash advances accrue interest from the transaction date and carry a fee.` });

  const intl = txns.filter((t) => t.isInternational);
  if (intl.length)
    checks.push({ id: "intl", label: "International spend", status: "warn", detail: `${intl.length} foreign-currency transaction(s) totalling ${inr(sum(intl.map((t) => t.amount)))}. Check the forex markup (typically about 3.5%) and the GST applied on it.` });

  if (summary.dueDate && summary.totalDue !== undefined && summary.totalDue <= 0) {
    // A statement can close in the cardholder's favour. Nothing is owed then,
    // and a due date on it is not a deadline.
    checks.push({
      id: "due", label: "Payment due", status: "pass",
      detail: summary.totalDue < 0 ? `Nothing to pay. The card is ${inr(-summary.totalDue)} in credit.` : "Nothing to pay this cycle.",
    });
  } else if (summary.dueDate) {
    const todayIst = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
    const days = Math.round((Date.parse(summary.dueDate) - Date.parse(todayIst)) / 86_400_000);
    const paise = summary.totalDue !== undefined ? Math.round(summary.totalDue * 100) % 100 : 0;
    const paiseNote =
      paise > 0
        ? ` Ends in ${String(paise).padStart(2, "0")} paise: round up, never down, as some issuers treat a short payment as unpaid.`
        : "";

    const amount = summary.totalDue !== undefined ? inr(summary.totalDue) : "The amount";
    checks.push(
      paidAt
        ? {
            id: "due", label: "Payment due", status: "pass",
            detail: `Settled. ${amount} was due by ${summary.dueDate}.`,
          }
        : {
            id: "due", label: "Payment due", status: days < 0 ? "warn" : "pass",
            detail: days < 0
              ? `Due date ${summary.dueDate} has passed. Total due was ${summary.totalDue !== undefined ? inr(summary.totalDue) : "unknown"}.${paiseNote}`
              : `${amount} due by ${summary.dueDate} (${days === 0 ? "today" : days === 1 ? "tomorrow" : `${days} days away`}). Pay the total due, not the minimum.${paiseNote}`,
          }
    );
  }

  if (summary.periodStart && priors.length) {
    const prevEnd = priors
      .map((p) => p.periodEnd)
      .filter((d): d is string => !!d && d < summary.periodStart!)
      .sort()
      .pop();
    if (prevEnd) {
      const gap = Math.round((new Date(summary.periodStart).getTime() - new Date(prevEnd).getTime()) / 86_400_000);
      checks.push(
        gap > 5
          ? { id: "continuity", label: "Statement continuity", status: "warn", detail: `${gap}-day gap since the previous saved statement (ended ${prevEnd}). A statement in between may be missing.` }
          : { id: "continuity", label: "Statement continuity", status: "pass", detail: `Follows on from the previous statement (ended ${prevEnd}).` }
      );
    }
  }
  if (priors.some((p) => sameStatement(summary, p))) {
    const which = summary.periodEnd
      ? `ending ${summary.periodEnd}`
      : summary.statementDate
        ? `dated ${summary.statementDate}`
        : `due ${summary.dueDate}`;
    checks.push({ id: "already-saved", label: "Duplicate statement", status: "fail", detail: `A statement ${which} is already saved for this card. Saving it again would double-count.` });
  }

  return checks;
}
