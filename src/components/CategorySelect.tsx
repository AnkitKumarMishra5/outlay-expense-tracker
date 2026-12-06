"use client";

import { play } from "@/lib/sound";
import { CREDIT_CATEGORIES, SPEND_CATEGORIES } from "@/lib/categories";
import { categoryColor, useChartTokens } from "@/lib/chartTokens";
import CategoryIcon from "./CategoryIcon";

export default function CategorySelect({
  value,
  onChange,
  disabled,
  label,
  flash,
  credit,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  label: string;
  flash?: boolean;
  /** A credit picks between Payments and Credits only. */
  credit?: boolean;
}) {
  const t = useChartTokens();
  const shown = credit && !(CREDIT_CATEGORIES as readonly string[]).includes(value) ? "Credits" : value;
  const color = categoryColor(shown, t);
  const options: readonly string[] = credit ? CREDIT_CATEGORIES : SPEND_CATEGORIES;

  return (
    <span className={`cat-select ${flash ? "cat-flash" : ""}`} style={{ "--cat": color } as React.CSSProperties}>
      <CategoryIcon category={shown} size={13} className="cat-icon" />
      <select
        value={shown}
        disabled={disabled}
        onChange={(e) => {
          play("tick");
          onChange(e.target.value);
        }}
        aria-label={label}
        className="cat-field"
      >
        {options.map((c) => (
          <option key={c} value={c} style={{ color: categoryColor(c, t) }}>
            {c}
          </option>
        ))}
      </select>
    </span>
  );
}
