"use client";

import { Reorder, useDragControls } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import BankBadge from "./BankBadge";
import CreditCard from "./CreditCard";
import SegmentedControl from "./SegmentedControl";
import { bankById } from "@/lib/banks";
import { play } from "@/lib/sound";
import { CardRow } from "@/lib/types";

type View = "order" | "bank";

/** How much of each card shows above the one stacked on it: enough for the issuer and product name. */
const PEEK = 54;

const matches = (c: CardRow, q: string) =>
  !q || c.card_label.toLowerCase().includes(q) || c.bank_name.toLowerCase().includes(q) || (c.last4 ?? "").includes(q);

/**
 * The cardholder's cards as a wallet: real cards stacked so each shows its top edge, opening one at a time to show
 * its details. In their own order they can be dragged by the grip, or moved with the arrow keys on it; grouped by
 * bank, each issuer gets a pocket of its own, in the same order.
 */
export default function CardWallet({
  cards,
  query,
  onArrange,
  onSave,
  details,
}: {
  cards: CardRow[];
  query: string;
  onArrange: (next: CardRow[]) => void;
  onSave: (next: CardRow[]) => void;
  details: (card: CardRow) => React.ReactNode;
}) {
  const [view, setView] = useState<View>("order");
  const [bank, setBank] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const q = query.trim().toLowerCase();

  // Banks in the order their first card appears in the cardholder's own order, and each bank's cards in that order too.
  const banks = useMemo(() => {
    const byBank = new Map<string, CardRow[]>();
    for (const c of cards) byBank.set(c.bank_id, [...(byBank.get(c.bank_id) ?? []), c]);
    return [...byBank.entries()].map(([id, list]) => ({ id, name: list[0].bank_name || bankById(id).name, cards: list }));
  }, [cards]);

  const shown = cards.filter((c) => matches(c, q) && (!bank || c.bank_id === bank));
  const canDrag = view === "order" && !q && !bank && cards.length > 1;

  const toggle = (id: string) => {
    play("select");
    setOpen((o) => (o === id ? null : id));
  };

  const paid = cards.filter((c) => c.fee_type === "paid").length;
  const ltf = cards.filter((c) => c.fee_type === "ltf").length;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="text-sm text-ink2">
          <span className="font-semibold tabular text-ink">{cards.length}</span> {cards.length === 1 ? "card" : "cards"}
          <span className="text-muted"> · </span>
          <span className="font-semibold tabular text-ink">{banks.length}</span> {banks.length === 1 ? "bank" : "banks"}
        </p>
        {(paid > 0 || ltf > 0) && (
          <p className="flex items-center gap-1.5" aria-label={`${paid} paid, ${ltf} lifetime free`}>
            {paid > 0 && <span className="fee-count is-paid tabular">{paid} Paid</span>}
            {ltf > 0 && <span className="fee-count is-ltf tabular">{ltf} LTF</span>}
          </p>
        )}
        {cards.length > 1 && (
          <div className="ml-auto">
            <SegmentedControl
              options={[
                { value: "order", label: "My order" },
                { value: "bank", label: "By bank" },
              ]}
              value={view}
              onChange={(v) => {
                setView(v);
                setOpen(null);
              }}
            />
          </div>
        )}
      </div>

      {banks.length > 1 && (
        <div className="wallet-banks mb-4" role="group" aria-label="Filter by bank">
          {banks.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setBank((cur) => (cur === b.id ? null : b.id))}
              aria-pressed={bank === b.id}
              title={bank === b.id ? "Show every bank" : `Show only ${b.name}`}
              className={`cat-chip ${bank && bank !== b.id ? "is-off" : ""}`}
            >
              <BankBadge bankId={b.id} size={18} />
              {b.name}
              <span className="tabular text-muted">{b.cards.length}</span>
            </button>
          ))}
        </div>
      )}

      {canDrag && <p className="mb-3 text-xs text-muted">Drag a card by its grip to arrange them. Every list of cards follows this order.</p>}

      {view === "order" ? (
        canDrag ? (
          <DragStack cards={cards} open={open} onToggle={toggle} onArrange={onArrange} onSave={onSave} details={details} />
        ) : (
          <Stack cards={shown} open={open} onToggle={toggle} details={details} rankOf={(id) => cards.findIndex((c) => c.id === id) + 1} />
        )
      ) : (
        <div className="wallet-stack space-y-4">
          {banks
            .map((b) => ({ ...b, cards: b.cards.filter((c) => matches(c, q) && (!bank || c.bank_id === bank)) }))
            .filter((b) => b.cards.length)
            .map((b) => (
              <section key={b.id} className="wallet-pocket" aria-label={`${b.name}, ${b.cards.length} ${b.cards.length === 1 ? "card" : "cards"}`}>
                <h3 className="mb-3 flex items-center gap-2 text-sm text-ink2">
                  <BankBadge bankId={b.id} size={22} />
                  <span className="min-w-0 truncate">{b.name}</span>
                  <span className="wallet-count tabular">{b.cards.length}</span>
                </h3>
                <Stack cards={b.cards} open={open} onToggle={toggle} details={details} />
              </section>
            ))}
        </div>
      )}
      {cards.length > 0 && shown.length === 0 && <p className="text-sm text-muted">No cards match “{query}”.</p>}
    </div>
  );
}

