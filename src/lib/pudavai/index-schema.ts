/**
 * Catalogue entry format (Design V3.1 §8). Call B (cloud Gemini, ONLY_IN_CLOUD)
 * returns `items` that fit INDEX_SCHEMA; code validates them, measures the
 * palette at bestSec, and the operator checks and fixes labels before publishing.
 *
 * Pure module so it runs in node:test.
 */
import {
  BORDER_TYPES,
  COLOUR_NAMES,
  COLOUR_ROLES,
  ENTRY_SOURCES,
  FABRICS,
  MAX_MOTIFS,
  MAX_WISH_COLOURS,
  MOTIFS,
  ZARI,
  isOneOf,
  type BorderType,
  type ColourName,
  type ColourRole,
  type Fabric,
  type Motif,
  type Zari,
} from "./vocabulary.ts";
import { closeObjects, extractJson, type SchemaNode } from "./wish-schema.ts";
import type { CatalogueEntry } from "../hybrid/types.ts";

const enumOf = (list: readonly string[]): SchemaNode => ({ type: "string", enum: [...list] });
const seconds = (description: string): SchemaNode => ({ type: "number", minimum: 0, description });

export const INDEX_ITEM_FIELDS = ["startSec", "endSec", "bestSec", "colours", "fabric", "borderType", "motifs", "zari"] as const;

export const INDEX_SCHEMA: SchemaNode = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          startSec: seconds("second the saree first appears"),
          endSec: seconds("second the saree is last shown"),
          bestSec: seconds("second with the clearest full view of the saree"),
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
        },
        required: [...INDEX_ITEM_FIELDS],
      },
    },
  },
  required: ["items"],
};

export const INDEX_DEVICE_SCHEMA: SchemaNode = closeObjects(INDEX_SCHEMA);

/** One saree as returned by the model (before operator input and measured palette). */
export interface IndexItem {
  startSec: number;
  endSec: number;
  bestSec: number;
  colours: { role: ColourRole; name: ColourName }[];
  fabric: Fabric;
  borderType: BorderType;
  motifs: Motif[];
  zari: Zari;
}

export interface IndexValidation {
  items: IndexItem[];
  /** Human-readable problems the operator must see (dropped items, values set to "unsure"). */
  problems: string[];
  /** True only when the reply was JSON and nothing had to be dropped or changed. */
  clean: boolean;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isSec = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Validates the model reply. Items with unusable seconds are dropped; a label
 * outside the lists becomes "unsure" (or is dropped from a list) and is reported,
 * so the operator fixes it instead of it being silently guessed.
 */
export function validateIndexReply(raw: unknown, durationSec?: number): IndexValidation {
  const problems: string[] = [];
  if (!isObj(raw) || !Array.isArray(raw.items)) {
    return { items: [], problems: ['reply has no "items" list'], clean: false };
  }
  const limit = durationSec && Number.isFinite(durationSec) ? durationSec + 0.5 : Infinity;
  const items: IndexItem[] = [];
  raw.items.forEach((it, i) => {
    const n = i + 1;
    if (!isObj(it)) return void problems.push(`saree ${n}: not an object, dropped`);
    const { startSec, endSec, bestSec } = it;
    if (!isSec(startSec) || !isSec(endSec) || !isSec(bestSec)) return void problems.push(`saree ${n}: seconds missing, dropped`);
    if (!(startSec <= bestSec && bestSec <= endSec)) return void problems.push(`saree ${n}: seconds out of order (${startSec}/${bestSec}/${endSec}), dropped`);
    if (endSec > limit) return void problems.push(`saree ${n}: ends at ${endSec}s, after the video ends, dropped`);

    const colours: IndexItem["colours"] = [];
    (Array.isArray(it.colours) ? it.colours : []).slice(0, MAX_WISH_COLOURS).forEach((c) => {
      if (isObj(c) && isOneOf(COLOUR_ROLES, c.role) && isOneOf(COLOUR_NAMES, c.name)) colours.push({ role: c.role, name: c.name });
      else problems.push(`saree ${n}: a colour outside the list was dropped`);
    });
    const motifs: Motif[] = [];
    (Array.isArray(it.motifs) ? it.motifs : []).slice(0, MAX_MOTIFS).forEach((m) => {
      if (isOneOf(MOTIFS, m)) {
        if (!motifs.includes(m)) motifs.push(m);
      } else problems.push(`saree ${n}: a motif outside the list was dropped`);
    });
    const pick = <T extends string>(list: readonly T[], v: unknown, field: string, fallback: T): T => {
      if (isOneOf(list, v)) return v;
      problems.push(`saree ${n}: ${field} not in list, set to "${fallback}"`);
      return fallback;
    };
    items.push({
      startSec: round1(startSec),
      endSec: round1(endSec),
      bestSec: round1(bestSec),
      colours,
      fabric: pick(FABRICS, it.fabric, "fabric", "unsure"),
      borderType: pick(BORDER_TYPES, it.borderType, "borderType", "unsure"),
      motifs,
      zari: pick(ZARI, it.zari, "zari", "unsure"),
    });
  });
  return { items, problems, clean: problems.length === 0 };
}

export function parseIndexText(text: string, durationSec?: number): IndexValidation {
  const raw = extractJson(text);
  if (raw === undefined) return { items: [], problems: ["reply is not JSON"], clean: false };
  return validateIndexReply(raw, durationSec);
}

/* ---------- Published entries ---------- */

export interface PublishedIndex {
  version: 1;
  generatedAt: string | null;
  entries: CatalogueEntry[];
}

const isLab = (v: unknown): v is [number, number, number] =>
  Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === "number" && Number.isFinite(x));

