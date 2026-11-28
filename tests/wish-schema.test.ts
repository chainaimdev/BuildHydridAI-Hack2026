// Privacy rule 3 (Design V3.1 §7): the wish has no free-text field.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  WISH_SCHEMA,
  WISH_DEVICE_SCHEMA,
  validateWishCore,
  parseWishText,
  mapTextToWish,
  extractJson,
  type SchemaNode,
} from "../src/lib/pudavai/wish-schema.ts";
import { INDEX_SCHEMA, validateIndexReply, parsePublishedIndex } from "../src/lib/pudavai/index-schema.ts";
import { interpretWishReply, finaliseWish, manualWish, editWish } from "../src/lib/pudavai/compile-wish.ts";
import { COLOUR_NAMES, COLOUR_ROLES, FABRICS, BORDER_TYPES, MOTIFS, ZARI, OCCASIONS } from "../src/lib/pudavai/vocabulary.ts";
import { hexToLab } from "../src/lib/vision/colour.ts";

/** Every string node in the schema must carry a non-empty enum. */
function freeTextNodes(node: SchemaNode, path = "$"): string[] {
  const out: string[] = [];
  if (node.type === "string" && !(node.enum && node.enum.length > 0)) out.push(path);
  for (const [k, v] of Object.entries(node.properties ?? {})) out.push(...freeTextNodes(v, `${path}.${k}`));
  if (node.items) out.push(...freeTextNodes(node.items, `${path}[]`));
  if (node.type === "object" && !node.properties) out.push(`${path} (open object)`);
  return out;
}

const VALID = {
  colours: [{ role: "body", name: "maroon" }],
  fabric: "silk",
  borderType: "zari",
  motifs: ["mango", "peacock"],
  zari: "yes",
  occasion: "wedding",
};

test("wish schema: every string field is an enum; no free text anywhere", () => {
  assert.deepEqual(freeTextNodes(WISH_SCHEMA), []);
  assert.deepEqual(freeTextNodes(WISH_DEVICE_SCHEMA), []);
});

test("index schema: every string field is an enum too", () => {
  assert.deepEqual(freeTextNodes(INDEX_SCHEMA), []);
});

test("device schema closes every object (additionalProperties: false); cloud schema has no such key", () => {
  const closed = (n: SchemaNode): boolean =>
    (n.type !== "object" || n.additionalProperties === false) &&
    Object.values(n.properties ?? {}).every(closed) &&
    (!n.items || closed(n.items));
  assert.ok(closed(WISH_DEVICE_SCHEMA));
  assert.ok(!JSON.stringify(WISH_SCHEMA).includes("additionalProperties"));
});

test("wish schema enums are exactly the vocabulary lists", () => {
  const p = WISH_SCHEMA.properties!;
  assert.deepEqual(p.colours.items!.properties!.role.enum, [...COLOUR_ROLES]);
  assert.deepEqual(p.colours.items!.properties!.name.enum, [...COLOUR_NAMES]);
  assert.deepEqual(p.fabric.enum, [...FABRICS]);
  assert.deepEqual(p.borderType.enum, [...BORDER_TYPES]);
  assert.deepEqual(p.motifs.items!.enum, [...MOTIFS]);
  assert.deepEqual(p.zari.enum, [...ZARI]);
  assert.deepEqual(p.occasion.enum, [...OCCASIONS]);
  assert.deepEqual(WISH_SCHEMA.required, ["colours", "fabric", "borderType", "motifs", "zari", "occasion"]);
});

test("validator accepts a valid wish", () => {
  const v = validateWishCore(VALID);
  assert.ok(v.ok);
});

test("validator rejects an extra free-text field (a story cannot ride along)", () => {
  const v = validateWishCore({ ...VALID, note: "Amma wore it at Lakshmi's wedding in Mylapore" });
  assert.equal(v.ok, false);
});

test("validator rejects values outside the lists and extra keys inside colours", () => {
  assert.equal(validateWishCore({ ...VALID, fabric: "kanjivaram silk from Amma" }).ok, false);
  assert.equal(validateWishCore({ ...VALID, colours: [{ role: "body", name: "maroon", note: "x" }] }).ok, false);
  assert.equal(validateWishCore({ ...VALID, colours: [{ role: "sleeve", name: "maroon" }] }).ok, false);
  assert.equal(validateWishCore({ ...VALID, motifs: ["mango", "Lakshmi"] }).ok, false);
  assert.equal(validateWishCore({ ...VALID, motifs: ["mango", "peacock", "floral", "checks"] }).ok, false);
});

test("parseWishText tolerates ```json fences and rejects non-JSON", () => {
  assert.ok(parseWishText("```json\n" + JSON.stringify(VALID) + "\n```").ok);
  assert.equal(parseWishText("a maroon silk saree").ok, false);
  assert.equal(extractJson("sure: {\"a\":1} done") && (extractJson("sure: {\"a\":1} done") as { a: number }).a, 1);
});

