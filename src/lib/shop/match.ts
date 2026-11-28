/**
 * Requirement parsing, matching and on-device re-ranking. Pure functions:
 * no I/O, no globals, catalog passed in. Runs in the browser (on-device) and
 * under node:test.
 *
 * "Cloud finds, device personalizes": the cloud may broaden or interpret the
 * requirement, but the shopper's profile is applied only here, on the device.
 */
import type {
  MatchReason,
  MatchedOption,
  PriceQuote,
  Product,
  ProductCategory,
  SellerQuote,
  ShoppingProfile,
  ShoppingRequirement,
  SpecRow,
} from "@/lib/hybrid/types";

/* ------------------------------------------------------------------ */
/* Vocabulary                                                          */
/* ------------------------------------------------------------------ */

const TYPE_WORDS: [RegExp, { type: string; category: ProductCategory }][] = [
  [/\bkurtis?\b/i, { type: "kurti", category: "apparel" }],
  [/\bkurtas?\b/i, { type: "kurta", category: "apparel" }],
  [/\bsar(?:ee|i)s?\b/i, { type: "saree", category: "apparel" }],
  [/\bshirts?\b(?!\s*dress)/i, { type: "shirt", category: "apparel" }],
  [/\bdress(?:es)?\b/i, { type: "dress", category: "apparel" }],
  [/\bdupattas?\b|\bstoles?\b/i, { type: "dupatta", category: "apparel" }],
  [/\bpalazzos?\b|\bpants\b/i, { type: "palazzo", category: "apparel" }],
  [/\bfabric\b|\bcloth\b|\bmaterial\b|\bper metre\b|\bmetres?\b|\bmeters?\b|\btailor/i, { type: "fabric", category: "fabric" }],
  [/\bhead ?phones?\b|\bear ?buds?\b|\bear ?phones?\b|\bneckband\b|\btws\b/i, { type: "headphones", category: "electronics" }],
  [/\b(?:smart ?)?phones?\b|\bmobiles?\b/i, { type: "smartphone", category: "electronics" }],
  [/\blaptops?\b|\bnotebook computer\b/i, { type: "laptop", category: "electronics" }],
];

export const COLOR_WORDS = [
  "black", "white", "cream", "beige", "blue", "sky blue", "navy", "indigo", "green", "olive", "red", "maroon",
  "pink", "peach", "yellow", "mustard", "gold", "orange", "grey", "silver", "multicolor",
];
const MATERIAL_WORDS = ["cotton", "linen", "silk", "rayon", "georgette", "chanderi", "viscose", "flannel"];
const STYLE_WORDS = ["ethnic", "casual", "formal", "festive", "office", "minimal", "party"];
const OCCASION_MAP: [RegExp, string][] = [
  [/\bwedding|marriage|reception\b/i, "wedding"],
  [/\bfestive|festival|diwali|deepavali|pongal|onam|eid|navratri|puja\b/i, "festive"],
  [/\boffice|work(?:wear)?\b/i, "office"],
  [/\bparty|brunch\b/i, "party"],
  [/\binterview\b/i, "interview"],
  [/\btravel|trip|flight\b/i, "travel"],
  [/\bgym|workout|run(?:ning)?\b/i, "gym"],
  [/\bdaily|everyday\b/i, "daily"],
];

/** "1,500" "1.5k" "25k" "₹2,000" → number. */
export function parseAmount(raw: string): number | undefined {
  const m = raw.replace(/[₹,\s]|rs\.?|inr/gi, "").match(/^(\d+(?:\.\d+)?)(k|l|lakh)?$/i);
  if (!m) return undefined;
  const n = Number(m[1]);
  const mult = !m[2] ? 1 : m[2].toLowerCase() === "k" ? 1000 : 100000;
  return Math.round(n * mult);
}

const AMT = String.raw`(?:₹|rs\.?|inr)?\s?\d[\d,]*(?:\.\d+)?\s?(?:k|lakh|l)?`;

