/**
 * A look for each card product that echoes the physical card: its background, the motif printed on it, where its
 * name sits and which way up it is printed. Drawn in Outlay's own hand, with no issuer logos or artwork.
 */
import type { MotifKind } from "./cardMotifs";

export type Finish = "metal" | "matte" | "gloss" | "pearl" | "holo";
export type Texture = "brushed" | "pinstripe" | "diagonal" | "dots" | "grain" | "mesh" | "waves" | "hexagons";

/** A drawing placed on the face: centre x and y and width, as percentages of the card as printed. */
export interface Motif {
  k: MotifKind;
  x: number;
  y: number;
  w: number;
  c: string;
  o?: number;
  r?: number;
  flip?: boolean;
  /** Stretched over the whole face instead of placed. */
  fill?: boolean;
  /** A CSS background, such as a gradient, to paint the drawing with instead of the flat colour. */
  paint?: string;
}

export interface Skin {
  bank: string | null;
  finish: Finish;
  /** Printed upright, in portrait. */
  vertical?: boolean;
  /** CSS background of the face. */
  bg: string;
  /** Colour of the printed text. */
  text: string;
  /** Where and how the product name is printed. */
  label?: { at?: "top-right" | "center" | "bottom-right"; style?: "sans" | "serif" | "script" | "spaced"; color?: string };
  texture?: Texture;
  textureColor?: string;
  motifs?: Motif[];
}

const tint = (hex: string, pct: number) => `color-mix(in srgb, ${hex} ${pct}%, transparent)`;

/** CSS for a texture printed across the face. */
export function textureCss(t: Texture, c: string): string {
  switch (t) {
    case "brushed":
      return `repeating-linear-gradient(90deg, ${tint(c, 9)} 0 1px, transparent 1px 3px)`;
    case "pinstripe":
      return `repeating-linear-gradient(0deg, ${tint(c, 14)} 0 1px, transparent 1px 4px)`;
    case "diagonal":
      return `repeating-linear-gradient(135deg, ${tint(c, 12)} 0 1px, transparent 1px 4px)`;
    case "dots":
      return `radial-gradient(${tint(c, 30)} 0.8px, transparent 1.2px) 0 0 / 6px 6px`;
    case "grain":
      return `radial-gradient(${tint(c, 10)} 0.6px, transparent 1px) 0 0 / 3px 3px`;
    case "mesh":
      return `linear-gradient(${tint(c, 10)} 1px, transparent 1px) 0 0 / 5px 5px, linear-gradient(90deg, ${tint(c, 10)} 1px, transparent 1px) 0 0 / 5px 5px`;
    case "waves":
      return `repeating-radial-gradient(200% 100% at 50% 220%, transparent 0 5px, ${tint(c, 14)} 5px 6px)`;
    case "hexagons":
      return `radial-gradient(circle at 50% 50%, transparent 58%, ${tint(c, 16)} 60%, transparent 64%) 0 0 / 14px 14px`;
  }
}

const lin = (deg: number, ...stops: string[]) => `linear-gradient(${deg}deg, ${stops.join(", ")})`;
const rad = (at: string, ...stops: string[]) => `radial-gradient(130% 130% at ${at}, ${stops.join(", ")})`;
const m = (k: MotifKind, x: number, y: number, w: number, c: string, more: Partial<Motif> = {}): Motif => ({ k, x, y, w, c, ...more });
const full = (k: MotifKind, c: string, o = 1): Motif => ({ k, x: 50, y: 50, w: 100, c, o, fill: true });
type Rest = Omit<Skin, "bank" | "finish" | "bg" | "text">;
const s = (bank: string | null, finish: Finish, bg: string, text: string, rest: Rest = {}): Skin => ({ bank, finish, bg, text, ...rest });
const W = "#ffffff";

/** The two bold chevrons of HDFC's business cards. */
const biz = (front: string, back: string): Motif[] => [m("chevron", 10, 68, 60, back), m("chevron", 52, 68, 80, front)];
/** HDFC's MoneyBack+ pair: a navy chevron crossed by a red one. */
const moneyback = (): Motif[] => [m("chevron", 58, 50, 38, "#004b8d"), m("chevron", 74, 50, 38, "#ed1c24", { flip: true })];

