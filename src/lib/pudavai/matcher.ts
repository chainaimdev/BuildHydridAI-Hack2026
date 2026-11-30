/**
 * Matcher: scores catalogue entries against the wish and returns the best second
 * of each (Design V3.1 §3, §8). Plain code, runs on her device; no AI.
 *
 * Score = weighted mean over the fields she set (weights renormalised):
 *   colour 0.55  each wish colour vs the entry's measured palette (and its labelled
 *                colours), score exp(-ΔE00 / tau); a palette colour counts only if
 *                it covers at least MIN_SHARE of the frame for that role
 *   labels 0.35  fabric, border type, motifs
 *   zari   0.10
 * "unsure" and empty fields are skipped, never scored as a miss.
 * Weights, shares and the no-good-match threshold are starting values from V3,
 * to be tuned on real clips.
 *
 * Pure module so it runs in node:test.
 */
import type { CatalogueEntry, Lab, Wish } from "../hybrid/types.ts";
import type { ColourRole } from "./vocabulary.ts";
import { ciede2000, nameToLab } from "../vision/colour.ts";

export const DEFAULT_WEIGHTS = { colour: 0.55, labels: 0.35, zari: 0.1 } as const;
/**
 * Relative weight of each colour role INSIDE the colour score.
 *
 * The body is most of the saree, so an accent she half-remembers (or that the
 * on-device model guessed) should not cost as much as the main colour being
 * right. Before this, the colour score was a plain mean: one excellent body
 * match plus two wrong accents scored the same as three mediocre matches.
 *
 * A wish naming a single colour is unaffected — its weight divides out.
 */
export const DEFAULT_ROLE_WEIGHTS: Record<ColourRole, number> = { body: 0.6, border: 0.25, pallu: 0.15 };
export const MIN_SHARE: Record<ColourRole, number> = { body: 0.18, border: 0.04, pallu: 0.04 };
/** Below this best score the UI says "no good match". */
export const NO_GOOD_MATCH_BELOW = 0.45;

export interface MatchOptions {
  tau: number;
  topK: number;
  weights?: { colour: number; labels: number; zari: number };
  /** Overrides DEFAULT_ROLE_WEIGHTS; merged over it, so a partial set is fine. */
  roleWeights?: Partial<Record<ColourRole, number>>;
}

export type ScoredField = "colours" | "fabric" | "borderType" | "motifs" | "zari";

export interface FieldScore {
  field: ScoredField;
  /** 0..1 */
  score: number;
  detail: string;
}

export interface MatchResult {
  entry: CatalogueEntry;
  /** 0..1 */
  score: number;
  fields: FieldScore[];
  bestSec: number;
}

