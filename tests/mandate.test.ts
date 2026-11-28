// Mandates verify; a changed cart (or intent) fails. WebCrypto ECDSA P-256, test keys only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canonicalJson, generateTestKey, signValue, verifyValue, hashOf } from "../src/lib/mandate/sign.ts";
import { buildIntentMandate, verifyIntentMandate } from "../src/lib/mandate/intent.ts";
import { buildCartMandate, buildPaymentMandate, verifyCartMandate } from "../src/lib/mandate/cart.ts";
import type { CatalogueEntry, Wish } from "../src/lib/hybrid/types.ts";

const WISH: Wish = {
  colours: [{ role: "body", name: "maroon", lab: [26.1, 38.2, 14.9] }],
  fabric: "silk",
  borderType: "zari",
  motifs: ["mango"],
  zari: "yes",
  occasion: "wedding",
  provenance: { colours: "measured", fabric: "on_device_model" },
};
const ENTRY: CatalogueEntry = {
  id: "seller-1",
  sellerName: "Test seller",
  clipPath: "/catalogue/clips/a.mp4",
  priceInr: 8500,
  startSec: 0,
  endSec: 6,
  bestSec: 3,
  colours: [{ role: "body", name: "maroon" }],
  fabric: "silk",
  borderType: "zari",
  motifs: ["mango"],
  zari: "yes",
  palette: [],
  source: "cloud",
};

async function setup() {
  const buyer = await generateTestKey("buyer (test)");
  const seller = await generateTestKey("seller (test)");
  const intent = await buildIntentMandate(WISH, buyer, new Date("2026-11-29T10:00:00Z"));
  const cart = await buildCartMandate({ entry: ENTRY, intent, seller, buyer, now: new Date("2026-11-29T10:01:00Z") });
  return { buyer, seller, intent, cart };
}

test("canonical JSON sorts keys at every level and drops undefined", () => {
  assert.equal(canonicalJson({ b: 1, a: { d: [1, { z: 1, y: 2 }], c: undefined } }), '{"a":{"d":[1,{"y":2,"z":1}]},"b":1}');
  assert.throws(() => canonicalJson({ a: NaN }));
});

test("sign and verify; a different value or key fails", async () => {
  const k = await generateTestKey("k");
  const k2 = await generateTestKey("k2");
  assert.match(k.keyId, /^[0-9a-f]{16}$/);
  const sig = await signValue(k, { x: 1, y: [2, 3] });
  assert.equal(await verifyValue(k.publicKeyJwk, { y: [2, 3], x: 1 }, sig), true); // key order does not matter
  assert.equal(await verifyValue(k.publicKeyJwk, { x: 2, y: [2, 3] }, sig), false);
  assert.equal(await verifyValue(k2.publicKeyJwk, { x: 1, y: [2, 3] }, sig), false);
});

test("intent and cart mandates verify", async () => {
  const { intent, cart } = await setup();
  assert.equal(intent.payload.testMode, true);
  assert.equal(await verifyIntentMandate(intent), true);
  assert.equal(await verifyCartMandate(cart, intent), true);
  assert.equal(cart.payload.intentHash, await hashOf(intent));
  assert.equal(cart.payload.priceInr, 8500);
  assert.equal(cart.payload.bestSec, 3);
});

test("a changed cart fails (price, entry, bestSec)", async () => {
  const { intent, cart } = await setup();
  for (const change of [{ priceInr: 1 }, { entryId: "other" }, { bestSec: 5 }]) {
    const tampered = { ...cart, payload: { ...cart.payload, ...change } };
    assert.equal(await verifyCartMandate(tampered, intent), false, JSON.stringify(change));
  }
});

test("a changed intent fails, and a cart does not verify against a different intent", async () => {
  const { intent, cart, buyer } = await setup();
  const tamperedIntent = { ...intent, payload: { ...intent.payload, wish: { ...WISH, fabric: "cotton" as const } } };
  assert.equal(await verifyIntentMandate(tamperedIntent), false);
  assert.equal(await verifyCartMandate(cart, tamperedIntent), false);
  const otherIntent = await buildIntentMandate({ ...WISH, zari: "no" }, buyer);
  assert.equal(await verifyCartMandate(cart, otherIntent), false);
});

test("swapping in another key fails even with a valid signature from it", async () => {
  const { intent, cart } = await setup();
  const mallory = await generateTestKey("mallory");
  const forgedSig = await signValue(mallory, cart.payload);
  assert.equal(await verifyCartMandate({ ...cart, sellerPublicKey: mallory.publicKeyJwk, sellerSignature: forgedSig }, intent), false);
});

test("payment mandate is shown, not sent: hash of the cart + agent-present", async () => {
  const { cart } = await setup();
  const p = await buildPaymentMandate(cart);
  assert.deepEqual({ ...p, cartHash: "" }, { type: "payment_mandate", testMode: true, cartHash: "", agentPresent: true, sent: false });
  assert.equal(p.cartHash, await hashOf(cart));
});
