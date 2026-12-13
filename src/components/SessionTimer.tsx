"use client";

import { play } from "@/lib/sound";
import { LogOut, Timer } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Activity shows on the timer at once, but renews the session on the server at
 * most this often. After the last activity in a burst, one more renewal follows,
 * so the server never ends a session the timer still shows as running.
 */
const RENEW_EVERY_MS = 30_000;
const WARN_MS = 120_000;

function readExpiry(): number | null {
  const match = document.cookie.match(/(?:^|;\s*)outlay_expires_at=(\d+)/);
  return match ? Number(match[1]) : null;
}

export default function SessionTimer() {
  const [remaining, setRemaining] = useState<number | null>(null);
  const lastRenewal = useRef(0);
  const renewLater = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** When the session will end if nothing more happens: the last activity plus the idle limit. */
  const shownExpiry = useRef(0);
  /** The idle limit, learned from the server on the first renewal. */
  const idleMs = useRef<number | null>(null);
  const locking = useRef(false);

  const signOut = useCallback(
    async (reason: "expired" | "manual") => {
      if (locking.current) return;
      locking.current = true;
      play("lock");
      await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
      // A full load, so no signed-in page survives in the router's cache.
      window.location.replace(reason === "expired" ? "/login?expired=1" : "/login");
    },
    []
  );

  useEffect(() => {
    /** The last expiry seen, so a cookie the browser dropped on time still counts as expired. */
    let seen: number | null = null;
    const tick = () => {
      const expiry = readExpiry();
      if (expiry === null) {
        // The cookie lives exactly as long as the session, so the browser deletes it at
        // the moment it runs out. Gone after being seen means signed out: go to the login page.
        if (seen !== null) {
          setRemaining(0);
          signOut(Date.now() >= seen - 2000 ? "expired" : "manual");
          return;
        }
        setRemaining(null);
        return;
      }
      seen = expiry;
      // The cookie is what the server enforces, so it decides when to sign out.
      if (expiry - Date.now() <= 0) {
        setRemaining(0);
        signOut("expired");
        return;
      }
      setRemaining(Math.max(expiry, shownExpiry.current) - Date.now());
    };
    tick();
    const id = setInterval(tick, 1000);
    // Background tabs run timers rarely, so check the moment the tab is seen again.
    const onVisible = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", tick);
    };
  }, [signOut]);

  useEffect(() => {
    const renew = () => {
      lastRenewal.current = Date.now();
      renewLater.current = null;
      void fetch("/api/auth/session", { method: "POST" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { expiresAt?: number; idleMs?: number } | null) => {
          if (d?.idleMs) idleMs.current = d.idleMs;
        })
        .catch(() => {});
    };
    const active = () => {
      if (readExpiry() === null || locking.current) return;
      const now = Date.now();
      if (idleMs.current) {
        shownExpiry.current = now + idleMs.current;
        setRemaining(idleMs.current);
      }
      const wait = RENEW_EVERY_MS - (now - lastRenewal.current);
      if (wait <= 0) renew();
      else if (!renewLater.current) renewLater.current = setTimeout(renew, wait);
    };
    // Only deliberate actions count, as in banking apps: a click, tap or key press.
    // Moving the pointer or scrolling over an unattended screen keeps nothing alive.
    const events = ["pointerdown", "keydown"];
    events.forEach((e) => window.addEventListener(e, active, { passive: true }));
    return () => {
      events.forEach((e) => window.removeEventListener(e, active));
      if (renewLater.current) clearTimeout(renewLater.current);
    };
  }, []);

  if (remaining === null) return null;

  const clamped = Math.max(0, remaining);
  const minutes = Math.floor(clamped / 60_000);
  const seconds = Math.floor((clamped % 60_000) / 1000);
  const warning = clamped <= WARN_MS;

  return (
    <div className="flex items-center gap-2">
      <span
        title="You are signed out automatically after this long without activity. Any click, tap or key press resets it."
        className={`hidden items-center gap-1.5 rounded-lg border px-2 py-1 text-xs tabular sm:inline-flex ${
          warning ? "pulse-soft border-warn/40 bg-warn/10 text-warn" : "border-line text-ink2"
        }`}
      >
        <Timer size={12} strokeWidth={1.9} aria-hidden />
        {minutes}:{String(seconds).padStart(2, "0")}
      </span>
      <button
        onClick={() => signOut("manual")}
        title="Sign out"
        className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1 text-xs text-ink2 transition-colors hover:border-muted hover:text-ink"
      >
        <LogOut size={13} strokeWidth={1.9} aria-hidden />
        <span className="hidden xs:inline sm:inline">Sign out</span>
      </button>
    </div>
  );
}
