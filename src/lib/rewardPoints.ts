/**
 * Reads the rewards summary a statement prints: the points, miles, coins or cashback the card holds at its close, and
 * what this statement earned. Some statements print only what was earned, since it is paid out at once or kept in
 * another account; then there is no balance. Issuers print the summary as a ledger (opening, earned, spent, closing),
 * as a grid of headings over figures, or as labels beside their figures.
 */

export type RewardUnit = "points" | "miles" | "coins" | "cashback";

export interface RewardReading {
  balance?: number;
  earned?: number;
  unit: RewardUnit;
}

const SECTION =
  /reward points?|rewards? (?:summary|balance)|points? (?:summary|balance)|(?:total )?points earned|edge reward|edge (?:reward )?points|edge miles|air ?miles|neu ?coins|cash ?back (?:summary|details|earned|balance)|^earnings$|loyalty points|membership rewards|travel (?:points|credits)/i;
const CLOSING = /closing|available|redeemable|total (?:reward )?points|balance/i;
const EARNED = /earned|accrued|credited/i;
const NOT_BALANCE = /opening|previous|brought forward|redeemed|expired|lapsed|adjusted|limit|due|amount/i;
/** A section heading sits on a short line; a longer one is a sentence that only mentions rewards. */
const HEADING_MAX = 60;
/** Lines of prose, numbered notes and figures in percent or days are never read as a figure. */
const isProse = (line: string) => line.length > 70 || /^\d+\.\s/.test(line) || /\d\s*(?:%|days?\b)/i.test(line);

const DATE = /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{1,2}[\s-]?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,-]*\d{2,4}\b/gi;

/** Whole or decimal figures on a line, dates and masked card numbers left out. */
function figuresOn(line: string): number[] {
  const clean = line.replace(DATE, " ").replace(/[x*•]{2,}[\s-]*\d+/gi, " ");
  return (clean.match(/(?<![\w.])\d{1,3}(?:,\d{2,3})+(?:\.\d+)?(?![\w])|(?<![\w.,])\d+(?:\.\d+)?(?![\w,])/g) ?? []).map((s) =>
    Number(s.replace(/,/g, ""))
  );
}

const cellsOf = (line: string) => line.split(/\s{2,}|\t|\|/).map((c) => c.trim()).filter(Boolean);
/** A line made only of figures, one per cell. */
const figureRow = (line: string) => {
  const values = figuresOn(line);
  return values.length && cellsOf(line).length === values.length ? values : null;
};

/**
 * A ledger row anywhere in the text: an opening balance and what was earned, then what was spent or lapsed and,
 * when printed, the closing balance, over one row of figures. Label lines may sit between the headings and the
 * figures. The closing balance must equal opening plus earned less spent; when no heading names it, it is worked
 * out and checked against a lone figure printed just below, if there is one.
 */
function fromLedger(lines: string[]): RewardReading | null {
  for (let i = 0; i < lines.length - 1; i++) {
    const heads = cellsOf(lines[i]);
    if (heads.length < 3 || !heads.every((h) => /[a-z]{3}/i.test(h))) continue;
    const at = (re: RegExp, not?: RegExp) => heads.findIndex((h) => re.test(h) && !(not && not.test(h)));
    const o = at(/opening|previous|brought forward/i);
    const e = at(/earned|accrued|feature|bonus/i, /opening|closing/i);
    if (o === -1 || e === -1) continue;
    const c = at(/closing/i);
    const out = [at(/redeemed|disbursed/i), at(/lapsed|expired|adjusted|forfeit/i)].filter((k) => k !== -1);
    for (let j = i + 1; j <= Math.min(i + 4, lines.length - 1); j++) {
      const values = figureRow(lines[j]);
      if (!values) {
        if (figuresOn(lines[j]).length) break;
        continue;
      }
      if (values.length < heads.length) break;
      const worked = values[o] + values[e] - out.reduce((sum, k) => sum + values[k], 0);
      let balance: number;
      if (c !== -1) {
        if (Math.abs(worked - values[c]) > 0.01) break;
        balance = values[c];
      } else {
        const below = j + 1 < lines.length ? figureRow(lines[j + 1]) : null;
        if (below && (below.length !== 1 || Math.abs(below[0] - worked) > 0.01)) break;
        balance = worked;
      }
      const near = lines.slice(Math.max(0, i - 3), j + 1).join(" ");
      return { balance, earned: values[e], unit: unitOf(near.match(/cash ?back|miles|coins/i)?.[0] ?? "") };
    }
  }
  return null;
}

function unitOf(heading: string): RewardUnit {
  if (/cash ?back|^earnings$/i.test(heading)) return "cashback";
  if (/miles/i.test(heading)) return "miles";
  if (/coins/i.test(heading)) return "coins";
  return "points";
}