export interface Ranking {
  results: MatchResult[];
  /** True when there are no entries, the wish says nothing, or the best score is below NO_GOOD_MATCH_BELOW. */
  noGoodMatch: boolean;
  /** Fields of the wish that were scored. */
  scoredFields: ScoredField[];
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Best similarity of one wish colour to the entry: palette (coverage-gated) or labelled colours. */
export function colourSimilarity(
  wc: { role: ColourRole; name: Wish["colours"][number]["name"]; lab?: Lab },
  entry: CatalogueEntry,
  tau: number,
): { score: number; deltaE: number; via: string } {
  const target = wc.lab ?? nameToLab(wc.name);
  let bestD = Infinity;
  let via = "none";
  for (const p of entry.palette) {
    if (p.share < MIN_SHARE[wc.role]) continue;
    const d = ciede2000(target, p.lab);
    if (d < bestD) {
      bestD = d;
      via = `palette ${Math.round(p.share * 100)}%`;
    }
  }
  // Labelled colours: same role first; any role counts too (labels are coarser than the palette).
  for (const c of entry.colours) {
    const d = ciede2000(target, nameToLab(c.name)) + (c.role === wc.role ? 0 : 3);
    if (d < bestD) {
      bestD = d;
      via = `label ${c.role} ${c.name}`;
    }
  }
  if (!Number.isFinite(bestD)) return { score: 0, deltaE: Infinity, via };
  return { score: Math.exp(-bestD / tau), deltaE: bestD, via };
}

export function scoreEntry(wish: Wish, entry: CatalogueEntry, opts: MatchOptions): { score: number; fields: FieldScore[] } {
  const w = opts.weights ?? DEFAULT_WEIGHTS;
  const fields: FieldScore[] = [];
  let num = 0;
  let den = 0;

  if (wish.colours.length) {
    const rw = { ...DEFAULT_ROLE_WEIGHTS, ...opts.roleWeights };
    const sims = wish.colours.map((wc) => ({ wc, s: colourSimilarity(wc, entry, opts.tau), w: rw[wc.role] ?? 0 }));
    const totalW = sims.reduce((a, x) => a + x.w, 0);
    // Weighted mean by role; falls back to a plain mean if every weight is zero.
    const s = totalW > 0 ? sims.reduce((a, x) => a + x.w * x.s.score, 0) / totalW : sims.reduce((a, x) => a + x.s.score, 0) / sims.length;
    fields.push({
      field: "colours",
      score: r2(s),
      detail: sims
        .map((x) => `${x.wc.role} ${x.wc.name}: ΔE ${Number.isFinite(x.s.deltaE) ? x.s.deltaE.toFixed(1) : "—"} (${x.s.via}, weight ${x.w})`)
        .join("; "),
    });
    num += w.colour * s;
    den += w.colour;
  }

  const labelScores: number[] = [];
  if (wish.fabric !== "unsure") {
    const s = entry.fabric === "unsure" ? 0.5 : entry.fabric === wish.fabric ? 1 : wish.fabric === "silk-cotton" && (entry.fabric === "silk" || entry.fabric === "cotton") ? 0.5 : entry.fabric === "silk-cotton" && (wish.fabric === "silk" || wish.fabric === "cotton") ? 0.5 : 0;
    labelScores.push(s);
    fields.push({ field: "fabric", score: s, detail: `wish ${wish.fabric}, saree ${entry.fabric}` });
  }
  if (wish.borderType !== "unsure") {
    const s = entry.borderType === "unsure" ? 0.5 : entry.borderType === wish.borderType ? 1 : 0;
    labelScores.push(s);
    fields.push({ field: "borderType", score: s, detail: `wish ${wish.borderType}, saree ${entry.borderType}` });
  }
  if (wish.motifs.length) {
    const hit = wish.motifs.filter((m) => entry.motifs.includes(m));
    const s = hit.length / wish.motifs.length;
    labelScores.push(s);
    fields.push({ field: "motifs", score: r2(s), detail: `${hit.length} of ${wish.motifs.length} motifs (${wish.motifs.join(", ")})` });
  }
  if (labelScores.length) {
    num += w.labels * (labelScores.reduce((a, b) => a + b, 0) / labelScores.length);
    den += w.labels;
  }

  if (wish.zari !== "unsure") {
    const s = entry.zari === "unsure" ? 0.5 : entry.zari === wish.zari ? 1 : 0;
    fields.push({ field: "zari", score: s, detail: `wish ${wish.zari}, saree ${entry.zari}` });
    num += w.zari * s;
    den += w.zari;
  }

  return { score: den > 0 ? r2(num / den) : 0, fields };
}

export function rankEntries(wish: Wish, entries: CatalogueEntry[], opts: MatchOptions): Ranking {
  const scored = entries.map((entry) => {
    const { score, fields } = scoreEntry(wish, entry, opts);
    return { entry, score, fields, bestSec: entry.bestSec };
  });
  scored.sort((a, b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id));
  const results = scored.slice(0, Math.max(0, Math.floor(opts.topK)));
  const scoredFields = results[0]?.fields.map((f) => f.field) ?? [];
  const noGoodMatch = results.length === 0 || scoredFields.length === 0 || results[0].score < NO_GOOD_MATCH_BELOW;
  return { results, noGoodMatch, scoredFields };
}
