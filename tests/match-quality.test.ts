// Match quality, guarded in both directions.
//
// Nine wishes whose saree IS in the published catalogue, and four whose saree is
// NOT. The negatives are the point: a matcher that answers "90%" to everything
// would pass a positives-only test while being useless, so every tuning change
// has to lift the right saree WITHOUT lifting the wrong ones.
//
// Runs against the real public/catalogue/index.json, so it also fails if a
// published entry is edited in a way that breaks matching.
//
// What this does NOT measure: what Gemini Nano itself returns for a photo. The
// wishes below are fixed inputs. The one real end-to-end run is recorded in
// eval/results.md §2a.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rankEntries, NO_GOOD_MATCH_BELOW } from "../src/lib/pudavai/matcher.ts";
import type { CatalogueEntry, Wish } from "../src/lib/hybrid/types.ts";

const { entries } = JSON.parse(readFileSync(new URL("../public/catalogue/index.json", import.meta.url), "utf8")) as {
  entries: CatalogueEntry[];
};

const OPTS = { tau: 14, topK: 5 };

/** Lab measured by code from a shopper's own crop of the blue silk saree (eval/results.md §2a). */
const CROP_BLUE: [number, number, number] = [44.5, 8.42, -52.44];

const wish = (o: Partial<Wish>): Wish =>
  ({
    colours: [],
    fabric: "unsure",
    borderType: "unsure",
    motifs: [],
    zari: "unsure",
    occasion: "unsure",
    provenance: {},
    ...o,
  }) as Wish;

/** The saree is in the catalogue: it must come first. */
const POSITIVES: { name: string; expect: string; wish: Wish }[] = [
  {
    name: "the 30 Nov run: Nano's wish for the blue silk, verbatim",
    expect: "silk-weaver-4a5e8743-1",
    wish: wish({
      colours: [
        { role: "body", name: "blue", lab: CROP_BLUE },
        { role: "border", name: "gold" },
        { role: "pallu", name: "blue" },
      ],
      fabric: "silk",
      borderType: "zari",
      zari: "yes",
    }),
  },
  {
    name: "blue silk, border read as gold (it is navy with gold zari)",
    expect: "silk-weaver-4a5e8743-1",
    wish: wish({
      colours: [
        { role: "body", name: "blue", lab: CROP_BLUE },
        { role: "border", name: "gold" },
      ],
      fabric: "silk",
      borderType: "zari",
      zari: "yes",
    }),
  },
  {
    name: "blue silk, every label correct",
    expect: "silk-weaver-4a5e8743-1",
    wish: wish({
      colours: [
        { role: "body", name: "blue", lab: CROP_BLUE },
        { role: "border", name: "navy" },
      ],
      fabric: "silk",
      borderType: "zari",
      motifs: ["peacock", "stripes"],
      zari: "yes",
    }),
  },
  {
    name: "blue silk, body colour only (the manual-chip minimum)",
    expect: "silk-weaver-4a5e8743-1",
    wish: wish({ colours: [{ role: "body", name: "blue", lab: CROP_BLUE }], fabric: "silk", zari: "yes" }),
  },
  {
    name: "gold kanchi, floral",
    expect: "kanchi-88939d11-1",
    wish: wish({
      colours: [
        { role: "body", name: "gold" },
        { role: "border", name: "gold" },
      ],
      fabric: "silk",
      borderType: "zari",
      motifs: ["floral"],
      zari: "yes",
    }),
  },
  {
    name: "peach kanchi, floral and geometric",
    expect: "kanchi-88939d11-2",
    wish: wish({
      colours: [
        { role: "body", name: "peach" },
        { role: "border", name: "gold" },
        { role: "pallu", name: "gold" },
      ],
      fabric: "silk",
      borderType: "zari",
      motifs: ["floral", "geometric"],
      zari: "yes",
    }),
  },
  {
    name: "pink silk-cotton, beige border",
    expect: "cotton-7116f961-1",
    wish: wish({
      colours: [
        { role: "body", name: "pink" },
        { role: "border", name: "beige" },
        { role: "pallu", name: "gold" },
      ],
      fabric: "silk-cotton",
      borderType: "zari",
      motifs: ["floral", "geometric"],
      zari: "yes",
    }),
  },
  {
    name: "noisy: pink cotton with an invented pallu and the wrong border type",
    expect: "cotton-7116f961-1",
    wish: wish({
      colours: [
        { role: "body", name: "pink" },
        { role: "border", name: "gold" },
        { role: "pallu", name: "dark red" },
      ],
      fabric: "silk-cotton",
      borderType: "plain",
      zari: "yes",
    }),
  },
  {
    name: "noisy: gold kanchi with an invented blue border and the wrong border type",
    expect: "kanchi-88939d11-1",
    wish: wish({
      colours: [
        { role: "body", name: "gold" },
        { role: "border", name: "blue" },
      ],
      fabric: "silk",
      borderType: "plain",
      zari: "yes",
    }),
  },
];

