// Run: npm test   (node:test with built-in TypeScript type stripping)
import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOG } from "../src/lib/shop/catalog.ts";
import {
  parseRequirement,
  mergeAiRequirement,
  rankOptions,
  scoreProduct,
  priceQuote,
  bestQuote,
  broadenRequirement,
  matchPriorities,
  profileFieldsUsed,
} from "../src/lib/shop/match.ts";
import { advanceOrder, nextStatus } from "../src/lib/shop/orders.ts";
import { redact, luhnValid } from "../src/modules/private-redact.ts";
import type { Order, ShoppingProfile } from "../src/lib/hybrid/types.ts";

const profile: ShoppingProfile = { brands: ["Saanjh"], styles: ["festive"], colors: ["maroon"], topSize: "M", updatedAt: 1 };

// ---- Requirement parsing ----
test("parses type, budget, size, colour, material, occasion", () => {
  const r = parseRequirement("Need a blue cotton kurti, size M, under ₹1,500 for office");
  assert.equal(r.type, "kurti");
  assert.equal(r.category, "apparel");
  assert.equal(r.budgetMax, 1500);
  assert.equal(r.size, "M");
  assert.equal(r.color, "blue");
  assert.equal(r.material, "cotton");
  assert.equal(r.occasion, "office");
  assert.equal(r.quantity, 1, "individual order defaults to qty 1");
});
test("budget forms: 25k, range, around", () => {
  assert.equal(parseRequirement("headphones under 25k").budgetMax, 25000);
  const range = parseRequirement("laptop budget ₹60,000 - ₹90,000");
  assert.equal(range.budgetMin, 60000);
  assert.equal(range.budgetMax, 90000);
  assert.ok(parseRequirement("saree around ₹2000").budgetMin);
});
test("fabric quantity in metres, capped for personal orders", () => {
  assert.equal(parseRequirement("2.5 metres ajrakh cotton fabric").quantity, 2.5);
  assert.equal(parseRequirement("500 metres of fabric").quantity, 10);
  assert.equal(parseRequirement("50 pieces shirt").quantity, 5);
});
test("AI JSON merges over the local parse; bad JSON falls back", () => {
  const base = parseRequirement("something for a wedding");
  const m = mergeAiRequirement(base, 'Here: {"category":"apparel","type":"saree","budgetMax":15000,"color":"red"}');
  assert.equal(m.type, "saree");
  assert.equal(m.budgetMax, 15000);
  assert.equal(m.occasion, "wedding");
  assert.deepEqual(mergeAiRequirement(base, "not json {oops"), base);
});

// ---- Matching & ranking ----
test("exact requirement ranks the right product first", () => {
  const r = parseRequirement("red silk saree for a wedding under ₹15,000");
  const top = rankOptions(CATALOG, r, null)[0];
  assert.equal(top.product.id, "ap-saree-kanjivaram-red");
  assert.ok(top.score >= 90);
});
test("category filter: a phone request never returns apparel", () => {
  const opts = rankOptions(CATALOG, parseRequirement("phone with good camera"), null);
  assert.ok(opts.length > 0);
  assert.ok(opts.every((o) => o.product.category === "electronics"));
});
test("over-budget products lose points", () => {
  const r = parseRequirement("kurti under ₹900");
  const cheap = scoreProduct(CATALOG.find((p) => p.id === "ap-kurti-cotton-blue")!, r).score;
  const pricey = scoreProduct(CATALOG.find((p) => p.id === "ap-kurti-chanderi-green")!, r).score;
  assert.ok(cheap > pricey);
});
test("on-device profile re-rank lifts preferred brand/style/colour", () => {
  const r = parseRequirement("kurti");
  const plain = rankOptions(CATALOG, r, null).map((o) => o.product.id);
  const personal = rankOptions(CATALOG, r, profile);
  assert.equal(personal[0].product.id, "ap-kurti-rayon-maroon");
  assert.notEqual(plain[0], personal[0].product.id);
  assert.ok(personal[0].profileReasons.length >= 2);
});
test("profileFieldsUsed lists only set fields", () => {
  assert.deepEqual(profileFieldsUsed(profile), ["sizes", "brands", "styles", "colours"]);
  assert.deepEqual(profileFieldsUsed(null), []);
});
test("broaden (cloud find-more) relaxes colour/material and lifts budget", () => {
  const r = parseRequirement("blue cotton kurti under ₹1,000");
  const b = broadenRequirement(r);
  assert.equal(b.color, undefined);
  assert.equal(b.material, undefined);
  assert.equal(b.budgetMax, 1250);
  assert.ok(rankOptions(CATALOG, b, null).length >= rankOptions(CATALOG, r, null).length);
});

// ---- Pricing ----
test("price quote = unit × qty + delivery; best quote is cheapest delivered", () => {
  const p = CATALOG.find((x) => x.id === "fb-cotton-ajrakh")!;
  const q = priceQuote(p.quotes[0], 2.5);
  assert.equal(q.subtotal, 1050);
  assert.equal(q.total, 1050 + p.quotes[0].deliveryFee);
  const best = bestQuote(p, 2.5);
  for (const s of p.quotes) assert.ok(priceQuote(best, 2.5).total <= priceQuote(s, 2.5).total);
});

// ---- Compare & Explain ----
test("priority match favours ANC headphones for flights", () => {
  const hp = CATALOG.filter((p) => p.type === "headphones");
  const scores = hp.map((p) => [p.id, matchPriorities(p, "noise cancelling for flights and long battery").score] as const);
  const best = scores.sort((a, b) => b[1] - a[1])[0][0];
  assert.equal(best, "el-hp-quietwave-700");
});

// ---- Orders ----
test("order status machine advances to delivered and stops", () => {
  let o = { status: "placed", history: [{ status: "placed", at: 0 }] } as unknown as Order;
  for (let i = 0; i < 6; i++) o = advanceOrder(o, i + 1);
  assert.equal(o.status, "delivered");
  assert.equal(o.history.length, 5);
  assert.equal(nextStatus("delivered"), null);
});

// ---- Redaction ----
test("redacts email, UPI, card, phone, PIN, address, name, date", () => {
  const r = redact(
    "Deliver to Flat 4B, Lotus Apartments, 12 Gandhi Road, Chennai 600017. Call +91 98400 12345, mail a.b@example.com, UPI ravi.k@okaxis, card 4111 1111 1111 1111. Mrs. Priya Raman, 2026-12-05.",
  );
  for (const tag of ["EMAIL", "UPI", "CARD", "PHONE", "PIN", "ADDRESS", "NAME", "DATE"])
    assert.ok(r.fields.some((f) => f.tag === tag), `missing ${tag}`);
  assert.ok(!/98400|600017|okaxis|4111|Priya|Gandhi/.test(r.text));
});
test("PIN followed by punctuation is still redacted (regression)", () => {
  for (const t of ["Chennai 600017, call me", "Chennai 600017.", "PIN: 600017; thanks", "(600017)"])
    assert.ok(!redact(t).text.includes("600017"), t);
});
test("redaction keeps prices, budgets and specs intact", () => {
  const t = "Budget ₹1,24,990 or under 125000; 5000 mAh battery, 120 Hz, order 1234567890123";
  const r = redact(t);
  assert.equal(r.text, t);
  assert.equal(r.total, 0);
});
test("Luhn rejects non-card long numbers", () => {
  assert.equal(luhnValid("4111111111111111"), true);
  assert.equal(luhnValid("1234567890123"), false);
});
