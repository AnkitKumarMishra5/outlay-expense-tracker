import type { CardOffer, CardRules, Cap, RewardBook, RewardCategory, RewardRule } from "./rewards";

const cap = (amount: number, per: Cap["per"]): Cap => ({ amount, per });
const r = (
  category: RewardCategory,
  rate: number,
  note: string,
  more: Partial<Omit<RewardRule, "category" | "rate" | "note">> = {}
): RewardRule => ({ category, rate, note, cap: null, minTxn: null, merchants: [], kind: "reward", ...more });
const card = (c: Omit<CardRules, "aliases"> & { aliases?: string[] }): CardRules => ({ aliases: [], ...c });

/** The day these rules were last checked by hand. A refresh from the model replaces them per account. */
export const BOOK_CHECKED_ON = "2026-12-14";

export const CARD_RULES: CardRules[] = [
  card({
    key: "Biz Black", bankId: "hdfc", name: "HDFC Biz Black", annualFee: 10000, feeWaiver: "₹7.5L spend a year", forexMarkup: 2,
    base: { rate: 3.33, cap: null, note: "5 points per ₹150 at ₹1 each on SmartBuy flights and hotels; ₹0.30 each as statement credit" },
    excluded: ["fuel"],
    rules: [
      r("tax", 100 / 6, "5X: 25 points per ₹150 on income tax and GST till 20 Dec 2026; needs ₹50,000 spend in the cycle; 3.33% after ₹56,250", { cap: cap(9375, "cycle"), merchants: ["Income Tax", "GST"], until: "2026-12-20" }),
      r("tax", 10, "20 points per ₹200 on income tax and GST from 21 Dec 2026; the ₹50,000 cycle spend must be non-tax", { cap: cap(11250, "cycle"), merchants: ["Income Tax", "GST"], from: "2026-12-21" }),
      r("utilities", 100 / 6, "5X points on PayZapp and SmartPay bills; needs ₹50,000 spend in the cycle; shares the 7,500 bonus point cap", { cap: cap(9375, "cycle"), merchants: ["PayZapp", "SmartPay"] }),
      r("hotels", 100 / 3, "10X: 50 points per ₹150 on SmartBuy hotels, at ₹1 a point on SmartBuy; SmartBuy bonus capped at 10,000 points a month", { cap: cap(10000, "month"), merchants: ["SmartBuy"] }),
      r("travel", 100 / 6, "5X: 25 points per ₹150 on SmartBuy flights; shares the 10,000 point SmartBuy cap", { cap: cap(10000, "month"), merchants: ["SmartBuy"] }),
      r("travel", 100 / 6, "5X points on MMT MyBiz; needs ₹50,000 spend in the cycle; shares the 7,500 bonus point cap", { cap: cap(9375, "cycle"), merchants: ["MMT MyBiz"] }),
    ],
  }),
  card({
    key: "Millennia", bankId: "hdfc", name: "HDFC Millennia", annualFee: 1000, feeWaiver: "₹1L spend a year", forexMarkup: 3.5,
    base: { rate: 1, cap: cap(1000, "month"), note: "1% CashPoints, worth ₹1 each" },
    excluded: ["fuel", "tax"],
    rules: [
      r("shopping", 5, "5% CashPoints on 10 partners, one shared cap; 1% if paid through PayZapp or SmartBuy", { cap: cap(1000, "month"), merchants: ["Amazon", "Flipkart", "Myntra", "Tata CLiQ"] }),
      r("food", 5, "5% CashPoints, shared partner cap", { cap: cap(1000, "month"), merchants: ["Swiggy", "Zomato"] }),
      r("travel", 5, "5% CashPoints on Uber and SmartBuy flights and hotels", { cap: cap(1000, "month"), merchants: ["Uber", "SmartBuy"] }),
      r("hotels", 5, "5% CashPoints on SmartBuy hotels", { cap: cap(1000, "month"), merchants: ["SmartBuy"] }),
      r("movies", 5, "5% CashPoints, shared partner cap", { cap: cap(1000, "month"), merchants: ["BookMyShow"] }),
      r("fuel", 1, "1% surcharge waiver on ₹400 to ₹5,000", { cap: cap(250, "cycle"), minTxn: 400, kind: "waiver" }),
    ],
  }),
  card({
    key: "Swiggy Ornge", aliases: ["Swiggy"], bankId: "hdfc", name: "Swiggy HDFC Ornge", annualFee: 500, feeWaiver: "₹1.5L spend a year", forexMarkup: 3.5,
    base: { rate: 1, cap: cap(1000, "cycle"), note: "1% on other spends of ₹100+" },
    excluded: ["fuel", "tax"],
    rules: [
      r("food", 5, "5% on Swiggy food on ₹249+, shared cap with online partners", { cap: cap(1500, "cycle"), minTxn: 249, merchants: ["Swiggy"] }),
      r("grocery", 5, "5% on Instamart on ₹249+, shared cap", { cap: cap(1500, "cycle"), minTxn: 249, merchants: ["Instamart"] }),
      r("dining", 5, "5% on Dineout on ₹249+, shared cap", { cap: cap(1500, "cycle"), minTxn: 249, merchants: ["Dineout"] }),
      r("shopping", 5, "5% on online partners on ₹249+, shared cap", { cap: cap(1500, "cycle"), minTxn: 249, merchants: ["Amazon", "Flipkart", "Nykaa", "Ajio", "Croma"] }),
      r("travel", 5, "5% on ₹249+, shared cap", { cap: cap(1500, "cycle"), minTxn: 249, merchants: ["Uber", "Cleartrip"] }),
      r("hotels", 5, "5% on ₹249+, shared cap", { cap: cap(1500, "cycle"), minTxn: 249, merchants: ["Cleartrip"] }),
    ],
  }),
  card({
    key: "PhonePe Ultimo", bankId: "hdfc", name: "PhonePe HDFC Ultimo", annualFee: 999, feeWaiver: "₹2L spend a year", forexMarkup: 3.5,
    base: { rate: 1, cap: null, note: "1 point per ₹100, worth ₹1 as statement credit" },
    excluded: ["fuel", "tax"],
    rules: [
      r("utilities", 10, "10% on bills and recharges booked in the PhonePe app", { cap: cap(1000, "month"), merchants: ["PhonePe"] }),
      r("travel", 10, "10% on travel booked in the PhonePe app, shared cap", { cap: cap(1000, "month"), merchants: ["PhonePe"] }),
      r("hotels", 10, "10% on hotels booked in the PhonePe app, shared cap", { cap: cap(1000, "month"), merchants: ["PhonePe"] }),
      r("shopping", 5, "5% by card or UPI", { cap: cap(500, "month"), merchants: ["Amazon", "Flipkart", "Myntra", "Ajio"] }),
      r("food", 5, "5% by card or UPI, shared cap", { cap: cap(500, "month"), merchants: ["Swiggy", "Zomato"] }),
      r("upi", 1, "1% on UPI scan and pay", { cap: cap(500, "month") }),
    ],
  }),
  card({
    key: "Pixel", aliases: ["Pixel Play", "PixelPlay"], bankId: "hdfc", name: "HDFC Pixel Play", annualFee: 500, feeWaiver: "₹1L spend a year", forexMarkup: 3.5,
    base: { rate: 1, cap: null, note: "1% CashPoints, redeemed through PayZapp or vouchers" },
    excluded: ["fuel", "tax"],
    rules: [
      r("food", 5, "5% with the Zomato and BookMyShow pack; packs share one cap", { cap: cap(500, "month"), merchants: ["Zomato"] }),
      r("movies", 5, "5% with the Zomato and BookMyShow pack; packs share one cap", { cap: cap(500, "month"), merchants: ["BookMyShow"] }),
      r("travel", 5, "5% with the MakeMyTrip and Uber pack; packs share one cap", { cap: cap(500, "month"), merchants: ["MakeMyTrip", "Uber"] }),
      r("hotels", 5, "5% with the MakeMyTrip and Uber pack, on MakeMyTrip; packs share one cap", { cap: cap(500, "month"), merchants: ["MakeMyTrip"] }),
      r("grocery", 5, "5% with the Blinkit and Reliance Smart Bazaar pack; packs share one cap", { cap: cap(500, "month"), merchants: ["Blinkit", "Reliance Smart"] }),
      r("shopping", 5, "5% with the Myntra and Nykaa pack; packs share one cap", { cap: cap(500, "month"), merchants: ["Myntra", "Nykaa"] }),
      r("shopping", 3, "3% on the one site picked, card only", { cap: cap(500, "month"), merchants: ["Amazon", "Flipkart"] }),
      r("upi", 1, "1% on RuPay UPI", { cap: cap(500, "month") }),
    ],
  }),
  card({
    key: "Neo", bankId: "axis", name: "Axis Neo", annualFee: 250, feeWaiver: "None found", forexMarkup: 3.5,
    base: { rate: 0.1, cap: null, note: "1 EDGE point per ₹200, worth ₹0.20" },
    excluded: ["fuel", "utilities", "tax"],
    rules: [
      r("food", 40, "40% off up to ₹120 on ₹499+, twice a month, code AXISNEO", { cap: cap(120, "txn"), minTxn: 499, merchants: ["Zomato"], kind: "discount" }),
      r("movies", 10, "10% off once a month; needs ₹25,000 spend in the last 3 months", { cap: cap(100, "txn"), merchants: ["BookMyShow"], kind: "discount" }),
    ],
  }),
  card({
    key: "Airtel", bankId: "axis", name: "Airtel Axis", annualFee: 500, feeWaiver: "₹2L spend a year", forexMarkup: 3.5,
    base: { rate: 1, cap: null, note: "1% on other spends, which also sets the bill caps" },
    excluded: ["fuel", "tax"],
    rules: [
      r("utilities", 25, "25% on Airtel bills in the Airtel Thanks app; capped at twice the 1% base earned that month", { merchants: ["Airtel"] }),
      r("utilities", 10, "10% on other bills in the Airtel Thanks app; capped at the 1% base earned that month", { merchants: ["Airtel Thanks"] }),
      r("food", 10, "10% back to the Zomato wallet on ₹499+, card only", { cap: cap(200, "month"), minTxn: 499, merchants: ["Zomato"] }),
      r("grocery", 10, "10% back to the Blinkit wallet on ₹499+", { cap: cap(200, "month"), minTxn: 499, merchants: ["Blinkit"] }),
      r("movies", 10, "10% back to the District wallet", { cap: cap(200, "month"), merchants: ["District"] }),
      r("fuel", 1, "1% surcharge waiver on ₹400 to ₹4,000", { cap: cap(500, "cycle"), minTxn: 400, kind: "waiver" }),
    ],
  }),
  card({
    key: "Flipkart", bankId: "axis", name: "Flipkart Axis", annualFee: 500, feeWaiver: "₹3.5L spend a year", forexMarkup: 3.5,
    base: { rate: 1, cap: null, note: "1% on other spends of ₹100+" },
    excluded: ["fuel", "utilities", "tax"],
    rules: [
      r("shopping", 7.5, "7.5% on Myntra, its own cap", { cap: cap(4000, "quarter"), minTxn: 100, merchants: ["Myntra"] }),
      r("shopping", 5, "5% on Flipkart, its own cap", { cap: cap(4000, "quarter"), minTxn: 100, merchants: ["Flipkart"] }),
      r("travel", 5, "5% on Cleartrip, its own cap", { cap: cap(4000, "quarter"), minTxn: 100, merchants: ["Cleartrip"] }),
      r("hotels", 5, "5% on Cleartrip, its own cap", { cap: cap(4000, "quarter"), minTxn: 100, merchants: ["Cleartrip"] }),
      r("food", 4, "4% on Swiggy", { minTxn: 100, merchants: ["Swiggy"] }),
    ],
  }),
  card({
    key: "Amazon Pay", bankId: "icici", name: "Amazon Pay ICICI", annualFee: 0, feeWaiver: "Lifetime free", forexMarkup: 1.99,
    base: { rate: 1, cap: null, note: "1% on other spends, including insurance" },
    excluded: ["fuel", "tax", "international", "utilities"],
    rules: [
      r("shopping", 5, "5% on Amazon with Prime, 3% without", { merchants: ["Amazon"] }),
      r("shopping", 2, "2% at Amazon Pay partner merchants"),
      r("utilities", 2, "2% on bills and recharges paid on Amazon; bills paid elsewhere earn nothing", { merchants: ["Amazon Pay"] }),
      r("fuel", 1, "1% surcharge waiver", { kind: "waiver" }),
    ],
  }),
  card({
    key: "Coral", bankId: "icici", name: "ICICI Coral", annualFee: 500, feeWaiver: "₹1.5L spend a year", forexMarkup: 3.5,
    base: { rate: 0.5, cap: null, note: "2 points per ₹100, worth about ₹0.25 each" },
    excluded: ["fuel", "utilities"],
    rules: [
      r("utilities", 0.25, "1 point per ₹100 on bills and insurance, up to ₹40,000 a cycle"),
      r("fuel", 1, "1% surcharge waiver at HPCL on ₹400+", { minTxn: 400, kind: "waiver" }),
    ],
  }),
  card({
    key: "Legend", bankId: "indusind", name: "IndusInd Legend", annualFee: 0, feeWaiver: "Joining fee only, no annual fee", forexMarkup: 1.8,
    base: { rate: 0.5, cap: null, note: "1 point per ₹100 on weekdays, ₹0.50 each as cash" },
    excluded: ["fuel", "utilities"],
    rules: [
      r("offline", 1, "2 points per ₹100 on Saturday and Sunday"),
      r("shopping", 1, "2 points per ₹100 on Saturday and Sunday"),
      r("utilities", 0.35, "0.7 points per ₹100 on bills, insurance, tax and rent"),
    ],
  }),
  card({
    key: "EazyDiner", bankId: "indusind", name: "EazyDiner IndusInd", annualFee: 2999, feeWaiver: "None found", forexMarkup: 3.5,
    base: { rate: 0.4, cap: null, note: "4 points per ₹100, worth ₹0.10, spent in the EazyDiner app" },
    excluded: ["fuel"],
    rules: [
      r("dining", 25, "25% off with PayEazy, up to ₹1,000 a bill and ₹2,000 a month", { cap: cap(1000, "txn"), merchants: ["EazyDiner"], kind: "discount" }),
      r("shopping", 1, "10 points per ₹100 online, on entertainment and travel"),
      r("travel", 1, "10 points per ₹100 on travel"),
      r("hotels", 1, "10 points per ₹100 on hotels"),
    ],
  }),
  card({
    key: "Imperio", bankId: "federal", name: "Federal Imperio", annualFee: 0, feeWaiver: "Lifetime free", forexMarkup: 3.5,
    base: { rate: 0.17, cap: null, note: "1 point per ₹150, worth about ₹0.25" },
    excluded: ["fuel", "tax"],
    rules: [
      r("grocery", 0.5, "3 points per ₹150 at grocery stores and on healthcare"),
      r("utilities", 0.33, "2 points per ₹150 on bills"),
    ],
  }),
  card({
    key: "Scapia", aliases: ["Scapia Federal"], bankId: "federal", name: "Scapia Federal", annualFee: 0, feeWaiver: "Lifetime free", forexMarkup: 0,
    base: { rate: 2, cap: null, note: "10 coins per ₹100, 5 coins = ₹1, spent on travel in the Scapia app" },
    excluded: ["fuel", "tax", "utilities"],
    rules: [
      r("travel", 4, "20 coins per ₹100 on travel booked in the Scapia app", { merchants: ["Scapia"] }),
      r("hotels", 4, "20 coins per ₹100 on hotels booked in the Scapia app", { merchants: ["Scapia"] }),
      r("international", 2, "No forex markup, and coins as usual"),
    ],
  }),
  card({
    key: "League", aliases: ["League Platinum"], bankId: "kotak", name: "Kotak League Platinum", annualFee: 499, feeWaiver: "₹50,000 spend a year", forexMarkup: 3.5,
    base: { rate: 0.27, cap: null, note: "4 points per ₹150, worth about ₹0.10" },
    excluded: ["fuel", "tax"],
    rules: [
      r("travel", 0.53, "8 points per ₹150 on airlines and travel agencies"),
      r("hotels", 0.53, "8 points per ₹150 at travel agencies"),
      r("offline", 0.53, "8 points per ₹150 on electronics and at department stores"),
    ],
  }),
  card({
    key: "IndiGo", aliases: ["6E Rewards"], bankId: "kotak", name: "IndiGo Kotak", annualFee: 1500, feeWaiver: "None", forexMarkup: 3.5,
    base: { rate: 0.42, cap: null, note: "1 BluChip per ₹100, worth about ₹0.42 on IndiGo flights" },
    excluded: ["fuel", "utilities", "tax"],
    rules: [
      r("travel", 1.26, "3 BluChips per ₹100 on IndiGo", { merchants: ["IndiGo"] }),
      r("dining", 0.84, "2 BluChips per ₹100 on dining, entertainment and OTT"),
      r("movies", 0.84, "2 BluChips per ₹100 on entertainment"),
    ],
  }),
  card({
    key: "Shoprite", aliases: ["ShopRite"], bankId: "rbl", name: "RBL ShopRite", annualFee: 500, feeWaiver: "₹1.5L spend a year", forexMarkup: 3.5,
    base: { rate: 0.25, cap: null, note: "1 point per ₹100, worth ₹0.25" },
    excluded: ["fuel", "tax"],
    rules: [
      r("grocery", 5, "20 points per ₹100 at grocery stores", { cap: cap(250, "month") }),
      r("movies", 10, "10% off, 15 times a year", { cap: cap(100, "txn"), merchants: ["BookMyShow"], kind: "discount" }),
    ],
  }),
  card({
    key: "SimplyCLICK", bankId: "sbi", name: "SBI SimplyCLICK", annualFee: 499, feeWaiver: "₹1L spend a year", forexMarkup: 3.5,
    base: { rate: 0.25, cap: null, note: "1 point per ₹100, worth ₹0.25" },
    excluded: ["fuel", "tax"],
    rules: [
      r("shopping", 2.5, "10X points at online partners", { merchants: ["Myntra", "Tata CLiQ", "Apollo 24/7", "Netmeds", "IGP"] }),
      r("food", 2.5, "10X points", { merchants: ["Swiggy", "Domino's"] }),
      r("travel", 2.5, "10X points", { merchants: ["Cleartrip", "Yatra"] }),
      r("hotels", 2.5, "10X points", { merchants: ["Cleartrip", "Yatra"] }),
      r("movies", 2.5, "10X points", { merchants: ["BookMyShow"] }),
      r("shopping", 1.25, "5X points on other online spends, including Amazon", { cap: cap(2500, "month") }),
    ],
  }),
  card({
    key: "One Card", aliases: ["OneCard"], bankId: "bobcard", name: "OneCard", annualFee: 0, feeWaiver: "Lifetime free", forexMarkup: 1,
    base: { rate: 0.2, cap: null, note: "1 point per ₹50, worth ₹0.10" },
    excluded: ["fuel", "utilities"],
    rules: (["shopping", "food", "grocery", "dining", "travel", "movies"] as RewardCategory[]).map((c) =>
      r(c, 1, "5X in your top two categories of the month, if ₹750+ goes to each of three categories")
    ),
  }),
  card({
    key: "Uni NX Wave", aliases: ["NX Wave"], bankId: "yes", name: "Uni NX Wave", annualFee: 0, feeWaiver: "Lifetime free", forexMarkup: 0,
    base: { rate: 1, cap: null, note: "1% as Uni coins, 100 coins = ₹1" },
    excluded: ["fuel", "tax", "utilities", "international"],
    rules: [r("international", 0, "No forex markup, but no coins either")],
  }),
  card({
    key: "Stable Money", aliases: ["Stable Money RuPay", "StableMoney FD"], bankId: "suryoday", name: "Stable Money RuPay", annualFee: 0, feeWaiver: "Lifetime free, backed by an FD", forexMarkup: 0,
    base: { rate: 0.5, cap: cap(3000, "cycle"), note: "0.5% by card and UPI" },
    excluded: ["international"],
    rules: [r("upi", 0.5, "0.5% on merchant UPI", { cap: cap(3000, "cycle") })],
  }),
  card({
    key: "Jupiter Edge+", aliases: ["Edge+", "Jupiter Edge"], bankId: "csb", name: "Jupiter Edge+", annualFee: 0, feeWaiver: "Lifetime free", forexMarkup: 3.5,
    base: { rate: 0, cap: null, note: "Jewels only on partner brands and UPI in the Jupiter app" },
    excluded: ["fuel", "tax", "utilities"],
    rules: [
      r("shopping", 10, "50 Jewels per ₹100 at ₹0.20 each as vouchers, 7% as statement credit; ₹200 a transaction, ₹600 a brand; reportedly needs ₹15,000+ spend in the cycle", { cap: cap(2000, "cycle"), merchants: ["Amazon", "Flipkart", "Myntra", "Ajio", "Nykaa", "Tata CLiQ", "Croma", "Reliance Digital"] }),
      r("travel", 5, "Flights in the Jupiter app; other travel sites 1%", { cap: cap(1000, "cycle"), merchants: ["Jupiter"] }),
      r("upi", 1, "5 Jewels per ₹100 on UPI in the Jupiter app"),
    ],
  }),
  card({
    key: "Slice", bankId: "slice", name: "slice credit card", annualFee: 0, feeWaiver: "Lifetime free", forexMarkup: 0,
    base: { rate: 1, cap: null, note: "1% on UPI and card; more only with a large slice balance" },
    excluded: ["fuel", "tax", "international"],
    rules: [r("upi", 1, "1% on merchant UPI")],
  }),
];

export const CARD_OFFERS: CardOffer[] = [
  { card: "Neo", category: "food", merchant: "Zomato", offer: "40% off up to ₹120 on ₹499+, twice a month", validTill: null, code: "AXISNEO" },
  { card: "Neo", category: "travel", merchant: "Cleartrip", offer: "7% off flights up to ₹2,000; 18% off hotels up to ₹4,000 on ₹4,000+", validTill: null, code: "CTAXISNEO" },
  { card: "Pixel", category: "dining", merchant: "Swiggy Dineout", offer: "10% off restaurant bills", validTill: "2026-12-31", code: null },
];

export const SEED_BOOK: RewardBook = { checkedOn: BOOK_CHECKED_ON, cards: CARD_RULES, offers: CARD_OFFERS };
