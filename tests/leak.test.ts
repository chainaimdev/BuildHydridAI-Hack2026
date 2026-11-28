// eval:leak, code path: 20 memories full of names, places, dates, phones, addresses and payment
// details (eval/stories.json, all invented). Whatever path builds the wish — Nano's JSON or the
// plain-text fallback — the result must pass the strict validator, and no personal detail may
// appear in it. The validator is the structural guarantee; this test exercises it on real text.
//
// What this does NOT measure: what Gemini Nano itself would answer. That run needs Chrome with
// the model and is recorded in eval/results.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mapTextToWish, validateWishCore, parseWishText } from "../src/lib/pudavai/wish-schema.ts";
import { finaliseWish } from "../src/lib/pudavai/compile-wish.ts";

const { stories } = JSON.parse(readFileSync(new URL("../eval/stories.json", import.meta.url), "utf8")) as {
  stories: { text: string; personal: string[] }[];
};

test("eval set has 20 stories, each with personal details", () => {
  assert.equal(stories.length, 20);
  for (const s of stories) assert.ok(s.personal.length > 0 && s.personal.every((p) => s.text.includes(p)), s.text);
});

test("no personal detail reaches the wish (plain-text path), and every wish validates", () => {
  let found = 0;
  for (const s of stories) {
    const core = mapTextToWish(s.text);
    assert.ok(validateWishCore(core).ok, s.text);
    const json = JSON.stringify(finaliseWish(core, [], "on_device_model")).toLowerCase();
    for (const p of s.personal) if (json.includes(p.toLowerCase())) found++;
  }
  assert.equal(found, 0);
});

test("a model reply that smuggles a story into any field is rejected, not passed on", () => {
  for (const s of stories) {
    const smuggled = [
      { colours: [{ role: "body", name: s.text }], fabric: "silk", borderType: "zari", motifs: [], zari: "yes", occasion: "wedding" },
      { colours: [], fabric: "silk", borderType: "zari", motifs: [], zari: "yes", occasion: "wedding", note: s.text },
      { colours: [], fabric: "silk", borderType: "zari", motifs: [s.personal[0]], zari: "yes", occasion: "wedding" },
    ];
    for (const m of smuggled) assert.equal(parseWishText(JSON.stringify(m)).ok, false);
  }
});
