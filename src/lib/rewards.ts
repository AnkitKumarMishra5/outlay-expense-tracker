/**
 * Which card to use for what. The rules describe each card's reward structure as value back in rupees; the
 * functions turn them into a ranking for a kind of spend, with exact rupees when an amount is known.
 */

export const REWARD_CATEGORIES = [
  { id: "shopping", label: "Online shopping", hint: "Amazon, Flipkart, Myntra" },
  { id: "grocery", label: "Groceries", hint: "Supermarkets, Instamart, Blinkit" },
  { id: "food", label: "Food delivery", hint: "Swiggy, Zomato" },
  { id: "dining", label: "Dining out", hint: "Restaurants, Dineout" },
  { id: "travel", label: "Travel", hint: "Flights, trains, cabs" },
  { id: "hotels", label: "Hotels", hint: "Hotel stays, SmartBuy, MakeMyTrip" },
  { id: "utilities", label: "Bills & recharges", hint: "Electricity, mobile, DTH" },
  { id: "upi", label: "UPI", hint: "RuPay credit on UPI" },
  { id: "international", label: "International", hint: "Foreign currency, after markup" },
  { id: "fuel", label: "Fuel", hint: "Surcharge waivers" },
  { id: "movies", label: "Movies", hint: "BookMyShow, PVR INOX" },
  { id: "tax", label: "Tax & business", hint: "Income tax, GST" },
  { id: "offline", label: "Everything else", hint: "In-store and other spends" },
] as const;

export type RewardCategory = (typeof REWARD_CATEGORIES)[number]["id"];
export const CATEGORY_IDS = REWARD_CATEGORIES.map((c) => c.id) as RewardCategory[];

export type CapPeriod = "txn" | "month" | "cycle" | "quarter" | "year";

export interface Cap {
  /** Most value back, in rupees, for the period. */
  amount: number;
  per: CapPeriod;
}

export interface RewardRule {
  category: RewardCategory;
  /** Percent of the spend that comes back, at the usual redemption value. */
  rate: number;
  cap: Cap | null;
  /** Smallest spend the rule needs, per transaction. */
  minTxn: number | null;
  merchants: string[];
  note: string;
  kind: "reward" | "discount" | "waiver";
  /** First and last day the rule applies, as YYYY-MM-DD; open-ended when missing. */
  from?: string | null;
  until?: string | null;
}

export interface CardRules {
  /** The card's name as the cardholder saved it, matched loosely. */
  key: string;
  aliases: string[];
  bankId: string;
  name: string;
  annualFee: number;
  feeWaiver: string;
  /** Percent added to foreign currency spends, before GST. */
  forexMarkup: number;
  base: { rate: number; cap: Cap | null; note: string };
  /** Kinds of spend that earn nothing beyond what a rule below grants. */
  excluded: RewardCategory[];
  rules: RewardRule[];
}

export interface CardOffer {
  card: string;
  category: RewardCategory;
  merchant: string;
  offer: string;
  validTill: string | null;
  code: string | null;
}

export interface RewardBook {
  checkedOn: string;
  cards: CardRules[];
  offers: CardOffer[];
}

const PER_LABEL: Record<CapPeriod, string> = { txn: "a transaction", month: "a month", cycle: "a bill cycle", quarter: "a quarter", year: "a year" };

export const capText = (cap: Cap | null) => (cap ? `up to ₹${cap.amount.toLocaleString("en-IN")} ${PER_LABEL[cap.per]}` : "no cap");

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** The rules for one of the cardholder's cards, if the book has them. */
export function rulesFor(book: RewardBook, bankId: string, label: string): CardRules | null {
  const want = norm(label);
  const sameBank = book.cards.filter((c) => c.bankId === bankId);
  return (
    sameBank.find((c) => [c.key, c.name, ...c.aliases].some((n) => norm(n) === want)) ??
    sameBank.find((c) => [c.key, ...c.aliases].some((n) => want.includes(norm(n)) || norm(n).includes(want))) ??
    null
  );
}

