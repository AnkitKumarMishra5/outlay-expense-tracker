"use client";

import { useState, useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { setSoundEnabled, soundEnabled, subscribeSound } from "@/lib/sound";

export default function SoundToggle() {
  const [override, setOverride] = useState<boolean | null>(null);
  const stored = useSyncExternalStore(subscribeSound, soundEnabled, () => true);
  const on = override ?? stored;

  function toggle() {
    const next = !on;
    setOverride(next);
    setSoundEnabled(next);
  }

  const label = on ? "Sound on" : "Sound off";

  return (
    <button
      onClick={toggle}
      title={`${label}. Click to change.`}
      aria-label={`${label}. Click to change.`}
      aria-pressed={on}
      className="rounded-lg border border-line p-1.5 text-ink2 transition-colors hover:border-muted hover:text-ink"
    >
      {on ? <Volume2 size={15} strokeWidth={1.8} aria-hidden /> : <VolumeX size={15} strokeWidth={1.8} aria-hidden />}
    </button>
  );
}
