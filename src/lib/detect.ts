import { BANKS } from "./banks";

export interface Detection {
  bankId: string | null;
  bankName: string | null;
  last4: string | null;
  /** Fewer than four digits left unmasked, for matching when last4 is missing. */
  lastDigits: string | null;
  productName: string | null;
  looksLikeStatement: boolean;
  confidence: "high" | "low" | "none";
}

const BANK_HINTS: Record<string, RegExp> = {
  hdfc: /hdfc/i,
  icici: /icici/i,
  sbi: /\bsbi\b|state bank of india|sbi cards?/i,
  axis: /axis bank/i,
  kotak: /kotak/i,
  amex: /american express|amex/i,
  idfc: /idfc/i,
  indusind: /indusind/i,
  yes: /yes bank/i,
  rbl: /\brbl\b/i,
  hsbc: /hsbc/i,
  sc: /standard chartered/i,
  au: /au small finance|au bank/i,
  federal: /federal bank/i,
  bobcard: /bobcard|bank of baroda/i,
};

const STATEMENT_MARKERS = [
  /statement/i,
  /total (?:amount|payment) due/i,
  /minimum (?:amount|payment) due/i,
  /payment due date/i,
  /credit card/i,
  /card (?:number|no)/i,
  /transaction/i,
];

/**
 * Product names actually printed on Indian credit cards. Matching against a
 * list beats inferring from prose.
 */
const PRODUCTS = [
  "Infinia", "Diners Club Black", "Diners Club Privilege", "Diners ClubMiles", "Regalia Gold", "Regalia",
  "Millennia", "MoneyBack+", "MoneyBack", "Moneyback+", "Freedom", "Pixel Play", "Pixel Go", "Pixel",
  "Biz Black", "Biz Power", "Biz Grow", "Biz First", "Tata Neu Infinity", "Tata Neu Plus", "Tata Neu",
  "Swiggy BLCK", "Swiggy ORNGE", "Swiggy", "Marriott Bonvoy", "PhonePe", "IndianOil", "Shoppers Stop Black",
  "Shoppers Stop", "6E Rewards XL", "6E Rewards", "IRCTC", "Paytm", "Times Black", "UPI RuPay",
  "Amazon Pay", "Coral", "Rubyx", "Sapphiro", "Emeralde Private", "Emeralde", "Platinum Chip",
  "HPCL Super Saver", "HPCL", "Adani One", "Manchester United", "Emirates Skywards", "MakeMyTrip",
  "MakeMyTrip ICICI", "Expressions",
  "SimplyCLICK", "SimplySAVE", "Cashback", "Elite", "PRIME", "Aurum", "Miles Elite", "Miles Prime", "Miles",
  "BPCL Octane", "BPCL", "Air India", "Flipkart SBI", "Eternal", "Reliance", "Club Vistara", "Vistara",
  "Etihad Guest", "Yatra", "Titan", "Apollo", "Pulse", "Google Pay Flex",
  "Magnus Burgundy", "Magnus", "Reserve", "Atlas", "Select", "Privilege", "Ace", "Neo", "MY Zone",
  "Flipkart Axis", "Flipkart", "Airtel Axis", "Airtel", "Samsung", "IndiGo", "Scapia", "Horizon",
  "Olympus", "Primus", "Rewards",
  "Myntra Kotak", "Myntra", "White Reserve", "Zen Signature", "League", "811", "Essentia",
  "PVR INOX", "Mojo", "Solitaire", "Cashback+",
  "Wealth", "First Wealth", "First Select", "First Classic", "First Millennia", "Diamond Reserve",
  "Mayura", "Ashva", "Gaj", "Private", "WOW", "Power+", "Swyp", "LIC Select", "LIC Classic",
  "Legend", "Pinnacle", "Pioneer", "Tiger", "Avios", "Aura Edge", "Platinum Aura", "EazyDiner",
  "Celesta", "Crest", "Iconia", "Nexxt", "Samman", "Indulge",
  "World Safari", "Icon", "Edition", "Platinum Maxima", "Insignia", "Apex", "SaveMax Pro", "SaveMax",
  "Play", "Fun+", "Cookies", "Duet",
  "Zagg", "RESERV", "Marquee", "Prosperity",
  "Zenith+", "Zenith", "LIT", "Altura Plus", "Altura", "Vetta", "Xcite", "Ananta", "Eterna",
  "Signet", "MagniFi", "Scapia Federal",
  "Ultimate", "Platinum Travel", "Gold Charge", "Membership Rewards", "SmartEarn", "Rewards Plus",
];

/**
 * Names that are also merchants, so they turn up in transaction rows. These
 * count only when "card" sits within a few words after them, or right before.
 */
const BRANDS = new Set([
  "Swiggy", "Swiggy BLCK", "Swiggy ORNGE", "Amazon Pay", "Flipkart", "Flipkart Axis", "Flipkart SBI",
  "Myntra", "Myntra Kotak", "Tata Neu", "Tata Neu Plus", "Tata Neu Infinity", "IRCTC", "BPCL", "BPCL Octane",
  "IndianOil", "HPCL", "HPCL Super Saver", "Paytm", "PhonePe", "Airtel", "Airtel Axis", "Samsung", "IndiGo",
  "Air India", "Vistara", "Club Vistara", "Emirates Skywards", "MakeMyTrip", "MakeMyTrip ICICI", "Yatra",
  "Shoppers Stop", "Shoppers Stop Black", "Marriott Bonvoy", "Adani One", "Reliance", "Scapia",
  "Scapia Federal", "Google Pay Flex", "Etihad Guest", "Titan", "Apollo", "PVR INOX", "Eternal",
  "Manchester United", "6E Rewards", "6E Rewards XL", "LIC Select", "LIC Classic",
  "PhonePe Ultimo", "PhonePe Uno", "Imperio", "ShopRite", "Uni NX Wave", "OneCard",
]);

