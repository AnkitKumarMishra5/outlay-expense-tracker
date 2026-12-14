"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import BankBadge from "@/components/BankBadge";
import CheckList from "@/components/CheckList";
import CheckSummary from "@/components/CheckSummary";
import TxnTable from "@/components/TxnTable";
import TxnEditor from "@/components/TxnEditor";
import AiOverlay, { BotMark, OverlayCard } from "@/components/AiOverlay";
import CategorySelect from "@/components/CategorySelect";
import EmailSync from "@/components/EmailSync";
import { Loader2, Mail as MailIcon, Upload as UploadIcon } from "lucide-react";
import { play } from "@/lib/sound";
import type { AiChange, AiStatementResult } from "@/lib/aiReview";
import { useToast } from "@/components/Toasts";
import { getJson } from "@/lib/api";
import { inr } from "@/lib/format";
import { BANKS, bankById } from "@/lib/banks";
import { runChecks, sameStatement } from "@/lib/checks";
import { useLock } from "@/lib/useLock";
import type { Detection } from "@/lib/detect";
import { CardRow, Check, ParsedTxn, StatementSummary } from "@/lib/types";

interface Parsed {
  filename: string;
  unlocked: boolean;
  parser: "ai" | "heuristic";
  detection: Detection;
  matchedCardId: string | null;
  matchNote: string | null;
  summary: StatementSummary;
  transactions: ParsedTxn[];
  checks: Check[];
}

type Status =
  | "queued"
  | "working"
  | "ready"
  | "needs-card"
  | "needs-password"
  | "rejected"
  | "failed"
  | "ai"
  | "saved";

/** "Today, 3:58 pm", "Yesterday, …" or "7 Dec, 3:58 pm", with the year when it is not this year. */
function whenAdded(at: number): string {
  const d = new Date(at);
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return `today, ${time}`;
  if (days === 1) return `yesterday, ${time}`;
  const sameYear = d.getFullYear() === new Date().getFullYear();
  const date = d.toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
  return `${date}, ${time}`;
}

