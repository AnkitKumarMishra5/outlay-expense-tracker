"use client";

import { useEffect, useRef } from "react";
import { bankById } from "@/lib/banks";
import { formatHolder, useCardholder } from "@/lib/cardholder";
import { skinFor } from "@/lib/cardSkins";
import CardArt from "./CardArt";

/** Whether a #rrggbb colour is dark enough to need a light shadow rather than a dark one. */
function isDark(hex: string) {
  const n = parseInt(hex.replace("#", "").slice(0, 6), 16);
  if (Number.isNaN(n)) return false;
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 110;
}

const LABEL_FONT = {
  sans: "",
  serif: "font-serif normal-case tracking-[0.04em]",
  script: "font-serif italic normal-case tracking-[0.02em]",
  spaced: "tracking-[0.3em]",
} as const;

export default function CreditCard({
  bankId,
  label,
  last4,
  size = "md",
  tilt = false,
  className = "",
  holder,
}: {
  bankId: string;
  label: string;
  last4?: string | null;
  size?: "sm" | "md";
  tilt?: boolean;
  className?: string;
  /** Overrides the signed-in cardholder, for previews and the public demo. */
  holder?: string | null;
}) {
  const bank = bankById(bankId);
  const signedIn = useCardholder();
  const name = formatHolder(holder ?? signedIn ?? "");
  const ref = useRef<HTMLDivElement>(null);
  const skin = skinFor(bankId, label);
  const fg = skin?.text ?? bank.fg ?? "#ffffff";
  const sub = skin ? `color-mix(in srgb, ${skin.text} 72%, transparent)` : bank.fg ? "rgba(26,26,25,0.65)" : "rgba(255,255,255,0.72)";
  const darkText = skin ? isDark(skin.text) : false;
  const shadow = darkText ? { textShadow: "0 1px 0 rgba(255,255,255,0.35)" } : undefined;
  const ink = skin ? { color: skin.text, ...shadow } : undefined;
  const labelInk = skin ? { color: skin.label?.color ?? skin.text, ...shadow } : undefined;
  const labelFont = LABEL_FONT[skin?.label?.style ?? "sans"];
  const labelOnTop = !!skin && skin.label?.at !== "bottom-right";
  const deep = bank.c3 ?? bank.color;
  const mesh = [
    `radial-gradient(120% 90% at 12% 4%, color-mix(in srgb, ${bank.c2} 62%, transparent) 0%, transparent 58%)`,
    `radial-gradient(105% 80% at 92% 96%, color-mix(in srgb, ${bank.c2} 40%, transparent) 0%, transparent 62%)`,
    `radial-gradient(80% 70% at 78% 8%, rgba(255,255,255,0.14) 0%, transparent 55%)`,
    `linear-gradient(147deg, ${deep} 0%, ${bank.color} 52%, color-mix(in srgb, ${bank.c2} 78%, ${bank.color}) 100%)`,
  ].join(", ");

  // Tilts toward the cursor from the moment it comes near: the card's surroundings, marked data-tilt-zone, count
  // too. Updates are batched to one per frame and the card only holds a GPU layer while it is moving.
  useEffect(() => {
    const el = ref.current;
    if (!el || !tilt || size === "sm") return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const zone = (el.closest("[data-tilt-zone]") as HTMLElement | null) ?? el;
    let rect: DOMRect | null = null;
    let frame = 0;
    let settle = 0;
    let x = 0;
    let y = 0;

    const paint = () => {
      frame = 0;
      if (!rect) return;
      const clamp = (n: number) => Math.max(-0.5, Math.min(0.5, n));
      const px = clamp((x - rect.left) / rect.width - 0.5);
      const py = clamp((y - rect.top) / rect.height - 0.5);
      el.style.setProperty("--ry", `${(px * 16).toFixed(2)}deg`);
      el.style.setProperty("--rx", `${(-py * 14).toFixed(2)}deg`);
      el.style.setProperty("--gx", `${(px * 100 + 50).toFixed(1)}%`);
      el.style.setProperty("--gy", `${(py * 100 + 50).toFixed(1)}%`);
      el.style.setProperty("--tiltx", `${(px * 26).toFixed(1)}`);
    };
    const enter = () => {
      window.clearTimeout(settle);
      rect = el.getBoundingClientRect();
      el.classList.add("is-tilting");
    };
    const move = (e: PointerEvent) => {
      if (!rect) enter();
      x = e.clientX;
      y = e.clientY;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const leave = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      rect = null;
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
      settle = window.setTimeout(() => el.classList.remove("is-tilting"), 450);
    };
    const forget = () => (rect = null);

    zone.addEventListener("pointerenter", enter);
    zone.addEventListener("pointermove", move, { passive: true });
    zone.addEventListener("pointerleave", leave);
    window.addEventListener("scroll", forget, { passive: true });
    window.addEventListener("resize", forget);
    return () => {
      zone.removeEventListener("pointerenter", enter);
      zone.removeEventListener("pointermove", move);
      zone.removeEventListener("pointerleave", leave);
      window.removeEventListener("scroll", forget);
      window.removeEventListener("resize", forget);
      cancelAnimationFrame(frame);
      window.clearTimeout(settle);
      el.classList.remove("is-tilting");
    };
  }, [tilt, size]);

  const contactless = (s: number) => (
    <svg width={s} height={s} viewBox="0 0 18 18" fill="none" aria-hidden>
      {[3, 6.5, 10].map((r) => (
        <path key={r} d={`M ${6 - r * 0.2} ${9 - r} A ${r} ${r} 0 0 1 ${6 - r * 0.2} ${9 + r}`} stroke={sub} strokeWidth="1.4" strokeLinecap="round" transform="rotate(180 9 9)" />
      ))}
    </svg>
  );

  const chipContacts = (
    <svg viewBox="0 0 38 29" className="absolute inset-0 h-full w-full" aria-hidden>
      <path
        d="M13 0v8.5c0 1.7-1.3 3-3 3H0M25 0v8.5c0 1.7 1.3 3 3 3h10M13 29v-8.5c0-1.7-1.3-3-3-3H0M25 29v-8.5c0-1.7 1.3-3 3-3h10M13 14.5h12"
        stroke="rgba(70,48,12,0.5)"
        strokeWidth="1.1"
        fill="none"
      />
      <rect x="14" y="9" width="10" height="11" rx="2.5" fill="none" stroke="rgba(70,48,12,0.5)" strokeWidth="1.1" />
    </svg>
  );

  return (
    <div
      ref={ref}
      className={`cc ${tilt ? "tilt" : ""} flex flex-col ${size === "sm" ? "p-3" : "p-4"} ${className}`}
      style={{ background: skin ? skin.bg : mesh, color: fg }}
    >
      {skin && <CardArt skin={skin} />}
      {size === "md" ? (
        <>
          <div className="relative flex items-start justify-between gap-2">
            <span className="cc-issuer min-w-0 truncate text-[13px] font-bold uppercase tracking-[0.16em]" style={shadow}>
              {bank.name}
            </span>
            <span className="flex min-w-0 items-start gap-2">
              {labelOnTop && (
                <span className={`min-w-0 truncate text-[10px] font-bold uppercase tracking-[0.14em] ${labelFont}`} style={labelInk}>
                  {label}
                </span>
              )}
              <span className="shrink-0">{contactless(18)}</span>
            </span>
          </div>
          <div className="relative mt-auto">
            <span className="cc-chip">{chipContacts}</span>
            <p className="cc-pan emboss mt-[3.5%] font-mono font-semibold tracking-[0.14em]">
              <span style={{ opacity: 0.62 }}>••••&nbsp;••••&nbsp;••••</span>
              <span className="cc-last4" style={shadow}>&nbsp;{last4 ?? "0000"}</span>
            </p>
            <div className="mt-2.5 flex items-end justify-between gap-3">
              <p className="cc-label emboss min-w-0 truncate text-[12px] font-bold uppercase tracking-[0.13em]" style={ink}>
                {name || label}
              </p>
              {name && !labelOnTop && (
                <p
                  className={`min-w-0 shrink-0 truncate text-[9px] font-semibold uppercase tracking-[0.14em] ${labelFont}`}
                  style={{ color: skin?.label?.color ?? sub, maxWidth: "42%", ...shadow }}
                >
                  {label}
                </p>
              )}
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="relative flex items-start justify-between gap-2">
            <span className="cc-issuer min-w-0 truncate text-[11px] font-bold uppercase tracking-[0.13em]" style={shadow}>
              {bank.name}
            </span>
            {contactless(14)}
          </div>
          <div className="relative mt-auto flex items-end justify-between gap-2">
            <div className="min-w-0">
              <span className="cc-chip mb-1.5">{chipContacts}</span>
              <p className={`cc-label emboss truncate text-[12px] font-bold uppercase tracking-[0.08em] leading-tight ${labelFont}`} style={labelOnTop ? ink : labelInk}>
                {label}
              </p>
            </div>
            <span className="cc-last4 shrink-0 font-mono text-[12px] font-semibold tabular" style={shadow}>
              {last4 ? `•••• ${last4}` : "••••"}
            </span>
          </div>
        </>
      )}
      {(!skin || skin.finish === "metal") && <span className="cc-brushed" aria-hidden />}
      {!skin && <span className="cc-guilloche" aria-hidden />}
      <span className="cc-specular" aria-hidden />
      <span className="cc-grain" aria-hidden />
      <span className="cc-sheen" />
      {tilt && <span className="cc-glare-spot" />}
    </div>
  );
}
