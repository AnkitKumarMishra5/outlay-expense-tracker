"use client";

import { useEffect, useMemo, useState } from "react";
import { Coins } from "lucide-react";
import SectionTitle from "./SectionTitle";
import CardThumb from "./CardThumb";
import { getJson } from "@/lib/api";
import { inr } from "@/lib/format";
import { CardRow } from "@/lib/types";

interface Reading {
  cardId: string;
  balance: number;
  earned: number | null;
  unit: "points" | "miles" | "coins" | "cashback";
  asOf: string | null;
}

const UNIT = { points: "pts", miles: "miles", coins: "coins", cashback: "" } as const;

function figure(n: number, unit: Reading["unit"]) {
  return unit === "cashback" ? inr(n) : `${Math.round(n).toLocaleString("en-IN")} ${UNIT[unit]}`;
}

function asOfLabel(iso: string | null) {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** The points, miles and coins each card holds, as its latest statement printed them, largest first. */
export default function PointsHeld({ cards }: { cards: CardRow[] }) {
  const [readings, setReadings] = useState<Reading[] | null>(null);

  useEffect(() => {
    getJson<{ points: Reading[] }>("/api/rewards/points").then((d) => setReadings(d?.points ?? []));
  }, []);

  const rows = useMemo(() => {
    if (!readings) return [];
    const byCard = new Map(readings.map((r) => [r.cardId, r]));
    return cards.flatMap((c) => {
      const r = byCard.get(c.id);
      return r ? [{ card: c, r }] : [];
    }).sort((a, b) => b.r.balance - a.r.balance);
  }, [cards, readings]);

  const totals = useMemo(() => {
    const t = new Map<Reading["unit"], number>();
    for (const { r } of rows) t.set(r.unit, (t.get(r.unit) ?? 0) + r.balance);
    return [...t.entries()];
  }, [rows]);

  if (!readings) return <div className="shimmer h-40 w-full" />;

  return (
    <section className="card p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <SectionTitle icon={Coins}>Points you hold</SectionTitle>
        {totals.map(([unit, n]) => (
          <span key={unit} className="reward-pill tabular" title={`Total ${UNIT[unit]} across your cards`}>
            {figure(n, unit)} total
          </span>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-muted">
          Points balances show here once a statement that prints its rewards summary is imported.
        </p>
      ) : (
        <ul className="points-list mt-3">
          {rows.map(({ card, r }) => (
            <li key={card.id}>
              <CardThumb bankId={card.bank_id} label={card.card_label} width={34} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{card.card_label}</span>
                <span className="block text-[11px] text-muted">
                  {r.earned ? `+${figure(r.earned, r.unit)} last statement · ` : ""}
                  {asOfLabel(r.asOf) && `as on ${asOfLabel(r.asOf)}`}
                </span>
              </span>
              <span className="tabular text-sm font-semibold">{figure(r.balance, r.unit)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
