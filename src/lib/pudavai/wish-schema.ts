/**
 * Enum-only wish format (Design V3.1 §8), used for BOTH the on-device constraint
 * (onDeviceParams.promptOptions.responseConstraint) and the cloud schema
 * (inCloudParams.generationConfig.responseSchema).
 *
 * Every string in the schema has an enum, so the model can only pick from the
 * fixed lists — her story, names, places and dates cannot appear in the wish.
 * The validator is just as strict: unknown keys and values outside the lists are
 * rejected, never passed through.
 *
 * Pure module (relative .ts imports) so it runs in node:test.
 */
import {
  BORDER_TYPES,
  COLOUR_NAMES,
  COLOUR_ROLES,
  FABRICS,
  MAX_MOTIFS,
  MAX_WISH_COLOURS,
  MOTIFS,
  OCCASIONS,
  ZARI,
  isOneOf,
  type BorderType,
  type ColourName,
  type ColourRole,
  type Fabric,
  type Motif,
  type Occasion,
  type Zari,
} from "./vocabulary.ts";

/** A JSON-Schema node limited to the subset both Chrome's Prompt API and Gemini accept. */
export interface SchemaNode {
  type: "object" | "array" | "string" | "number" | "integer" | "boolean";
  description?: string;
  properties?: Record<string, SchemaNode>;
  required?: string[];
  items?: SchemaNode;
  enum?: string[];
  minItems?: number;
  maxItems?: number;
  minimum?: number;
  maximum?: number;
  /** Device constraint only (Gemini's responseSchema subset has no such key). */
  additionalProperties?: boolean;
}

const enumOf = (list: readonly string[]): SchemaNode => ({ type: "string", enum: [...list] });

const WISH_FIELDS = ["colours", "fabric", "borderType", "motifs", "zari", "occasion"] as const;

/** Base schema (cloud form). */
export const WISH_SCHEMA: SchemaNode = {
  type: "object",
  properties: {
    colours: {
      type: "array",
      maxItems: MAX_WISH_COLOURS,
      items: {
        type: "object",
        properties: { role: enumOf(COLOUR_ROLES), name: enumOf(COLOUR_NAMES) },
        required: ["role", "name"],
      },
    },
    fabric: enumOf(FABRICS),
    borderType: enumOf(BORDER_TYPES),
    motifs: { type: "array", maxItems: MAX_MOTIFS, items: enumOf(MOTIFS) },
    zari: enumOf(ZARI),
    occasion: enumOf(OCCASIONS),
  },
  required: [...WISH_FIELDS],
};

/** Adds additionalProperties:false to every object node (device constraint form). */
export function closeObjects(node: SchemaNode): SchemaNode {
  const out: SchemaNode = { ...node };
  if (node.type === "object") {
    out.additionalProperties = false;
    out.properties = Object.fromEntries(Object.entries(node.properties ?? {}).map(([k, v]) => [k, closeObjects(v)]));
  }
  if (node.items) out.items = closeObjects(node.items);
  return out;
}

export const WISH_DEVICE_SCHEMA: SchemaNode = closeObjects(WISH_SCHEMA);

/** What the model returns (code adds measured lab and provenance afterwards). */
export interface WishCore {
  colours: { role: ColourRole; name: ColourName }[];
  fabric: Fabric;
  borderType: BorderType;
  motifs: Motif[];
  zari: Zari;
  occasion: Occasion;
}

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; errors: string[] };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Strict check against the lists. Unknown keys are an error (no free text can ride along). */
export function validateWishCore(raw: unknown): ValidationResult<WishCore> {
  const errors: string[] = [];
  if (!isObj(raw)) return { ok: false, errors: ["wish is not an object"] };
  for (const k of Object.keys(raw)) if (!(WISH_FIELDS as readonly string[]).includes(k)) errors.push(`unexpected field "${k}"`);

  const colours: WishCore["colours"] = [];
  if (!Array.isArray(raw.colours)) errors.push("colours must be a list");
  else {
    if (raw.colours.length > MAX_WISH_COLOURS) errors.push(`colours: at most ${MAX_WISH_COLOURS}`);
    raw.colours.forEach((c, i) => {
      if (!isObj(c)) return errors.push(`colours[${i}] is not an object`);
      for (const k of Object.keys(c)) if (k !== "role" && k !== "name") errors.push(`colours[${i}]: unexpected field "${k}"`);
      if (!isOneOf(COLOUR_ROLES, c.role)) errors.push(`colours[${i}].role not in list`);
      if (!isOneOf(COLOUR_NAMES, c.name)) errors.push(`colours[${i}].name not in list`);
      if (isOneOf(COLOUR_ROLES, c.role) && isOneOf(COLOUR_NAMES, c.name)) {
        if (!colours.some((x) => x.role === c.role && x.name === c.name)) colours.push({ role: c.role, name: c.name });
      }
    });
  }
  const motifs: Motif[] = [];
  if (!Array.isArray(raw.motifs)) errors.push("motifs must be a list");
  else {
    if (raw.motifs.length > MAX_MOTIFS) errors.push(`motifs: at most ${MAX_MOTIFS}`);
    raw.motifs.forEach((m, i) => {
      if (!isOneOf(MOTIFS, m)) errors.push(`motifs[${i}] not in list`);
      else if (!motifs.includes(m)) motifs.push(m);
    });
  }
  if (!isOneOf(FABRICS, raw.fabric)) errors.push("fabric not in list");
  if (!isOneOf(BORDER_TYPES, raw.borderType)) errors.push("borderType not in list");
  if (!isOneOf(ZARI, raw.zari)) errors.push("zari not in list");
  if (!isOneOf(OCCASIONS, raw.occasion)) errors.push("occasion not in list");

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      colours,
      fabric: raw.fabric as Fabric,
      borderType: raw.borderType as BorderType,
      motifs,
      zari: raw.zari as Zari,
      occasion: raw.occasion as Occasion,
    },
  };
}