/** The face of one card in a stack, and its details once opened. */
function Slot({
  card,
  last,
  open,
  onToggle,
  details,
}: {
  card: CardRow;
  last: boolean;
  open: boolean;
  onToggle: () => void;
  details: (card: CardRow) => React.ReactNode;
}) {
  const full = open || last;
  return (
    <div className={`wallet-slot ${full ? "" : "is-peek"}`} style={full ? undefined : { height: PEEK }} data-tilt-zone={open || undefined}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-label={`${card.card_label}${card.last4 ? ` ending ${card.last4}` : ""}, ${card.bank_name}`}
        className="wallet-card"
      >
        <CreditCard bankId={card.bank_id} label={card.card_label} last4={card.last4} tilt={open} />
      </button>
      <FeeBadge type={card.fee_type ?? null} />
      {open && <div className="wallet-details">{details(card)}</div>}
    </div>
  );
}

function Stack({
  cards,
  open,
  onToggle,
  details,
  rankOf,
}: {
  cards: CardRow[];
  open: string | null;
  onToggle: (id: string) => void;
  details: (card: CardRow) => React.ReactNode;
  /** Where each card sits in the cardholder's own order, shown beside it. */
  rankOf?: (id: string) => number;
}) {
  return (
    <ul className="wallet-stack">
      {cards.map((c, i) => (
        <li key={c.id} className={rankOf ? "wallet-row" : undefined}>
          {rankOf && <span className="wallet-rank tabular">{rankOf(c.id)}</span>}
          <Slot card={c} last={i === cards.length - 1} open={open === c.id} onToggle={() => onToggle(c.id)} details={details} />
        </li>
      ))}
    </ul>
  );
}

function DragStack({
  cards,
  open,
  onToggle,
  onArrange,
  onSave,
  details,
}: {
  cards: CardRow[];
  open: string | null;
  onToggle: (id: string) => void;
  onArrange: (next: CardRow[]) => void;
  onSave: (next: CardRow[]) => void;
  details: (card: CardRow) => React.ReactNode;
}) {
  // Drag events fire after the last reorder render, so the latest order is read from here.
  const latest = useRef(cards);
  useEffect(() => {
    latest.current = cards;
  }, [cards]);

  const move = (index: number, by: number) => {
    const to = index + by;
    if (to < 0 || to >= cards.length) return;
    const next = [...cards];
    const [card] = next.splice(index, 1);
    next.splice(to, 0, card);
    onArrange(next);
    onSave(next);
  };

  return (
    <Reorder.Group as="ul" axis="y" values={cards} onReorder={onArrange} className="wallet-stack">
      {cards.map((c, i) => (
        <DragItem key={c.id} card={c} rank={i + 1} onDrop={() => onSave(latest.current)} onMove={(by) => move(i, by)}>
          <Slot card={c} last={i === cards.length - 1} open={open === c.id} onToggle={() => onToggle(c.id)} details={details} />
        </DragItem>
      ))}
    </Reorder.Group>
  );
}

function DragItem({
  card,
  rank,
  onDrop,
  onMove,
  children,
}: {
  card: CardRow;
  rank: number;
  onDrop: () => void;
  onMove: (by: number) => void;
  children: React.ReactNode;
}) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={card}
      layout="position"
      dragListener={false}
      dragControls={controls}
      onDragEnd={() => {
        play("snap");
        onDrop();
      }}
      whileDrag={{ scale: 1.02, zIndex: 50 }}
      className="wallet-row"
    >
      <span className="wallet-rank tabular">{rank}</span>
      <button
        type="button"
        aria-label={`Move ${card.card_label}. Drag, or use the up and down arrow keys.`}
        title="Drag to arrange"
        onPointerDown={(e) => controls.start(e)}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            onMove(e.key === "ArrowUp" ? -1 : 1);
          }
        }}
        className="wallet-grip"
      >
        <svg width="12" height="16" viewBox="0 0 12 16" fill="currentColor" aria-hidden>
          <circle cx="3.5" cy="3" r="1.4" />
          <circle cx="8.5" cy="3" r="1.4" />
          <circle cx="3.5" cy="8" r="1.4" />
          <circle cx="8.5" cy="8" r="1.4" />
          <circle cx="3.5" cy="13" r="1.4" />
          <circle cx="8.5" cy="13" r="1.4" />
        </svg>
      </button>
      <div className="min-w-0 flex-1">{children}</div>
    </Reorder.Item>
  );
}

/** Paid or lifetime free, as a tab tucked behind the card's right edge so it shows even when the card sits in the stack. */
export function FeeBadge({ type }: { type: "paid" | "ltf" | null }) {
  if (!type)
    return (
      <span className="fee-badge is-unset" title="Yearly fee not set. Open the card to mark it lifetime free or paid.">
        Fee?
      </span>
    );
  return (
    <span className={`fee-badge ${type === "paid" ? "is-paid" : "is-ltf"}`} title={type === "paid" ? "Charges a yearly fee" : "Lifetime free"}>
      {type === "paid" ? "Paid" : "LTF"}
    </span>
  );
}