export interface Pick {
  rules: CardRules;
  /** Effective percent back for the kind of spend, after any forex markup. */
  rate: number;
  rule: RewardRule | null;
  /** Spend at which the rule's cap is reached, when it has one. */
  fullRateUpTo: number | null;
  /** Rupees back for the amount given, when one was. */
  value: number | null;
  /** Why the number is what it is, in a line. */
  basis: string;
}

const GST = 1.18;

/** Today as YYYY-MM-DD in local time, for rules that start or end on a date. */
export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const inForce = (r: RewardRule, day: string) => (!r.from || r.from <= day) && (!r.until || day <= r.until);

function markupCost(card: CardRules, category: RewardCategory) {
  return category === "international" ? card.forexMarkup * GST : 0;
}

/** Best this card does for a kind of spend, optionally at a merchant, optionally for an amount. */
export function evaluate(card: CardRules, category: RewardCategory, amount?: number | null, merchant?: string | null): Pick {
  const m = merchant ? norm(merchant) : "";
  const day = today();
  const candidates = card.rules.filter(
    (r) => r.category === category && inForce(r, day) && (!m || !r.merchants.length || r.merchants.some((x) => norm(x).includes(m) || m.includes(norm(x))))
  );
  // UPI works only on cards built for it, so it earns only what a UPI rule grants.
  const baseApplies = !card.excluded.includes(category) && category !== "fuel" && category !== "upi";
  const base = baseApplies ? card.base.rate : 0;
  const cost = markupCost(card, category);

  const valueFor = (rule: RewardRule | null, a: number) => {
    if (!rule || (rule.minTxn && a < rule.minTxn)) {
      const back = (a * base) / 100;
      return card.base.cap ? Math.min(back, card.base.cap.amount) : back;
    }
    const full = rule.cap ? Math.min(a, (rule.cap.amount * 100) / rule.rate) : a;
    const extra = rule.kind === "discount" || rule.kind === "waiver" ? 0 : ((a - full) * base) / 100;
    return (full * rule.rate) / 100 + extra;
  };

  let best: Pick | null = null;
  for (const rule of [null, ...candidates]) {
    if (rule && rule.rate <= 0) continue;
    const rate = (rule ? rule.rate : base) - cost;
    const value = amount && amount > 0 ? valueFor(rule, amount) - (amount * cost) / 100 : null;
    const fullRateUpTo = rule?.cap && rule.cap.per !== "txn" ? Math.round((rule.cap.amount * 100) / rule.rate) : null;
    const basis = rule
      ? `${+rule.rate.toFixed(2)}%${rule.merchants.length ? ` on ${rule.merchants.slice(0, 3).join(", ")}${rule.merchants.length > 3 ? "…" : ""}` : ""}, ${capText(rule.cap)}${rule.minTxn ? `, on ₹${rule.minTxn.toLocaleString("en-IN")}+` : ""}`
      : base > 0
        ? `${base}% base rate${card.base.cap ? `, ${capText(card.base.cap)}` : ""}`
        : "earns nothing here";
    const pick: Pick = { rules: card, rate: Math.round(rate * 100) / 100, rule, fullRateUpTo, value: value === null ? null : Math.max(0, Math.round(value * 100) / 100), basis: cost ? `${basis}, minus ${(cost).toFixed(2)}% markup with GST` : basis };
    const score = (p: Pick) => (p.value ?? p.rate);
    if (!best || score(pick) > score(best)) best = pick;
  }
  return best!;
}

/** Cards ranked for a kind of spend, best first. */
export function rank(cards: CardRules[], category: RewardCategory, amount?: number | null, merchant?: string | null): Pick[] {
  return cards
    .map((c) => evaluate(c, category, amount, merchant))
    .sort((a, b) => (b.value ?? b.rate) - (a.value ?? a.rate) || b.rate - a.rate || (b.rule?.cap?.amount ?? Infinity) - (a.rule?.cap?.amount ?? Infinity));
}

