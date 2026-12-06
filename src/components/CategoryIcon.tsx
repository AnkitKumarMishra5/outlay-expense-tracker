import { createElement } from "react";
import {
  BadgePercent,
  Clapperboard,
  CreditCard,
  Fuel,
  GraduationCap,
  HeartPulse,
  Landmark,
  type LucideIcon,
  Plane,
  Receipt,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  ShoppingBasket,
  Shapes,
  UtensilsCrossed,
  Zap,
} from "lucide-react";

/** One icon per category, so a category reads the same everywhere it appears. */
const ICONS: Record<string, LucideIcon> = {
  "Food & Dining": UtensilsCrossed,
  Groceries: ShoppingBasket,
  Shopping: ShoppingBag,
  Travel: Plane,
  Fuel: Fuel,
  "Utilities & Bills": Zap,
  Entertainment: Clapperboard,
  Health: HeartPulse,
  Education: GraduationCap,
  "EMI & Loans": Landmark,
  Insurance: ShieldCheck,
  "Fees & Charges": BadgePercent,
  Taxes: Receipt,
  Payments: CreditCard,
  Credits: RotateCcw,
  Other: Shapes,
};

export function categoryIcon(category: string): LucideIcon {
  return ICONS[category] ?? Shapes;
}

export default function CategoryIcon({
  category,
  size = 14,
  className = "",
  style,
}: {
  category: string;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  // The icon is picked from a fixed table, not defined here, so nothing remounts.
  return createElement(categoryIcon(category), {
    size,
    strokeWidth: 1.8,
    className: `shrink-0 ${className}`,
    style,
    "aria-hidden": true,
  });
}
