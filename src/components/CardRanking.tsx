"use client";

import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Trophy } from "lucide-react";
import SectionTitle from "./SectionTitle";
import CardThumb from "./CardThumb";
import { CardRow, Timeline } from "@/lib/types";
import { inr, monthTitle, shiftMonth } from "@/lib/format";

const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const TOP = 8;
type Span = 3 | 6 | 12;

interface Ranked {
  id: string;
  label: string;
  bankId: string;
  last4: string | null;
  total: number;
  txns: number;
  months: number;
  byMonth: Map<string, number>;
  /** Places gained since the month before the latest; null when the card is new to the list. */
  moved: number | null;
}

/** ₹950, ₹48k, ₹1.2L: short enough to sit inside a month cell. */
function compact(v: number) {
  if (v >= 100000) return `₹${(v / 100000).toFixed(v >= 1000000 ? 0 : 1)}L`;
  if (v >= 1000) return `₹${Math.round(v / 1000)}k`;
  return `₹${Math.round(v)}`;
}

type Row = Timeline["byCardStatementMonth"][number];

/** Cards ordered by spend over some months, biggest first. */
function order(rows: Row[], months: Set<string>) {
  const totals = new Map<string, number>();
  for (const r of rows) if (months.has(r.month)) totals.set(r.card_id, (totals.get(r.card_id) ?? 0) + r.debits);
  return [...totals.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

/**
 * Cards ranked by what they billed over the last few statement months, with a strip of those months that scrolls
 * sideways and opens on the newest. Beside each rank, how far the card moved once the latest month came in.
 */
function CardRanking({ timeline, cards }: { timeline: Timeline | null; cards: CardRow[] }) {
  const [all, setAll] = useState(false);
  const [span, setSpan] = useState<Span>(12);
  const scroller = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);

  const { ranked, months, grand, peak, unused, latest } = useMemo(() => {
    const rows = timeline?.byCardStatementMonth ?? [];
    const seen = rows.map((r) => r.month).sort();
    const latest = seen[seen.length - 1];
    const first = timeline?.firstMonth ?? seen[0];
    const months: string[] = [];
    if (latest) for (let m = latest; months.length < span && (!first || m >= first); m = shiftMonth(m, -1)) months.unshift(m);
    const inWindow = new Set(months);

    const byCard = new Map<string, Ranked>();
    for (const r of rows) {
      if (!inWindow.has(r.month)) continue;
      const card = byCard.get(r.card_id) ?? {
        id: r.card_id, label: r.card_label, bankId: r.bank_id, last4: r.last4, total: 0, txns: 0, months: 0, byMonth: new Map<string, number>(), moved: null,
      };
      card.total += r.debits;
      card.txns += r.txns;
      card.months += 1;
      card.byMonth.set(r.month, (card.byMonth.get(r.month) ?? 0) + r.debits);
      byCard.set(r.card_id, card);
    }
    const ranked = [...byCard.values()].sort((a, b) => b.total - a.total || b.months - a.months || a.label.localeCompare(b.label));

    // Where each card stood before the latest month arrived.
    const before = order(rows, new Set(months.slice(0, -1)));
    if (before.length) {
      ranked.forEach((c, i) => {
        const was = before.indexOf(c.id);
        c.moved = was < 0 ? null : was - i;
      });
    } else ranked.forEach((c) => (c.moved = 0));

    const peak = Math.max(1, ...rows.filter((r) => inWindow.has(r.month)).map((r) => r.debits));
    const unused = cards.filter((c) => !byCard.has(c.id));
    return { ranked, months, grand: ranked.reduce((a, c) => a + c.total, 0), peak, unused, latest };
  }, [timeline, cards, span]);

  // Opens on the newest months; older ones are a scroll to the left.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    el.scrollLeft = el.scrollWidth;
    const check = () => setOverflows(el.scrollWidth > el.clientWidth + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [months, all]);

  const nudge = (dir: -1 | 1) => {
    const el = scroller.current;
    if (el) el.scrollBy({ left: (dir * el.clientWidth) / 1.5, behavior: "smooth" });
  };

  const shown = all ? ranked : ranked.slice(0, TOP);
  const first = timeline?.firstMonth;

  return (
    <div className="card rise min-w-0 p-5 lg:col-span-2" style={{ "--d": "280ms" } as React.CSSProperties}>
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <SectionTitle icon={Trophy}>Card ranking</SectionTitle>
        <select
          value={span}
          onChange={(e) => setSpan(Number(e.target.value) as Span)}
          className="span-select ml-auto"
          aria-label="Months to rank over"
        >
          <option value={3}>Last 3 months</option>
          <option value={6}>Last 6 months</option>
          <option value={12}>Last 12 months</option>
        </select>
      </div>
      <p className="mb-4 text-xs text-muted">
        Ranked by spends over the last {span} months{first ? `, tracked since ${monthTitle(first)}` : ""}. Brackets show how many of
        those months had a statement; arrows show the move once {latest ? monthTitle(latest) : "the latest month"} came in.
      </p>

      {!timeline ? (
        <div className="space-y-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="shimmer h-[44px] w-full" />
          ))}
        </div>
      ) : ranked.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">Upload a statement and your cards will be ranked here.</p>
      ) : (
        <>
          <div className="rank-grid" style={{ "--rows": shown.length } as React.CSSProperties}>
            <div className="rank-col-cards">
              <div className="rank-head" />
              {shown.map((c, i) => (
                <div key={c.id} className="rank-line">
                  <span className="rank-pos">
                    <span className={`rank-no tabular ${i < 3 ? "is-podium" : ""}`}>{i + 1}</span>
                    <Move moved={c.moved} />
                  </span>
                  <CardThumb bankId={c.bankId} label={c.label} width={38} />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium text-ink">{c.label}</span>
                    <span className="block text-[10px] uppercase tracking-wider text-muted tabular">
                      •••• {c.last4 ?? "????"} · {c.txns} txn{c.txns === 1 ? "" : "s"}
                    </span>
                    <span className="block text-[11px] font-semibold text-ink2 tabular sm:hidden">
                      {inr(c.total, 0)} ({c.months})
                    </span>
                  </span>
                </div>
              ))}
            </div>

            <div className="rank-months">
              {overflows && (
                <>
                  <button type="button" className="rank-nudge is-left" onClick={() => nudge(-1)} aria-label="Earlier months">
                    <ChevronLeft size={14} />
                  </button>
                  <button type="button" className="rank-nudge is-right" onClick={() => nudge(1)} aria-label="Later months">
                    <ChevronRight size={14} />
                  </button>
                </>
              )}
              <div className="rank-scroller" ref={scroller} tabIndex={0} aria-label="Spend by month, scroll for earlier months">
                <div className="rank-strip" style={{ "--cols": months.length } as React.CSSProperties}>
                  {months.map((m, i) => {
                    const [y, mo] = m.split("-").map(Number);
                    return (
                      <div key={m} className="rank-head rank-month">
                        {SHORT[mo - 1]}
                        {(i === 0 || mo === 1) && <span className="block text-[9px] opacity-70">{y}</span>}
                      </div>
                    );
                  })}
                  {shown.map((c) =>
                    months.map((m) => {
                      const v = c.byMonth.get(m);
                      const label = `${c.label}, ${monthTitle(m)}: ${v == null ? "no statement" : v > 0 ? inr(v) : "statement, no spend"}`;
                      return (
                        <div key={`${c.id}-${m}`} className="rank-line rank-cell-wrap">
                          <span
                            className={`rank-cell ${v == null ? "is-none" : v === 0 ? "is-zero" : ""}`}
                            style={v ? ({ "--k": 0.18 + 0.82 * Math.sqrt(v / peak) } as React.CSSProperties) : undefined}
                            title={label}
                            aria-label={label}
                            role="img"
                          >
                            {v ? compact(v) : v === 0 ? "–" : ""}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="rank-col-total hidden sm:block">
              <div className="rank-head rank-total-head">Total</div>
              {shown.map((c) => {
                const share = grand > 0 ? (c.total / grand) * 100 : 0;
                return (
                  <div key={c.id} className="rank-line rank-total">
                    <span className="block text-[13px] font-semibold text-ink tabular">{inr(c.total, 0)}</span>
                    <span className="block text-[10px] text-muted tabular">
                      ({c.months}) · {share < 1 && share > 0 ? "<1" : Math.round(share)}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-muted">
            <span className="flex items-center gap-1.5">
              <span className="rank-cell is-key" style={{ "--k": 0.3 } as React.CSSProperties} aria-hidden />
              <span className="rank-cell is-key" style={{ "--k": 1 } as React.CSSProperties} aria-hidden />
              more spend
            </span>
            <span className="flex items-center gap-1.5">
              <span className="rank-cell is-zero is-key" aria-hidden />
              statement, no spend
            </span>
            {ranked.length > TOP && (
              <button type="button" onClick={() => setAll((v) => !v)} className="ml-auto text-xs text-accent hover:underline">
                {all ? "Show top 8" : `Show all ${ranked.length}`}
              </button>
            )}
          </div>

          {unused.length > 0 && (
            <p className="mt-3 text-xs text-muted">
              <span className="text-ink2">No statements in these months:</span> {unused.map((c) => c.card_label).join(", ")}
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** Up in green, down in red, by how many places; NEW for a card that first showed up in the latest month. */
function Move({ moved }: { moved: number | null }) {
  if (moved === null) return <span className="rank-move is-new" title="New this month">NEW</span>;
  if (moved === 0) return <span className="rank-move" aria-hidden />;
  const up = moved > 0;
  return (
    <span className={`rank-move ${up ? "is-up" : "is-down"}`} title={`${up ? "Up" : "Down"} ${Math.abs(moved)} since last month`}>
      {up ? "▲" : "▼"}
      {Math.abs(moved)}
    </span>
  );
}

export default memo(CardRanking);
