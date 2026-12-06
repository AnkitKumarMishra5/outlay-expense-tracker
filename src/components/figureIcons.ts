import { ArrowUpRight, History, ReceiptText, RotateCcw, Wallet, type LucideIcon } from "lucide-react";

/** The same figure carries the same icon on every page. */
export const FIGURE_ICONS: Record<"due" | "spends" | "refunds" | "carried" | "txns", LucideIcon> = {
  due: Wallet,
  spends: ArrowUpRight,
  refunds: RotateCcw,
  carried: History,
  txns: ReceiptText,
};
