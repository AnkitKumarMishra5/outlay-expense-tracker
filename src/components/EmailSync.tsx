"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowRight,
  PlugZap,
  Pencil,
  Search,
  ChevronRight,
  Play,
  Check,
  CalendarClock,
  Clock,
  History,
  Loader2,
  ExternalLink as ExternalLinkIcon,
  FileText,
  Filter,
  Forward,
  Mails,
  Inbox,
  Landmark,
  Lock,
  UserCheck,
  ChevronDown,
  Copy,
  KeyRound,
  Mail,
  MailCheck,
  Power,
  RefreshCw,
  ShieldCheck,
  Tag,
  TerminalSquare,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { DATA_CHANGED_EVENT, getJson } from "@/lib/api";
import { useToast } from "@/components/Toasts";
import { useLock } from "@/lib/useLock";
import { play } from "@/lib/sound";
import ConfirmDialog from "@/components/ConfirmDialog";
import { RECEIVED_LABEL, SCRIPT_NAME, STATEMENT_QUERY, buildAppsScript } from "@/lib/appsScript";

interface Status {
  enabled: boolean;
  createdAt: string | null;
  lastUsedAt: string | null;
  lastCheckedAt: string | null;
}

/** A run by hand: open, left for the script tab, watching for its check-in, or not seen in time. */
interface Run {
  phase: "ready" | "away" | "looking" | "missed";
  since: string | null;
  count: number;
}

const DONE_KEY = "outlay:sync-steps";
const MODE_KEY = "outlay:sync-mode";
const noSubscribe = () => () => {};
type Mode = "spare" | "main";

/** A value kept in this browser, read without an effect so the first render already has it. */
function useStored(key: string): [string | null, (v: string | null) => void] {
  const stored = useSyncExternalStore(noSubscribe, () => localStorage.getItem(key), () => null);
  const [local, setLocal] = useState<string | null | undefined>(undefined);
  const set = (v: string | null) => {
    if (v === null) localStorage.removeItem(key);
    else localStorage.setItem(key, v);
    setLocal(v);
  };
  return [local === undefined ? stored : local, set];
}

/**
 * The script's daily triggers fire some time in the hour after midnight and noon,
 * in the Gmail account's time zone, so the next check is a window, not a minute.
 */