/** Strict check for an entry loaded from index.json (or IndexedDB). */
export function validateCatalogueEntry(raw: unknown): { ok: true; value: CatalogueEntry } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!isObj(raw)) return { ok: false, errors: ["entry is not an object"] };
  const str = (k: string) => (typeof raw[k] === "string" && (raw[k] as string).length > 0 ? (raw[k] as string) : (errors.push(`${k} missing`), ""));
  const id = str("id");
  const sellerName = str("sellerName");
  const clipPath = str("clipPath");
  const priceInr = raw.priceInr;
  if (!(typeof priceInr === "number" && Number.isFinite(priceInr) && priceInr >= 0)) errors.push("priceInr invalid");
  for (const k of ["startSec", "endSec", "bestSec"] as const) if (!isSec(raw[k])) errors.push(`${k} invalid`);
  if (isSec(raw.startSec) && isSec(raw.bestSec) && isSec(raw.endSec) && !(raw.startSec <= raw.bestSec && raw.bestSec <= raw.endSec))
    errors.push("seconds out of order");
  if (!Array.isArray(raw.colours) || !raw.colours.every((c) => isObj(c) && isOneOf(COLOUR_ROLES, c.role) && isOneOf(COLOUR_NAMES, c.name)))
    errors.push("colours invalid");
  if (!isOneOf(FABRICS, raw.fabric)) errors.push("fabric invalid");
  if (!isOneOf(BORDER_TYPES, raw.borderType)) errors.push("borderType invalid");
  if (!Array.isArray(raw.motifs) || !raw.motifs.every((m) => isOneOf(MOTIFS, m))) errors.push("motifs invalid");
  if (!isOneOf(ZARI, raw.zari)) errors.push("zari invalid");
  if (!Array.isArray(raw.palette) || !raw.palette.every((p) => isObj(p) && isLab(p.lab) && typeof p.share === "number" && p.share >= 0 && p.share <= 1))
    errors.push("palette invalid");
  if (!isOneOf(ENTRY_SOURCES, raw.source)) errors.push("source invalid");
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      id,
      sellerName,
      clipPath,
      priceInr: priceInr as number,
      startSec: raw.startSec as number,
      endSec: raw.endSec as number,
      bestSec: raw.bestSec as number,
      colours: raw.colours as CatalogueEntry["colours"],
      fabric: raw.fabric as Fabric,
      borderType: raw.borderType as BorderType,
      motifs: raw.motifs as Motif[],
      zari: raw.zari as Zari,
      palette: raw.palette as CatalogueEntry["palette"],
      source: raw.source as CatalogueEntry["source"],
    },
  };
}

/** Reads a published index document; invalid entries are reported, not used. */
export function parsePublishedIndex(raw: unknown): { entries: CatalogueEntry[]; problems: string[] } {
  if (!isObj(raw) || raw.version !== 1 || !Array.isArray(raw.entries)) return { entries: [], problems: ["index.json is not a version 1 index"] };
  const entries: CatalogueEntry[] = [];
  const problems: string[] = [];
  raw.entries.forEach((e, i) => {
    const v = validateCatalogueEntry(e);
    if (v.ok) entries.push(v.value);
    else problems.push(`entry ${i + 1}: ${v.errors.join(", ")}`);
  });
  return { entries, problems };
}