export const SKINS: Record<string, Skin> = {
  "Biz Black": s("hdfc", "matte", "#231f20", "#b4b4b6", { label: { at: "top-right", color: "#b4b4b6" }, motifs: biz("#3e3e40", "#323031") }),
  "Biz Power": s("hdfc", "matte", lin(180, "#1d1d28", "#252641", "#4b4a8b"), "#c4996c", { label: { at: "top-right", color: "#c4996c" }, motifs: biz("#3e3f82", "#2a2a55") }),
  "Biz Grow": s("hdfc", "matte", lin(180, "#1d2f47", "#1b3965", "#0777aa"), "#c4996c", { label: { at: "top-right", color: "#c4996c" }, motifs: biz("#1c6293", "#111343") }),
  "Biz First": s("hdfc", "matte", lin(180, "#2e91c1", "#4387b6", "#97cfee"), W, { label: { at: "top-right" }, motifs: biz("#4387b6", "#036ea2") }),
  Infinia: s("hdfc", "metal", lin(45, "#010509", "#092f57 50%", "#0d3e73"), "#cccdce", { label: { at: "center", style: "spaced" }, motifs: [full("facets", "#2f6fb8", 0.55)] }),
  "Diners Club Black": s("hdfc", "metal", lin(180, "#242224", "#1c191c"), W, { motifs: [m("hemisphere", 50, 100, 104, "#8a878b", { o: 0.9 })] }),
  "Diners Club Privilege": s("hdfc", "gloss", rad("75% 55%", "#854166", "#65314e 45%", "#4b283c"), W, { label: { at: "center", style: "spaced" }, motifs: [m("hemisphere", 50, 100, 104, "#c88aa8", { o: 0.55 })] }),
  "Diners ClubMiles": s("hdfc", "gloss", lin(90, "#290d0f", "#4a2224", "#634643"), W, { label: { at: "top-right", style: "spaced", color: "#c9a227" }, motifs: [m("hemisphere", 50, 100, 104, "#9a7a76", { o: 0.6 })] }),
  "Regalia Gold": s("hdfc", "metal", `linear-gradient(90deg, transparent 72%, #604826 72%, #936d29 80%, #f0cd78 90%, #c9a24a), #281a12`, "#c9a24a", { label: { at: "center", style: "spaced", color: "#c9a24a" }, motifs: [m("chevron", 64, 50, 26, "#281a12")] }),
  Regalia: s("hdfc", "gloss", "#1e1a10", "#c9a96a", { label: { at: "top-right", style: "serif", color: "#c9a96a" }, motifs: [full("horizon", "#e8c878"), full("starfield", "#e8d9a8", 0.5)] }),
  Millennia: s("hdfc", "matte", lin(100, "#0c2a5a", "#11397a 35%", "#164c94 70%", "#1a5aa8"), W, { label: { at: "top-right" }, motifs: [full("spend-field", "#6a9ee0", 0.3)] }),
  "MoneyBack+": s("hdfc", "matte", "#03ace4", W, { texture: "diagonal", textureColor: "#ffffff", label: { at: "center", style: "spaced" }, motifs: moneyback() }),
  "Moneyback+": s("hdfc", "matte", "#03ace4", W, { texture: "diagonal", textureColor: "#ffffff", label: { at: "center", style: "spaced" }, motifs: moneyback() }),
  MoneyBack: s("hdfc", "gloss", lin(135, "#61a2d6", "#69a3da", "#a9c8ec"), W, { motifs: [m("shopping-bag", 72, 50, 30, "#3d86cf")] }),
  Freedom: s("hdfc", "matte", "#005ea9", W, { texture: "waves", textureColor: "#ffffff", label: { at: "center", style: "spaced" }, motifs: [m("chevron", 50, 50, 30, "#e20613")] }),
  "Pixel Play": s("hdfc", "matte", "#14bcce", W, { vertical: true, label: { at: "top-right", style: "spaced" } }),
  "Pixel Go": s("hdfc", "matte", "#01bcf1", W, { vertical: true, label: { at: "top-right", style: "spaced" } }),
  Pixel: s("hdfc", "matte", "#14bcce", W, { vertical: true, label: { at: "top-right", style: "spaced" } }),
  "Tata Neu Infinity": s("hdfc", "matte", "#2e1846", W, { vertical: true, label: { at: "top-right" } }),
  "Tata Neu Plus": s("hdfc", "gloss", lin(160, "#27aae2", "#5369a8", "#653385"), W, { vertical: true, label: { at: "top-right" } }),
  "Tata Neu": s("hdfc", "gloss", lin(160, "#27aae2", "#5369a8", "#653385"), W, { vertical: true, label: { at: "top-right" } }),
  "Swiggy BLCK": s("hdfc", "matte", lin(90, "#040708", "#0a0b0d 50%", "#141615"), "#e8d5c8", { label: { at: "center", style: "spaced", color: "#e8d5c8" }, motifs: [m("silk", 68, 50, 66, "#55585a", { o: 0.8 })] }),
  "Swiggy ORNGE": s("hdfc", "gloss", lin(35, "#ec6a1a", "#f07420 28%", "#d0507a 55%", "#7046ae 74%", "#2350a6"), W, { texture: "diagonal", textureColor: "#ffffff", label: { at: "top-right" } }),
  Swiggy: s("hdfc", "gloss", lin(30, "#dd5d34", "#eb9c3e 30%", "#c04478 65%", "#273f8a"), W, { label: { at: "top-right", style: "spaced" }, motifs: [full("arcs", "#f2b06a", 0.55)] }),
  "Marriott Bonvoy": s("hdfc", "matte", "#221f20", "#a48d4b", { label: { at: "top-right", style: "spaced", color: "#a48d4b" } }),
  IndianOil: s("hdfc", "gloss", lin(45, "#cf852d", "#f0a848", "#fde3b5"), W, { motifs: [m("fuel-drop", 70, 52, 22, "#b8661a", { o: 0.8 })] }),
  "Shoppers Stop Black": s("hdfc", "matte", "#131617", W, { label: { at: "top-right", style: "serif" } }),
  "Shoppers Stop": s("hdfc", "matte", "#182a4a", W, { label: { at: "top-right", style: "serif" } }),
  "6E Rewards XL": s("hdfc", "matte", "#29388b", W, { vertical: true, label: { at: "top-right" }, motifs: [m("plane", 24, 14, 16, "#ffffff", { r: 45 })] }),
  "6E Rewards": s("hdfc", "matte", "#6dabde", W, { vertical: true, label: { at: "top-right" }, motifs: [m("plane", 24, 14, 16, "#ffffff", { r: 45 })] }),
  "PhonePe Ultimo": s("hdfc", "matte", lin(135, "#050808", "#0e0f10 55%", "#1c1d22"), "#d9c58a", { label: { at: "top-right", style: "spaced", color: "#9a9a9a" }, motifs: [m("qr", 50, 45, 22, "#e2c75c")] }),
  "PhonePe Uno": s("hdfc", "matte", lin(135, "#1c1450", "#2a1f6e 55%", "#3a2c8a"), W, { vertical: true, label: { at: "top-right", style: "spaced" }, motifs: [m("qr", 50, 50, 34, "#d8d0ff")] }),
  "UPI RuPay": s("hdfc", "gloss", rad("72% 50%", "#42023b", "#0c002b 45%", "#01001f"), W, { label: { at: "top-right" }, motifs: [m("pixel-grid", 72, 50, 22, "#ff4fa8", { o: 0.85 })] }),

  "Times Black": s("icici", "matte", "#141414", "#c9a560", { label: { at: "center", style: "spaced", color: "#3a3a3a" }, motifs: [m("orbits", 82, 18, 40, "#3a3a3a"), m("orbits", 18, 82, 45, "#3a3a3a", { r: 180 })] }),
  "Amazon Pay": s("icici", "metal", lin(180, "#2a2a2a", "#121212 45%", "#1e1e1e"), W, { texture: "pinstripe", textureColor: "#ffffff", label: { at: "top-right" } }),
  Coral: s("icici", "gloss", lin(90, "#c22a14", "#a01c10 30%", "#5a0e08 52%", "#140403 72%", "#000000"), W, { label: { at: "top-right" }, motifs: [m("disc", 3.3, 56, 70.7, "#e0561f", { paint: "radial-gradient(circle at 35% 50%, #9e1e14 0%, #c2321a 55%, #e04e22 82%, #ff8a4c 95%, #e0602c 100%)" })] }),
  Rubyx: s("icici", "gloss", lin(180, "#050505", "#050505 30%", "#4a0a10 60%", "#b3121f 85%", "#d81e2c"), W, { vertical: true, label: { at: "top-right" }, motifs: [m("gem", 50, 92, 110, "#e8303f")] }),
  Sapphiro: s("icici", "gloss", lin(90, "#2a5fd0", "#0a1a4a 55%", "#03060f"), W, { label: { at: "top-right" }, motifs: [m("gem-step", 18, 24, 62, "#4a88f0")] }),
  "Emeralde Private": s("icici", "metal", lin(90, "#1fae8a", "#0b3a2e 55%", "#050807"), "#e6e6e6", { label: { at: "top-right" }, motifs: [m("gem-step", 18, 24, 56, "#2ad0a0")] }),
  Emeralde: s("icici", "gloss", lin(90, "#1fae8a", "#0b3a2e 55%", "#040605"), W, { label: { at: "top-right" }, motifs: [m("gem-step", 18, 24, 56, "#2ad0a0")] }),
  "Platinum Chip": s("icici", "gloss", "#0e0e0e", "#d0d0d0", { label: { at: "top-right", style: "script", color: "#f0f0f0" }, motifs: [m("speed-streaks", 26, 30, 50, "#c8c8c8", { o: 0.7 })] }),
  "HPCL Super Saver": s("icici", "gloss", lin(180, "#5a3c8a", "#2a6fa8 40%", "#3fa7b8 60%", "#1e1e3c"), W, { vertical: true, label: { at: "top-right" }, motifs: [m("tiles", 50, 52, 80, "#ffffff", { o: 0.22 }), m("fuel-drop", 50, 52, 22, "#ffffff")] }),
  HPCL: s("icici", "gloss", rad("30% 40%", "#e04a2a", "#c8321e 40%", "#8e1a10"), "#e6e6e6", { label: { at: "top-right", style: "serif", color: "#e8cfa0" }, motifs: [m("orbits", 10, 10, 80, "#ff7a5a", { o: 0.25 })] }),
  "Adani One Signature": s("icici", "matte", "#0a0a0a", W, { vertical: true, label: { at: "top-right" } }),
  "Adani One": s("icici", "gloss", lin(200, "#f07a2a", "#b8506a 50%", "#4a1f5a"), W, { vertical: true, label: { at: "top-right" } }),
  "Manchester United": s("icici", "gloss", "#2a2d32", W, { label: { at: "top-right", style: "spaced", color: "#f6c400" }, motifs: [full("hexagons", "#e3191f", 0.85)] }),
  "Emirates Skywards": s("icici", "gloss", rad("70% 50%", "#1e6fd0", "#0a2a6a 40%", "#02060f"), W, { label: { at: "top-right", color: "#c9a24a" }, motifs: [m("jet-fan", 66, 50, 70, "#3a8af0", { o: 0.7 })] }),
  "MakeMyTrip ICICI": s("icici", "gloss", lin(180, "#f39a1e", "#e2621a 50%", "#3a1c10"), W, { vertical: true, motifs: [m("mountains", 40, 78, 100, "#3a1c10"), m("balloon", 50, 14, 14, "#3a1c10")] }),
  MakeMyTrip: s("icici", "gloss", lin(180, "#f39a1e", "#e2621a 50%", "#3a1c10"), W, { vertical: true, motifs: [m("mountains", 40, 78, 100, "#3a1c10"), m("balloon", 50, 14, 14, "#3a1c10")] }),
  Expressions: s("icici", "gloss", lin(180, "#8fc8ea", "#cfe2ee 60%", "#e8d6b0"), "#1a3a8a"),

  SimplyCLICK: s("sbi", "matte", lin(150, "#0e7038", "#0a5a2c 50%", "#063f1e"), W, { texture: "hexagons", textureColor: "#4fb06e", motifs: [full("curl-field", "#3f9a5e", 0.55)] }),
  SimplySAVE: s("sbi", "matte", "#2a62b8", W, { vertical: true, motifs: [m("tree", 82, 52, 90, "#1d4a90", { o: 0.8 })] }),
  Cashback: s("sbi", "matte", "#4f2d91", W, { vertical: true, label: { at: "center" }, motifs: [m("chevron", 86, 50, 110, "#f4d81c", { flip: true })] }),
  Elite: s("sbi", "matte", "#0c0c0c", "#e0e0e0", { label: { at: "top-right", style: "script", color: "#d8c2b4" }, motifs: [m("mandala", 10, 48, 56, "#c9ada0", { o: 0.8 })] }),
  PRIME: s("sbi", "gloss", "#0a0a0a", "#e6e6e6", { label: { at: "top-right", style: "spaced" }, motifs: [m("spirograph", 22, 50, 62, "#a07cff", { o: 0.75 }), m("spirograph", 70, 50, 62, "#d0d0d0", { o: 0.4 })] }),
  Aurum: s("sbi", "metal", lin(135, "#2c2f32", "#1a1c1e 50%", "#0c0d0e"), "#c9a24a", { label: { at: "center", style: "spaced", color: "#c9a24a" }, motifs: [m("halftone", 18, 50, 60, "#c9a24a", { r: -45 })] }),
  "Miles Elite": s("sbi", "pearl", lin(45, "#b8904a", "#d8b26a 50%", "#f0dcae"), W, { vertical: true, motifs: [full("light-trails", "#fff2d0", 0.9), m("plane", 52, 48, 10, "#3a3020", { r: 40 })] }),
  "Miles Prime": s("sbi", "pearl", lin(45, "#1f8a8a", "#3fb3b0 50%", "#c8eeee"), W, { vertical: true, motifs: [full("light-trails", "#e8ffff", 0.9), m("plane", 52, 48, 10, "#1a3a3a", { r: 40 })] }),
  Miles: s("sbi", "pearl", lin(45, "#8e7080", "#b89aa8 50%", "#e2d0d8"), W, { vertical: true, motifs: [full("light-trails", "#f4e8ee", 0.9), m("plane", 52, 48, 10, "#3a2a32", { r: 40 })] }),
  "BPCL Octane": s("sbi", "gloss", rad("50% 50%", "#2e2a22", "#1a1a1a 40%", "#050505"), W, { label: { at: "top-right", style: "spaced" }, motifs: [m("fuel-drop", 50, 50, 22, "#e0a030")] }),
  BPCL: s("sbi", "gloss", "#1c1c1c", W, { texture: "grain", textureColor: "#ffffff", motifs: [m("light-trails", 50, 58, 90, "#d4a838", { o: 0.9 }), m("fuel-drop", 90, 30, 10, "#d4a838")] }),
  "Air India Signature": s("sbi", "gloss", lin(135, "#1e5ac8", "#0a2a7a 55%", "#06143c"), W, { motifs: [m("sunburst", 82, 50, 60, "#2e78e8", { o: 0.7 })] }),
  "Air India": s("sbi", "gloss", lin(315, "#6a1408", "#c8401a 50%", "#f2c43a"), W, { motifs: [m("sunburst", 82, 50, 60, "#e0502a", { o: 0.7 })] }),
  "Flipkart SBI": s("sbi", "matte", lin(180, "#232f7a", "#232f7a 36%", "#2bb0e8 36%", "#2bb0e8 62%", "#1c2668 62%"), W, { vertical: true, motifs: [m("speed-streaks", 42, 50, 60, "#f8d81c")] }),
  Reliance: s("sbi", "metal", lin(180, "#a8a8a8", "#f2f2f2 50%", "#d8d8d8"), "#2a2a2a", { vertical: true, texture: "brushed", textureColor: "#555555", label: { at: "top-right", style: "spaced" }, motifs: [m("mandala", 50, 4, 110, "#6a6a6a", { o: 0.6 }), m("disc", 50, 52, 50, "#c9a040")] }),
  "Club Vistara": s("sbi", "matte", "#5a2048", "#d4a070", { label: { at: "top-right", color: "#d4a070" }, motifs: [full("contour-map", "#c08860", 0.6)] }),
  Vistara: s("sbi", "matte", "#5a2048", "#d4a070", { label: { at: "top-right", color: "#d4a070" }, motifs: [full("contour-map", "#c08860", 0.6)] }),
  "Etihad Guest": s("sbi", "gloss", rad("50% 55%", "#4a3e1a", "#2a2410 40%", "#0c0a06"), W, { vertical: true, label: { at: "top-right", style: "spaced" }, motifs: [m("light-trails", 50, 70, 100, "#c8a040", { o: 0.8, r: -60 }), m("plane", 30, 30, 8, "#b8a050", { r: 30 }), m("plane", 70, 22, 6, "#b8a050", { r: -20 }), m("plane", 60, 60, 7, "#b8a050", { r: 60 })] }),
  Yatra: s("sbi", "gloss", lin(135, "#f8f8f8", "#e6e8ea 50%", "#b8bcc0"), "#2a2a2a", { label: { at: "top-right", color: "#e0202a" }, motifs: [m("skyline", 50, 42, 80, "#6a6a6a", { o: 0.8 })] }),
  Titan: s("sbi", "matte", lin(135, "#0a0a0a", "#1a1a1a 50%", "#3a3a3a"), W, { label: { at: "top-right", style: "spaced" }, motifs: [m("crystal", 74, 50, 46, "#d0d0d0", { o: 0.8 })] }),
  Apollo: s("sbi", "pearl", lin(135, "#f2ece6", "#e4dcd4 50%", "#e0ece8"), "#2a2a2a", { label: { at: "top-right", color: "#1a5a9a" }, motifs: [m("leaf", 54, 50, 40, "#e8a088", { o: 0.8, r: 20 })] }),
  Pulse: s("sbi", "gloss", "#1a2550", W, { label: { at: "center", style: "spaced" }, texture: "waves", textureColor: "#6a7ab0", motifs: [full("ripples", "#e8407a", 0.85)] }),
  "PhonePe SELECT": s("sbi", "matte", "#141414", W, { vertical: true, label: { at: "top-right" } }),
  PhonePe: s("sbi", "gloss", lin(180, "#1a1438", "#3a2470 50%", "#6a3cc0"), W, { vertical: true, label: { at: "top-right" } }),
  IRCTC: s("sbi", "gloss", lin(180, "#f39a1e", "#f6c43a 64%", "#3aa83a 64%", "#8ad040"), W, { texture: "pinstripe", textureColor: "#ffffff", motifs: [m("train", 30, 54, 40, "#f4f4f8")] }),
  Paytm: s("sbi", "matte", "#e2f0fa", "#1a1a1a", { motifs: [m("mandala", 68, 50, 60, "#8ccad8", { o: 0.9 })] }),

  "First Wealth": s("idfc", "gloss", lin(180, "#0b1440", "#1a2a6b 55%", "#3a3a8a"), W, { label: { at: "top-right", style: "script" }, motifs: [m("silk", 50, 34, 100, "#2fd3a0", { o: 0.3 }), m("silk", 70, 20, 80, "#c2185b", { o: 0.3, r: 12 }), full("starfield", "#ffffff", 0.6), m("mountains", 86, 92, 30, "#0b1440")] }),
  "First Select": s("idfc", "gloss", lin(180, "#8a3f6e", "#b85a72 45%", "#e08a7a 75%", "#5a2c55"), W, { label: { at: "top-right", style: "script" }, motifs: [m("disc", 84, 58, 12, "#ffd9b8"), m("car", 36, 86, 56, "#3a1c3c")] }),
  "First Classic": s("idfc", "gloss", lin(180, "#f2b8a0", "#a9c6e8 30%", "#3c5fa8 65%", "#1e2f66"), W, { label: { at: "top-right", style: "script" }, motifs: [m("mountains", 40, 70, 80, "#3c5fa8", { o: 0.7 }), m("arches", 80, 56, 22, "#e8b23c")] }),
  "First Millennia": s("idfc", "gloss", rad("50% 40%", "#d24a50", "#b8323a 50%", "#7e1f27"), W, { vertical: true, label: { at: "top-right", style: "script" } }),
  "Diamond Reserve": s("idfc", "metal", rad("55% 30%", "#3d2e22", "#2a1f17 40%", "#120c08"), "#e6e0d6", { texture: "brushed", textureColor: "#ffffff", label: { at: "top-right", style: "spaced" }, motifs: [m("ring", 58, 50, 54, "#c9a35a", { o: 0.9 }), m("tree", 58, 50, 44, "#c9a35a")] }),
  Mayura: s("idfc", "metal", lin(120, "#15132e", "#2a2552 40%", "#6b6494 55%", "#2a2552 70%", "#15132e"), "#e6dcc4", { label: { at: "top-right", color: "#d8c9a3" }, motifs: [full("frame", "#d8c9a3", 0.6), m("peacock", 38, 44, 30, "#e8dfc8", { flip: true }), m("peacock", 66, 44, 30, "#e8dfc8"), m("lotus", 52, 26, 8, "#e8dfc8")] }),
  Ashva: s("idfc", "metal", rad("50% 30%", "#a6444c", "#7a1f27 45%", "#4a0f15"), "#f2ecea", { texture: "brushed", textureColor: "#ffffff", label: { at: "top-right" }, motifs: [full("frame", "#e8dcdc", 0.6), m("horse", 38, 50, 30, "#ece6e4", { flip: true }), m("horse", 66, 50, 30, "#ece6e4")] }),
  Gaj: s("idfc", "metal", lin(180, "#3a463b", "#1f2621 40%", "#0d100e"), "#d4ae2c", { texture: "brushed", textureColor: "#ffffff", label: { at: "top-right", style: "serif", color: "#d4ae2c" }, motifs: [full("frame", "#c9a227", 0.6), m("elephant", 44, 52, 26, "#d4ae2c", { flip: true }), m("elephant", 72, 52, 26, "#d4ae2c"), m("lotus", 58, 24, 8, "#d4ae2c")] }),
  Private: s("idfc", "metal", rad("30% 50%", "#b0303c", "#6e1420 40%", "#2a0a0e"), "#d9d4d4", { label: { at: "top-right", style: "script" }, motifs: [full("arcs", "#e0505c", 0.5)] }),
  WOW: s("idfc", "gloss", lin(90, "#e0e0e0", "#9a9a9a 40%", "#6e1416 40%"), W, { label: { at: "top-right", style: "serif" } }),
  "Power+": s("idfc", "gloss", "#0a0a0a", W, { label: { at: "top-right" }, motifs: [m("speed-streaks", 60, 50, 80, "#cfcfcf", { o: 0.6 })] }),
  Swyp: s("idfc", "gloss", "#f5b335", W, { vertical: true, texture: "grain", textureColor: "#000000", motifs: [m("light-trails", 50, 30, 100, "#5bb8d6", { o: 0.8 })] }),
  "LIC Select": s("idfc", "matte", lin(180, "#3a3a3c", "#3a3a3c 55%", "#1a1a1b 55%"), W, { vertical: true, label: { at: "center", style: "script", color: "#d9c45a" }, motifs: [m("tree", 56, 46, 60, "#e0483a")] }),
  "LIC Classic": s("idfc", "matte", lin(180, "#1f4a4c", "#1f4a4c 55%", "#123234 55%"), W, { vertical: true, label: { at: "center", style: "script", color: "#e6dc5a" }, motifs: [m("tree", 56, 46, 60, "#e0483a")] }),

  Marquee: s("yes", "matte", "#1a1b1f", "#e8e8ea", { vertical: true, label: { at: "center" }, motifs: [m("silk", 50, 70, 120, "#a9adb5", { o: 0.7 })] }),
  RESERV: s("yes", "matte", "#0b1236", "#e6e8f0", { vertical: true, label: { at: "center" }, motifs: [full("silk", "#2a4bd6", 0.75)] }),
  "Select@yes": s("yes", "gloss", lin(135, "#1a3a96", "#2f5fd0 50%", "#6f9cf0"), W, { vertical: true, label: { at: "center" }, motifs: [full("silk", "#9ab8f5", 0.5)] }),
  Prosperity: s("yes", "gloss", lin(135, "#1a3a96", "#2f5fd0 50%", "#6f9cf0"), W, { vertical: true, label: { at: "center" }, motifs: [full("silk", "#9ab8f5", 0.5)] }),
  "Rewards Plus": s("yes", "gloss", lin(160, "#7fd3d6", "#2a9aa4 45%", "#0f4f58"), W, { vertical: true, label: { at: "center" }, motifs: [full("waves", "#a8e6e8", 0.5)] }),
  "ACE@yes": s("yes", "gloss", lin(160, "#7fd3d6", "#2a9aa4 45%", "#0f4f58"), W, { vertical: true, label: { at: "center" }, motifs: [full("waves", "#a8e6e8", 0.5)] }),

  "Uni NX Wave": s("yes", "matte", "linear-gradient(90deg, transparent 45%, #f0e97c 45%, #f0e97c 87%, transparent 87%) 0 40% / 100% 2.6% no-repeat, linear-gradient(#026059, #026059) 0 40% / 100% 2.6% no-repeat, linear-gradient(225deg, #48d0c6, #0ec2b2 30%, #02c0af)", W, { texture: "grain", textureColor: "#ffffff" }),
  Eterna: s("bobcard", "matte", lin(135, "#2b5260", "#16323c 50%", "#0a1a20"), W, { label: { at: "top-right", style: "spaced", color: "#c9a24a" }, motifs: [m("spiral", 24, 60, 40, "#1e9fd0"), m("waves", 72, 76, 60, "#b8c4c8", { o: 0.35 })] }),
  "HPCL Energie": s("bobcard", "gloss", lin(100, "#4a5a16", "#2e4c14 28%", "#163c12 58%", "#06260c"), W, { texture: "grain", textureColor: "#0c2208", label: { at: "top-right", style: "spaced" }, motifs: [full("interchange", "#c4d97a", 0.9)] }),
  "Premier@bobcard": s("bobcard", "matte", "#7a1a14", W, { label: { at: "top-right", style: "serif" }, motifs: [full("mandala", "#9a2a22", 0.6)] }),
  Easy: s("bobcard", "gloss", lin(90, "#1f6fd6", "#3d8ef0 56%", "#2b3f9a 56%"), W, { texture: "pinstripe", textureColor: "#ffffff", label: { at: "top-right" } }),
  Snapdeal: s("bobcard", "matte", "#e8335a", W, { texture: "grain", textureColor: "#000000", label: { at: "top-right" }, motifs: [m("shopping-bag", 50, 54, 16, "#f5b8c4")] }),

  "Scapia Federal": s("federal", "matte", lin(180, "#141414", "#141414 18%", "#f44b22 18%", "#f04a22"), W, { label: { at: "top-right" }, motifs: [full("scapia-hill", "#e6401d"), full("scapia-scene", "#000000")] }),
  Scapia: s("federal", "matte", lin(180, "#141414", "#141414 18%", "#f44b22 18%", "#f04a22"), W, { label: { at: "top-right" }, motifs: [full("scapia-hill", "#e6401d"), full("scapia-scene", "#000000")] }),
  Imperio: s("federal", "matte", "#050505", W, { label: { at: "top-right", style: "serif" }, motifs: [full("lioness", "#000000")] }),
  Signet: s("federal", "matte", "#0a0a0a", W, { label: { at: "top-right", style: "serif" }, motifs: [m("hummingbird", 56, 50, 52, "#7a7a7a")] }),
  "Celesta@federal": s("federal", "matte", rad("70% 45%", "#2a2a2a", "#161616 50%", "#0a0a0a"), W, { label: { at: "top-right", style: "serif", color: "#c9a35a" }, motifs: [m("swooping-eagle", 70, 58, 56, "#000000")] }),
  MagniFi: s("federal", "metal", lin(135, "#6a4028", "#3a2416 50%", "#1c120b"), W, { texture: "brushed", textureColor: "#ffffff", label: { at: "center", color: "#c9a24a" }, motifs: [m("fi-script", 66, 50, 46, "#c9a24a", { o: 0.9 })] }),

  "Magnus Burgundy": s("axis", "metal", "#141013", "#e8e4e6", { vertical: true, label: { at: "top-right" }, motifs: [m("feather", 62, 56, 90, "#8a1d4a")] }),
  Magnus: s("axis", "matte", "#0b0b0c", W, { vertical: true, label: { at: "top-right" }, motifs: [m("feather", 62, 56, 90, "#c2246f")] }),
  Reserve: s("axis", "metal", "#0a0a0a", "#d0d0d0", { vertical: true, label: { at: "top-right" }, motifs: [m("golf", 44, 56, 80, "#b8215f")] }),
  Atlas: s("axis", "matte", "#050505", W, { label: { at: "top-right" }, motifs: [m("globe", 80, 74, 52, "#b5245f")] }),
  Select: s("axis", "matte", lin(180, "#060606", "#060606 40%", "#2a0f1c"), W, { label: { at: "top-right" }, motifs: [m("clock", 64, 96, 80, "#8e1f4c", { r: -12 })] }),
  Privilege: s("axis", "matte", "#050505", W, { label: { at: "top-right" }, motifs: [m("pyramid", 74, 60, 52, "#b02a63")] }),
  Ace: s("axis", "gloss", lin(90, "#1a0b2e", "#0d0618 50%", "#3a1450"), W, { label: { at: "top-right" }, motifs: [m("silk", 50, 50, 100, "#d42c9a", { o: 0.55 })] }),
  Neo: s("axis", "gloss", rad("20% 20%", "#4a1430", "#2c0b1c 50%", "#160610"), W, { label: { at: "top-right" }, motifs: [m("glasses-arm", 70, 50, 74, "#0a0a0a"), m("glasses-side", 70, 50, 74, "#a0124c", { paint: "linear-gradient(90deg, #4a0620, #a8185a 55%, #e02a76)" }), m("glasses-lenses", 70, 50, 74, "#0c0c0e", { paint: "radial-gradient(60% 50% at 62% 34%, #a2a2a6, #2c2c30 52%, #050505)" }), m("glasses-frame", 70, 50, 74, "#d6246e", { paint: "linear-gradient(100deg, #7a0c38 0%, #d42270 22%, #ff6aa6 40%, #e02a76 58%, #a0124c 100%)" })] }),
  "MY Zone": s("axis", "gloss", rad("55% 55%", "#5a0f30", "#000000 55%"), W, { label: { at: "top-right" }, motifs: [m("headphones", 56, 46, 44, "#c4256b")] }),
  "Flipkart Axis": s("axis", "gloss", "#070707", W, { label: { at: "top-right" }, motifs: [m("ribbon", 50, 54, 100, "#3a7fd6", { paint: "linear-gradient(90deg, #2f86e8, #3a6ad8 35%, #7a3cc0 60%, #d4247a)" })] }),
  Flipkart: s("axis", "gloss", "#070707", W, { label: { at: "top-right" }, motifs: [m("ribbon", 50, 54, 100, "#3a7fd6", { paint: "linear-gradient(90deg, #2f86e8, #3a6ad8 35%, #7a3cc0 60%, #d4247a)" })] }),
  "Airtel Axis": s("axis", "gloss", "radial-gradient(92% 52% at 50% 112%, #4e1028 0%, #6e1a38 55%, #84243f 77%, #3a0c1e 80.4%, transparent 81%), #000000", W, { label: { at: "top-right" }, motifs: [m("chrome-hook", 50.7, 48.8, 37.3, "#cfcfcf", { paint: "linear-gradient(165deg, #f5f5f5 0%, #7a7a7a 14%, #141414 30%, #d8d8d8 44%, #3a3a3a 58%, #101010 70%, #e8e8e8 84%, #505050)" }), m("chrome-hook-shine", 50.7, 48.8, 37.3, "#ffffff", { o: 0.75, paint: "linear-gradient(150deg, #ffffff, rgba(255,255,255,0.2) 60%, #ffffff)" })] }),
  Airtel: s("axis", "gloss", "radial-gradient(92% 52% at 50% 112%, #4e1028 0%, #6e1a38 55%, #84243f 77%, #3a0c1e 80.4%, transparent 81%), #000000", W, { label: { at: "top-right" }, motifs: [m("chrome-hook", 50.7, 48.8, 37.3, "#cfcfcf", { paint: "linear-gradient(165deg, #f5f5f5 0%, #7a7a7a 14%, #141414 30%, #d8d8d8 44%, #3a3a3a 58%, #101010 70%, #e8e8e8 84%, #505050)" }), m("chrome-hook-shine", 50.7, 48.8, 37.3, "#ffffff", { o: 0.75, paint: "linear-gradient(150deg, #ffffff, rgba(255,255,255,0.2) 60%, #ffffff)" })] }),
  "Samsung Infinite": s("axis", "gloss", "#050505", W, { label: { at: "top-right", style: "spaced" }, motifs: [m("silk", 50, 80, 100, "#c4287a", { o: 0.6 })] }),
  Samsung: s("axis", "pearl", lin(135, "#e2e2e4", "#bfbfc2 50%", "#8e8e92"), W, { label: { at: "top-right", style: "spaced" }, motifs: [m("silk", 50, 64, 100, "#2a3fc0", { o: 0.6 })] }),
  "Google Pay Flex": s("axis", "matte", lin(180, "#ffffff", "#ffffff 88%", "#a3164f 88%"), "#3c3c3c", { vertical: true, label: { at: "top-right" }, motifs: [m("shopping-bag", 60, 70, 34, "#e0457b"), m("tree", 26, 74, 22, "#2e8b3e")] }),
  Horizon: s("axis", "gloss", lin(30, "#000000", "#14060d 50%", "#5c1236"), W, { label: { at: "top-right" }, motifs: [m("light-trails", 50, 50, 100, "#e0388f", { o: 0.8 })] }),
  Olympus: s("axis", "metal", lin(160, "#0f0f10", "#1c1c1e 50%", "#3a3a3d"), W, { vertical: true, motifs: [m("diamonds", 50, 28, 100, "#a8204f")] }),
  Primus: s("axis", "metal", lin(180, "#4a4a4c", "#2a2a2c"), "#d8d8d8", { vertical: true, label: { at: "top-right", style: "spaced" }, motifs: [m("triangles", 50, 70, 100, "#7a7a7d")] }),
  Rewards: s("axis", "gloss", rad("60% 55%", "#6a1538", "#3a0a20 35%", "#0a0205"), W, { label: { at: "top-right" }, motifs: [m("gift", 68, 54, 34, "#c4256b")] }),

  "811": s("kotak", "matte", "#141414", W, { vertical: true, label: { at: "center" } }),
  "Myntra Kotak": s("kotak", "gloss", lin(45, "#f07a9a", "#e9677f 40%", "#f6c27e"), W, { label: { at: "top-right" } }),
  Myntra: s("kotak", "gloss", lin(45, "#f07a9a", "#e9677f 40%", "#f6c27e"), W, { label: { at: "top-right" } }),
  "White Reserve": s("kotak", "metal", lin(135, "#ffffff", "#f2f2f2 40%", "#cfd0d2"), "#8e8e92", { texture: "brushed", textureColor: "#000000", label: { at: "top-right", style: "spaced" } }),
  "Zen Signature": s("kotak", "gloss", lin(30, "#0f0806", "#3a1d0c 55%", "#a0521c"), W, { label: { at: "top-right", style: "spaced", color: "#d9a060" }, motifs: [m("infinity", 70, 52, 48, "#f0a83a")] }),
  League: s("kotak", "matte", lin(135, "#3e0609", "#2c0305 60%", "#220204"), W, { label: { at: "top-right", style: "serif" }, motifs: [m("loop", 76, 50, 62, "#5c0c10", { o: 0.8 })] }),
  Essentia: s("kotak", "matte", "#3a3c3e", W, { label: { at: "top-right", style: "serif" }, motifs: [full("doodles", "#55585a", 0.8)] }),
  "PVR INOX": s("kotak", "gloss", "#0a0905", W, { label: { at: "top-right" }, motifs: [m("silk", 64, 46, 80, "#c9a93a", { o: 0.7 }), m("film-reel", 52, 76, 20, "#e6e6e6")] }),
  Mojo: s("kotak", "gloss", lin(90, "#1e0a3a", "#4a1a7a 40%", "#c0307a 50%", "#4a1a7a 60%", "#1e0a3a"), W, { label: { at: "center", style: "spaced", color: "#e8c0e0" } }),
  Solitaire: s("kotak", "metal", lin(135, "#14143a", "#2a2a6a 50%", "#3a3a8a"), W, { label: { at: "top-right", style: "serif", color: "#c8a090" }, motifs: [m("infinity", 66, 52, 48, "#c08a72")] }),
  "Cashback+": s("kotak", "gloss", "#e0302e", W, { label: { at: "top-right" }, motifs: [m("infinity", 62, 52, 44, "#c81e22")] }),
  "IndiGo XL": s("kotak", "gloss", lin(180, "#7a7b80", "#3e3f44"), W, { vertical: true, label: { at: "top-right" }, motifs: [m("dot-plane", 50, 47, 58, "#e6e9f2")] }),
  IndiGo: s("kotak", "gloss", lin(150, "#2a3c8c", "#1c2a6e 50%", "#101a48"), W, { vertical: true, label: { at: "top-right" }, motifs: [m("dot-plane", 50, 47, 58, "#e6e9f2")] }),

  "Platinum Travel": s("amex", "metal", lin(135, "#f2f3f4", "#d6d8da 50%", "#a9acae"), "#1a1a1a", { label: { at: "top-right", style: "spaced" }, motifs: [m("medallion", 14, 50, 56, "#9a9da0")] }),
  "Gold Charge": s("amex", "metal", lin(135, "#e8d48e", "#d4b968 50%", "#b89a48"), "#1a1a1a", { label: { at: "top-right" }, motifs: [full("frame", "#1a1a1a", 0.7), m("medallion", 50, 46, 18, "#1a1a1a")] }),
  "Membership Rewards": s("amex", "metal", lin(135, "#b8a460", "#d8c88a 50%", "#efe6bd"), "#111111", { label: { at: "top-right", style: "spaced" }, motifs: [m("medallion", 14, 50, 56, "#a89050")] }),
  SmartEarn: s("amex", "gloss", lin(135, "#23409a", "#3a64c0 50%", "#5a86d8"), W, { label: { at: "top-right" }, motifs: [m("medallion", 14, 50, 56, "#6a92dc")] }),

  Ultimate: s("sc", "matte", "#0a0a0a", "#d8c08a", { label: { at: "top-right", style: "spaced", color: "#cdb98a" }, motifs: [full("constellation", "#b89a5a", 0.8)] }),
  Smart: s("sc", "pearl", lin(90, "#d8eef0", "#bcd8dc 70%", "#f4f4f4 70%"), "#3a3a3a", { label: { at: "top-right" } }),
  EaseMyTrip: s("sc", "gloss", "#1e4680", W, { label: { at: "top-right" }, motifs: [m("paper-plane", 50, 52, 90, "#3ab0a8")] }),

  "Live+": s("hsbc", "gloss", lin(180, "#c8303f", "#9a2440 50%", "#5a72b8"), W, { vertical: true, label: { at: "center" }, motifs: [m("light-trails", 50, 50, 100, "#ffffff", { o: 0.35 })] }),
  "Premier@hsbc": s("hsbc", "metal", "#1e1e20", W, { vertical: true, texture: "diagonal", textureColor: "#ffffff" }),
  TravelOne: s("hsbc", "matte", lin(135, "#2a2a2a", "#2a2a2a 50%", "#0e0e0e 50%"), W, { vertical: true, label: { at: "top-right" } }),

  Legend: s("indusind", "matte", lin(120, "#050505", "#141414 35%", "#5c5c5c 55%", "#141414 75%", "#050505"), W, { texture: "mesh", textureColor: "#ffffff", label: { at: "top-right", style: "serif" } }),
  Pinnacle: s("indusind", "gloss", "#f7f7f7", "#3a3a3a", { vertical: true, label: { at: "center", style: "spaced", color: "#2b2b2b" }, motifs: [m("metro", 50, 30, 100, "#8a8a8a"), m("disc", 30, 22, 12, "#a8232b"), m("disc", 70, 18, 12, "#a8232b"), m("disc", 24, 40, 12, "#a8232b"), m("disc", 76, 38, 12, "#a8232b")] }),
  "Pioneer Legacy": s("indusind", "matte", rad("40% 40%", "#9a1c22", "#6b1015 45%", "#3a0709"), W, { texture: "waves", textureColor: "#000000", label: { at: "top-right", style: "spaced" }, motifs: [m("seal", 47, 48, 22, "#c9a74a")] }),
  Pioneer: s("indusind", "pearl", lin(135, "#f2f3f3", "#e6e8e8 50%", "#d2d5d5"), "#3a3a3a", { label: { at: "top-right", style: "spaced", color: "#d1aa3e" }, motifs: [m("seal", 48, 54, 24, "#d1aa3e")] }),
  Tiger: s("indusind", "matte", "#0b0b0b", W, { vertical: true, motifs: [m("tiger", 50, 60, 82, "#ffffff", { flip: true, o: 0.9 })] }),
  Avios: s("indusind", "matte", "#3c3d40", W, { motifs: [m("plane-front", 50, 60, 100, "#1a1a1c")] }),
  "Aura Edge": s("indusind", "gloss", rad("70% 55%", "#5a3fa0", "#2a1d5c 40%", "#0c0820"), W, { label: { at: "top-right" }, motifs: [full("starfield", "#ffffff", 0.7), m("metro", 30, 14, 60, "#7b6bd6", { o: 0.8 }), m("bull", 50, 70, 50, "#f26b3a", { flip: true })] }),
  "Platinum Aura": s("indusind", "metal", rad("70% 50%", "#7a7d80", "#55585a 40%", "#2f3132"), W, { texture: "pinstripe", textureColor: "#ffffff", label: { at: "top-right" } }),
  EazyDiner: s("indusind", "matte", lin(160, "#e65a3c", "#d6432c 60%", "#c93a26"), W, { label: { at: "top-right" }, motifs: [m("dinner-set", 50, 52, 54, "#e0b04a", { paint: "linear-gradient(135deg, #f6dc8c, #d4a43a 35%, #f3d27a 55%, #a87a22)" })] }),
  Celesta: s("indusind", "matte", rad("60% 55%", "#3a3428", "#121212 40%", "#030303"), "#e8d9a8", { label: { at: "top-right", style: "serif", color: "#d9d9d9" }, motifs: [m("shell", 62, 52, 62, "#b8954a")] }),
  Crest: s("indusind", "matte", "#141414", W, { label: { at: "top-right" }, motifs: [full("hexagons", "#2e2e2e", 0.9), m("star", 48, 55, 40, "#e6e6e6")] }),
  Iconia: s("indusind", "gloss", lin(90, "#3a1012", "#c8202a 35%", "#e0353c"), W, { label: { at: "top-right", style: "serif" }, motifs: [m("yin-yang", 100, 45, 40, "#111111")] }),
  Nexxt: s("indusind", "gloss", lin(90, "#1b2a5c", "#1b2a5c 26%", "#1b7fc9 26%", "#3aa6e0 60%", "#5cc0ee"), W, { label: { at: "top-right" }, motifs: [m("chevron", 14, 50, 50, "#5cc0ee", { o: 0.9 }), m("chevron", 6, 50, 50, "#1b2a5c")] }),
  Samman: s("indusind", "matte", "#fbf6f1", "#3a2a2a", { label: { at: "top-right", color: "#8c1f2a" }, motifs: [m("arcs", 10, 10, 60, "#8c1f2a", { o: 0.35, r: 90 }), m("arcs", 90, 90, 60, "#8c1f2a", { o: 0.35, r: -90 }), m("chakra", 49, 57, 38, "#c0582e")] }),
  Indulge: s("indusind", "metal", "#0b0b0b", W, { texture: "dots", textureColor: "#6a6a6a", label: { at: "top-right", color: "#d9b25a" }, motifs: [m("halftone", 20, 28, 46, "#c99a3a")] }),

  "World Safari": s("rbl", "matte", "#121212", W, { label: { at: "top-right", style: "spaced", color: "#b8955a" }, motifs: [m("wing", 40, 70, 80, "#cfcfcf")] }),
  Icon: s("rbl", "matte", rad("52% 50%", "#3a2c12", "#0c0c0c 40%", "#000000"), W, { label: { at: "top-right", style: "serif" }, motifs: [m("mandala", 52, 50, 60, "#c8a050")] }),
  Edition: s("rbl", "matte", "#3a3634", W, { vertical: true, label: { at: "bottom-right", style: "spaced" } }),
  "Platinum Maxima": s("rbl", "matte", rad("55% 45%", "#7a5e3a", "#4a3a2c 40%", "#241a12"), W, { label: { at: "top-right", style: "script", color: "#efe3c8" }, motifs: [m("film-reel", 57, 38, 13, "#c9a35a"), m("plane", 42, 40, 7, "#c9a35a", { r: 45 }), m("star", 47, 58, 9, "#c9a35a"), full("starfield", "#c9a35a", 0.4)] }),
  Insignia: s("rbl", "metal", "#0a0a0a", W, { label: { at: "top-right", style: "script", color: "#e8d9b0" }, motifs: [m("lotus", 48, 46, 70, "#2a2a2a"), m("mandala", 48, 45, 34, "#c8a560")] }),
  "SaveMax Pro": s("rbl", "matte", "#dff2ea", "#1f2a4a", { vertical: true, label: { at: "top-right" } }),
  SaveMax: s("rbl", "matte", "#dff2ea", "#1f2a4a", { vertical: true, label: { at: "top-right" } }),
  Play: s("rbl", "matte", lin(135, "#3a3a3a", "#232323 50%", "#121212"), W, { texture: "dots", textureColor: "#555555", label: { at: "top-right" }, motifs: [m("play-triangle", 78, 50, 40, "#151515")] }),
  "Fun+": s("rbl", "gloss", rad("50% 50%", "#ff3a2a", "#c81e1e 40%", "#3a0808"), W, { label: { at: "top-right" }, motifs: [full("ripples", "#8a1010", 0.25), m("film-reel", 55, 45, 12, "#8a1010")] }),
  Cookies: s("rbl", "gloss", `conic-gradient(from 0deg at 50% 50%, #2bb5a8, #f5d02a, #f05a3c, #f57c1f, #e0217a, #f06aa0, #b5d334, #34a89a, #2bb5a8)`, W, { label: { at: "top-right" }, motifs: [m("cookie", 22, 30, 15, "#7a4a2a"), m("cookie", 62, 24, 15, "#7a4a2a"), m("cookie", 44, 74, 15, "#7a4a2a"), m("cookie", 84, 70, 15, "#7a4a2a")] }),
  Apex: s("rbl", "holo", lin(160, "#c46ac8", "#3a48c8 50%", "#2aa6b8"), W, { vertical: true }),
  ShopRite: s("rbl", "gloss", rad("30% 30%", "#2e2e2e", "#151515 60%", "#0a0a0a"), W, { label: { at: "top-right" }, motifs: [full("star-field", "#6a6a6a", 0.55), m("gift-badge", 58, 50, 56, "#d8ae55")] }),
  Duet: s("rbl", "matte", "#1f2a4a", W, { label: { at: "top-right" } }),

  "Zenith+": s("au", "metal", "#0f3a2c", "#c9a14a", { vertical: true, label: { at: "top-right", style: "spaced", color: "#c9a14a" }, motifs: [m("orbits", 50, 30, 100, "#c9a14a", { o: 0.9 })] }),
  Zenith: s("au", "gloss", rad("60% 55%", "#6cc84c", "#2e9a3a 45%", "#146a24"), W, { vertical: true, label: { at: "top-right", style: "spaced" }, motifs: [full("light-trails", "#8ce06a", 0.5)] }),
  LIT: s("au", "gloss", "#f6f6f6", "#222222", { label: { at: "center", color: "#e0602a" }, motifs: [m("doodles", 50, 36, 36, "#9a9a9a")] }),
  "Altura Plus": s("au", "gloss", "#1a4fa8", W, { vertical: true, label: { at: "top-right" }, motifs: [m("arches", 66, 36, 76, "#0e2d70")] }),
  Altura: s("au", "gloss", lin(180, "#6a2a8a", "#9a2a6a 50%", "#f05a28"), W, { vertical: true, label: { at: "top-right", color: "#f5c06a" }, motifs: [full("tunnel", "#c84a6a", 0.7)] }),
  Vetta: s("au", "gloss", rad("65% 60%", "#5a0a10", "#c8141e 40%", "#e8303a"), W, { vertical: true, label: { at: "top-right", color: "#f5a03a" }, motifs: [m("vortex", 62, 60, 90, "#7a0a12")] }),
  Xcite: s("au", "gloss", lin(160, "#5ad8d0", "#22b8bc 40%", "#0a3a5a"), W, { vertical: true, label: { at: "top-right", style: "spaced" }, motifs: [full("silk", "#0a3a5a", 0.6)] }),
  Zagg: s("au", "matte", "#7a1416", W, { vertical: true, motifs: [m("zigzag", 50, 62, 100, "#5a0c0e")] }),
  Ananta: s("au", "matte", lin(180, "#e0a830", "#1e5466 55%", "#1e5466"), W, { vertical: true, label: { at: "top-right", style: "serif" }, motifs: [m("elephant", 52, 72, 96, "#1e5a6a"), m("mandala", 50, 76, 40, "#c8a040", { o: 0.6 })] }),
  OneCard: s(null, "metal", lin(180, "#0c0c0c", "#121212 42%", "#3b3b3b 42%", "#2b2b2b 75%", "#1f1f1f"), W, { texture: "pinstripe", textureColor: "#ffffff", label: { at: "top-right", style: "spaced" } }),
  "Stable Money": s(null, "matte", lin(90, "#a476fe", "#9c6ef8 74%", "#f49758 74%", "#f49758 75.2%", "#3c3844 75.2%"), W, { motifs: [m("paper-plane", 40, 52, 56, "#c0a0ff", { o: 0.45 })] }),
  "Jupiter Edge+": s(null, "gloss", lin(90, "#f05b60", "#f07075 40%", "#f59392 55%", "#f9f0ed 55%", "#efe4e0"), "#3b1416", { vertical: true, label: { at: "top-right", color: "#d9484e" }, motifs: [m("letter-j", 26, 70, 52, "#f8a0a2", { o: 0.7 }), m("circuit", 76, 34, 46, "#e09a9b", { o: 0.8 })] }),
  "Edge+": s(null, "gloss", lin(90, "#f05b60", "#f07075 40%", "#f59392 55%", "#f9f0ed 55%", "#efe4e0"), "#3b1416", { vertical: true, label: { at: "top-right", color: "#d9484e" }, motifs: [m("letter-j", 26, 70, 52, "#f8a0a2", { o: 0.7 }), m("circuit", 76, 34, 46, "#e09a9b", { o: 0.8 })] }),
  slice: s(null, "matte", lin(160, "#b824dc", "#ad1dd4 55%", "#a018c8"), W),
};

