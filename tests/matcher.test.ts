// Ranking is right on fixed cases: known wishes against known entries.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rankEntries, scoreEntry, colourSimilarity, NO_GOOD_MATCH_BELOW } from "../src/lib/pudavai/matcher.ts";
import { hexToLab } from "../src/lib/vision/colour.ts";
import type { CatalogueEntry, Wish } from "../src/lib/hybrid/types.ts";

const OPTS = { tau: 14, topK: 5 };

function entry(id: string, p: Partial<CatalogueEntry>): CatalogueEntry {
  return {
    id,
    sellerName: "Test seller",
    clipPath: `/catalogue/clips/${id}.mp4`,
    priceInr: 5000,
    startSec: 0,
    endSec: 8,
    bestSec: 4,
    colours: [],
    fabric: "unsure",
    borderType: "unsure",
    motifs: [],
    zari: "unsure",
    palette: [],
    source: "cloud",
    ...p,
  };
}

const MAROON_SILK = entry("maroon-silk", {
  colours: [
    { role: "body", name: "maroon" },
    { role: "border", name: "gold" },
  ],
  fabric: "silk",
  borderType: "zari",
  motifs: ["mango"],
  zari: "yes",
  bestSec: 3.5,
  palette: [
    { lab: hexToLab("#6d0f1e"), share: 0.62 },
    { lab: hexToLab("#c9a227"), share: 0.12 },
  ],
});
const NAVY_COTTON = entry("navy-cotton", {
  colours: [{ role: "body", name: "navy" }],
  fabric: "cotton",
  borderType: "plain",
  motifs: ["checks"],
  zari: "no",
  palette: [{ lab: hexToLab("#14213d"), share: 0.8 }],
});
const RED_SILK = entry("red-silk", {
  colours: [{ role: "body", name: "red" }],
  fabric: "silk",
  borderType: "contrast",
  motifs: ["peacock"],
  zari: "yes",
  palette: [{ lab: hexToLab("#c4161c"), share: 0.7 }],
});
const CATALOGUE = [NAVY_COTTON, RED_SILK, MAROON_SILK];

function wish(p: Partial<Wish>): Wish {
  return { colours: [], fabric: "unsure", borderType: "unsure", motifs: [], zari: "unsure", occasion: "unsure", provenance: {}, ...p };
}

test("maroon silk zari wish → the maroon silk saree first, opening at its best second", () => {
  const w = wish({ colours: [{ role: "body", name: "maroon" }], fabric: "silk", borderType: "zari", motifs: ["mango"], zari: "yes" });
  const r = rankEntries(w, CATALOGUE, OPTS);
  assert.equal(r.results[0].entry.id, "maroon-silk");
  assert.equal(r.results[0].bestSec, 3.5);
  assert.equal(r.results[r.results.length - 1].entry.id, "navy-cotton");
  assert.equal(r.noGoodMatch, false);
  assert.ok(r.results[0].score >= NO_GOOD_MATCH_BELOW);
});

test("a measured lab beats the name: a dark wine photo ranks maroon above red", () => {
  const w = wish({ colours: [{ role: "body", name: "red", lab: hexToLab("#5e0d1c") }] });
  const r = rankEntries(w, CATALOGUE, OPTS);
  assert.equal(r.results[0].entry.id, "maroon-silk");
});

test("unsure fields are skipped, not scored as misses; weights renormalise over the fields she set", () => {
  const onlyFabric = wish({ fabric: "cotton" });
  const s = scoreEntry(onlyFabric, NAVY_COTTON, OPTS);
  assert.equal(s.score, 1);
  assert.deepEqual(
    s.fields.map((f) => f.field),
    ["fabric"],
  );
});

test("an entry labelled unsure scores half on that field", () => {
  const s = scoreEntry(wish({ zari: "yes" }), entry("x", { zari: "unsure" }), OPTS);
  assert.equal(s.score, 0.5);
});

test("a border colour counts from a palette share of 4%, a body colour needs 18%", () => {
  const e = entry("thin-gold", { palette: [{ lab: hexToLab("#14213d"), share: 0.9 }, { lab: hexToLab("#c9a227"), share: 0.05 }] });
  const border = colourSimilarity({ role: "border", name: "gold" }, e, 14);
  const body = colourSimilarity({ role: "body", name: "gold" }, e, 14);
  assert.ok(border.deltaE < 1, `border ΔE ${border.deltaE}`);
  assert.ok(body.deltaE > 20, `body ΔE ${body.deltaE}`);
});

test("colour score is exp(-ΔE/tau)", () => {
  const e = entry("exact", { palette: [{ lab: hexToLab("#6d0f1e"), share: 1 }] });
  const s = colourSimilarity({ role: "body", name: "maroon" }, e, 14);
  assert.ok(Math.abs(s.score - Math.exp(-s.deltaE / 14)) < 1e-12);
  assert.ok(s.score > 0.99);
});

test("no good match: empty catalogue, empty wish, or best score below the threshold", () => {
  assert.equal(rankEntries(wish({ fabric: "silk" }), [], OPTS).noGoodMatch, true);
  assert.equal(rankEntries(wish({}), CATALOGUE, OPTS).noGoodMatch, true);
  const r = rankEntries(wish({ colours: [{ role: "body", name: "parrot green" }], fabric: "synthetic", zari: "no" }), [RED_SILK], OPTS);
  assert.equal(r.noGoodMatch, true);
});

test("top-k limits results; ties break by id for a stable order", () => {
  const twins = [entry("b", { fabric: "silk" }), entry("a", { fabric: "silk" }), entry("c", { fabric: "silk" })];
  const r = rankEntries(wish({ fabric: "silk" }), twins, { tau: 14, topK: 2 });
  assert.deepEqual(
    r.results.map((x) => x.entry.id),
    ["a", "b"],
  );
});
