"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  BadgePercent,
  BedDouble,
  Check,
  Clapperboard,
  Copy,
  CreditCard as CardIcon,
  Fuel,
  Globe,
  Landmark,
  Lightbulb,
  Loader2,
  Plane,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingBasket,
  Sparkles,
  Split,
  Store,
  Target,
  Trophy,
  Utensils,
  UtensilsCrossed,
  X,
  Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import SectionTitle from "@/components/SectionTitle";
import CardThumb from "@/components/CardThumb";
import PointsHeld from "@/components/PointsHeld";
import { getJson } from "@/lib/api";
import { inr } from "@/lib/format";
import { CardRow } from "@/lib/types";
import type { CardSuggestions } from "@/lib/cardSuggestions";
import {
  REWARD_CATEGORIES,
  RewardBook,
  RewardCategory,
  capText,
  liveOffers,
  rank,
  readQuery,
  rulesFor,
  today,
  type CardRules,
  type Pick,
} from "@/lib/rewards";

interface Quota {
  configured: boolean;
  refresh: { remaining: number; limit: number };
  ask: { remaining: number; limit: number };
}
interface AskAnswer {
  summary: string;
  picks: { key: string; value: number | null; why: string }[];
  split: string | null;
  tips: string[];
}

const ICONS: Record<RewardCategory, LucideIcon> = {
  shopping: ShoppingBag,
  grocery: ShoppingBasket,
  food: UtensilsCrossed,
  dining: Utensils,
  travel: Plane,
  hotels: BedDouble,
  utilities: Zap,
  upi: QrCode,
  international: Globe,
  fuel: Fuel,
  movies: Clapperboard,
  tax: Landmark,
  offline: Store,
};
const labelOf = (c: RewardCategory) => REWARD_CATEGORIES.find((x) => x.id === c)?.label ?? c;

const EXAMPLES: { text: string; Icon: LucideIcon }[] = [
  { text: "₹65,000 iPhone on Flipkart", Icon: ShoppingBag },
  { text: "₹8,000 electricity bill", Icon: Zap },
  { text: "₹30,000 hotel on SmartBuy", Icon: BedDouble },
  { text: "₹1,200 Swiggy order", Icon: UtensilsCrossed },
];

const dayLabel = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

/** A plain card silhouette whose colours come from the card's name, for cards the app has no skin for. */
function GhostCard({ name }: { name: string }) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return (
    <span
      className="ghost-card"
      style={{ background: `linear-gradient(135deg, hsl(${h} 55% 42%), hsl(${(h + 40) % 360} 60% 24%))` }}
      aria-hidden
    >
      <span className="ghost-chip" />
      <Plus size={12} className="ghost-plus" />
    </span>
  );
}

