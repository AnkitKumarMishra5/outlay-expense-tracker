"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Check, Copy } from "lucide-react";
import { getJson } from "@/lib/api";
import { useToast } from "./Toasts";

/** A private link that shows unpaid bills in Google or Apple Calendar, as all-day events on their due dates. */
export default function CalendarFeed() {
  const toast = useToast();
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    getJson<{ url: string | null }>("/api/calendar").then((d) => setUrl(d?.url ?? null));
  }, []);

  // Linked from the Bills panel; the cards above load late and push this down, so scroll once they have.
  useEffect(() => {
    if (url === undefined || window.location.hash !== "#bill-calendar") return;
    const t = setTimeout(() => document.getElementById("bill-calendar")?.scrollIntoView({ behavior: "smooth", block: "start" }), 400);
    return () => clearTimeout(t);
  }, [url]);

  async function call(method: "POST" | "DELETE") {
    setBusy(true);
    const res = await fetch("/api/calendar", { method }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return toast.push("Could not update the calendar link", { tone: "bad" });
    const data = await res.json();
    setUrl(method === "POST" ? data.url : null);
    toast.push(method === "POST" ? (url ? "New link made; the old one stopped working" : "Calendar link ready") : "Calendar link turned off", {
      tone: method === "POST" ? "good" : "bad",
    });
  }

  async function copy() {
    if (!url) return;
    let done = false;
    try {
      await navigator.clipboard.writeText(url);
      done = true;
    } catch {
      // Some browsers and embedded views refuse the clipboard API; copying the selected field still works there.
      const field = document.getElementById("calendar-link") as HTMLInputElement | null;
      if (field) {
        field.focus();
        field.select();
        try {
          done = document.execCommand("copy");
        } catch {}
      }
    }
    if (!done) return toast.push("Could not copy", { detail: "The link is selected; press Ctrl or Cmd + C.", tone: "bad" });
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const webcal = url?.replace(/^https?:/, "webcal:");

  return (
    <section id="bill-calendar" className="card scroll-mt-20 p-5">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-medium text-ink2">
        <CalendarDays size={15} className="text-accent" aria-hidden /> Bill calendar
      </h2>
      <p className="mb-4 text-sm text-muted">
        Every unpaid bill shows as an all-day event on its due date. Mark a bill settled and it leaves the calendar on
        its own.
      </p>

      {url === undefined ? (
        <div className="shimmer h-9 w-48" />
      ) : url === null ? (
        <button
          onClick={() => call("POST")}
          disabled={busy}
          className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
        >
          Create calendar link
        </button>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <a
              href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal ?? "")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
            >
              Add to Google Calendar
            </a>
            <a href={webcal} className="rounded-lg border border-line px-3 py-1.5 text-sm hover:border-muted">
              Add to Apple Calendar
            </a>
          </div>

          <div>
            <label htmlFor="calendar-link" className="mb-1 block text-xs text-muted">
              Or paste this link into any calendar app that subscribes by URL
            </label>
            <div className="flex gap-2">
              <input
                id="calendar-link"
                readOnly
                value={url}
                onFocus={(e) => e.currentTarget.select()}
                className="quiet-focus min-w-0 flex-1 truncate rounded-lg border border-line bg-surface2 px-3 py-1.5 font-mono text-xs text-ink2 outline-none"
              />
              <button
                onClick={copy}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm hover:border-muted"
              >
                {copied ? <Check size={14} className="text-good" aria-hidden /> : <Copy size={14} aria-hidden />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </div>

          <ul className="space-y-1 text-xs text-muted">
            <li>
              Google Calendar: set reminders once under <b className="font-medium text-ink2">Outlay bills → Settings → All-day event notifications</b>.
              Apple Calendar reminds you 3 days and 1 day before on its own.
            </li>
            <li>Calendars refresh on their own schedule, from minutes to a day, so changes show up after that.</li>
            <li>Keep the link private: anyone with it can see your card names and amounts due.</li>
          </ul>

          <div className="flex gap-4 border-t border-line pt-3 text-sm">
            <button onClick={() => call("POST")} disabled={busy} className="text-accent hover:underline disabled:opacity-60">
              Make a new link
            </button>
            <button onClick={() => call("DELETE")} disabled={busy} className="text-bad hover:underline disabled:opacity-60">
              Turn off
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
