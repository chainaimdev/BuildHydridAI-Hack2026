// Run: npm test   (node:test with built-in TypeScript type stripping)
//
// Redaction is what keeps a shopper's personal details out of any prompt that
// could reach the cloud and out of the run history written to Firestore.
// These four tests moved here from tests/match.test.ts when the unregistered
// shop code was deleted; private-redact.ts is still used by the store on every
// cloud-capable path, so they must keep running.
import { test } from "node:test";
import assert from "node:assert/strict";
import { redact, luhnValid } from "../src/modules/private-redact.ts";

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
  const t = "Budget \u20B91,24,990 or under 125000; 5000 mAh battery, 120 Hz, order 1234567890123";
  const r = redact(t);
  assert.equal(r.text, t);
  assert.equal(r.total, 0);
});
test("Luhn rejects non-card long numbers", () => {
  assert.equal(luhnValid("4111111111111111"), true);
  assert.equal(luhnValid("1234567890123"), false);
});
