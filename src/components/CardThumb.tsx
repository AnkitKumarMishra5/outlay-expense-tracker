import { memo } from "react";
import CardArt from "./CardArt";
import { bankById } from "@/lib/banks";
import { skinFor } from "@/lib/cardSkins";

/**
 * A small, flat picture of a card's face for lists: its own look, or its bank's colours when it has none. It draws
 * only the printed art, without the lighting and texture layers of the full card, so many can scroll together cheaply.
 */
function CardThumb({ bankId, label, width = 52 }: { bankId: string; label: string; width?: number }) {
  const skin = skinFor(bankId, label);
  const bank = bankById(bankId);
  return (
    <span
      className="card-thumb"
      style={{
        width,
        background: skin ? undefined : `linear-gradient(147deg, ${bank.c3 ?? bank.color}, ${bank.color} 55%, ${bank.c2})`,
      }}
      aria-hidden
    >
      {skin && <CardArt skin={skin} />}
      <span className="card-thumb-chip" />
    </span>
  );
}

export default memo(CardThumb);