export default function Rewards() {
  const router = useRouter();
  const [cards, setCards] = useState<CardRow[] | null>(null);
  const [book, setBook] = useState<RewardBook | null>(null);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [category, setCategory] = useState<RewardCategory>("shopping");
  const [amountText, setAmountText] = useState("");
  const [query, setQuery] = useState("");
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<AskAnswer | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [offerFilter, setOfferFilter] = useState<"all" | RewardCategory>("all");
  const [copied, setCopied] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<CardSuggestions | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestFailed, setSuggestFailed] = useState(false);
  const rankRef = useRef<HTMLDivElement>(null);

  async function suggest(force: boolean) {
    setSuggesting(true);
    setSuggestFailed(false);
    try {
      const res = await fetch("/api/rewards/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ today: today(), force }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.suggestions) setSuggestions(data.suggestions);
      else setSuggestFailed(true);
    } catch {
      setSuggestFailed(true);
    } finally {
      setSuggesting(false);
    }
  }

  useEffect(() => {
    const expired = () => router.replace("/login?expired=1");
    getJson<{ cards: CardRow[] }>("/api/cards", expired).then((d) => d && setCards(d.cards ?? []));
    getJson<{ book: RewardBook; quota: Quota; suggestions: CardSuggestions | null }>("/api/rewards", expired).then((d) => {
      if (!d) return;
      setBook(d.book);
      setQuota(d.quota);
      setSuggestions(d.suggestions);
      // Checked against the web once a day; yesterday's picks show until today's arrive.
      if (d.quota.configured && d.suggestions?.checkedOn !== today()) void suggest(false);
    });
  }, [router]);

  async function skip(name: string) {
    setSuggestions((s) => (s ? { ...s, cards: s.cards.filter((c) => c.name !== name) } : s));
    await fetch("/api/rewards/suggest/skip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    }).catch(() => null);
  }

  /** The cardholder's cards paired with their rules, in their own order. */
  const mine = useMemo(() => {
    if (!cards || !book) return { matched: [] as { card: CardRow; rules: CardRules }[], unknown: [] as CardRow[] };
    const matched: { card: CardRow; rules: CardRules }[] = [];
    const unknown: CardRow[] = [];
    for (const card of cards) {
      const rules = rulesFor(book, card.bank_id, card.card_label);
      if (rules) matched.push({ card, rules });
      else unknown.push(card);
    }
    return { matched, unknown };
  }, [cards, book]);

  const cardFor = useMemo(() => new Map(mine.matched.map((m) => [m.rules.key, m.card])), [mine]);
  const ruleSet = useMemo(() => mine.matched.map((m) => m.rules), [mine]);

  const parsed = useMemo(() => readQuery(query), [query]);
  const typedAmount = Number(amountText.replace(/[^\d.]/g, "")) || null;
  // A purchase typed in the search box leads; the amount box and the chips refine it.
  const amount = typedAmount ?? (query ? parsed.amount : null);
  const merchant = query ? parsed.merchant : null;
  const activeCategory = (query && parsed.category) || category;

  const ranking = useMemo(() => rank(ruleSet, activeCategory, amount, merchant), [ruleSet, activeCategory, amount, merchant]);
  const earning = ranking.filter((p) => (p.value ?? p.rate) > 0);
  const idle = ranking.filter((p) => (p.value ?? p.rate) <= 0);

  const bestFor = useMemo(() => REWARD_CATEGORIES.map((c) => ({ ...c, pick: rank(ruleSet, c.id)[0] ?? null })), [ruleSet]);

  const day = today();
  const offers = useMemo(() => {
    if (!book) return [];
    const keys = new Set(ruleSet.map((r) => r.key));
    return liveOffers(book.offers, day).filter((o) => keys.has(o.card));
  }, [book, ruleSet, day]);
  const shownOffers = offers.filter((o) => offerFilter === "all" || o.category === offerFilter);
  const offerKinds = [...new Set(offers.map((o) => o.category))];

  function pickCategory(c: RewardCategory) {
    setCategory(c);
    setQuery("");
    setAnswer(null);
    rankRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function ask() {
    if (!query.trim() || asking) return;
    setAsking(true);
    setNotice(null);
    setAnswer(null);
    try {
      const res = await fetch("/api/rewards/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setNotice({ tone: "bad", text: data.error ?? "Could not get an answer right now." });
      else {
        setAnswer(data);
        setQuota(data.quota);
      }
    } catch {
      setNotice({ tone: "bad", text: "Could not reach the server." });
    } finally {
      setAsking(false);
    }
  }

  async function refresh() {
    if (refreshing) return;
    setRefreshing(true);
    setNotice(null);
    try {
      const res = await fetch("/api/rewards/refresh", {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setNotice({ tone: "bad", text: data.error ?? "Could not refresh right now." });
      else {
        setBook(data.book);
        setQuota(data.quota);
        setNotice({ tone: "ok", text: data.note ?? `Updated · ${data.book.offers.length} offers` });
      }
    } catch {
      setNotice({ tone: "bad", text: "Could not reach the server." });
    } finally {
      setRefreshing(false);
    }
  }

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
      setTimeout(() => setCopied((c) => (c === code ? null : c)), 1500);
    } catch {}
  }

  const loading = !cards || !book;
  const canAi = Boolean(quota?.configured);
  const refreshLeft = quota?.refresh.remaining ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold tracking-tight">Rewards</h1>
        {book && (
          <span className="reward-pill" title="When the card rules were last checked">
            <Check size={12} aria-hidden /> Rules {dayLabel(book.checkedOn)}
          </span>
        )}
        {canAi && (
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing || refreshLeft === 0}
            className="reward-btn ml-auto"
            title={`Search the web for current rules and offers · ${refreshLeft} of ${quota?.refresh.limit ?? 0} left this month`}
          >
            {refreshing ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <RefreshCw size={14} aria-hidden />}
            <span>{refreshing ? "Searching…" : "Update rules"}</span>
            <span className="reward-btn-count tabular">{refreshLeft}</span>
          </button>
        )}
      </div>

      {notice && (
        <p role="status" className={`reward-notice ${notice.tone === "ok" ? "is-ok" : "is-bad"}`}>
          {notice.tone === "ok" ? <Check size={14} aria-hidden /> : <X size={14} aria-hidden />}
          {notice.text}
        </p>
      )}

      {loading ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div className="shimmer h-[520px] w-full" />
          <div className="shimmer h-[520px] w-full" />
        </div>
      ) : cards.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 p-10 text-center">
          <span className="reward-empty-icon">
            <CardIcon size={22} aria-hidden />
          </span>
          <p className="text-sm text-ink2">Add cards to see which one wins where.</p>
          <Link href="/settings" className="reward-btn">
            <Plus size={14} aria-hidden /> Add a card
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-4">
            <section className="card p-4 sm:p-5">
              <div className="reward-search">
                <Search size={16} className="shrink-0 text-muted" aria-hidden />
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setAnswer(null);
                  }}
                  onKeyDown={(e) => e.key === "Enter" && canAi && ask()}
                  placeholder="What are you buying?"
                  aria-label="What are you buying?"
                  autoComplete="off"
                  maxLength={300}
                />
                {canAi && (
                  <button
                    type="button"
                    onClick={ask}
                    disabled={!query.trim() || asking || (quota?.ask.remaining ?? 0) === 0}
                    className="reward-ask"
                    aria-label="Ask Gemini"
                    title={`Ask Gemini for split tips · ${quota?.ask.remaining ?? 0} left this month`}
                  >
                    {asking ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Sparkles size={14} aria-hidden />}
                    <span className="hidden sm:inline">Ask</span>
                  </button>
                )}
              </div>
              {query ? (
                <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                  {(() => {
                    const Icon = ICONS[activeCategory];
                    return (
                      <span className="reward-tag">
                        <Icon size={11} aria-hidden /> {labelOf(activeCategory)}
                      </span>
                    );
                  })()}
                  {amount ? <span className="reward-tag tabular">{inr(amount, 0)}</span> : null}
                  {merchant ? <span className="reward-tag">{merchant}</span> : null}
                </p>
              ) : (
                <div className="reward-examples mt-2">
                  {EXAMPLES.map(({ text, Icon }) => (
                    <button key={text} type="button" className="cat-chip" onClick={() => setQuery(text)}>
                      <Icon size={12} aria-hidden /> {text}
                    </button>
                  ))}
                </div>
              )}

              {answer && (
                <div className="reward-answer mt-4" aria-live="polite">
                  <p className="flex gap-2 text-sm text-ink">
                    <Sparkles size={15} className="mt-0.5 shrink-0 text-accent" aria-hidden />
                    {answer.summary}
                  </p>
                  <ol className="mt-3 space-y-2">
                    {answer.picks.map((p, i) => {
                      const card = cardFor.get(p.key);
                      return (
                        <li key={p.key} className="flex items-center gap-3">
                          <span className={`rank-no tabular ${i === 0 ? "is-podium" : ""}`}>{i + 1}</span>
                          {card && <CardThumb bankId={card.bank_id} label={card.card_label} width={40} />}
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-medium text-ink">{card?.card_label ?? p.key}</span>
                            <span className="block text-xs text-ink2">{p.why}</span>
                          </span>
                          {p.value != null && <span className="shrink-0 text-sm font-semibold text-good tabular">{inr(p.value)}</span>}
                        </li>
                      );
                    })}
                  </ol>
                  {answer.split && (
                    <p className="reward-callout mt-3">
                      <Split size={14} aria-hidden /> {answer.split}
                    </p>
                  )}
                  {answer.tips.map((t) => (
                    <p key={t} className="mt-2 flex gap-2 text-xs text-ink2">
                      <Lightbulb size={13} className="mt-0.5 shrink-0 text-warn" aria-hidden /> {t}
                    </p>
                  ))}
                </div>
              )}
            </section>

            <section className="card p-4 sm:p-5" ref={rankRef} style={{ scrollMarginTop: 80 }}>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <SectionTitle icon={Trophy}>Best card for</SectionTitle>
                <label className="reward-amount ml-auto">
                  <span className="text-muted">₹</span>
                  <input
                    inputMode="decimal"
                    value={amountText}
                    onChange={(e) => setAmountText(e.target.value.replace(/[^\d.,]/g, ""))}
                    placeholder={query && parsed.amount ? parsed.amount.toLocaleString("en-IN") : "Amount"}
                    aria-label="Amount to spend"
                  />
                </label>
              </div>
              <div className="reward-cats" role="radiogroup" aria-label="Kind of spend">
                {REWARD_CATEGORIES.map((c) => {
                  const Icon = ICONS[c.id];
                  const on = activeCategory === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      title={c.hint}
                      onClick={() => {
                        setCategory(c.id);
                        setQuery("");
                        setAnswer(null);
                      }}
                      className={`reward-cat ${on ? "is-on" : ""}`}
                    >
                      <Icon size={15} aria-hidden />
                      <span className="truncate">{c.label}</span>
                    </button>
                  );
                })}
              </div>

              <ol className="mt-4 space-y-2">
                {earning.map((p, i) => (
                  <RankRow key={p.rules.key} pick={p} index={i} card={cardFor.get(p.rules.key)!} amount={amount} />
                ))}
              </ol>
              {earning.length === 0 && (
                <div className="flex flex-col items-center gap-2 py-6 text-center">
                  <span className="reward-empty-icon">
                    <Target size={20} aria-hidden />
                  </span>
                  <p className="text-sm text-muted">None of your cards earn here.</p>
                </div>
              )}
              {idle.length > 0 && (
                <div className="reward-idle mt-3">
                  <span className="text-[11px] text-muted">0% here</span>
                  {idle.map((p) => {
                    const card = cardFor.get(p.rules.key);
                    return card ? (
                      <span key={p.rules.key} title={card.card_label}>
                        <CardThumb bankId={card.bank_id} label={card.card_label} width={30} />
                      </span>
                    ) : null;
                  })}
                </div>
              )}
              {mine.unknown.length > 0 && (
                <p className="mt-2 text-[11px] text-muted">No rules yet: {mine.unknown.map((c) => c.card_label).join(", ")}</p>
              )}
            </section>
          </div>

          <div className="min-w-0 space-y-4">
            <PointsHeld cards={cards} />
            <section className="card p-4 sm:p-5">
              <SectionTitle icon={Sparkles}>At a glance</SectionTitle>
              <div className="reward-glance mt-3">
                {bestFor.map((c) => {
                  const Icon = ICONS[c.id];
                  const card = c.pick ? cardFor.get(c.pick.rules.key) : null;
                  const earns = c.pick && c.pick.rate > 0;
                  return (
                    <button key={c.id} type="button" className="reward-tile" onClick={() => pickCategory(c.id)}>
                      <span className="flex items-center gap-1.5 text-[11px] text-muted">
                        <Icon size={13} aria-hidden />
                        <span className="truncate">{c.label}</span>
                      </span>
                      {earns && card ? (
                        <span className="mt-1.5 flex items-center gap-2">
                          <CardThumb bankId={card.bank_id} label={card.card_label} width={30} />
                          <span className="min-w-0">
                            <span className="block truncate text-[13px] font-medium text-ink">{card.card_label}</span>
                            <span className="block text-[11px] font-semibold text-good tabular">{c.pick!.rate}%</span>
                          </span>
                        </span>
                      ) : (
                        <span className="mt-1.5 block text-xs text-muted">—</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {(canAi || suggestions) && (
              <section className="card p-4 sm:p-5">
                <div className="flex items-center gap-2">
                  <SectionTitle icon={Plus}>Cards to add</SectionTitle>
                  {suggestions && !suggesting && <span className="text-[11px] text-muted">{dayLabel(suggestions.checkedOn)}</span>}
                  {canAi && (
                    <button
                      type="button"
                      className="reward-icon-btn ml-auto"
                      onClick={() => suggest(true)}
                      disabled={suggesting}
                      aria-label="Check for new suggestions"
                      title="Check for new suggestions"
                    >
                      <RefreshCw size={14} className={suggesting ? "animate-spin" : ""} aria-hidden />
                    </button>
                  )}
                </div>
                {suggestions?.summary && <p className="mt-2 text-xs text-ink2">{suggestions.summary}</p>}
                {!suggestions && suggesting && (
                  <div className="mt-3 space-y-2">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="shimmer h-[64px] w-full" />
                    ))}
                  </div>
                )}
                {!suggesting && suggestFailed && !suggestions?.cards.length && (
                  <div className="flex flex-col items-center gap-2 py-5 text-center">
                    <span className="reward-empty-icon">
                      <CardIcon size={20} aria-hidden />
                    </span>
                    <p className="text-sm text-muted">Couldn&apos;t fetch suggestions.</p>
                    <button type="button" className="reward-btn" onClick={() => suggest(true)}>
                      <RefreshCw size={13} aria-hidden /> Try again
                    </button>
                  </div>
                )}
                {suggestions && suggestions.cards.length > 0 && (
                  <ul className="mt-3 space-y-3">
                    {suggestions.cards.map((s) => (
                      <li key={s.name} className="reward-suggest">
                        <GhostCard name={s.name} />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                            <span className="text-[13px] font-medium text-ink">{s.name}</span>
                            <span className={`fee-chip ${s.lifetimeFree ? "is-ltf" : "is-paid"}`}>
                              {s.lifetimeFree ? "LTF" : s.annualFee ? `₹${s.annualFee.toLocaleString("en-IN")}/yr` : "Paid"}
                            </span>
                            {s.isNew && <span className="reward-tag">New</span>}
                          </div>
                          {s.gap && (
                            <p className="mt-1 flex items-center gap-1 text-xs text-ink2">
                              <Target size={12} className="shrink-0 text-accent" aria-hidden /> {s.gap}
                            </p>
                          )}
                          {s.why && <p className="mt-0.5 text-[11px] text-muted">{s.why}</p>}
                          {s.bestFor.length > 0 && (
                            <p className="mt-1.5 flex flex-wrap gap-1">
                              {s.bestFor.map((c) => {
                                const Icon = ICONS[c];
                                return (
                                  <span key={c} className="reward-mini">
                                    <Icon size={11} aria-hidden /> {labelOf(c)}
                                  </span>
                                );
                              })}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          className="reward-skip"
                          onClick={() => skip(s.name)}
                          aria-label={`Skip ${s.name}, never suggest it again`}
                          title="Skip, never suggest again"
                        >
                          <X size={13} aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            <section className="card p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <SectionTitle icon={BadgePercent}>Offers</SectionTitle>
                <span className="reward-pill tabular">{offers.length}</span>
              </div>
              {offers.length > 0 && (
                <div className="reward-filters mt-3" role="group" aria-label="Filter offers">
                  {(["all", ...offerKinds] as const).map((f) => {
                    const Icon = f === "all" ? BadgePercent : ICONS[f as RewardCategory];
                    return (
                      <button
                        key={f}
                        type="button"
                        aria-pressed={offerFilter === f}
                        onClick={() => setOfferFilter(f as typeof offerFilter)}
                        className={`cat-chip ${offerFilter === f ? "is-picked" : ""}`}
                      >
                        <Icon size={12} aria-hidden />
                        {f === "all" ? "All" : labelOf(f as RewardCategory)}
                      </button>
                    );
                  })}
                </div>
              )}
              <ul className="mt-3 space-y-2.5">
                {shownOffers.map((o, i) => {
                  const card = cardFor.get(o.card);
                  const Icon = ICONS[o.category];
                  return (
                    <li key={`${o.card}-${i}`} className="reward-offer">
                      <span className="reward-offer-icon">
                        <Icon size={14} aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-medium text-ink">{o.merchant}</p>
                        <p className="text-xs text-ink2">{o.offer}</p>
                        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                          {card && <CardThumb bankId={card.bank_id} label={card.card_label} width={22} />}
                          <span>{card?.card_label ?? o.card}</span>
                          <span aria-hidden>·</span>
                          <span>{o.validTill ? `till ${dayLabel(o.validTill)}` : "ongoing"}</span>
                          {o.code && (
                            <button type="button" className="reward-code" onClick={() => copy(o.code!)} title="Copy">
                              {copied === o.code ? <Check size={11} aria-hidden /> : <Copy size={11} aria-hidden />}
                              {copied === o.code ? "Copied" : o.code}
                            </button>
                          )}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {offers.length === 0 && (
                <div className="flex flex-col items-center gap-2 py-5 text-center">
                  <span className="reward-empty-icon">
                    <BadgePercent size={20} aria-hidden />
                  </span>
                  <p className="text-sm text-muted">No offers on file yet.</p>
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

/** One card in the ranking: its rate or rupees back, the rule behind it, and where the cap bites. */
function RankRow({ pick, index, card, amount }: { pick: Pick; index: number; card: CardRow; amount: number | null }) {
  const best = index === 0;
  return (
    <li className={`reward-row ${best ? "is-best" : ""}`}>
      <span className={`rank-no tabular ${index < 3 ? "is-podium" : ""}`}>{index + 1}</span>
      <span className="reward-row-thumb">
        <CardThumb bankId={card.bank_id} label={card.card_label} width={46} />
      </span>
      <p className="reward-row-name flex flex-wrap items-center gap-x-2 text-[13px] font-medium text-ink">
        {card.card_label}
        {best && (
          <span className="reward-best">
            <Trophy size={10} aria-hidden /> Best
          </span>
        )}
      </p>
      <div className="reward-row-value text-right">
        {amount ? (
          <>
            <p className="text-sm font-semibold text-good tabular">{inr(pick.value ?? 0)}</p>
            <p className="text-[11px] text-muted tabular">{pick.rate}%</p>
          </>
        ) : (
          <>
            <p className="text-sm font-semibold text-good tabular">{pick.rate}%</p>
            <p className="whitespace-nowrap text-[10px] text-muted">{pick.rule?.cap ? capText(pick.rule.cap).replace("up to ", "≤ ") : "no cap"}</p>
          </>
        )}
      </div>
      <div className="reward-row-note">
        <p className="text-[11px] text-ink2">{pick.rule?.note || pick.basis}</p>
        {!amount && pick.fullRateUpTo && <p className="text-[11px] text-muted tabular">Full rate up to {inr(pick.fullRateUpTo, 0)}</p>}
      </div>
    </li>
  );
}