const KEYWORDS: [RewardCategory, RegExp][] = [
  ["international", /\b(abroad|international|forex|foreign|usd|dollars?|euros?|thailand|dubai|singapore|europe|usa|uk|bali|japan)\b/i],
  ["fuel", /\b(fuel|petrol|diesel|hpcl|iocl|bpcl|indian oil|shell)\b/i],
  ["tax", /\b(income tax|advance tax|gst|tds|challan)\b/i],
  ["utilities", /\b(electricity|bill|recharge|broadband|wifi|dth|postpaid|prepaid|gas bill|water bill|airtel|jio|vi)\b/i],
  ["movies", /\b(movie|movies|bookmyshow|bms|pvr|inox|cinema|district)\b/i],
  ["food", /\b(swiggy|zomato|food delivery|order food|dominos|domino's|pizza|kfc|biryani)\b/i],
  ["grocery", /\b(grocery|groceries|instamart|blinkit|zepto|bigbasket|dmart|d-mart|supermarket|vegetables)\b/i],
  ["dining", /\b(restaurant|dinner|lunch out|dine|dineout|eazydiner|cafe|bar)\b/i],
  ["hotels", /\b(hotel|hotels|resort|stay|airbnb|oyo|booking\.com|agoda)\b/i],
  ["travel", /\b(flight|flights|cleartrip|makemytrip|mmt|indigo|train|irctc|bus|uber|ola|cab|trip|holiday)\b/i],
  ["upi", /\b(upi|scan and pay|scan & pay|qr)\b/i],
  ["shopping", /\b(amazon|flipkart|myntra|ajio|nykaa|tata cliq|croma|iphone|laptop|phone|tv|shopping|buy|order online)\b/i],
];

const MERCHANTS = ["Amazon", "Flipkart", "Myntra", "Ajio", "Nykaa", "Swiggy", "Instamart", "Zomato", "Blinkit", "Zepto", "BookMyShow", "Cleartrip", "MakeMyTrip", "IndiGo", "Uber", "Ola", "PhonePe", "Paytm", "Airtel", "Croma", "Domino's", "PVR", "INOX", "EazyDiner", "Dineout", "Scapia", "Jupiter"];

/** Reads "₹65,000 iPhone on Flipkart" into an amount, a kind of spend and a merchant. */
export function readQuery(text: string): { amount: number | null; category: RewardCategory | null; merchant: string | null } {
  const lakh = text.match(/(\d+(?:\.\d+)?)\s*(?:l|lakh|lac)s?\b/i);
  const k = text.match(/(\d+(?:\.\d+)?)\s*k\b/i);
  const plain = text.match(/(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+|\d+(?:\.\d+)?)/i);
  const amount = lakh ? Number(lakh[1]) * 100000 : k ? Number(k[1]) * 1000 : plain ? Number(plain[1].replace(/,/g, "")) : null;
  const category = KEYWORDS.find(([, re]) => re.test(text))?.[0] ?? null;
  const merchant = MERCHANTS.find((name) => new RegExp(`\\b${name.replace(/[^a-z0-9]/gi, ".?")}\\b`, "i").test(text)) ?? null;
  return { amount: amount && amount > 0 && amount < 1e8 ? amount : null, category, merchant };
}

/** Model text made safe to show: one line, no links, bounded length. */
export const clip = (v: unknown, n: number) =>
  typeof v === "string"
    ? v.replace(/[\u0000-\u001f]/g, " ").replace(/\b(?:https?:\/\/|www\.)\S+/gi, "").replace(/\s{2,}/g, " ").trim().slice(0, n)
    : "";
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const num = (v: unknown, lo: number, hi: number) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null;
};
const PERIODS: CapPeriod[] = ["txn", "month", "cycle", "quarter", "year"];

function cleanCap(v: unknown): Cap | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const amount = num(o.amount, 0, 1e6);
  const per = PERIODS.includes(o.per as CapPeriod) ? (o.per as CapPeriod) : null;
  return amount && per ? { amount, per } : null;
}

function cleanRule(v: unknown): RewardRule | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const category = CATEGORY_IDS.includes(o.category as RewardCategory) ? (o.category as RewardCategory) : null;
  const rate = num(o.rate, 0, 60);
  if (!category || rate === null) return null;
  return {
    category,
    rate,
    cap: cleanCap(o.cap),
    minTxn: num(o.minTxn, 0, 1e7) || null,
    merchants: Array.isArray(o.merchants) ? o.merchants.map((m) => clip(m, 40)).filter(Boolean).slice(0, 15) : [],
    note: clip(o.note, 220),
    kind: o.kind === "discount" || o.kind === "waiver" ? o.kind : "reward",
    from: isDay(o.from) ? o.from : null,
    until: isDay(o.until) ? o.until : null,
  };
}