const PRODUCT_NOISE =
  /\b(?:bank|card|credit|statement|limited|ltd|account|welcome|dear|page|days|monthly|generation|your|the|of|for|and|will|please|refer|details|terms)\b/i;

function detectProduct(head: string, bankId: string | null): string | null {
  // Only the masthead: anything further down is body copy, not the card name.
  const top = head.slice(0, 1600);
  const flat = top.replace(/\s+/g, " ");

  // Several real product names are also ordinary words. These only count when
  // "card" is close by.
  const NEEDS_CONTEXT = new Set([
    "Ace", "Neo", "Select", "Reserve", "Freedom", "PRIME", "Elite", "LIT",
    "Legend", "Indulge", "Pinnacle", "Wealth", "Ultimate", "Prosperity",
    "Privilege", "Rewards", "Miles", "Pulse", "Icon", "Edition", "Apex", "Crest", "Tiger",
    "Private", "Mojo", "Horizon", "Olympus", "Primus", "Signet", "Insignia", "Swyp", "WOW",
    "Gaj", "Essentia", "Solitaire", "Celesta", "Iconia", "Nexxt", "League", "Play", "Duet",
    "Cookies", "Cashback", "Coral", "Atlas", "Avios", "Samman", "811", "Marquee", "Zagg",
  ]);
  for (const product of [...PRODUCTS].sort((a, b) => b.length - a.length)) {
    const escaped = product.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const hit = new RegExp(`\\b${escaped}\\b`, "i").exec(flat);
    if (!hit) continue;
    if (BRANDS.has(product)) {
      const after = flat.slice(hit.index + hit[0].length, hit.index + hit[0].length + 60);
      const before = flat.slice(Math.max(0, hit.index - 20), hit.index);
      if (!/^\W*(?:\S+\s+){0,3}?(?:credit\s+)?cards?\b/i.test(after) && !/\bcard\W*$/i.test(before)) continue;
    } else if (NEEDS_CONTEXT.has(product)) {
      const around = flat.slice(Math.max(0, hit.index - 40), hit.index + product.length + 40);
      if (!/card/i.test(around)) continue;
    }
    return product;
  }

  // Nothing in the masthead. Many issuers name the card once in the body, in a
  // phrase that cannot be anything else. Matching that is safe where a bare
  // product word would not be.
  const whole = head.replace(/\s+/g, " ");
  for (const product of [...PRODUCTS].sort((a, b) => b.length - a.length)) {
    const escaped = product.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${escaped}\\b[^\\n]{0,30}credit card`, "i").test(whole)) return product;
    if (new RegExp(`credit card[^\\n]{0,30}\\b${escaped}\\b`, "i").test(whole)) return product;
  }

  const bankWords = bankId ? (BANKS.find((b) => b.id === bankId)?.name ?? "").split(/\s+/) : [];
  const candidates = [
    ...top.matchAll(/(?:^|\n)\s*([A-Za-z][A-Za-z0-9&'+.\- ]{1,34}?)\s+Credit Card Statement\b/gi),
    ...top.matchAll(/(?:^|\n)\s*([A-Za-z][A-Za-z0-9&'+.\- ]{1,34}?)\s+Card Statement\b/gi),
  ];
  for (const m of candidates) {
    const raw = m[1].trim().replace(/\s{2,}/g, " ");
    if (raw.length < 3 || PRODUCT_NOISE.test(raw)) continue;
    if (bankWords.some((w) => w.length > 2 && new RegExp(`\\b${w}\\b`, "i").test(raw))) continue;
    return raw;
  }
  return null;
}

export function detectCard(text: string): Detection {
  const head = text.slice(0, 6000);

  let bankId: string | null = null;
  for (const [id, re] of Object.entries(BANK_HINTS)) {
    if (re.test(head)) {
      bankId = id;
      break;
    }
  }

  let last4: string | null = null;
  const masked = head.match(/(?:[X*x•]{2,}[\s-]*){2,}(\d{4})\b/);
  if (masked) last4 = masked[1];
  // Only two digits printed. Kept apart from last4 so it can narrow a match
  // without ever being taken for the full four.
  const partial = last4 ? null : head.match(/(?:[X*x•]{4}[\s-]+){3}[X*x•]{1,3}(\d{1,3})\b/);
  const lastDigits = partial ? partial[1] : null;
  if (!last4) {
    const labelled = head.match(/card\s*(?:number|no\.?)?[^0-9\n]{0,20}(?:[X*x•\d]{4}[\s-]*){2,}(\d{4})\b/i);
    if (labelled) last4 = labelled[1];
  }

  const productName = detectProduct(head, bankId);

  const markerHits = STATEMENT_MARKERS.filter((re) => re.test(head)).length;
  const looksLikeStatement = markerHits >= 3;

  const bank = BANKS.find((b) => b.id === bankId) ?? null;
  const confidence: Detection["confidence"] =
    bankId && last4 ? "high" : bankId || last4 ? "low" : "none";

  return {
    bankId,
    lastDigits,
    bankName: bank ? bank.name : null,
    productName,
    last4,
    looksLikeStatement,
    confidence,
  };
}