function nextCheck(): { short: string; full: string } {
  const now = new Date();
  const next = new Date(now);
  if (now.getHours() < 12) next.setHours(12, 0, 0, 0);
  else {
    next.setDate(next.getDate() + 1);
    next.setHours(0, 0, 0, 0);
  }
  const midnight = next.getHours() === 0;
  const day = next.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return {
    // No break inside the time range, so a narrow screen wraps after the comma.
    short: midnight ? "Tonight, 12–\u20601\u00a0am" : "Today, 12–\u20601\u00a0pm",
    full: `Gmail checks twice a day. Next between 12 and 1 ${midnight ? "am" : "pm"}, ${day}`,
  };
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** The time alone for today, "Yesterday" for yesterday, otherwise the date. */
function shortWhen(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** One labelled fact: an icon, a small label, and the value under it. */
function Stat({ Icon, label, value, full, accent }: { Icon: LucideIcon; label: string; value: string; full: string; accent?: boolean }) {
  return (
    <div className="flex items-center gap-2.5" title={full}>
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${accent ? "bg-accent/15 text-accent" : "bg-surface2 text-ink2"}`}>
        <Icon size={15} aria-hidden />
      </span>
      <div className="min-w-0 leading-tight">
        <dt className="text-[11px] text-muted">{label}</dt>
        <dd className={`text-sm font-medium ${accent ? "text-accent" : "text-ink"}`}>{value}</dd>
      </div>
    </div>
  );
}

/** Copies with the Clipboard API, falling back to a hidden text box where that API is blocked. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const box = document.createElement("textarea");
    box.value = text;
    box.setAttribute("readonly", "");
    box.style.position = "fixed";
    box.style.opacity = "0";
    document.body.appendChild(box);
    box.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {}
    box.remove();
    return ok;
  }
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  return (
    <button
      type="button"
      onClick={() => {
        void copyText(text).then((ok) => {
          if (ok) play("tick");
          setCopied(ok);
          setTimeout(() => setCopied(null), 1800);
        });
      }}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line px-2.5 py-1 text-xs text-ink2 hover:border-accent/60 hover:text-ink"
    >
      {copied ? <Check size={13} className="text-good" aria-hidden /> : <Copy size={13} aria-hidden />}
      {copied ? "Copied" : copied === false ? "Select and copy" : label}
    </button>
  );
}

function Snippet({ text }: { text: string }) {
  return (
    <div className="mt-1.5 flex">
      <div className="inline-flex max-w-full items-center gap-2 rounded-lg border border-line bg-surface2 py-1 pl-2.5 pr-1">
        <code className="min-w-0 select-all break-all font-mono text-[11.5px] leading-relaxed text-ink">{text}</code>
        <CopyButton text={text} />
      </div>
    </div>
  );
}

/** A section that stays folded until asked for, so the page only shows what matters now. */
function Fold({
  title,
  icon,
  open,
  children,
}: {
  title: React.ReactNode;
  icon?: React.ReactNode;
  open?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details className="group" open={open}>
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md py-2.5 text-sm font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent/40 [&::-webkit-details-marker]:hidden">
        {icon}
        <span className="min-w-0 flex-1">{title}</span>
        <ChevronDown size={16} className="shrink-0 text-muted transition-transform duration-200 group-open:rotate-180" aria-hidden />
      </summary>
      <div className="pb-3 text-[13px] leading-relaxed text-ink2">{children}</div>
    </details>
  );
}

/** The two ways to set it up, as offered in step 1 and compared everywhere else. */
const WAYS = [
  {
    value: "main",
    title: "Your main Gmail account",
    tag: "Quicker",
    time: "About 2 min",
    sees: "Runs in your main inbox",
    flow: ["Main Gmail", "Outlay"],
  },
  {
    value: "spare",
    title: "A spare Gmail account",
    tag: "Safer · recommended",
    time: "About 5 min",
    sees: "Sees only statement copies",
    flow: ["Main Gmail", "Spare Gmail", "Outlay"],
  },
] as const;

/** A row of small labels joined by arrows: the path a statement takes. */
function MiniFlow({ steps }: { steps: readonly string[] }) {
  return (
    <span className="mt-2 flex flex-wrap items-center gap-1 text-[11px] text-ink2">
      {steps.map((step, i) => (
        <span key={step} className="inline-flex items-center gap-1">
          {i > 0 && <ArrowRight size={11} className="text-muted" aria-hidden />}
          <span className="rounded-md bg-surface2 px-1.5 py-0.5">{step}</span>
        </span>
      ))}
    </span>
  );
}

/** The whole idea in four pictures: bank email, Gmail, waiting in Outlay, you approve. */
function HowItWorks() {
  const steps: { Icon: LucideIcon; label: string }[] = [
    { Icon: Landmark, label: "Bank emails a statement" },
    { Icon: Mail, label: "Gmail passes it on" },
    { Icon: Inbox, label: "It waits in Outlay" },
    { Icon: UserCheck, label: "You check and save" },
  ];
  return (
    <ol className="mt-4 grid grid-cols-4 gap-1 text-center" aria-label="How email sync works">
      {steps.map(({ Icon, label }, i) => (
        <li key={label} className="relative flex flex-col items-center gap-1.5">
          {i > 0 && (
            <ArrowRight size={13} className="absolute -left-1.5 top-3 -translate-x-1/2 text-muted" aria-hidden />
          )}
          <span className="grid h-9 w-9 place-items-center rounded-full bg-accentSoft text-accent">
            <Icon size={16} strokeWidth={1.8} aria-hidden />
          </span>
          <span className="text-[11px] leading-tight text-ink2">{label}</span>
        </li>
      ))}
    </ol>
  );
}

function WayTag({ value }: { value: Mode }) {
  const way = WAYS.find((w) => w.value === value)!;
  const Icon = value === "spare" ? ShieldCheck : Zap;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium ${
        value === "spare" ? "border-good/30 bg-good/10 text-good" : "border-line bg-surface2 text-ink2"
      }`}
    >
      <Icon size={11} strokeWidth={2} aria-hidden />
      {way.tag}
    </span>
  );
}

/** Title, badge and one-line description of a way, laid out the same in every card. */
function WayHead({ value, chosen }: { value: Mode; chosen?: boolean }) {
  const way = WAYS.find((w) => w.value === value)!;
  return (
    <>
      <span className="flex items-center gap-2">
        {chosen && (
          <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-accent text-white" title="Your choice">
            <Check size={10} strokeWidth={3} aria-label="Your choice" />
          </span>
        )}
        <span className="min-w-0 text-sm font-medium text-ink">{way.title}</span>
        <span className="ml-auto">
          <WayTag value={value} />
        </span>
      </span>
      <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink2">
        <span className="inline-flex items-center gap-1">
          <Clock size={12} className="text-muted" aria-hidden />
          {way.time}
        </span>
        <span className="inline-flex items-center gap-1">
          {value === "main" ? (
            <Mails size={12} className="text-muted" aria-hidden />
          ) : (
            <FileText size={12} className="text-muted" aria-hidden />
          )}
          {way.sees}
        </span>
      </span>
    </>
  );
}

/** Where to click, as a row of small steps: Settings › Forwarding › Add. */
function Path({ items }: { items: React.ReactNode[] }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1">
          {i > 0 && <ChevronRight size={12} className="text-muted" aria-hidden />}
          <span className="rounded-md bg-surface2 px-1.5 py-px text-[11.5px] leading-[18px] text-ink">{it}</span>
        </span>
      ))}
    </span>
  );
}

/** One thing to do in a step: an icon and a short line, with room for a snippet below. */
/** One illustrated step of running the script by hand. */
function RunStep({ n, Icon, title, children }: { n: number; Icon: LucideIcon; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-2.5 rounded-lg bg-surface p-2.5 sm:flex-col sm:gap-2">
      <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
        <Icon size={17} aria-hidden />
        <span className="absolute -right-1.5 -top-1.5 grid h-4 w-4 place-items-center rounded-full bg-accent text-[10px] font-semibold text-white">
          {n}
        </span>
      </span>
      <div className="min-w-0 text-xs leading-5">
        <p className="font-medium text-ink">{title}</p>
        <p className="text-ink2">{children}</p>
      </div>
    </li>
  );
}