/** Headings over a row with as many figures: the figure under each heading. */
function fromGrid(lines: string[]): { balance?: number; earned?: number } {
  for (let i = 0; i < lines.length - 1; i++) {
    const heads = cellsOf(lines[i]);
    // A heading may carry a number of its own, such as "Expiring in 30 days".
    if (heads.length < 2 || !heads.every((h) => /[a-z]{3}/i.test(h))) continue;
    for (let j = i + 1; j <= Math.min(i + 3, lines.length - 1); j++) {
      const values = figuresOn(lines[j]);
      if (!values.length) {
        // A heading that wraps onto a second line joins the cells above it.
        const more = cellsOf(lines[j]);
        if (more.length === heads.length) heads.forEach((h, k) => (heads[k] = `${h} ${more[k]}`));
        continue;
      }
      if (values.length < heads.length || cellsOf(lines[j]).length !== values.length) break;
      const at = (re: RegExp, not?: RegExp) => heads.findIndex((h) => re.test(h) && !(not && not.test(h)));
      const b = at(CLOSING, NOT_BALANCE);
      const e = at(EARNED);
      if (b === -1 && e === -1) break;
      // More figures than headings means a heading sat on a line of its own. The
      // figures are read left to right only when the balance then adds up.
      if (values.length > heads.length) {
        const o = at(/opening|previous|brought forward/i);
        const out = [at(/redeemed|disbursed/i), at(/lapsed|expired|adjusted/i)];
        if (b === -1 || e === -1 || o === -1) break;
        const spent = out.reduce((sum, k) => sum + (k === -1 ? 0 : values[k]), 0);
        if (Math.abs(values[o] + values[e] - spent - values[b]) > 0.01) break;
      }
      return { balance: b === -1 ? undefined : values[b], earned: e === -1 ? undefined : values[e] };
    }
  }
  return {};
}

/**
 * A label with its figure: on the same line ("Closing balance : 12,450"), or, when an earned label stands alone, a
 * lone figure on the line above or the first row of figures a few lines below.
 */
function fromLabels(lines: string[], start: number, end: number): { balance?: number; earned?: number } {
  const out: { balance?: number; earned?: number } = {};
  for (let i = start; i < end; i++) {
    const line = lines[i];
    if (isProse(line)) continue;
    let figures = figuresOn(line);
    // Only an earned label borrows a figure; a lone "balance" may head a column paid out elsewhere.
    if (!figures.length && EARNED.test(line)) {
      const above = i > 0 ? figureRow(lines[i - 1]) : null;
      if (above?.length === 1) figures = above;
      else
        for (let j = i + 1; j <= Math.min(i + 5, lines.length - 1); j++) {
          const row = isProse(lines[j]) ? null : figureRow(lines[j]);
          if (row) {
            figures = [row[0]];
            break;
          }
        }
    }
    if (figures.length !== 1) continue;
    if (out.balance === undefined && CLOSING.test(line) && !NOT_BALANCE.test(line) && !EARNED.test(line)) out.balance = figures[0];
    else if (out.earned === undefined && EARNED.test(line) && !/opening|redeemed/i.test(line)) out.earned = figures[0];
  }
  return out;
}

/** "Balance as on" headings over a figure followed by its date, such as "157  08-12-2026". */
function fromBalanceAsOn(lines: string[], start: number): number | undefined {
  if (!/balance as/i.test(lines[start])) return undefined;
  for (let j = start + 1; j <= Math.min(start + 5, lines.length - 1); j++) {
    const m = lines[j].match(/^(\d[\d,]*(?:\.\d+)?)\s+\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b/);
    if (m) return Number(m[1].replace(/,/g, ""));
  }
  return undefined;
}

/** In a cashback summary listing each credit, the "Total" row is what this statement earned. */
function cashbackTotal(lines: string[], start: number, end: number): number | undefined {
  for (let i = start + 1; i < end; i++) {
    if (!/^total\b/i.test(lines[i])) continue;
    const figures = figuresOn(lines[i]);
    if (figures.length === 1) return figures[0];
  }
  return undefined;
}

const sane = (n: number | undefined) => (n !== undefined && n >= 0 && n <= 10_000_000 ? n : undefined);

export function readRewards(text: string): RewardReading | null {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const ledger = fromLedger(lines);
  if (ledger && sane(ledger.balance) !== undefined) return { ...ledger, earned: sane(ledger.earned) };
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].length > HEADING_MAX) continue;
    const heading = lines[i].match(SECTION);
    if (!heading) continue;
    const end = Math.min(lines.length, i + 12);
    const unit = unitOf(heading[0]);
    const grid = fromGrid(lines.slice(i, end));
    const labels = fromLabels(lines, i, end);
    const balance = sane(grid.balance ?? fromBalanceAsOn(lines, i) ?? labels.balance);
    const earned = sane(grid.earned ?? labels.earned ?? (unit === "cashback" ? cashbackTotal(lines, i, end) : undefined));
    // Nothing earned and no balance is no reading at all.
    if (balance === undefined && !earned) continue;
    return { ...(balance !== undefined ? { balance } : {}), ...(earned !== undefined ? { earned } : {}), unit };
  }
  return null;
}
