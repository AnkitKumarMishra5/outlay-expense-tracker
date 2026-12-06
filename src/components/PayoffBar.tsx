"use client";

import { useEffect, useState } from "react";
import { CircleCheck, Clock, PartyPopper, TriangleAlert } from "lucide-react";
import CountUp from "./CountUp";
import { inr } from "@/lib/format";

export interface PayoffBill {
  id: string;
  label: string;
  amount: number;
  settled: boolean;
  overdue: boolean;
}

type State = "settled" | "overdue" | "upcoming";
const stateOf = (b: PayoffBill): State => (b.settled ? "settled" : b.overdue ? "overdue" : "upcoming");

/**
 * Where this cycle's bills stand, as one bar: paid fills it, what is overdue
 * follows straight after, and the rest of the track is still to come.
 */
export default function PayoffBar({ bills, period = "this cycle" }: { bills: PayoffBill[]; period?: string }) {
  // Starts empty and fills on the next frame, so the bar grows into place.
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const priced = bills.filter((b) => b.amount > 0);
  const billed = priced.reduce((a, b) => a + b.amount, 0);
  if (!priced.length || billed <= 0) return null;

  const groups = (["settled", "overdue", "upcoming"] as const).map((state) => {
    const list = priced.filter((b) => stateOf(b) === state);
    return { state, count: list.length, amount: list.reduce((a, b) => a + b.amount, 0) };
  });
  const [paid, late, upcoming] = groups;
  const pct = (paid.amount / billed) * 100;
  const allClear = paid.count === priced.length;
  const toGo = billed - paid.amount;

  return (
    <div className={`pbar ${allClear ? "is-done" : ""}`}>
      <div className="pbar-head">
        <p className="pbar-pct tabular">
          <CountUp value={pct} format={(n) => `${Math.floor(n)}%`} duration={900} />
          <span className="pbar-pct-word">{allClear ? "paid" : "paid so far"}</span>
        </p>
        <p className="pbar-togo">
          {allClear ? (
            <span className="inline-flex items-center gap-1.5 text-good">
              <PartyPopper size={15} strokeWidth={1.9} aria-hidden />
              Every bill settled {period}
            </span>
          ) : (
            <>
              <span className="tabular text-ink">{inr(toGo)}</span> to go
              <span className="text-muted"> · {priced.length - paid.count} of {priced.length} bills</span>
            </>
          )}
        </p>
      </div>

      <div
        className="pbar-track"
        role="img"
        aria-label={`${Math.floor(pct)}% paid: ${paid.count} of ${priced.length} bills settled, ${inr(toGo)} still to pay`}
      >
        <span
          className="pbar-fill"
          style={{ width: shown ? `${Math.max(pct, paid.amount > 0 ? 2 : 0)}%` : 0 }}
          title={`Settled · ${inr(paid.amount)}`}
        >
          <span className="pbar-shine" aria-hidden />
        </span>
        {late.amount > 0 && (
          <span
            className="pbar-late"
            style={{ width: shown ? `${(late.amount / billed) * 100}%` : 0 }}
            title={`Overdue · ${inr(late.amount)}`}
          />
        )}
        {upcoming.amount > 0 && (
          <span
            className={`pbar-due ${late.amount > 0 ? "" : "is-first"}`}
            style={{ width: shown ? `${(upcoming.amount / billed) * 100}%` : 0 }}
            title={`Due soon · ${inr(upcoming.amount)}`}
          />
        )}
      </div>

      <ul className="pbar-legend">
        {paid.count > 0 && (
          <li className="text-good">
            <CircleCheck size={13} strokeWidth={2} aria-hidden />
            {paid.count} settled <span className="tabular text-ink2">{inr(paid.amount)}</span>
          </li>
        )}
        {late.count > 0 && (
          <li className="text-bad">
            <TriangleAlert size={13} strokeWidth={2} aria-hidden />
            {late.count} overdue <span className="tabular text-ink2">{inr(late.amount)}</span>
          </li>
        )}
        {upcoming.count > 0 && (
          <li className="text-warn">
            <Clock size={13} strokeWidth={2} aria-hidden />
            {upcoming.count} due soon <span className="tabular text-ink2">{inr(upcoming.amount)}</span>
          </li>
        )}
      </ul>
    </div>
  );
}