test("plain-text fallback maps only to list values; names, places and dates cannot survive", () => {
  const story =
    "My grandmother Lakshmi wore a maroon silk saree with a gold zari border and mango buttas at Meena's wedding in Mylapore on 12/04/1998";
  const core = mapTextToWish(story);
  assert.ok(validateWishCore(core).ok);
  assert.equal(core.fabric, "silk");
  assert.equal(core.zari, "yes");
  assert.equal(core.occasion, "wedding");
  assert.deepEqual(core.motifs, ["mango"]);
  assert.deepEqual(core.colours[0], { role: "body", name: "maroon" });
  assert.ok(core.colours.some((c) => c.role === "border" && c.name === "gold"));
  const json = JSON.stringify(core);
  for (const leak of ["Lakshmi", "Meena", "Mylapore", "1998", "grandmother"]) assert.ok(!json.includes(leak), leak);
});

test("mapTextToWish prefers multi-word colours and silk-cotton", () => {
  const c = mapTextToWish("a dark red silk-cotton saree with a bottle green border");
  assert.deepEqual(c.colours, [
    { role: "body", name: "dark red" },
    { role: "border", name: "bottle green" },
  ]);
  assert.equal(c.fabric, "silk-cotton");
});

test("interpretWishReply: JSON → json; plain text → mapped; nothing usable → null", () => {
  assert.equal(interpretWishReply(JSON.stringify(VALID)).method, "json");
  assert.equal(interpretWishReply("It is a maroon silk saree with mango motifs").method, "mapped_text");
  const none = interpretWishReply("I cannot help with that.");
  assert.equal(none.core, null);
});

test("finaliseWish attaches a measured lab only when the palette is close; provenance per field", () => {
  const maroonLab = hexToLab("#701020");
  const v = validateWishCore(VALID);
  assert.ok(v.ok);
  const w = finaliseWish(v.value, [{ lab: maroonLab, share: 0.8 }], "on_device_model");
  assert.deepEqual(w.colours[0].lab, maroonLab);
  assert.equal(w.provenance.colours, "measured");
  assert.equal(w.provenance.fabric, "on_device_model");
  const far = finaliseWish({ ...VALID } as never, [{ lab: hexToLab("#1f4fbf"), share: 0.9 }], "on_device_model");
  assert.equal(far.colours[0].lab, undefined);
  assert.equal(far.provenance.colours, "on_device_model");
});

test("manualWish: dominant measured colour becomes the body; her words fill the other chips by code", () => {
  const w = manualWish([{ lab: hexToLab("#6d0f1e"), share: 0.7 }], "silk with zari border");
  assert.equal(w.colours[0].role, "body");
  assert.equal(w.colours[0].name, "maroon");
  assert.equal(w.provenance.colours, "measured");
  assert.equal(w.fabric, "silk");
  assert.equal(w.borderType, "zari");
  assert.equal(w.provenance.fabric, "user");
});

test("editWish marks the field as chosen by her and keeps lab only for unchanged colours", () => {
  const w = finaliseWish(VALID as never, [{ lab: hexToLab("#6d0f1e"), share: 0.8 }], "on_device_model");
  const same = editWish(w, "colours", [{ role: "body", name: "maroon" }]);
  assert.ok(same.colours[0].lab);
  const changed = editWish(w, "colours", [{ role: "body", name: "navy" }]);
  assert.equal(changed.colours[0].lab, undefined);
  assert.equal(changed.provenance.colours, "user");
});

test("index reply: valid items pass; bad seconds dropped; bad labels set to unsure and reported", () => {
  const item = { startSec: 1, endSec: 6, bestSec: 3, colours: [{ role: "body", name: "teal" }], fabric: "silk", borderType: "temple", motifs: ["temple"], zari: "yes" };
  const ok = validateIndexReply({ items: [item] }, 10);
  assert.equal(ok.clean, true);
  assert.equal(ok.items.length, 1);

  const r = validateIndexReply(
    {
      items: [
        { ...item, bestSec: 9 }, // out of order
        { ...item, endSec: 30 }, // after the video ends
        { ...item, fabric: "banarasi", colours: [{ role: "body", name: "turquoise" }] },
      ],
    },
    10,
  );
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].fabric, "unsure");
  assert.deepEqual(r.items[0].colours, []);
  assert.equal(r.clean, false);
  assert.equal(r.problems.length, 4);
});

test("published index: invalid entries are reported, not used", () => {
  const entry = {
    id: "a-1",
    sellerName: "Seller",
    clipPath: "/catalogue/clips/a.mp4",
    priceInr: 5000,
    startSec: 0,
    endSec: 4,
    bestSec: 2,
    colours: [{ role: "body", name: "red" }],
    fabric: "silk",
    borderType: "zari",
    motifs: [],
    zari: "yes",
    palette: [{ lab: [40, 60, 30], share: 0.6 }],
    source: "cloud",
  };
  const p = parsePublishedIndex({ version: 1, generatedAt: null, entries: [entry, { ...entry, id: "b", fabric: "wool" }] });
  assert.equal(p.entries.length, 1);
  assert.equal(p.problems.length, 1);
  assert.equal(parsePublishedIndex({ entries: [] }).problems.length, 1);
});