function parseBudget(text: string): { budgetMin?: number; budgetMax?: number } {
  const range = new RegExp(String.raw`(?:between\s+)?(${AMT})\s*(?:-|–|to|and)\s*(${AMT})`, "i").exec(text);
  if (range && /₹|rs|inr|budget|between|price/i.test(text)) {
    const a = parseAmount(range[1]);
    const b = parseAmount(range[2]);
    if (a && b && b > a) return { budgetMin: a, budgetMax: b };
  }
  const max = new RegExp(String.raw`(?:under|below|upto|up to|within|max(?:imum)?|less than|budget(?: of| is)?|around)\s*(${AMT})`, "i").exec(text);
  if (max) {
    const v = parseAmount(max[1]);
    if (v) return /around/i.test(max[0]) ? { budgetMin: Math.round(v * 0.8), budgetMax: Math.round(v * 1.15) } : { budgetMax: v };
  }
  const bare = new RegExp(String.raw`(?:₹|rs\.?\s?|inr\s?)(\d[\d,]*(?:\.\d+)?\s?(?:k|lakh)?)`, "i").exec(text);
  if (bare) {
    const v = parseAmount(bare[1]);
    if (v) return { budgetMax: v };
  }
  return {};
}

function parseQuantity(text: string, category?: ProductCategory): number {
  const m =
    /(\d+(?:\.\d+)?)\s*(?:metres?|meters?|mtrs?|m)\b/i.exec(text) ??
    /(\d+)\s*(?:pieces?|pcs|nos|units?)\b/i.exec(text) ??
    /\bqty\s*:?\s*(\d+)/i.exec(text) ??
    /\bx\s?(\d)\b/i.exec(text);
  if (!m) return 1;
  const q = Number(m[1]);
  if (!Number.isFinite(q) || q <= 0) return 1;
  // Individual orders only: cap to a personal quantity.
  const cap = category === "fabric" ? 10 : 5;
  return Math.min(cap, category === "fabric" ? Math.round(q * 2) / 2 : Math.round(q));
}

/** Deterministic on-device requirement breakdown (also the offline fallback for the AI step). */
export function parseRequirement(text: string): ShoppingRequirement {
  const t = text.trim();
  let category: ProductCategory | undefined;
  let type: string | undefined;
  for (const [re, v] of TYPE_WORDS) {
    if (re.test(t)) {
      category = v.category;
      type = v.type;
      break;
    }
  }
  const lower = t.toLowerCase();
  const color = [...COLOR_WORDS].sort((a, b) => b.length - a.length).find((c) => new RegExp(`\\b${c}\\b`).test(lower));
  const material = MATERIAL_WORDS.find((w) => new RegExp(`\\b${w}\\b`).test(lower));
  const style = STYLE_WORDS.find((w) => new RegExp(`\\b${w}\\b`).test(lower));
  const occasion = OCCASION_MAP.find(([re]) => re.test(t))?.[1];
  const sizeM =
    /\bsize\s*:?\s*(xxl|xl|xs|s|m|l|\d{2})\b/i.exec(t) ?? /\b(xxl|xl|xs)\b/i.exec(t) ?? /\bfree size\b/i.exec(t);
  const size = sizeM ? (sizeM[1] ? sizeM[1].toUpperCase() : "Free size") : undefined;
  const keywords = [...new Set(lower.match(/[a-z]{4,}/g) ?? [])].slice(0, 12);

  return {
    text: t,
    category,
    type,
    ...parseBudget(t),
    size,
    color,
    material,
    occasion,
    style,
    quantity: parseQuantity(t, category),
    keywords,
  };
}

/**
 * Parse the AI's JSON breakdown and merge it over the deterministic parse.
 * The deterministic values win where the AI returned nothing or invalid data.
 */
export function mergeAiRequirement(base: ShoppingRequirement, aiText: string): ShoppingRequirement {
  const m = aiText.match(/\{[\s\S]*\}/);
  if (!m) return base;
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(m[0]) as Record<string, unknown>;
  } catch {
    return base;
  }
  const str = (k: string) => (typeof j[k] === "string" && (j[k] as string).trim() ? (j[k] as string).trim().toLowerCase() : undefined);
  const num = (k: string) => (typeof j[k] === "number" && Number.isFinite(j[k]) && (j[k] as number) > 0 ? (j[k] as number) : undefined);
  const cat = str("category");
  const category = cat === "apparel" || cat === "fabric" || cat === "electronics" ? cat : undefined;
  const qty = num("quantity");
  return {
    ...base,
    category: category ?? base.category,
    type: str("type") ?? base.type,
    budgetMin: num("budgetMin") ?? base.budgetMin,
    budgetMax: num("budgetMax") ?? base.budgetMax,
    size: str("size")?.toUpperCase() ?? base.size,
    color: str("color") ?? base.color,
    material: str("material") ?? base.material,
    occasion: str("occasion") ?? base.occasion,
    style: str("style") ?? base.style,
    quantity: qty ? Math.min(category === "fabric" || base.category === "fabric" ? 10 : 5, qty) : base.quantity,
  };
}