/** Extracts the JSON object from a model reply (tolerates ```json fences). */
export function extractJson(text: string): unknown {
  const t = text.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(t);
  const body = fenced ? fenced[1] : t;
  try {
    return JSON.parse(body);
  } catch {
    const start = body.indexOf("{");
    const end = body.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(body.slice(start, end + 1));
      } catch {
        return undefined;
      }
    }
    return undefined;
  }
}

export function parseWishText(text: string): ValidationResult<WishCore> {
  const raw = extractJson(text);
  if (raw === undefined) return { ok: false, errors: ["reply is not JSON"] };
  return validateWishCore(raw);
}

/* ---------- Fallback: plain text → lists (Design V3.1 I0 fallback) ---------- */

const MOTIF_WORDS: [RegExp, Motif][] = [
  [/\b(mango|mangoes|paisley|maanga)\b/i, "mango"],
  [/\bpeacocks?\b/i, "peacock"],
  [/\b(floral|flowers?|flowery)\b/i, "floral"],
  [/\b(checks?|checked|chequered|kattam)\b/i, "checks"],
  [/\b(stripes?|striped)\b/i, "stripes"],
  [/\btemple\b(?!\s+border)/i, "temple"],
  [/\bgeometric\b/i, "geometric"],
];

/**
 * Maps plain text to the lists by keyword. Used when the model answers in plain
 * text instead of JSON, and to pre-select chips from her words when no local
 * model exists (pure code, runs on her device). Output is enum-only by construction.
 */
export function mapTextToWish(text: string): WishCore {
  const t = ` ${text.toLowerCase().replace(/[^a-z\s-]/g, " ")} `;
  const colours: WishCore["colours"] = [];
  // Longest names first so "dark red" wins over "red".
  const names = [...COLOUR_NAMES].sort((a, b) => b.length - a.length);
  let rest = t;
  const found: { name: ColourName; at: number }[] = [];
  for (const n of names) {
    const re = new RegExp(`\\b${n.replace(/[-\s]/g, "[-\\s]")}\\b`, "g");
    let m: RegExpExecArray | null;
    while ((m = re.exec(rest))) {
      found.push({ name: n, at: m.index });
      rest = rest.slice(0, m.index) + " ".repeat(m[0].length) + rest.slice(m.index + m[0].length);
    }
  }
  found.sort((a, b) => a.at - b.at);
  for (const f of found) {
    const after = t.slice(f.at, f.at + f.name.length + 14);
    const role: ColourRole = /\bborder\b/.test(after) ? "border" : /\bpallu\b/.test(after) ? "pallu" : "body";
    if (colours.length < MAX_WISH_COLOURS && !colours.some((c) => c.role === role)) colours.push({ role, name: f.name });
  }

  const fabric: Fabric = /\bsilk[-\s]cotton\b/.test(t)
    ? "silk-cotton"
    : /\bsilk\b/.test(t)
      ? "silk"
      : /\bcotton\b/.test(t)
        ? "cotton"
        : /\b(synthetic|polyester|georgette|chiffon)\b/.test(t)
          ? "synthetic"
          : "unsure";

  const borderType: BorderType = /\bzari\s+border\b/.test(t)
    ? "zari"
    : /\btemple\s+border\b/.test(t)
      ? "temple"
      : /\bcontrast\b/.test(t)
        ? "contrast"
        : /\bfloral\s+border\b/.test(t)
          ? "floral"
          : /\bplain\s+border\b/.test(t)
            ? "plain"
            : /\bno\s+border\b/.test(t)
              ? "none"
              : "unsure";

  const motifs: Motif[] = [];
  for (const [re, m] of MOTIF_WORDS) if (re.test(t) && motifs.length < MAX_MOTIFS) motifs.push(m);

  const zari: Zari = /\b(no|without)\s+zari\b/.test(t) ? "no" : /\b(zari|jari|gold\s+thread)\b/.test(t) ? "yes" : "unsure";

  const occasion: Occasion = /\b(wedding|marriage|muhurtham|kalyanam)\b/.test(t)
    ? "wedding"
    : /\b(festival|diwali|deepavali|pongal|onam|navratri)\b/.test(t)
      ? "festival"
      : /\boffice\b/.test(t)
        ? "office"
        : /\b(daily|everyday|casual)\b/.test(t)
          ? "daily"
          : "unsure";

  return { colours, fabric, borderType, motifs, zari, occasion };
}

/** True when the core says nothing at all (every field empty/unsure). */
export function isEmptyWish(w: WishCore): boolean {
  return (
    w.colours.length === 0 &&
    w.motifs.length === 0 &&
    w.fabric === "unsure" &&
    w.borderType === "unsure" &&
    w.zari === "unsure" &&
    w.occasion === "unsure"
  );
}