/** "Axis Bank <cc@axis.bank.in>" → "Axis Bank"; a bare address stays as it is. */
function senderName(from: string): string {
  const name = from.replace(/<[^>]*>/, "").replace(/"/g, "").trim();
  return name || from.replace(/[<>]/g, "").trim();
}

interface Item {
  id: string;
  file: File;
  /** Where the file came from, and when: dropped in here, or received by email. */
  source: "upload" | "email";
  addedAt: number;
  /** For a file that came by email: what the email said, to tell statements apart before they are read. */
  email?: { subject: string | null; from: string | null; sentAt: string | null };
  status: Status;
  parsed?: Parsed;
  error?: string;
  cardId?: string | null;
  newCardLabel?: string;
  newCardBank?: string;
  linking?: boolean;
  settled?: boolean;
  password?: string;
  /** Run the AI category review after saving. Defaults to on when a review is available. */
  useAi?: boolean;
  aiNote?: string;
  aiTone?: "good" | "warn" | "bad";
  statementId?: string;
}

/** The URL is read once on load; switching tabs is tracked in state. */
const noSubscribe = () => () => {};

/** One file, however many times it is dropped. */
const fileId = (f: File) => `${f.name}-${f.size}-${Math.round(f.lastModified)}`;

interface AiInfo {
  configured: boolean;
  limit: number;
}

interface AiProgress {
  /** Every card in the batch, in the order its statements were saved. */
  deck: OverlayCard[];
  merchants: string[];
  statements: number;
  cards: number;
}

interface ReadProgress {
  /** Files in this run and how many are done. */
  total: number;
  done: number;
  /** Cards identified so far; the wallet stands in until the first one is. */
  deck: OverlayCard[];
  /** Transactions read so far, or the files themselves before any are. */
  merchants: string[];
}

interface AiOutcome {
  statements: (AiStatementResult & { file: string; card: CardRow | null })[];
  error?: string;
  /** The saved statements to send again when the review failed. */
  retry?: { statementId: string; item: Item }[];
}

const READ_STAGES = [
  "Unlocking each PDF",
  "Reading every transaction",
  "Matching each one to its card",
];

const sameCard = (a: OverlayCard, b: OverlayCard) =>
  a.bankId === b.bankId && a.label === b.label && a.last4 === b.last4;

const STATUS_LABEL: Record<Status, string> = {
  queued: "Queued",
  working: "Reading",
  ready: "Ready",
  "needs-card": "Card needed",
  "needs-password": "Password needed",
  rejected: "Not a statement",
  failed: "Failed",
  ai: "Categorising",
  saved: "Saved",
};

const STATUS_CLASS: Record<Status, string> = {
  queued: "border-line text-muted",
  working: "border-accent/50 bg-accentSoft text-accent",
  ready: "border-good/40 bg-good/10 text-good",
  "needs-card": "border-warn/40 bg-warn/10 text-warn",
  "needs-password": "border-warn/40 bg-warn/10 text-warn",
  rejected: "border-bad/40 bg-bad/10 text-bad",
  failed: "border-bad/40 bg-bad/10 text-bad",
  ai: "border-accent/50 bg-accentSoft text-accent",
  saved: "border-good/40 bg-good/10 text-good",
};

export default function Upload() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [cards, setCards] = useState<CardRow[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [ai, setAi] = useState<AiInfo>({ configured: false, limit: 2 });
  const [aiProgress, setAiProgress] = useState<AiProgress | null>(null);
  const [aiOutcome, setAiOutcome] = useState<AiOutcome | null>(null);
  const [readProgress, setReadProgress] = useState<ReadProgress | null>(null);
  const readRun = useRef(0);
  const [decisions, setDecisions] = useState<
    Record<string, { keep: boolean; category: string }>
  >({});
  const [applied, setApplied] = useState<number | null>(null);
  const applying = useLock();
  const outcomeRef = useRef<HTMLDivElement>(null);
  const toast = useToast();
  // The queue reads from here, not from the render it started in, so files
  // dropped while it runs are picked up instead of waiting for another click.
  const itemsRef = useRef<Item[]>([]);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  const reading = useRef(false);
  const adding = useLock();
  const linkedTab = useSyncExternalStore(
    noSubscribe,
    () => new URLSearchParams(window.location.search).get("tab"),
    () => null,
  );
  const [chosenTab, setChosenTab] = useState<"files" | "email" | null>(null);
  /** Whether email sync is on; null until known. When it is on, the page opens on it. */
  const [syncOn, setSyncOn] = useState<boolean | null>(null);
  const tab =
    chosenTab ??
    (linkedTab === "email" || linkedTab === "files"
      ? linkedTab
      : syncOn === null
        ? null
        : syncOn
          ? "email"
          : "files");
  /** Review items that came from the email inbox: item id to inbox id, so saving can close them there. */
  const [inboxOf, setInboxOf] = useState<Record<string, string>>({});
  /** Inbox files already pulled into the list, so checking again does not add them twice. */
  const seenInbox = useRef(new Set<string>());
  const [inboxCheck, setInboxCheck] = useState(0);
  /** Emailed statements being fetched: "listing" until the inbox answers, then how many of them have arrived. */
  const [inboxLoad, setInboxLoad] = useState<"listing" | { done: number; total: number } | null>("listing");
  /** The first look at the inbox found nothing waiting. */
  const [inboxEmpty, setInboxEmpty] = useState(false);
  const emptyToldRef = useRef(false);

  const switchTab = (next: "files" | "email") => {
    setChosenTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  };

  useEffect(() => {
    if (aiOutcome)
      outcomeRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
  }, [aiOutcome]);

  const loadCards = () =>
    getJson<{ cards: CardRow[]; ai?: AiInfo }>("/api/cards").then((d) => {
      if (!d) return;
      setCards(d.cards ?? []);
      if (d.ai) setAi(d.ai);
    });

  /** AI reviews still available on a card this month. */
  const aiLeft = (cardId: string | null | undefined) => {
    if (!cardId) return 0;
    const card = cards.find((c) => c.id === cardId);
    return Math.max(0, ai.limit - (card?.ai_used ?? 0));
  };
  const wantsAi = (item: Item) => ai.configured && (item.useAi ?? true);
  useEffect(() => {
    loadCards();
  }, []);

  // Statements that arrived by email join the review list as if they had been
  // dropped in, so they are read, checked and saved together with any others.
  useEffect(() => {
    void (async () => {
      const d = await getJson<{
        files: {
          id: string;
          filename: string;
          receivedAt: string;
          subject: string | null;
          from: string | null;
          sentAt: string | null;
        }[];
      }>("/api/inbox");
      const fresh = (d?.files ?? []).filter((f) => !seenInbox.current.has(f.id));
      if (inboxCheck === 0 && d && !fresh.length) setInboxEmpty(true);
      setInboxLoad(fresh.length ? { done: 0, total: fresh.length } : null);
      fresh.forEach((f) => seenInbox.current.add(f.id));
      const opened = (
        await Promise.all(
          fresh.map(async (f) => {
            const res = await fetch(`/api/inbox/${f.id}`).catch(() => null);
            const blob = res?.ok ? await res.blob() : null;
            setInboxLoad((s) => (s && s !== "listing" ? { ...s, done: s.done + 1 } : s));
            if (!blob) return null;
            const file = new File([blob], f.filename, {
              type: "application/pdf",
              lastModified: Date.parse(f.receivedAt),
            });
            return { file, inboxId: f.id, email: { subject: f.subject, from: f.from, sentAt: f.sentAt } };
          }),
        )
      ).filter((o): o is NonNullable<typeof o> => !!o);
      setInboxLoad(null);
      if (!opened.length) return;
      setInboxOf((prev) => ({
        ...prev,
        ...Object.fromEntries(opened.map((o) => [fileId(o.file), o.inboxId])),
      }));
      setItems((prev) => {
        const have = new Set(prev.map((i) => i.id));
        const added = opened.filter((o) => !have.has(fileId(o.file)));
        return [
          ...prev,
          ...added.map((o) => ({
            id: fileId(o.file),
            file: o.file,
            source: "email" as const,
            addedAt: o.file.lastModified,
            email: o.email,
            status: "queued" as Status,
          })),
        ];
      });
    })();
  }, [inboxCheck]);

  useEffect(() => {
    if (!inboxEmpty || !syncOn || emptyToldRef.current) return;
    emptyToldRef.current = true;
    toast.push("No new statements by email", {
      detail: "Anything that arrives shows up here for review.",
      tone: "info",
      cue: null,
    });
  }, [inboxEmpty, syncOn, toast]);

  function addFiles(list: FileList | File[] | null) {
    if (!list) return;
    const incoming = Array.from(list).filter(
      (f) =>
        f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"),
    );
    const skipped = Array.from(list).length - incoming.length;
    if (skipped > 0)
      toast.push(`${skipped} file(s) skipped`, {
        detail: "Only PDF statements are accepted.",
        tone: "warn",
      });
    if (!incoming.length) return;
    const have = new Set(items.map((i) => i.id));
    const fresh = incoming.filter(
      (f, k) =>
        !have.has(fileId(f)) &&
        incoming.findIndex((g) => fileId(g) === fileId(f)) === k,
    );
    if (fresh.length < incoming.length) {
      const n = incoming.length - fresh.length;
      toast.push(`${n} file${n === 1 ? " is" : "s are"} already in the list`, {
        detail: "The same file was added twice, so it is only read once.",
        tone: "warn",
      });
    }
    if (!fresh.length) return;
    play("drop");
    setItems((prev) => [
      ...prev,
      ...fresh.map((file) => ({
        id: fileId(file),
        file,
        source: "upload" as const,
        addedAt: Date.now(),
        status: "queued" as Status,
      })),
    ]);
  }

  async function parseOne(
    item: Item,
    overrides?: { password?: string },
  ): Promise<Item> {
    const form = new FormData();
    form.set("file", item.file);
    if (item.cardId) form.set("cardId", item.cardId);
    const password = overrides?.password ?? item.password;
    if (password) form.set("password", password);

    let res: Response;
    try {
      res = await fetch("/api/statements/parse", {
        method: "POST",
        body: form,
      });
    } catch {
      return {
        ...item,
        status: "failed",
        error:
          "The connection dropped while reading this file. Remove it and add it again to retry.",
      };
    }
    const data = await res.json().catch(() => null);

    if (!res.ok) {
      if (data?.notAStatement)
        return { ...item, status: "rejected", error: data.error };
      if (data?.needsPassword)
        return { ...item, status: "needs-password", error: data.error };
      return {
        ...item,
        status: "failed",
        error: data?.error ?? "Could not read this file.",
      };
    }
    const parsed = data as Parsed;
    // Caught here rather than at save, where it would only say there is nothing to save.
    if (parsed.transactions.length === 0) {
      return {
        ...item,
        parsed,
        status: "failed",
        error:
          (parsed.summary.totalDue ?? 0) > 0
            ? "The amount due was read, but none of the transactions were. Nothing will be saved from this file."
            : "No transactions were found on this statement, so there is nothing to save.",
      };
    }
    return {
      ...item,
      parsed,
      cardId: item.cardId ?? parsed.matchedCardId ?? null,
      status: (item.cardId ?? parsed.matchedCardId) ? "ready" : "needs-card",
    };
  }

  function applyEdits(itemId: string, next: ParsedTxn[]) {
    setItems((prev) =>
      prev.map((i) => {
        if (i.id !== itemId || !i.parsed) return i;
        const kept = i.parsed.checks.filter(
          (c) => c.id === "continuity" || c.id === "already-saved",
        );
        const parsed = { ...i.parsed, transactions: next };
        return {
          ...i,
          parsed: {
            ...parsed,
            checks: [
              ...runChecks(
                {
                  parser: "heuristic",
                  summary: parsed.summary,
                  transactions: next,
                },
                [],
              ),
              ...kept,
            ],
            edited: true,
          },
        };
      }),
    );
  }

  function failedChecksum(checks: Check[]) {
    return checks.some(
      (c) =>
        (c.id === "debit-tally" || c.id === "credit-tally") &&
        c.status === "fail",
    );
  }

  /**
   * Read every waiting file, one at a time, until none are left. Each file is
   * tried once per run, so one that still needs a password cannot loop.
   */
  async function runQueue(also: Status[] = ["needs-password"]) {
    if (reading.current) return;
    reading.current = true;
    setBusy(true);
    const tried = new Set<string>();
    const waiting = itemsRef.current.filter(
      (i) => i.status === "queued" || also.includes(i.status),
    );
    // A batch gets the scanning panel; a single file reads too fast to need it.
    const showPanel = waiting.length > 1;
    const identified: OverlayCard[] = [];
    const read: string[] = [];
    const wallet = cards.map((c) => ({
      bankId: c.bank_id,
      label: c.card_label,
      last4: c.last4,
    }));
    const report = (done: number, total: number) =>
      setReadProgress({
        total,
        done,
        deck: identified.length ? [...identified] : wallet,
        merchants: read.length
          ? [...read]
          : waiting.map((i) => i.email?.subject || i.file.name),
      });
    if (showPanel) {
      readRun.current++;
      play("scan");
      report(0, waiting.length);
    }
    try {
      for (;;) {
        const next = itemsRef.current.find(
          (i) =>
            !tried.has(i.id) &&
            (i.status === "queued" || also.includes(i.status)),
        );
        if (!next) break;
        tried.add(next.id);
        setItems((prev) =>
          prev.map((i) => (i.id === next.id ? { ...i, status: "working" } : i)),
        );
        const done = await parseOne(next).catch((): Item => ({
          ...next,
          status: "failed",
          error: "Could not read this file.",
        }));
        play(done.parsed ? "read" : "error");
        if (showPanel) {
          const card = cardForOverlay(done);
          if (card && !identified.some((c) => sameCard(c, card)))
            identified.push(card);
          if (done.parsed)
            read.push(...done.parsed.transactions.map((t) => t.description));
          report(tried.size, Math.max(waiting.length, tried.size));
        }
        // Kept if the list was cleared or the file removed mid-read.
        setItems((prev) => prev.map((i) => (i.id === next.id ? done : i)));
        itemsRef.current = itemsRef.current.map((i) =>
          i.id === next.id ? done : i,
        );
      }
    } finally {
      reading.current = false;
      setBusy(false);
      setReadProgress(null);
    }
  }

  /** The card a read statement belongs to: the one in the wallet, or what the statement says it is. */
  function cardForOverlay(item: Item): OverlayCard | null {
    const own = cards.find((c) => c.id === item.cardId);
    if (own)
      return { bankId: own.bank_id, label: own.card_label, last4: own.last4 };
    const d = item.parsed?.detection;
    if (!d?.bankId) return null;
    return {
      bankId: d.bankId,
      label: d.productName ?? d.bankName ?? "Credit card",
      last4: d.last4,
    };
  }

  /**
   * A password typed once is saved to the card and learned as a pattern, so
   * the other locked statements from that bank usually open now too.
   */
  async function unlockWith(item: Item) {
    if (reading.current) return;
    setItems((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, status: "working" } : x)),
    );
    const done = await parseOne(item, { password: item.password });
    play(done.parsed ? "read" : "error");
    setItems((prev) => prev.map((x) => (x.id === item.id ? done : x)));
    itemsRef.current = itemsRef.current.map((x) =>
      x.id === item.id ? done : x,
    );
    if (
      done.status !== "needs-password" &&
      itemsRef.current.some((x) => x.status === "needs-password")
    ) {
      await runQueue();
    }
  }

  /** Save the suggestions the reader kept. Nothing the AI proposed is written before this. */
  async function applySuggestions(changes: AiChange[]) {
    const picked = changes
      .filter(
        (ch) => decisions[ch.id]?.keep && decisions[ch.id].category !== ch.from,
      )
      .map((ch) => ({ id: ch.id, category: decisions[ch.id].category }));
    if (!picked.length) {
      setApplied(0);
      toast.push("Nothing applied", {
        detail: "Every suggestion was left out.",
        tone: "info",
      });
      return;
    }
    const res = await fetch("/api/transactions/recategorize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ changes: picked }),
    }).catch(() => null);
    if (!res?.ok) {
      toast.push("Those changes could not be saved.", { tone: "bad" });
      return;
    }
    play("settle");
    setApplied(picked.length);
    toast.push(
      `${picked.length} categor${picked.length === 1 ? "y" : "ies"} updated`,
      { tone: "good" },
    );
  }

  function suggestedName(d?: Parsed["detection"]): string {
    if (d?.productName) return d.productName;
    if (!d?.bankId) return "";
    return d.last4
      ? `${bankById(d.bankId).name} ${d.last4}`
      : `${bankById(d.bankId).name} card`;
  }

  function createCardFor(item: Item) {
    return adding.run(() => addCard(item), item.id);
  }

  async function addCard(item: Item) {
    const d = item.parsed?.detection;
    const bankId = item.newCardBank ?? d?.bankId ?? "other";
    const label =
      item.newCardLabel?.trim() ||
      suggestedName(d) ||
      `${bankById(bankId).name} card`;
    const res = await fetch("/api/cards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bankId,
        cardLabel: label,
        last4: d?.last4 ?? undefined,
      }),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (!res?.ok || !data?.id) {
      toast.push("Could not add card", {
        detail: data?.error ?? "Check your connection and try again.",
        tone: "bad",
      });
      return;
    }
    await loadCards();
    // Other statements in the batch from this same card link to it now,
    // rather than each asking for a card of its own.
    const sameCard = (other: Item) => {
      const o = other.parsed?.detection;
      if (
        other.id === item.id ||
        other.status !== "needs-card" ||
        !o?.bankId ||
        o.bankId !== bankId
      )
        return false;
      return d?.last4 ? o.last4 === d.last4 : !o.last4;
    };
    const linked = itemsRef.current.filter(sameCard).length;
    setItems((prev) =>
      prev.map((i) =>
        i.id === item.id || sameCard(i)
          ? { ...i, cardId: data.id, status: "ready" }
          : i,
      ),
    );
    toast.push("Card added", {
      detail: linked
        ? `${label}, with ${linked} more statement${linked === 1 ? "" : "s"} from it`
        : label,
      tone: "good",
    });
  }

  async function saveAll() {
    setBusy(true);
    setAiOutcome(null);
    let saved = 0;
    const targets = items.filter(
      (i) =>
        i.status === "ready" && i.parsed && i.cardId && !duplicates.has(i.id),
    );
    const patch = (id: string, next: Partial<Item>) =>
      setItems((prev) =>
        prev.map((i) => (i.id === id ? { ...i, ...next } : i)),
      );
    const spentCopy =
      "This card has had both of its AI reviews this month, so the keyword categories were kept. They come back on the 1st.";

    // Save everything first. AI only ever looks at statements that are already kept.
    const review: { statementId: string; item: Item }[] = [];
    for (const item of targets) {
      const res = await fetch("/api/statements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cardId: item.cardId,
          ...item.parsed,
          paid: item.settled ?? false,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        patch(item.id, { status: "failed", error: data.error });
        continue;
      }
      saved++;
      const { id: statementId } = (await res.json().catch(() => ({}))) as {
        id?: string;
      };
      const inboxId = inboxOf[item.id];
      if (inboxId)
        void fetch(`/api/inbox/${inboxId}?outcome=imported`, {
          method: "DELETE",
        });
      if (wantsAi(item) && statementId && aiLeft(item.cardId) > 0) {
        review.push({ statementId, item });
        patch(item.id, { status: "ai", statementId });
      } else {
        patch(item.id, {
          status: "saved",
          statementId,
          aiTone: "warn",
          aiNote: wantsAi(item) ? spentCopy : undefined,
        });
      }
    }
    // With a review to follow, its outcome speaks for the save as well, so
    // the two do not land as a pair of toasts.
    if (saved && !review.length)
      toast.push(`${saved} statement${saved === 1 ? "" : "s"} saved`, {
        tone: "good",
      });
    if (!review.length) {
      setBusy(false);
      if (saved) setTimeout(() => router.push("/statements"), 800);
      return;
    }

    await runReview(review);
  }

  /** The AI half of saving, kept apart so a failed review can be tried again without saving twice. */
  async function runReview(review: { statementId: string; item: Item }[]) {
    const patch = (id: string, next: Partial<Item>) =>
      setItems((prev) =>
        prev.map((i) => (i.id === id ? { ...i, ...next } : i)),
      );
    const spentCopy =
      "This card has had both of its AI reviews this month, so the keyword categories were kept. They come back on the 1st.";
    setBusy(true);
    setAiOutcome(null);
    setApplied(null);
    for (const x of review)
      patch(x.item.id, { status: "ai", aiNote: undefined, aiTone: undefined });

    // One model call for the whole batch, one review off each card involved.
    play("scan");
    const deck = [...new Set(review.map((r) => r.item.cardId))]
      .map((id) => cards.find((c) => c.id === id))
      .filter((c): c is CardRow => Boolean(c))
      .map((c) => ({ bankId: c.bank_id, label: c.card_label, last4: c.last4 }));
    setAiProgress({
      deck,
      merchants: review.flatMap((r) =>
        r.item.parsed!.transactions.map((t) => t.description),
      ),
      statements: review.length,
      cards: new Set(review.map((r) => r.item.cardId)).size,
    });
    const r = await fetch("/api/statements/recategorize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ statementIds: review.map((x) => x.statementId) }),
    });
    const body = await r.json().catch(() => ({}));
    setAiProgress(null);
    setBusy(false);
    if (body?.cards) {
      setCards((prev) =>
        prev.map((c) =>
          body.cards[c.id] ? { ...c, ai_used: body.cards[c.id].used } : c,
        ),
      );
    }
    const byId = new Map(review.map((x) => [x.statementId, x.item]));
    if (!r.ok) {
      const error =
        body.error ??
        "The AI could not review these statements right now. Your categories are unchanged, and this did not use up a review.";
      for (const x of review)
        patch(x.item.id, { status: "saved", aiTone: "warn", aiNote: error });
      toast.push("Saved, but the AI review did not happen", {
        detail: error,
        tone: "warn",
        duration: 7000,
      });
      setAiOutcome({ statements: [], error, retry: review });
      return;
    }
    play("sparkle");
    const results = (body.statements ?? []) as AiStatementResult[];
    for (const st of results) {
      const item = byId.get(st.id);
      if (!item) continue;
      patch(item.id, {
        status: "saved",
        aiTone: st.skipped ? "warn" : "good",
        aiNote: st.skipped
          ? spentCopy
          : st.suggested === 0
            ? `AI looked at all ${st.reviewed} categories and they were already right.`
            : `AI suggests ${st.suggested} change${st.suggested === 1 ? "" : "s"}. Review them below.`,
      });
    }
    setDecisions(
      Object.fromEntries(
        results.flatMap((st) =>
          st.changes.map((ch) => [ch.id, { keep: true, category: ch.to }]),
        ),
      ),
    );
    setAiOutcome({
      statements: results.map((st) => ({
        ...st,
        file: byId.get(st.id)?.file.name ?? "",
        card: cards.find((c) => c.id === st.cardId) ?? null,
      })),
    });
  }

  /**
   * Statements that would double-count: already saved for their card, or a
   * second copy of one earlier in this batch. They are named here and left
   * out of saving, rather than failing one by one when Save is pressed.
   */
  const duplicates = new Map<string, string>();
  items.forEach((item, i) => {
    if (!item.parsed || !item.cardId || item.status === "saved") return;
    const saved =
      item.parsed.matchedCardId === item.cardId &&
      item.parsed.checks.some(
        (c) => c.id === "already-saved" && c.status === "fail",
      );
    if (saved) {
      duplicates.set(
        item.id,
        "This statement is already saved for this card, so it will be skipped.",
      );
      return;
    }
    const first = items
      .slice(0, i)
      .find(
        (o) =>
          o.parsed &&
          o.cardId === item.cardId &&
          sameStatement(o.parsed.summary, item.parsed!.summary),
      );
    if (first)
      duplicates.set(
        item.id,
        `Same statement as “${first.file.name}” above, on the same card. It will be skipped.`,
      );
  });

  const counts = {
    total: items.length,
    ready: items.filter((i) => i.status === "ready" && !duplicates.has(i.id))
      .length,
    duplicates: duplicates.size,
    needsCard: items.filter((i) => i.status === "needs-card").length,
    needsPassword: items.filter((i) => i.status === "needs-password").length,
    rejected: items.filter((i) => i.status === "rejected").length,
    failed: items.filter((i) => i.status === "failed").length,
    saved: items.filter((i) => i.status === "saved").length,
  };
  const parsedCount = items.filter((i) => i.parsed).length;
  const fromInboxIds = new Set(Object.keys(inboxOf));
  const waitingFromEmail = items.filter(
    (i) => fromInboxIds.has(i.id) && i.status !== "saved",
  ).length;
  const canParse = items.some(
    (i) => i.status === "queued" || i.status === "needs-password",
  );

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">
          Import statements
        </h1>
        <p className="mt-1 text-sm text-ink2">
          Drop the PDFs in, or let them arrive by email. Each statement is
          unlocked and read, the card is identified from the statement itself,
          and nothing is saved until you approve it.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="How statements come in"
        className="inline-flex rounded-xl border border-line bg-surface p-1"
      >
        {(
          [
            { value: "email", label: "Email sync", Icon: MailIcon },
            { value: "files", label: "Upload files", Icon: UploadIcon },
          ] as const
        ).map(({ value, label, Icon }) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => switchTab(value)}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm transition-colors ${
              tab === value
                ? "bg-accent font-medium text-white shadow-sm"
                : "text-ink2 hover:bg-surface2 hover:text-ink"
            }`}
          >
            <Icon size={15} aria-hidden />
            {label}
            {value === "email" && syncOn && waitingFromEmail > 0 && (
              <span
                className={`grid h-[18px] min-w-[18px] place-items-center rounded-full px-1.5 text-[11px] font-semibold leading-none tabular ${
                  tab === value
                    ? "bg-white/25 text-white"
                    : "bg-accent/15 text-accent"
                }`}
                aria-label={`${waitingFromEmail} waiting for review`}
              >
                {waitingFromEmail}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === null && <div className="card h-40 animate-pulse" aria-busy />}

      <div className={tab === "email" ? "space-y-4" : "hidden"}>
        {waitingFromEmail > 0 && (
          <div className="rise flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-accent/40 bg-accentSoft px-4 py-3">
            <MailIcon size={18} className="shrink-0 text-accent" aria-hidden />
            <p className="min-w-0 flex-1 text-sm text-ink">
              <b>
                {waitingFromEmail} new statement
                {waitingFromEmail === 1 ? "" : "s"}
              </b>{" "}
              {waitingFromEmail === 1 ? "is" : "are"} waiting in the review list
              below.
            </p>
            <button
              type="button"
              onClick={() => switchTab("files")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink2 transition-colors hover:border-muted hover:text-ink"
            >
              <UploadIcon size={13} aria-hidden />
              Add more files
            </button>
          </div>
        )}
        <EmailSync
          onReceived={() => setInboxCheck((n) => n + 1)}
          onStatus={setSyncOn}
        />
      </div>

      <div className={tab === "files" ? "" : "hidden"}>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            addFiles(e.dataTransfer.files);
          }}
          onClick={() => fileRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileRef.current?.click();
            }
          }}
          role="button"
          tabIndex={0}
          aria-label="Choose statement PDFs to upload"
          className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed p-8 text-center outline-none transition-all duration-200 focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 ${
            dragOver
              ? "dropzone-active scale-[1.01] border-accent bg-accentSoft"
              : "border-line hover:border-muted"
          }`}
        >
          <p className="text-sm font-medium">
            Drop statement PDFs here, or click to browse
          </p>
          <p className="text-xs text-muted">
            Multiple files welcome. Password-protected files unlock
            automatically from your profile.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf"
            multiple
            hidden
            onChange={(e) => addFiles(e.target.files)}
          />
        </div>
      </div>

      {inboxLoad && (
        <div className="card rise p-5" aria-busy aria-live="polite">
          <p className="flex items-center gap-2 text-sm text-ink2">
            <Loader2 size={15} className="animate-spin text-accent" aria-hidden />
            {inboxLoad === "listing"
              ? "Checking for statements from email…"
              : `Fetching statements from email · ${inboxLoad.done} of ${inboxLoad.total}`}
          </p>
          <div className="mt-4 space-y-2.5">
            {Array.from({ length: inboxLoad === "listing" ? 2 : Math.min(3, inboxLoad.total - inboxLoad.done) || 1 }, (_, i) => (
              <div key={i} className="h-[72px] animate-pulse rounded-xl border border-line bg-surface2/50" />
            ))}
          </div>
        </div>
      )}

      {items.length > 0 && (
        <div className="card rise p-5">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-medium text-ink2">
              Review ({items.length})
            </h2>
            <div className="ml-auto flex flex-wrap gap-2 text-xs">
              {counts.ready > 0 && (
                <span className="rounded-md border border-good/40 bg-good/10 px-2 py-1 text-good">
                  {counts.ready} ready
                </span>
              )}
              {counts.needsCard > 0 && (
                <span className="rounded-md border border-warn/40 bg-warn/10 px-2 py-1 text-warn">
                  {counts.needsCard} need a card
                </span>
              )}
              {counts.duplicates > 0 && (
                <span className="rounded-md border border-bad/40 bg-bad/10 px-2 py-1 text-bad">
                  {counts.duplicates} duplicate
                </span>
              )}
              {counts.needsPassword > 0 && (
                <span className="rounded-md border border-warn/40 bg-warn/10 px-2 py-1 text-warn">
                  {counts.needsPassword} need a password
                </span>
              )}
              {counts.failed > 0 && (
                <span className="rounded-md border border-bad/40 bg-bad/10 px-2 py-1 text-bad">
                  {counts.failed} failed
                </span>
              )}
              {counts.rejected > 0 && (
                <span className="rounded-md border border-bad/40 bg-bad/10 px-2 py-1 text-bad">
                  {counts.rejected} not a statement
                </span>
              )}
              {counts.saved > 0 && (
                <span className="rounded-md border border-good/40 bg-good/10 px-2 py-1 text-good">
                  {counts.saved} saved
                </span>
              )}
            </div>
          </div>

          <ul className="space-y-2">
            {items.map((item, i) => {
              const card = cards.find((c) => c.id === item.cardId) ?? null;
              const d = item.parsed?.detection;
              return (
                <li
                  key={item.id}
                  className="rise rounded-lg border border-line p-3"
                  style={
                    {
                      "--d": `${Math.min(i, 10) * 45}ms`,
                    } as React.CSSProperties
                  }
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] ${STATUS_CLASS[item.status]}`}
                    >
                      {item.status === "working" ? (
                        <span className="spinner mr-1.5" />
                      ) : null}
                      {STATUS_LABEL[item.status]}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm" title={item.file.name}>
                        {item.file.name}
                      </p>
                      {item.email?.subject && (
                        <p className="truncate text-xs text-ink2" title={item.email.subject}>
                          {item.email.subject}
                        </p>
                      )}
                      <p
                        className="mt-0.5 flex min-w-0 items-center gap-1.5 whitespace-nowrap text-[11px] text-muted"
                        title={[
                          item.email?.from && `From ${item.email.from}`,
                          item.email?.sentAt &&
                            `Emailed ${new Date(item.email.sentAt).toLocaleString("en-IN", { dateStyle: "full", timeStyle: "medium" })}`,
                          `${item.source === "email" ? "Received" : "Added"} ${new Date(item.addedAt).toLocaleString("en-IN", { dateStyle: "full", timeStyle: "medium" })}`,
                        ]
                          .filter(Boolean)
                          .join("\n")}
                      >
                        {item.source === "email" ? (
                          <MailIcon size={12} strokeWidth={1.8} className="text-accent" aria-hidden />
                        ) : (
                          <UploadIcon size={12} strokeWidth={1.8} aria-hidden />
                        )}
                        {item.source === "email" ? "By email" : "Uploaded"}
                        {item.email?.from && (
                          <>
                            <span aria-hidden>·</span>
                            <span className="min-w-0 truncate">{senderName(item.email.from)}</span>
                          </>
                        )}
                        <span aria-hidden>·</span>
                        <span className="tabular">
                          {item.source === "email" ? "received " : ""}
                          {whenAdded(item.addedAt)}
                        </span>
                      </p>
                    </div>
                    {item.parsed && (
                      // The amount the bill comes to is the headline figure on
                      // the statement, so it is the headline figure here too.
                      <span className="flex shrink-0 items-baseline gap-1.5">
                        <span className="text-[11px] text-muted tabular">
                          {item.parsed.transactions.length} txns
                        </span>
                        <span className="text-base font-semibold tracking-tight text-ink tabular sm:text-lg">
                          {item.parsed.summary.totalDue != null
                            ? inr(item.parsed.summary.totalDue)
                            : inr(
                                item.parsed.transactions
                                  .filter((t) => t.type === "debit")
                                  .reduce((a, t) => a + t.amount, 0),
                              )}
                        </span>
                        <span className="text-[11px] text-muted">
                          {item.parsed.summary.totalDue != null
                            ? "due"
                            : "spends"}
                        </span>
                      </span>
                    )}
                    <button
                      onClick={() => {
                        play("delete");
                        setItems((prev) =>
                          prev.filter((x) => x.id !== item.id),
                        );
                        // An emailed statement taken off the list is dismissed, so it does not come back.
                        const inboxId = inboxOf[item.id];
                        if (inboxId)
                          void fetch(
                            `/api/inbox/${inboxId}?outcome=dismissed`,
                            { method: "DELETE" },
                          );
                      }}
                      aria-label={
                        fromInboxIds.has(item.id)
                          ? `Dismiss emailed ${item.file.name}`
                          : `Remove ${item.file.name}`
                      }
                      title={
                        fromInboxIds.has(item.id)
                          ? "Dismiss this emailed statement"
                          : "Remove"
                      }
                      className="rounded p-1 text-muted hover:text-bad"
                    >
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden
                      >
                        <path
                          d="M3 3l10 10M13 3L3 13"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                      </svg>
                    </button>
                  </div>

                  {item.error && (
                    <p className="mt-1.5 text-xs text-bad">{item.error}</p>
                  )}
                  {duplicates.has(item.id) && (
                    <p className="mt-2 flex flex-wrap items-baseline gap-x-2 rounded-md border border-bad/40 bg-bad/10 px-2.5 py-1.5 text-xs">
                      <span className="font-medium text-bad">Duplicate</span>
                      <span className="text-ink2">
                        {duplicates.get(item.id)}
                      </span>
                    </p>
                  )}
                  {item.aiNote && (
                    <p
                      className={`mt-1.5 text-xs ${item.aiTone === "good" ? "text-good" : item.aiTone === "bad" ? "text-bad" : "text-warn"}`}
                    >
                      {item.aiNote}
                    </p>
                  )}

                  {item.status === "needs-password" && (
                    <div className="mt-2 flex gap-2">
                      <input
                        type="password"
                        placeholder="Statement password"
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((x) =>
                              x.id === item.id
                                ? { ...x, password: e.target.value }
                                : x,
                            ),
                          )
                        }
                        className="w-56 rounded-lg border border-line bg-surface2 px-3 py-1.5 text-sm outline-none focus:border-accent"
                      />
                      <button
                        onClick={() => unlockWith(item)}
                        disabled={busy}
                        className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
                      >
                        Retry
                      </button>
                    </div>
                  )}

                  {(item.status === "needs-card" || item.status === "ready") &&
                    item.parsed && (
                      <div className="mt-2 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {card ? (
                            <span className="flex min-w-0 items-center gap-2 text-xs">
                              <BankBadge bankId={card.bank_id} size={26} />
                              <span className="min-w-0">
                                <span className="block truncate text-ink">
                                  {card.card_label}
                                  {card.last4 && (
                                    <span className="ml-1.5 text-muted tabular">
                                      •••• {card.last4}
                                    </span>
                                  )}
                                </span>
                                {d?.confidence === "high" &&
                                  item.parsed.matchedCardId === card.id && (
                                    <span className="block text-[10px] text-good">
                                      matched from the statement
                                    </span>
                                  )}
                              </span>
                            </span>
                          ) : (
                            <span className="text-xs text-warn">
                              {item.parsed.matchNote ??
                                (d?.bankName
                                  ? `${d.bankName}${d.last4 ? ` ending ${d.last4}` : ""} is not one of your cards yet`
                                  : "This statement's card could not be identified")}
                            </span>
                          )}
                          <button
                            onClick={() =>
                              setExpanded(expanded === item.id ? null : item.id)
                            }
                            className="ml-auto rounded-lg border border-line px-2.5 py-1 text-xs text-ink2 hover:border-muted"
                          >
                            {expanded === item.id
                              ? "Hide detail"
                              : "Review detail"}
                          </button>
                        </div>

                        {card ? (
                          <div className="space-y-1.5">
                            <button
                              onClick={() =>
                                setItems((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id
                                      ? {
                                          ...x,
                                          linking: true,
                                          cardId: null,
                                          status: "needs-card",
                                        }
                                      : x,
                                  ),
                                )
                              }
                              className="text-xs text-accent hover:underline"
                            >
                              Wrong card? Choose a different one
                            </button>
                            {(() => {
                              const due = item.parsed.summary.dueDate;
                              return (
                                <label
                                  className={`flex flex-wrap items-center gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                                    due
                                      ? "border-line text-ink2"
                                      : "border-warn/40 bg-warn/10 text-warn"
                                  }`}
                                >
                                  <span>
                                    {due
                                      ? "Payment due date, as read off the statement. Correct it here if it looks wrong."
                                      : "No payment due date was printed where Outlay could read it. Add it so this bill can be tracked."}
                                  </span>
                                  <input
                                    type="date"
                                    aria-label="Payment due date"
                                    value={item.parsed.summary.dueDate ?? ""}
                                    onChange={(e) => {
                                      const dueDate =
                                        e.target.value || undefined;
                                      setItems((prev) =>
                                        prev.map((x) =>
                                          x.id === item.id && x.parsed
                                            ? {
                                                ...x,
                                                parsed: {
                                                  ...x.parsed,
                                                  summary: {
                                                    ...x.parsed.summary,
                                                    dueDate,
                                                  },
                                                },
                                              }
                                            : x,
                                        ),
                                      );
                                    }}
                                    className="rounded-md border border-line bg-surface px-2 py-1 text-xs text-ink outline-none focus:border-accent"
                                  />
                                </label>
                              );
                            })()}
                            {ai.configured &&
                              item.cardId &&
                              (aiLeft(item.cardId) > 0 ? (
                                <label className="flex cursor-pointer flex-wrap items-center gap-2 text-xs text-ink2">
                                  <input
                                    type="checkbox"
                                    checked={item.useAi ?? true}
                                    onChange={(e) =>
                                      setItems((prev) =>
                                        prev.map((x) =>
                                          x.id === item.id
                                            ? { ...x, useAi: e.target.checked }
                                            : x,
                                        ),
                                      )
                                    }
                                  />
                                  Review the categories with AI after saving
                                  <span className="text-muted">
                                    {aiLeft(item.cardId)} of {ai.limit} AI
                                    reviews left for this card this month
                                  </span>
                                </label>
                              ) : (
                                <p className="text-xs text-muted">
                                  This card has had both of its AI reviews this
                                  month, so the keyword categories will be kept.
                                  They come back on the 1st.
                                </p>
                              ))}
                          </div>
                        ) : item.linking || !d?.bankId ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={item.cardId ?? ""}
                              onChange={(e) =>
                                setItems((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id
                                      ? {
                                          ...x,
                                          cardId: e.target.value || null,
                                          status: e.target.value
                                            ? "ready"
                                            : "needs-card",
                                          linking: !e.target.value,
                                        }
                                      : x,
                                  ),
                                )
                              }
                              className="max-w-[18rem] rounded-lg border border-line bg-surface2 px-2 py-1 text-xs text-ink2 outline-none focus:border-accent"
                              aria-label="Card for this statement"
                            >
                              <option value="">Choose one of your cards</option>
                              {cards.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.bank_name} · {c.card_label}
                                  {c.last4 ? ` · ${c.last4}` : ""}
                                </option>
                              ))}
                            </select>
                            {!d?.bankId && (
                              <>
                                <span className="text-xs text-muted">
                                  or add it as
                                </span>
                                <select
                                  value={item.newCardBank ?? "other"}
                                  onChange={(e) =>
                                    setItems((prev) =>
                                      prev.map((x) =>
                                        x.id === item.id
                                          ? {
                                              ...x,
                                              newCardBank: e.target.value,
                                            }
                                          : x,
                                      ),
                                    )
                                  }
                                  aria-label="Issuer for the new card"
                                  className="rounded-lg border border-line bg-surface2 px-2 py-1 text-xs text-ink2 outline-none focus:border-accent"
                                >
                                  {BANKS.map((b) => (
                                    <option key={b.id} value={b.id}>
                                      {b.name}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  value={item.newCardLabel ?? suggestedName(d)}
                                  placeholder="Card name"
                                  onChange={(e) =>
                                    setItems((prev) =>
                                      prev.map((x) =>
                                        x.id === item.id
                                          ? {
                                              ...x,
                                              newCardLabel: e.target.value,
                                            }
                                          : x,
                                      ),
                                    )
                                  }
                                  aria-label="Name for the new card"
                                  className="w-40 rounded-lg border border-line bg-surface2 px-2 py-1 text-xs outline-none focus:border-accent"
                                />
                              </>
                            )}
                            {!d?.bankId && item.newCardLabel?.trim() && (
                              <button
                                onClick={() => createCardFor(item)}
                                disabled={adding.isPending(item.id)}
                                aria-busy={adding.isPending(item.id)}
                                className="rounded-lg border border-accent bg-accentSoft px-2.5 py-1 text-xs text-accent disabled:opacity-60"
                              >
                                {adding.isPending(item.id) ? (
                                  <>
                                    <span className="spinner mr-1.5" />
                                    Adding…
                                  </>
                                ) : (
                                  "Add it"
                                )}
                              </button>
                            )}
                            {d?.bankId && (
                              <button
                                onClick={() =>
                                  setItems((prev) =>
                                    prev.map((x) =>
                                      x.id === item.id
                                        ? {
                                            ...x,
                                            linking: false,
                                            cardId: null,
                                            status: "needs-card",
                                          }
                                        : x,
                                    ),
                                  )
                                }
                                className="text-xs text-accent hover:underline"
                              >
                                Back to adding it
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={item.newCardBank ?? d.bankId ?? "other"}
                              onChange={(e) =>
                                setItems((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id
                                      ? { ...x, newCardBank: e.target.value }
                                      : x,
                                  ),
                                )
                              }
                              aria-label="Issuer for the new card"
                              className="rounded-lg border border-line bg-surface2 px-2 py-1 text-xs text-ink2 outline-none focus:border-accent"
                            >
                              {BANKS.map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.name}
                                </option>
                              ))}
                            </select>
                            <input
                              value={item.newCardLabel ?? suggestedName(d)}
                              onChange={(e) =>
                                setItems((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id
                                      ? { ...x, newCardLabel: e.target.value }
                                      : x,
                                  ),
                                )
                              }
                              placeholder="Card name"
                              aria-label="Name for the new card"
                              className="w-40 rounded-lg border border-line bg-surface2 px-2 py-1 text-xs text-ink outline-none focus:border-accent"
                            />
                            <button
                              onClick={() => createCardFor(item)}
                              disabled={
                                adding.isPending(item.id) ||
                                !(item.newCardLabel ?? suggestedName(d)).trim()
                              }
                              aria-busy={adding.isPending(item.id)}
                              className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-40"
                            >
                              {adding.isPending(item.id) ? (
                                <>
                                  <span className="spinner mr-1.5" />
                                  Adding…
                                </>
                              ) : (
                                "Add this card"
                              )}
                            </button>
                            <span className="text-xs text-muted">or</span>
                            <button
                              onClick={() =>
                                setItems((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id
                                      ? { ...x, linking: true }
                                      : x,
                                  ),
                                )
                              }
                              className="text-xs text-accent hover:underline"
                            >
                              it is a card I already added
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                  {expanded === item.id && item.parsed && (
                    <div className="rise mt-3 space-y-3 border-t border-line pt-3">
                      <CheckSummary checks={item.parsed.checks} />
                      <CheckList checks={item.parsed.checks} />
                      {editing === item.id ? (
                        <TxnEditor
                          txns={item.parsed.transactions}
                          summary={item.parsed.summary}
                          onChange={(next) => applyEdits(item.id, next)}
                          onClose={() => setEditing(null)}
                        />
                      ) : (
                        <>
                          <label className="flex cursor-pointer items-center gap-2 text-xs text-ink2">
                            <input
                              type="checkbox"
                              checked={item.settled ?? false}
                              onChange={(e) =>
                                setItems((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id
                                      ? { ...x, settled: e.target.checked }
                                      : x,
                                  ),
                                )
                              }
                            />
                            This bill is already settled
                            <span className="text-muted">
                              so it stops appearing as due
                            </span>
                          </label>
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs text-muted">
                              {failedChecksum(item.parsed.checks)
                                ? "The totals do not match what the statement printed. Correct the rows before saving."
                                : "Something read wrong? Correct it before saving."}
                            </p>
                            <button
                              onClick={() => setEditing(item.id)}
                              className={`shrink-0 rounded-lg px-2.5 py-1 text-xs ${
                                failedChecksum(item.parsed.checks)
                                  ? "bg-accent font-medium text-white hover:opacity-90"
                                  : "border border-line text-ink2 hover:border-muted"
                              }`}
                            >
                              Edit transactions
                            </button>
                          </div>
                          <div className="max-h-72 overflow-y-auto">
                            <TxnTable txns={item.parsed.transactions} />
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              onClick={() => runQueue()}
              disabled={busy || !canParse}
              className={`rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 ${busy ? "btn-busy disabled:opacity-90" : ""}`}
            >
              {busy ? (
                <>
                  <span className="spinner mr-2" />
                  Reading…
                </>
              ) : (
                `Read ${items.filter((i) => i.status === "queued").length || ""} file(s)`
              )}
            </button>
            <button
              onClick={saveAll}
              disabled={busy || counts.ready === 0}
              className="rounded-lg border border-good/50 bg-good/10 px-4 py-2 text-sm font-medium text-good hover:bg-good/20 disabled:opacity-40"
            >
              Save {counts.ready || ""} statement(s)
            </button>
            <button
              onClick={() => setItems([])}
              disabled={busy}
              className="rounded-lg border border-line px-4 py-2 text-sm text-ink2 hover:border-muted disabled:opacity-40"
            >
              Clear
            </button>
          </div>
          {parsedCount > 0 && (
            <p className="mt-3 text-xs text-muted">
              Cards are identified from the issuer name and masked digits
              printed on each statement. Anything unmatched waits here for you
              rather than being guessed.
            </p>
          )}
        </div>
      )}

      {readProgress && (
        <AiOverlay
          key={`read-${readRun.current}`}
          kicker="Reading your statements"
          title={`${readProgress.done} of ${readProgress.total} statements read`}
          footnote="Each PDF is unlocked and read on its own. Nothing is saved until you approve it."
          stages={READ_STAGES}
          cards={readProgress.deck}
          merchants={readProgress.merchants}
        />
      )}

      {aiProgress && (
        <AiOverlay
          kicker="Categorising your spends with AI"
          title={
            aiProgress.statements > 1
              ? `${aiProgress.statements} statements on ${aiProgress.cards} card${aiProgress.cards === 1 ? "" : "s"}, ${aiProgress.merchants.length} merchant names`
              : `Reading ${aiProgress.merchants.length} merchant names`
          }
          footnote="One of the two monthly AI reviews for each card here. Only merchant names are sent, never amounts or card details."
          cards={aiProgress.deck}
          merchants={aiProgress.merchants}
        />
      )}

      {aiOutcome && (
        <div ref={outcomeRef} className="card rise scroll-mt-20 p-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="ai-btn pointer-events-none px-2.5 py-1.5">
              <BotMark />
              <span className="text-xs">AI review</span>
            </span>
            <p className="text-sm text-ink2">
              {aiOutcome.error
                ? aiOutcome.error
                : (() => {
                    const reviewed = aiOutcome.statements.reduce(
                      (a, s) => a + s.reviewed,
                      0,
                    );
                    const suggested = aiOutcome.statements.reduce(
                      (a, s) => a + s.suggested,
                      0,
                    );
                    const files = aiOutcome.statements.filter(
                      (s) => !s.skipped,
                    ).length;
                    const across = `across ${files} statement${files === 1 ? "" : "s"}`;
                    if (suggested === 0)
                      return `Looked at all ${reviewed} categories ${across}. They were already right.`;
                    if (applied !== null)
                      return `Applied ${applied} of ${suggested} suggested changes ${across}.`;
                    return `Read ${reviewed} categories ${across} and suggests ${suggested} change${suggested === 1 ? "" : "s"}. Nothing is saved until you apply.`;
                  })()}
            </p>
          </div>

          {aiOutcome.statements.some(
            (s) => s.changes.length > 0 || s.skipped,
          ) && (
            <div className="mt-3 space-y-3">
              {aiOutcome.statements
                .filter((s) => s.changes.length > 0 || s.skipped)
                .map((s) => (
                  <div key={s.id} className="rounded-lg border border-line p-3">
                    <p className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="truncate text-ink" title={s.file}>
                        {s.file}
                      </span>
                      {s.card && (
                        <span className="text-muted">
                          {s.card.card_label} •••• {s.card.last4 ?? "????"}
                        </span>
                      )}
                      <span
                        className={`ml-auto ${s.skipped ? "text-warn" : "text-good"}`}
                      >
                        {s.skipped
                          ? "AI reviews for this card are used this month"
                          : `${s.suggested} of ${s.reviewed} to change`}
                      </span>
                    </p>
                    {s.changes.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {s.changes.map((ch, i) => (
                          <li
                            key={ch.id}
                            className={`ai-change-row flex flex-wrap items-center gap-2 rounded-md bg-surface2 px-2.5 py-1.5 text-xs ${
                              decisions[ch.id]?.keep ? "" : "opacity-50"
                            }`}
                            style={
                              {
                                "--d": `${Math.min(i, 12) * 40}ms`,
                              } as React.CSSProperties
                            }
                          >
                            <input
                              type="checkbox"
                              checked={decisions[ch.id]?.keep ?? false}
                              disabled={applied !== null}
                              onChange={(e) =>
                                setDecisions((prev) => ({
                                  ...prev,
                                  [ch.id]: {
                                    ...prev[ch.id],
                                    keep: e.target.checked,
                                  },
                                }))
                              }
                              aria-label={`Apply the change to ${ch.description}`}
                            />
                            <span
                              className="min-w-0 flex-1 truncate text-ink"
                              title={ch.description}
                            >
                              {ch.description}
                            </span>
                            <span className="text-muted line-through">
                              {ch.from}
                            </span>
                            <span className="text-muted" aria-hidden>
                              →
                            </span>
                            <CategorySelect
                              value={decisions[ch.id]?.category ?? ch.to}
                              onChange={(next) =>
                                setDecisions((prev) => ({
                                  ...prev,
                                  [ch.id]: { keep: true, category: next },
                                }))
                              }
                              label={`Category for ${ch.description}`}
                              disabled={applied !== null}
                            />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {applied === null &&
              aiOutcome.statements.some((s) => s.changes.length > 0) &&
              (() => {
                const all = aiOutcome.statements.flatMap((s) => s.changes);
                const kept = all.filter((ch) => decisions[ch.id]?.keep).length;
                return (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        applying.run(() => applySuggestions(all), "apply")
                      }
                      disabled={applying.isPending("apply")}
                      className="ai-btn px-4 py-2 text-sm disabled:opacity-50"
                    >
                      <BotMark />
                      {applying.isPending("apply")
                        ? "Applying…"
                        : `Apply ${kept} change${kept === 1 ? "" : "s"}`}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setApplied(0);
                        toast.push("Suggestions discarded", {
                          detail: "Your categories are unchanged.",
                          tone: "info",
                        });
                      }}
                      className="rounded-lg border border-line px-4 py-2 text-sm text-ink2 hover:border-muted"
                    >
                      Discard
                    </button>
                  </>
                );
              })()}
            {aiOutcome.error && aiOutcome.retry?.length ? (
              <button
                type="button"
                onClick={() => runReview(aiOutcome.retry!)}
                disabled={busy}
                className="ai-btn px-4 py-2 text-sm disabled:opacity-50"
              >
                <BotMark />
                Try again
              </button>
            ) : null}
            <Link
              href="/statements"
              className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90"
            >
              Continue to statements
            </Link>
            <Link
              href="/dashboard"
              className="rounded-lg border border-line px-4 py-2 text-sm text-ink2 hover:border-muted"
            >
              Dashboard
            </Link>
            {applied === null &&
              aiOutcome.statements.some((s) => s.changes.length > 0) && (
                <span className="text-xs text-muted">
                  Untick a suggestion to leave it out, or pick another category.
                </span>
              )}
          </div>
        </div>
      )}

      {tab === "files" && items.length === 0 && cards.length === 0 && (
        <p className="text-sm text-muted">
          No cards yet. Upload a statement and Outlay will offer to create the
          card from what it reads.
        </p>
      )}
      {BANKS.length === 0 && null}
    </div>
  );
}