/** The JSON shape the AI is asked to return (no free text, no personal data). */
export function requirementToJson(r: ShoppingRequirement): string {
  const { category, type, budgetMin, budgetMax, size, color, material, occasion, style, quantity } = r;
  return JSON.stringify({ category, type, budgetMin, budgetMax, size, color, material, occasion, style, quantity });
}

/** Cloud "find more": relax narrow constraints so a wider set is considered. */
export function broadenRequirement(r: ShoppingRequirement): ShoppingRequirement {
  return {
    ...r,
    budgetMax: r.budgetMax ? Math.round(r.budgetMax * 1.25) : undefined,
    budgetMin: undefined,
    color: undefined,
    material: undefined,
  };
}

/* ------------------------------------------------------------------ */
/* Pricing                                                             */
/* ------------------------------------------------------------------ */

export function priceQuote(q: SellerQuote, quantity: number): PriceQuote {
  const qty = Math.max(1, quantity);
  const subtotal = Math.round(q.unitPrice * qty);
  return { unitPrice: q.unitPrice, quantity: qty, subtotal, deliveryFee: q.deliveryFee, total: subtotal + q.deliveryFee };
}

/** Cheapest delivered total for this quantity. */
export function bestQuote(p: Product, quantity: number): SellerQuote {
  return [...p.quotes].sort((a, b) => priceQuote(a, quantity).total - priceQuote(b, quantity).total)[0];
}

/* ------------------------------------------------------------------ */
/* Matching                                                            */
/* ------------------------------------------------------------------ */

export function scoreProduct(p: Product, r: ShoppingRequirement): { score: number; reasons: MatchReason[] } {
  const reasons: MatchReason[] = [];
  let got = 0;
  let max = 0;
  const add = (weight: number, ok: boolean | number, label: string) => {
    const frac = typeof ok === "number" ? ok : ok ? 1 : 0;
    max += weight;
    got += weight * frac;
    reasons.push({ label, ok: frac >= 0.5 });
  };

  if (r.type) add(35, p.type === r.type, p.type === r.type ? `It's a ${r.type}` : `Not a ${r.type}`);
  else if (r.category) add(25, p.category === r.category, p.category === r.category ? `In ${r.category}` : `Not ${r.category}`);

  const unit = bestQuote(p, r.quantity).unitPrice;
  if (r.budgetMax) {
    const over = unit / r.budgetMax;
    const frac = over <= 1 ? 1 : over <= 1.2 ? 0.5 : 0;
    add(20, frac, frac === 1 ? "Within budget" : frac > 0 ? "Slightly over budget" : "Over budget");
  }
  if (r.budgetMin) add(5, unit >= r.budgetMin, unit >= r.budgetMin ? "Meets minimum price" : "Below your price range");
  if (r.color) add(15, p.colors.some((c) => c.includes(r.color!) || r.color!.includes(c)), `Colour ${r.color}`);
  if (r.material) add(10, (p.material ?? "").includes(r.material), `Material ${r.material}`);
  if (r.occasion) add(10, p.occasions.includes(r.occasion), `For ${r.occasion}`);
  if (r.style) add(8, p.styles.includes(r.style), `Style ${r.style}`);
  if (r.size && p.sizes) add(10, p.sizes.includes(r.size) || p.sizes.includes("Free size"), `Size ${r.size} available`);

  if (max === 0) {
    // Nothing specific asked: use simple keyword overlap.
    const hay = `${p.name} ${p.description} ${p.type} ${p.styles.join(" ")}`.toLowerCase();
    const hits = r.keywords.filter((k) => hay.includes(k)).length;
    return { score: Math.min(60, hits * 15), reasons: [{ label: `${hits} keyword match${hits === 1 ? "" : "es"}`, ok: hits > 0 }] };
  }
  return { score: Math.round((got / max) * 100), reasons };
}