/** None of these sarees is in the catalogue. None may score confidently. */
const NEGATIVES: { name: string; wish: Wish }[] = [
  {
    name: "bottle green cotton, temple border, mango",
    wish: wish({
      colours: [
        { role: "body", name: "bottle green" },
        { role: "border", name: "maroon" },
      ],
      fabric: "cotton",
      borderType: "temple",
      motifs: ["mango"],
      zari: "no",
    }),
  },
  {
    name: "black synthetic, checks, no zari",
    wish: wish({
      colours: [
        { role: "body", name: "black" },
        { role: "border", name: "silver" },
      ],
      fabric: "synthetic",
      borderType: "plain",
      motifs: ["checks"],
      zari: "no",
    }),
  },
  {
    name: "maroon silk, temple border, mango",
    wish: wish({
      colours: [
        { role: "body", name: "maroon" },
        { role: "border", name: "mustard" },
      ],
      fabric: "silk",
      borderType: "temple",
      motifs: ["mango"],
      zari: "yes",
    }),
  },
  {
    name: "off-white cotton, plain, no zari",
    wish: wish({
      colours: [
        { role: "body", name: "off-white" },
        { role: "border", name: "grey" },
      ],
      fabric: "cotton",
      borderType: "plain",
      motifs: ["plain"],
      zari: "no",
    }),
  },
];

/** Thresholds recorded in eval/results.md §2b. Tighten them when the numbers improve. */
const MIN_MEAN_CORRECT = 0.75;

test("the published catalogue is the 4 entries these cases assume", () => {
  assert.equal(entries.length, 4);
  for (const id of ["silk-weaver-4a5e8743-1", "kanchi-88939d11-1", "kanchi-88939d11-2", "cotton-7116f961-1"])
    assert.ok(
      entries.some((e) => e.id === id),
      `published index no longer holds ${id}; update these cases deliberately, do not relax them`,
    );
});

test("every wish whose saree is in the catalogue ranks it first", () => {
  for (const c of POSITIVES) {
    const top = rankEntries(c.wish, entries, OPTS).results[0];
    assert.equal(top?.entry.id, c.expect, `${c.name}: expected ${c.expect} first, got ${top?.entry.id} at ${Math.round((top?.score ?? 0) * 100)}%`);
  }
});

test("the correct saree scores well on average, not just first", () => {
  let sum = 0;
  for (const c of POSITIVES) {
    const r = rankEntries(c.wish, entries, OPTS).results.find((x) => x.entry.id === c.expect);
    sum += r?.score ?? 0;
  }
  const mean = sum / POSITIVES.length;
  assert.ok(mean >= MIN_MEAN_CORRECT, `mean score of the correct saree fell to ${(mean * 100).toFixed(1)}%, below ${MIN_MEAN_CORRECT * 100}%`);
});

test("a saree that is not in the catalogue never scores confidently", () => {
  for (const c of NEGATIVES) {
    const r = rankEntries(c.wish, entries, OPTS);
    const top = r.results[0];
    const score = top?.score ?? 0;
    assert.ok(
      score < NO_GOOD_MATCH_BELOW,
      `${c.name}: scored ${Math.round(score * 100)}% against ${top?.entry.id}, at or above the ${Math.round(NO_GOOD_MATCH_BELOW * 100)}% no-good-match threshold`,
    );
    assert.equal(r.noGoodMatch, true, `${c.name}: should be flagged noGoodMatch`);
  }
});

test("a wish that says nothing matches nothing", () => {
  const r = rankEntries(wish({}), entries, OPTS);
  assert.equal(r.noGoodMatch, true);
  assert.equal(r.scoredFields.length, 0);
});
