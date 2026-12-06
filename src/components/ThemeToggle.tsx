"use client";

import { play } from "@/lib/sound";
import { Monitor, Moon, Sun } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

type Mode = "light" | "dark" | "system";

function apply(mode: Mode) {
  const root = document.documentElement;
  if (mode === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", mode);
  try {
    localStorage.setItem("outlay-theme", mode);
  } catch {}
}

function storedMode(): Mode {
  try {
    const value = localStorage.getItem("outlay-theme");
    if (value === "light" || value === "dark" || value === "system") return value;
  } catch {}
  return "system";
}

const listeners = new Set<() => void>();

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export default function ThemeToggle() {
  const [override, setOverride] = useState<Mode | null>(null);
  const initial = useSyncExternalStore(subscribe, storedMode, () => "system" as Mode);
  const mode = override ?? initial;

  function cycle() {
    const next: Mode = mode === "system" ? "light" : mode === "light" ? "dark" : "system";
    setOverride(next);
    apply(next);
    play("tick");
    listeners.forEach((fn) => fn());
  }

  const label = mode === "system" ? "System theme" : mode === "light" ? "Light theme" : "Dark theme";

  return (
    <button
      onClick={cycle}
      title={`${label}. Click to change.`}
      aria-label={`${label}. Click to change.`}
      className="rounded-lg border border-line p-1.5 text-ink2 transition-transform duration-300 hover:border-muted hover:text-ink hover:rotate-[18deg] active:rotate-[-14deg]"
    >
      {mode === "light" ? (
        <Sun size={15} strokeWidth={1.8} aria-hidden />
      ) : mode === "dark" ? (
        <Moon size={15} strokeWidth={1.8} aria-hidden />
      ) : (
        <Monitor size={15} strokeWidth={1.8} aria-hidden />
      )}
    </button>
  );
}