/** Other names a card goes by, mapped to its key, for when a label uses the short or spoken name. */
const ALIASES: Record<string, string> = {
  "Select@idfc": "First Select",
  "Classic@idfc": "First Classic",
  "Wealth@idfc": "First Wealth",
  "Millennia@idfc": "First Millennia",
  "Swiggy Orange": "Swiggy ORNGE",
  "Swiggy Black": "Swiggy BLCK",
  "Zen@kotak": "Zen Signature",
};

/** A key is the product name, with "@bank" added when two banks use the same name. */
const productName = (key: string) => key.split("@")[0];
const squash = (t: string) => t.toLowerCase().replace(/[^a-z0-9+]/g, "");
const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The skin for a card: the longest product name found in its label, among this bank's skins and the shared ones.
 * Names are matched as whole words first, then with spaces and punctuation ignored, so "AmazonPay" finds "Amazon Pay".
 */
export function skinFor(bankId: string, label: string): Skin | null {
  const entries: [string, Skin][] = [
    ...Object.entries(SKINS),
    ...Object.entries(ALIASES).map(([alias, key]): [string, Skin] => [alias, SKINS[key]]),
  ].filter(([k, v]) => {
    const bank = k.includes("@") ? k.split("@")[1] : v.bank;
    return bank === null || bank === bankId;
  });
  const longest = (hits: [string, Skin][]) => hits.sort(([x], [y]) => productName(y).length - productName(x).length)[0]?.[1] ?? null;
  const words = entries.filter(([k]) => new RegExp(`(^|[^a-z0-9])${escape(productName(k))}($|[^a-z0-9+])`, "i").test(label));
  if (words.length) return longest(words);
  const flat = squash(label);
  return longest(entries.filter(([k]) => squash(productName(k)).length >= 5 && flat.includes(squash(productName(k)))));
}