/**
 * Takes updated rules from the model and keeps only what fits: known cards, known kinds of spend, numbers in
 * range, short plain text. Anything a card's update leaves out keeps its earlier value.
 */
export function mergeBook(
  current: RewardBook,
  update: unknown,
  checkedOn: string,
  added: { key: string; bankId: string; name: string }[] = []
): RewardBook {
  const u = (update && typeof update === "object" ? update : {}) as Record<string, unknown>;
  const incoming = Array.isArray(u.cards) ? u.cards : [];
  const answerFor = (key: string) =>
    incoming.find(
      (x): x is Record<string, unknown> => !!x && typeof x === "object" && norm(String((x as Record<string, unknown>).key ?? "")) === norm(key)
    );
  const apply = (card: CardRules): CardRules | null => {
    const o = answerFor(card.key);
    if (!o) return null;
    const base = (o.base && typeof o.base === "object" ? o.base : {}) as Record<string, unknown>;
    const rules = Array.isArray(o.rules) ? o.rules.map(cleanRule).filter((r): r is RewardRule => !!r).slice(0, 12) : [];
    return {
      ...card,
      annualFee: num(o.annualFee, 0, 100000) ?? card.annualFee,
      feeWaiver: clip(o.feeWaiver, 160) || card.feeWaiver,
      forexMarkup: num(o.forexMarkup, 0, 10) ?? card.forexMarkup,
      base: { rate: num(base.rate, 0, 20) ?? card.base.rate, cap: base.cap === null ? null : cleanCap(base.cap) ?? card.base.cap, note: clip(base.note, 160) || card.base.note },
      excluded: Array.isArray(o.excluded) ? (o.excluded.filter((x) => CATEGORY_IDS.includes(x as RewardCategory)) as RewardCategory[]) : card.excluded,
      rules: rules.length ? rules : card.rules,
    };
  };
  const cards = current.cards.map((card) => apply(card) ?? card);
  // Cards the book did not know yet join it once the answer covers them.
  for (const a of added) {
    if (cards.some((c) => c.bankId === a.bankId && norm(c.key) === norm(a.key))) continue;
    const blank: CardRules = {
      key: a.key,
      aliases: [],
      bankId: a.bankId,
      name: a.name,
      annualFee: 0,
      feeWaiver: "",
      forexMarkup: 3.5,
      base: { rate: 0, cap: null, note: "" },
      excluded: [],
      rules: [],
    };
    const filled = apply(blank);
    if (filled && (filled.base.rate > 0 || filled.rules.length)) cards.push(filled);
  }
  const offers = Array.isArray(u.offers)
    ? u.offers
        .map((v): CardOffer | null => {
          if (!v || typeof v !== "object") return null;
          const o = v as Record<string, unknown>;
          const card = clip(o.card, 60);
          const offer = clip(o.offer, 240);
          if (!card || !offer) return null;
          const till = clip(o.validTill, 10);
          return {
            card,
            category: CATEGORY_IDS.includes(o.category as RewardCategory) ? (o.category as RewardCategory) : "offline",
            merchant: clip(o.merchant, 120),
            offer,
            validTill: /^\d{4}-\d{2}-\d{2}$/.test(till) ? till : null,
            code: clip(o.code, 40) || null,
          };
        })
        .filter((o): o is CardOffer => !!o && checkable(o))
        .slice(0, 80)
    : [];
  return { checkedOn, cards, offers: offers.length ? offers : current.offers };
}

/** Cards whose app picks offers by the holder's location, so no offer for them can be checked from here. */
const LOCATION_PICKED = /^one ?card$/i;

/** False for an offer that depends on where the holder is. */
export const checkable = (o: CardOffer & { nearby?: unknown }) => o.nearby !== true && !LOCATION_PICKED.test(o.card.trim());

/** Offers still running on a day that can be checked. */
export const liveOffers = (offers: CardOffer[], today: string) =>
  offers.filter((o) => checkable(o) && (!o.validTill || o.validTill >= today));