/** On-device personalization. Uses the local profile; never called on a cloud path. */
export function profileBoost(p: Product, profile: ShoppingProfile | null): { boost: number; reasons: string[] } {
  if (!profile) return { boost: 0, reasons: [] };
  let boost = 0;
  const reasons: string[] = [];
  if (profile.brands.includes(p.brand)) {
    boost += 8;
    reasons.push(`Brand you like: ${p.brand}`);
  }
  const style = p.styles.find((s) => profile.styles.includes(s));
  if (style) {
    boost += 6;
    reasons.push(`Your style: ${style}`);
  }
  const color = p.colors.find((c) => profile.colors.includes(c));
  if (color) {
    boost += 5;
    reasons.push(`Your colour: ${color}`);
  }
  const unit = Math.min(...p.quotes.map((q) => q.unitPrice));
  if (profile.budgetMax && unit <= profile.budgetMax && (!profile.budgetMin || unit >= profile.budgetMin)) {
    boost += 4;
    reasons.push("In your usual budget");
  }
  if (profile.topSize && p.sizes?.includes(profile.topSize)) {
    boost += 3;
    reasons.push(`Your size ${profile.topSize} in stock`);
  }
  return { boost, reasons };
}

/** Names of profile fields that are set (for the Inspector "applied locally" list). */
export function profileFieldsUsed(profile: ShoppingProfile | null): string[] {
  if (!profile) return [];
  const out: string[] = [];
  if (profile.topSize || profile.bottomSize || profile.footwearSize) out.push("sizes");
  if (profile.brands.length) out.push("brands");
  if (profile.styles.length) out.push("styles");
  if (profile.colors.length) out.push("colours");
  if (profile.budgetMin || profile.budgetMax) out.push("budget range");
  return out;
}

export interface RankOptions {
  limit?: number;
  /** Options below this requirement score are dropped. */
  minScore?: number;
}

/** Match the catalog to a requirement, then re-rank on-device with the local profile. */
export function rankOptions(
  catalog: Product[],
  r: ShoppingRequirement,
  profile: ShoppingProfile | null,
  { limit = 6, minScore = 40 }: RankOptions = {},
): MatchedOption[] {
  return catalog
    .filter((p) => !r.category || p.category === r.category)
    .map((p) => {
      const { score, reasons } = scoreProduct(p, r);
      const { boost, reasons: profileReasons } = profileBoost(p, profile);
      return { product: p, score, reasons, profileBoost: boost, profileReasons, bestQuote: bestQuote(p, r.quantity) };
    })
    .filter((o) => o.score >= minScore)
    .sort((a, b) => b.score + b.profileBoost - (a.score + a.profileBoost) || a.bestQuote.unitPrice - b.bestQuote.unitPrice)
    .slice(0, limit);
}

/* ------------------------------------------------------------------ */
/* Compare & Explain                                                   */
/* ------------------------------------------------------------------ */

const PRIORITY_KEYS: [RegExp, string[]][] = [
  [/battery|charge|long[- ]lasting|all[- ]day/i, ["battery"]],
  [/noise|anc|quiet|flight|commute/i, ["anc"]],
  [/call|meeting|mic|zoom|teams/i, ["mic", "anc"]],
  [/camera|photo|picture|video/i, ["camera"]],
  [/\blight(?:weight)?\b|\bcarry|portable|\bweight\b|\btravel/i, ["weight"]],
  [/screen|display|movie|watch/i, ["display"]],
  [/fast|speed|gaming|games|edit|performance/i, ["chip"]],
  [/storage|space|ram|memory/i, ["storage"]],
  [/update|years|long term|future/i, ["updates"]],
  [/sweat|gym|water|rain/i, ["water"]],
  [/sound|music|audio|quality/i, ["codec"]],
];

export function priorityKeys(text: string): string[] {
  return [...new Set(PRIORITY_KEYS.filter(([re]) => re.test(text)).flatMap(([, k]) => k))];
}

/** How well one product's specs cover what the shopper says matters (0–100). */
export function matchPriorities(p: Product, text: string): { score: number; covered: SpecRow[]; missing: string[] } {
  const keys = priorityKeys(text);
  if (!keys.length || !p.specs) return { score: 0, covered: [], missing: keys };
  const covered = p.specs.filter((s) => keys.includes(s.key));
  // Credit a spec only if its plain-language note isn't a weakness.
  const weak = /not |no real|weaker|fair|average|heavy|plan to work near/i;
  const strong = covered.filter((s) => !weak.test(s.plain));
  const missing = keys.filter((k) => !covered.some((s) => s.key === k));
  return { score: Math.round((strong.length / keys.length) * 100), covered, missing };
}