function Act({ Icon, children }: { Icon: LucideIcon; children: React.ReactNode }) {
  return (
    <li className="flex gap-2.5">
      {/* The circle is one text line tall, so it sits centred on the first line however many lines follow. */}
      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-surface2 text-ink2">
        <Icon size={12} strokeWidth={1.8} aria-hidden />
      </span>
      <div className="min-w-0 flex-1 text-xs leading-5 text-ink2">{children}</div>
    </li>
  );
}

/** Which Gmail account a step happens in. */
function Where({ account }: { account: "main" | "spare" }) {
  return (
    <span className="rounded-md bg-surface2 px-1.5 py-0.5 text-[10.5px] font-normal text-muted">
      {account === "main" ? "Main Gmail account" : "Spare Gmail account"}
    </span>
  );
}

function Safety() {
  const promises: { Icon: LucideIcon; title: string; text: string }[] = [
    { Icon: KeyRound, title: "No password", text: "Outlay never sees your Gmail password." },
    { Icon: Lock, title: "Locked away", text: "Waiting PDFs are encrypted, then deleted." },
    { Icon: UserCheck, title: "You decide", text: "Nothing is saved until you approve it." },
  ];
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">
        {promises.map(({ Icon, title, text }) => (
          <div key={title} className="flex items-start gap-2.5 rounded-xl border border-line p-3">
            <Icon size={16} className="mt-0.5 shrink-0 text-good" aria-hidden />
            <span>
              <span className="block text-xs font-medium text-ink">{title}</span>
              <span className="block text-xs text-ink2">{text}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** One place to undo something: an icon, a short title, one line, and a link or button. */
function UndoTile({
  n,
  Icon,
  title,
  where,
  children,
}: {
  n: number;
  Icon: LucideIcon;
  title: string;
  where?: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-start gap-3 rounded-xl border border-line p-3">
      <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface2 text-ink2">
        <Icon size={16} strokeWidth={1.8} aria-hidden />
        <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-accent text-[9.5px] font-semibold text-white">
          {n}
        </span>
      </span>
      <span className="min-w-0 flex-1 text-xs">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-ink">{title}</span>
          {where && <span className="rounded-md bg-surface2 px-1.5 py-0.5 text-[10.5px] text-muted">{where}</span>}
        </span>
        <span className="mt-0.5 block text-ink2">{children}</span>
      </span>
    </li>
  );
}

const ExternalLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-accent hover:underline">
    {children}
    <ExternalLinkIcon size={11} aria-hidden />
  </a>
);

function RemovalSteps({ mode, action }: { mode: Mode | null; action?: React.ReactNode }) {
  const scriptAccount =
    mode === "main" ? "Main Gmail account" : mode === "spare" ? "Spare Gmail account" : "Main or spare Gmail account";
  let n = 0;
  return (
    <ol className="grid gap-2 sm:grid-cols-2">
      <UndoTile n={++n} Icon={TerminalSquare} title="Delete the script" where={scriptAccount}>
        <ExternalLink href="https://script.google.com/home">script.google.com</ExternalLink> → <b>{SCRIPT_NAME}</b> → Remove
      </UndoTile>
      <UndoTile n={++n} Icon={KeyRound} title="Remove its access" where={scriptAccount}>
        <ExternalLink href="https://myaccount.google.com/connections">Google connections</ExternalLink> → Delete
      </UndoTile>
      <UndoTile n={++n} Icon={Filter} title="Delete the label filter" where={scriptAccount}>
        Settings → Filters → <b>{RECEIVED_LABEL}</b>
      </UndoTile>
      {mode !== "main" && (
        <UndoTile n={++n} Icon={Forward} title="Stop forwarding to your spare Gmail account" where="Main Gmail account">
          Settings → Forwarding → Remove address, and delete its filter
        </UndoTile>
      )}
      {action && (
        <li className="flex flex-wrap items-center gap-3 rounded-xl border border-bad/30 bg-bad/5 p-3 sm:col-span-2">
          <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-bad/15 text-bad">
            <Power size={16} aria-hidden />
            <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-bad text-[9.5px] font-semibold text-white">
              {++n}
            </span>
          </span>
          <span className="min-w-0 flex-1 text-xs">
            <span className="block font-medium text-ink">Last, turn off in Outlay</span>
            <span className="block text-ink2">Deletes your token, so nothing more can arrive. Saved statements stay.</span>
          </span>
          {action}
        </li>
      )}
    </ol>
  );
}

/**
 * Statements by email: an invitation while it is off, numbered steps while it is
 * being set up, and its status, with a way to turn it off, once it is on.
 */
export default function EmailSync({
  onReceived,
  onStatus,
}: {
  onReceived?: () => void;
  /** Told whether sync is on, each time the status is loaded. */
  onStatus?: (enabled: boolean) => void;
}) {
  const toast = useToast();
  const lock = useLock();
  const [status, setStatus] = useState<Status | null>(null);
  const [waiting, setWaiting] = useState(0);
  const [token, setToken] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const [switchTo, setSwitchTo] = useState<Mode | null>(null);
  const [checking, setChecking] = useState(false);
  const [notYet, setNotYet] = useState(false);
  const [justConnected, setJustConnected] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  const [runResult, setRunResult] = useState<{ found: number } | null>(null);
  const waitingRef = useRef<number | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  const [purge, setPurge] = useState(false);
  const [doneRaw, setDoneRaw] = useStored(DONE_KEY);
  const [storedMode, setMode] = useStored(MODE_KEY);
  const mode: Mode | null = storedMode === "main" || storedMode === "spare" ? storedMode : null;
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");

  let done: Record<string, boolean> = {};
  try {
    done = JSON.parse(doneRaw ?? "{}");
  } catch {}

  const load = useCallback(
    () =>
      Promise.all([getJson<Status>("/api/email-import"), getJson<{ files: unknown[] }>("/api/inbox")]).then(([s, d]) => {
        if (s) {
          setStatus(s);
          onStatus?.(s.enabled);
        }
        let count = waitingRef.current ?? 0;
        if (d) {
          count = d.files?.length ?? 0;
          // Only a real change tells the rest of the page, so nothing refetches for nothing.
          if (count !== waitingRef.current) {
            if (waitingRef.current !== null) {
              window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
              if (count > waitingRef.current) play("arrive");
            }
            waitingRef.current = count;
          }
          setWaiting(count);
        }
        return { checkedAt: s?.lastCheckedAt ?? null, count };
      }),
    [onStatus]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const checkConnection = useCallback(async (quiet = false) => {
    if (!quiet) {
      setChecking(true);
      setNotYet(false);
    }
    const s = await getJson<Status>("/api/email-import");
    setChecking(false);
    if (!s) return;
    setStatus(s);
    onStatus?.(s.enabled);
    if (s.lastCheckedAt || s.lastUsedAt) {
      play("connect");
      setJustConnected(true);
      setTimeout(() => setJustConnected(false), 4000);
      onReceived?.();
    } else if (!quiet) {
      play("error");
      setNotYet(true);
    }
  }, [onStatus, onReceived]);

  // Coming back from the script tab checks quietly, so the connection shows without a click.
  const enabled = Boolean(status?.enabled);
  const waitingForScript = Boolean(status?.enabled && !status.lastCheckedAt && !status.lastUsedAt);
  useEffect(() => {
    if (!enabled) return;
    const onFocus = () => {
      if (waitingForScript) void checkConnection(true);
      else void load().then(() => onReceived?.());
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [enabled, waitingForScript, checkConnection, load, onReceived]);

  // Running the script by hand: leaving the tab arms it, coming back starts watching
  // for the script's check-in, and the result is shown once it lands.
  const runPhase = run?.phase;
  useEffect(() => {
    if (runPhase !== "ready" && runPhase !== "away") return;
    const next = runPhase === "ready" ? "away" : "looking";
    const on = () => setRun((r) => (r && r.phase === runPhase ? { ...r, phase: next } : r));
    const event = runPhase === "ready" ? "blur" : "focus";
    window.addEventListener(event, on);
    return () => window.removeEventListener(event, on);
  }, [runPhase]);

  useEffect(() => {
    if (!run || run.phase !== "looking") return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const started = Date.now();
    const look = async () => {
      const got = await load();
      if (stopped) return;
      if (got.checkedAt && got.checkedAt !== run.since) {
        const found = Math.max(0, got.count - run.count);
        setRun(null);
        setRunResult({ found });
        if (found) onReceived?.();
        else play("tick");
        timer = setTimeout(() => setRunResult(null), 9000);
        return;
      }
      if (Date.now() - started > 90_000) {
        setRun((r) => (r ? { ...r, phase: "missed" } : r));
        return;
      }
      timer = setTimeout(look, 4000);
    };
    timer = setTimeout(look, 800);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [run, load, onReceived]);

  const toggleRun = () => {
    play("tick");
    setRunResult(null);
    setRun((r) => (r ? null : { phase: "ready", since: status?.lastCheckedAt ?? null, count: waiting }));
  };

  const mark = (step: string, value: boolean) => {
    play(value ? "success" : "tick");
    setDoneRaw(JSON.stringify({ ...done, [step]: value }));
  };

  async function createToken() {
    await lock.run(async () => {
      const res = await fetch("/api/email-import", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) {
        toast.push("Could not create a token", { detail: "Try again in a moment.", tone: "bad" });
        return;
      }
      setToken(data.token);
      void load();
    });
  }

  async function turnOff(): Promise<string | void> {
    const res = await fetch(`/api/email-import${purge ? "?purge=1" : ""}`, { method: "DELETE" });
    if (!res.ok) return "Could not turn it off. Try again.";
    setToken(null);
    setStarted(false);
    setConfirmOff(false);
    await load();
    onReceived?.();
    toast.push("Email sync turned off", {
      detail: "Your token is deleted. Saved statements are untouched.",
      tone: "good",
      cue: "off",
    });
  }

  if (!status) return <div className="card h-40 animate-pulse" aria-busy />;

  const local = /localhost|127\.0\.0\.1|\[::1\]/.test(origin);
  const script = buildAppsScript({ url: `${origin}/api/inbound`, token: token ?? "CREATE_A_TOKEN_FIRST" });
  // The script has run at least once: it reported a check or sent a statement.
  const connected = Boolean(status.lastCheckedAt || status.lastUsedAt);

  const leftover = (from: Mode | null) =>
    from === "main"
      ? [done.label && "Label filter", (token || connected) && "Script"].filter(Boolean)
      : from === "spare"
        ? [done.forward && "Forwarding and its filter", done.label && "Label filter", (token || connected) && "Script"].filter(
            Boolean
          )
        : [];

  const choose = (value: Mode) => {
    play("tick");
    setStarted(true);
    if (value === mode) return setSwitchTo(null);
    if (leftover(mode).length) return setSwitchTo(value);
    setMode(value);
  };

  const confirmSwitch = () => {
    if (!switchTo) return;
    setDoneRaw(null);
    setMode(switchTo);
    setSwitchTo(null);
  };

  const accountName = (m: Mode | null) => (m === "main" ? "main Gmail account" : "spare Gmail account");
  const switchNote = switchTo && (
    <ConfirmDialog
      title={`Switch to your ${accountName(switchTo)}?`}
      tone="accent"
      confirmLabel="Switch"
      busyLabel="Switching"
      cancelLabel="Stay"
      onConfirm={async () => confirmSwitch()}
      onCancel={() => setSwitchTo(null)}
    >
      <p>Steps start again. Remove these from your {accountName(mode)} first:</p>
      <span className="mt-2 flex flex-wrap gap-1.5">
        {leftover(mode).map((t) => (
          <span key={String(t)} className="rounded-md bg-surface2 px-2 py-0.5 text-xs text-ink">
            {t}
          </span>
        ))}
      </span>
    </ConfirmDialog>
  );

  const choice = (
    <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Which Gmail account to use">
      {WAYS.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => choose(o.value)}
          aria-pressed={mode === o.value}
          className={`rounded-xl border p-3 text-left transition-colors ${
            mode === o.value ? "border-accent bg-accentSoft" : "border-line hover:border-muted"
          }`}
        >
          <span className="flex items-start gap-2.5">
            <span
              className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border ${
                mode === o.value ? "border-accent bg-accent text-white" : "border-muted"
              }`}
              aria-hidden
            >
              {mode === o.value && <Check size={10} strokeWidth={3} />}
            </span>
            <span className="min-w-0 flex-1">
              <WayHead value={o.value} />
              <MiniFlow steps={o.flow} />
            </span>
          </span>
        </button>
      ))}
    </div>
  );

  const ticks = (items: string[]) => (
    <span className="mt-1.5 flex flex-wrap gap-1.5">
      {items.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-md border border-line px-1.5 py-0.5 text-[11px] text-ink2">
          <Check size={11} className="text-good" aria-hidden />
          {t}
        </span>
      ))}
    </span>
  );

  const searchAct = (text: string, note?: string) => (
    <Act Icon={Search}>
      Paste this in the Gmail search box{note}
      <Snippet text={text} />
    </Act>
  );
  const filterAct = (
    <Act Icon={Filter}>
      <Path items={["Filter icon in the search box", "Create filter"]} />
    </Act>
  );
  const labelAct = (
    <Act Icon={Tag}>
      <Path items={["Apply the label", "New label"]} />, type:
      <Snippet text={RECEIVED_LABEL} />
      {ticks(["Never send it to Spam", "Also apply to matching conversations"])}
      <span className="mt-1.5 block">
        Then <b>Create filter</b>.
      </span>
    </Act>
  );

  const steps: { key: string; Icon: LucideIcon; title: string; account?: "main" | "spare"; done: boolean; body: React.ReactNode }[] = [
    ...(mode === "main"
      ? [
          {
            key: "label",
            Icon: Tag,
            title: "Label your statements",
            account: "main" as const,
            done: Boolean(done.label),
            body: (
              <ul className="space-y-3">
                {searchAct(STATEMENT_QUERY)}
                {filterAct}
                {labelAct}
              </ul>
            ),
          },
        ]
      : [
          {
            key: "forward",
            Icon: Forward,
            title: "Forward statements to your spare Gmail account",
            account: "main" as const,
            done: Boolean(done.forward),
            body: (
              <ul className="space-y-3">
                <Act Icon={Mail}>
                  <Path items={["Settings", "Forwarding and POP/IMAP", "Add a forwarding address"]} />
                  <span className="mt-1 block">Enter your spare Gmail address, then confirm it from that inbox. Keep <b>Disable forwarding</b> selected.</span>
                </Act>
                {searchAct(STATEMENT_QUERY)}
                {filterAct}
                <Act Icon={Forward}>
                  <Path items={["Forward it to", "Your spare Gmail address", "Create filter"]} />
                </Act>
              </ul>
            ),
          },
          {
            key: "label",
            Icon: Tag,
            title: "Label them in your spare Gmail account",
            account: "spare" as const,
            done: Boolean(done.label),
            body: (
              <ul className="space-y-3">
                {searchAct("{from:your.main@gmail.com to:your.main@gmail.com}", ", with your main Gmail address in both places")}
                {filterAct}
                {labelAct}
              </ul>
            ),
          },
        ]),
    {
      key: "token",
      Icon: KeyRound,
      title: "Create your import token",
      done: status.enabled,
      body: (
        <ul className="space-y-3">
          <Act Icon={KeyRound}>
            It lets your script add PDFs here, and nothing else.
            <span className="mt-2 block">
              {token ? (
                <span className="inline-flex items-center gap-1.5 text-good">
                  <Check size={14} aria-hidden /> Created and filled into the script
                </span>
              ) : (
                <button
                  type="button"
                  onClick={createToken}
                  disabled={lock.isPending()}
                  className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-40"
                >
                  {status.enabled ? "Create a new token" : "Create token"}
                </button>
              )}
            </span>
          </Act>
        </ul>
      ),
    },
    {
      key: "script",
      Icon: TerminalSquare,
      title: "Add the script",
      account: mode === "main" ? "main" : "spare",
      done: connected,
      body: (
        <ul className="space-y-3">
          <Act Icon={TerminalSquare}>
            <Path
              items={[
                <a key="s" href="https://script.google.com/home" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
                  script.google.com
                </a>,
                "New project",
              ]}
            />
            <span className="mt-1 block text-muted">
              Google opens your first signed-in account. Check the picture at the top right is your{" "}
              <b>{mode === "main" ? "main" : "spare"} Gmail account</b>, or switch to it there.
            </span>
          </Act>
          <Act Icon={Pencil}>
            Click <b>Untitled project</b> at the top and rename it:
            <Snippet text={SCRIPT_NAME} />
          </Act>
          <Act Icon={Copy}>
            Replace the code with this, then click <b>Save project to Drive</b>.
            {token ? (
              <div className="mt-2 rounded-lg border border-line bg-surface2">
                <div className="flex items-center justify-between border-b border-line px-2.5 py-1.5 text-xs text-muted">
                  <span>Code.gs</span>
                  <CopyButton text={script} label="Copy script" />
                </div>
                <pre className="max-h-40 select-all overflow-auto p-2.5 font-mono text-[11px] leading-relaxed text-ink">{script}</pre>
              </div>
            ) : (
              <span className="mt-1 block text-muted">Create a token first. It is filled in for you.</span>
            )}
          </Act>
          <Act Icon={Play}>
            Check <b>setup</b> is shown next to <b>Debug</b> (it should be already), then click <b>Run</b>.
          </Act>
          <Act Icon={ShieldCheck}>
            Google then shows three screens. Click:
            <ol className="mt-2 space-y-1.5">
              {[
                { screen: "Authorization required", click: ["Review permissions"] },
                {
                  screen: "Google hasn't verified this app",
                  click: [`Go to ${SCRIPT_NAME} (unsafe)`],
                  note: "Google shows this for every script you make yourself. The developer named is you.",
                },
                { screen: `${SCRIPT_NAME} wants access`, click: ["Select all", "Continue"] },
              ].map((g, i) => (
                <li key={g.screen} className="flex gap-2 rounded-lg border border-line px-2.5 py-1.5">
                  <span className="mt-px grid h-4 w-4 shrink-0 place-items-center rounded-full bg-surface2 text-[10px] font-semibold text-ink2">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] text-muted">{g.screen}</span>
                    <Path items={g.click} />
                    {g.note && <span className="mt-1 block text-[11px] text-muted">{g.note}</span>}
                  </span>
                </li>
              ))}
            </ol>
            <span className="mt-1.5 block text-muted">
              If it asks for an account, pick your {mode === "main" ? "main" : "spare"} Gmail account.
            </span>
          </Act>
          <Act Icon={PlugZap}>
            When the log says <b>Execution completed</b>, check the connection here.
            <span className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void checkConnection()}
                disabled={checking || !status.enabled}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-40"
              >
                <RefreshCw size={13} className={checking ? "animate-spin" : ""} aria-hidden />
                {checking ? "Checking" : "Check connection"}
              </button>
              {notYet && (
                <span className="text-muted">Not yet. Run setup again and allow access, then check.</span>
              )}
            </span>
          </Act>
        </ul>
      ),
    },
  ];
  const current = steps.findIndex((s) => !s.done);
  const doneCount = steps.filter((s) => s.done).length;

  const section = (text: string) => (
    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">{text}</p>
  );

  const progress = (
    <div className="mb-3">
      <div className="flex gap-1" aria-hidden>
        {steps.map((s, i) => (
          <span
            key={s.key}
            className={`h-1.5 flex-1 rounded-full ${s.done ? "bg-good" : i === current ? "bg-accent" : "bg-surface2"}`}
          />
        ))}
      </div>
      <p className="mt-1.5 text-xs text-muted">
        {current === -1 ? "All done" : `Step ${current + 1} of ${steps.length}`} · {doneCount} done
      </p>
    </div>
  );

  const stepList = (
    <ol className="stepper">
      {steps.map((s, i) => {
        const manual = s.key === "forward" || s.key === "label";
        return (
          <li key={s.key} className={`stepper-item ${s.done ? "is-done" : i === current ? "is-current" : ""}`}>
            <span className="stepper-dot" aria-hidden>
              {s.done ? <Check size={14} strokeWidth={2.5} /> : i + 1}
            </span>
            <div className="min-w-0 flex-1 pb-2">
              <Fold
                open={i === current || (s.key === "script" && Boolean(token))}
                icon={<s.Icon size={15} className="shrink-0 text-accent" aria-hidden />}
                title={
                  <span className="flex flex-wrap items-center gap-2">
                    <span className={s.done ? "text-ink2" : ""}>{s.title}</span>
                    {s.account && <Where account={s.account} />}
                  </span>
                }
              >
                {s.body}
                {manual &&
                  (s.done ? (
                    <button type="button" onClick={() => mark(s.key, false)} className="mt-3 text-xs text-muted hover:text-ink">
                      Not done yet? Undo
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => mark(s.key, true)}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
                    >
                      <Check size={13} aria-hidden /> Done, next step
                    </button>
                  ))}
              </Fold>
            </div>
          </li>
        );
      })}
    </ol>
  );

  // The two ways stay in view above the steps, so it is always clear which one they belong to.
  const stepper = (
    <div className="space-y-4">
      <div>
        {section("Which Gmail account")}
        {choice}
        {switchNote}
      </div>
      {mode ? (
        <div>
          {section(`Steps for ${mode === "spare" ? "a spare Gmail account" : "your main Gmail account"}`)}
          {progress}
          {stepList}
        </div>
      ) : (
        <p className="text-xs text-muted">Pick one to see its steps. You can switch at any time.</p>
      )}
    </div>
  );

  const localNote = local && (
    <p className="rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
      This is a local copy of Outlay. Google cannot reach it, so set this up on your live site.
    </p>
  );

  // The same in every state; the button appears only when there is something to turn off.
  const removal = (
    <Fold title="Turn off or remove completely" icon={<Power size={15} className="text-bad" aria-hidden />}>
      <RemovalSteps
        mode={mode}
        action={
          status.enabled ? (
            <button
              type="button"
              onClick={() => setConfirmOff(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-bad px-4 py-2 text-sm font-medium text-white shadow-sm transition-opacity hover:opacity-90"
            >
              <Power size={15} aria-hidden />
              Turn off email sync
            </button>
          ) : undefined
        }
      />
    </Fold>
  );

  // Off, and setup not started: a short invitation.
  if (!status.enabled && !started) {
    return (
      <div className="card rise p-5">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accentSoft text-accent">
            <Mail size={20} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold">Get statements by email</h2>
            <p className="mt-1 text-sm text-ink2">New statements arrive here by themselves. Free, and no password needed.</p>
          </div>
        </div>
        <HowItWorks />
        <div className="mt-4">
          {section(mode ? "Your choice, or switch" : "Pick a Gmail account to start")}
          {choice}
          {mode && (
            <button
              type="button"
              onClick={() => setStarted(true)}
              className="mt-3 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90"
            >
              Continue setup with {mode === "spare" ? "a spare Gmail account" : "your main Gmail account"}
            </button>
          )}
        </div>
        <div className="mt-4 divide-y divide-line border-t border-line">
          <Fold title="How this stays safe" icon={<ShieldCheck size={15} className="text-good" aria-hidden />}>
            <Safety />
          </Fold>
          {removal}
        </div>
      </div>
    );
  }

  // Setting up: the steps, with a way back out.
  if (!status.enabled) {
    return (
      <div className="card rise space-y-3 p-5">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold">Set up email sync</h2>
          <button
            type="button"
            onClick={() => setStarted(false)}
            className="ml-auto rounded-lg border border-line px-2.5 py-1 text-xs text-ink2 hover:text-ink"
          >
            Not now
          </button>
        </div>
        {localNote}
        {stepper}
        <div className="border-t border-line">
          <Fold title="How this stays safe" icon={<ShieldCheck size={15} className="text-good" aria-hidden />}>
            <Safety />
          </Fold>
          {removal}
        </div>
      </div>
    );
  }

  // On: status first, everything else folded away.
  const next = nextCheck();
  return (
    <div className="card rise p-5">
      <div className="flex flex-wrap items-start gap-3">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${connected ? "bg-good/15 text-good" : "bg-warn/15 text-warn"}`}>
          <MailCheck size={20} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold">Email sync is on</h2>
          <dl className="mt-2.5 grid max-w-md grid-cols-2 gap-x-4 gap-y-2.5">
            <Stat
              Icon={History}
              label="Last checked"
              value={status.lastCheckedAt ? shortWhen(status.lastCheckedAt) : "Not yet"}
              full={status.lastCheckedAt ? `Gmail last checked ${when(status.lastCheckedAt)}` : "Gmail has not checked in yet"}
            />
            <Stat Icon={CalendarClock} label="Next check" value={next.short} full={next.full} />
            <Stat
              Icon={Mail}
              label="Last statement"
              value={status.lastUsedAt ? shortWhen(status.lastUsedAt) : "None yet"}
              full={status.lastUsedAt ? `Last statement received ${when(status.lastUsedAt)}` : "No statement received yet"}
            />
            <Stat
              Icon={Inbox}
              label="To review"
              value={waiting ? String(waiting) : "None"}
              full={waiting ? `${waiting} waiting for review below` : "Nothing waiting for review"}
              accent={waiting > 0}
            />
          </dl>
        </div>
        {connected && (
          <button
            type="button"
            onClick={toggleRun}
            aria-expanded={Boolean(run)}
            className="order-last -mt-1 inline-flex w-full items-center gap-1 rounded-md py-1 pl-[52px] text-xs font-medium text-accent hover:underline sm:order-none sm:ml-auto sm:mt-0 sm:w-auto sm:pl-0"
          >
            Can&apos;t wait? Check now
            <ChevronDown size={14} aria-hidden className={`transition-transform ${run ? "rotate-180" : ""}`} />
          </button>
        )}
      </div>

      {justConnected && (
        <p className="rise mt-3 inline-flex items-center gap-1.5 rounded-lg bg-good/15 px-3 py-1.5 text-xs font-medium text-good" role="status">
          <Check size={14} aria-hidden /> Connected. Your Gmail script checked in just now.
        </p>
      )}

      {runResult && (
        <div
          role="status"
          className={`rise mt-3 flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs ${runResult.found ? "bg-good/15 text-good" : "bg-surface2 text-ink2"}`}
        >
          <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${runResult.found ? "bg-good/20" : "bg-surface"}`}>
            {runResult.found ? <Inbox size={14} aria-hidden /> : <Check size={14} aria-hidden />}
          </span>
          <span>
            <b className="font-semibold">Checked just now.</b>{" "}
            {runResult.found
              ? `${runResult.found} new statement${runResult.found === 1 ? "" : "s"}, added to the review list below.`
              : "Nothing new in Gmail since the last check."}
          </span>
        </div>
      )}

      {run && (
        <div className="rise mt-3 rounded-xl border border-line bg-surface2/50 p-3">
          <ol className="grid gap-2 sm:grid-cols-3">
            <RunStep n={1} Icon={TerminalSquare} title="Open your script">
              <a
                href="https://script.google.com/home"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setRun((r) => (r && r.phase === "ready" ? { ...r, phase: "away" } : r))}
                className="text-accent hover:underline"
              >
                script.google.com
              </a>{" "}
              as your <b>{mode === "main" ? "main" : "spare"} Gmail account</b> › <b>{SCRIPT_NAME}</b>
            </RunStep>
            <RunStep n={2} Icon={Play} title="Run syncStatements">
              Pick it next to <b>Debug</b>, then click <b>Run</b>
            </RunStep>
            <RunStep n={3} Icon={MailCheck} title="Come back here">
              Outlay spots the run and shows what arrived
            </RunStep>
          </ol>
          <div className="mt-3 flex min-h-7 flex-wrap items-center gap-2 text-xs" role="status">
            {run.phase === "looking" ? (
              <span className="inline-flex items-center gap-2 text-ink2">
                <Loader2 size={14} className="animate-spin text-accent" aria-hidden />
                Looking for your run. It usually takes under a minute.
              </span>
            ) : run.phase === "missed" ? (
              <>
                <span className="text-warn">
                  No run seen yet. Check you clicked <b>Run</b> as your {mode === "main" ? "main" : "spare"} Gmail account.
                </span>
                <button
                  type="button"
                  onClick={() => setRun((r) => (r ? { ...r, phase: "looking" } : r))}
                  className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-0.5 text-ink2 hover:text-ink"
                >
                  <RefreshCw size={12} aria-hidden /> Look again
                </button>
              </>
            ) : (
              <span className="text-muted">No rush: Gmail also checks by itself twice a day.</span>
            )}
          </div>
        </div>
      )}

      {localNote && <div className="mt-3">{localNote}</div>}

      <div className="mt-4 divide-y divide-line border-t border-line">
        {!connected && (
          <Fold title="Finish setting up" open icon={<TerminalSquare size={15} className="text-accent" aria-hidden />}>
            {stepper}
          </Fold>
        )}
        <Fold title="How this stays safe" icon={<ShieldCheck size={15} className="text-good" aria-hidden />}>
          <Safety />
        </Fold>
        {removal}
      </div>

      {confirmOff && (
        <ConfirmDialog
          title="Turn off email sync?"
          confirmLabel="Turn off"
          busyLabel="Turning off…"
          onConfirm={turnOff}
          onCancel={() => setConfirmOff(false)}
        >
          <p className="text-sm text-ink2">Your token is deleted, so nothing more can arrive. Saved statements stay.</p>
          <p className="mt-2 rounded-lg bg-surface2 px-2.5 py-2 text-xs text-ink2">
            Done steps 1 to {mode === "main" ? 3 : 4} in Gmail first? If not, the script keeps running in your{" "}
            {mode === "main" ? "main" : "spare"} Gmail account, and Outlay simply refuses it.
          </p>
          {waiting > 0 && (
            <label className="mt-3 flex items-center gap-2 text-sm text-ink2">
              <input type="checkbox" checked={purge} onChange={(e) => setPurge(e.target.checked)} />
              Also discard the {waiting} statement{waiting === 1 ? "" : "s"} still waiting for review. Saved ones stay.
            </label>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}
