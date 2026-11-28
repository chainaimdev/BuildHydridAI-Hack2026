/**
 * Cart mandate (test mode): entry id, bestSec, price and the hash of the intent,
 * signed by the seller test key, then by her test key over the payload plus the
 * seller's signature. The payment mandate (hash of the cart + agent-present flag)
 * is built for display only — it is never sent and nothing is charged.
 */
import type { CatalogueEntry } from "../hybrid/types.ts";
import { hashOf, keyIdOf, signValue, verifyValue, type Signature, type TestKey } from "./sign.ts";
import { verifyIntentMandate, type IntentMandate } from "./intent.ts";

export interface CartPayload {
  type: "cart_mandate";
  testMode: true;
  entryId: string;
  sellerName: string;
  bestSec: number;
  priceInr: number;
  currency: "INR";
  intentHash: string;
  createdAt: string;
  sellerKeyId: string;
  buyerKeyId: string;
}

export interface CartMandate {
  payload: CartPayload;
  sellerPublicKey: JsonWebKey;
  sellerSignature: Signature;
  buyerPublicKey: JsonWebKey;
  /** Over { payload, sellerSignature }. */
  buyerSignature: Signature;
}

export interface PaymentMandate {
  type: "payment_mandate";
  testMode: true;
  cartHash: string;
  agentPresent: true;
  /** Shown on screen only. */
  sent: false;
}

export async function buildCartMandate(args: {
  entry: CatalogueEntry;
  intent: IntentMandate;
  seller: TestKey;
  buyer: TestKey;
  now?: Date;
}): Promise<CartMandate> {
  const { entry, intent, seller, buyer, now = new Date() } = args;
  const payload: CartPayload = {
    type: "cart_mandate",
    testMode: true,
    entryId: entry.id,
    sellerName: entry.sellerName,
    bestSec: entry.bestSec,
    priceInr: entry.priceInr,
    currency: "INR",
    intentHash: await hashOf(intent),
    createdAt: now.toISOString(),
    sellerKeyId: seller.keyId,
    buyerKeyId: buyer.keyId,
  };
  const sellerSignature = await signValue(seller, payload);
  const buyerSignature = await signValue(buyer, { payload, sellerSignature });
  return { payload, sellerPublicKey: seller.publicKeyJwk, sellerSignature, buyerPublicKey: buyer.publicKeyJwk, buyerSignature };
}

/** Verifies both signatures, the key ids, and that the cart points at THIS intent (which must verify too). */
export async function verifyCartMandate(cart: CartMandate, intent: IntentMandate): Promise<boolean> {
  const p = cart.payload;
  if (p.type !== "cart_mandate" || p.testMode !== true) return false;
  if (!(await verifyIntentMandate(intent))) return false;
  if (p.intentHash !== (await hashOf(intent))) return false;
  if (p.buyerKeyId !== intent.payload.buyerKeyId) return false;
  if (cart.sellerSignature.keyId !== p.sellerKeyId || cart.buyerSignature.keyId !== p.buyerKeyId) return false;
  if ((await keyIdOf(cart.sellerPublicKey)) !== p.sellerKeyId) return false;
  if ((await keyIdOf(cart.buyerPublicKey)) !== p.buyerKeyId) return false;
  if (!(await verifyValue(cart.sellerPublicKey, p, cart.sellerSignature))) return false;
  return verifyValue(cart.buyerPublicKey, { payload: p, sellerSignature: cart.sellerSignature }, cart.buyerSignature);
}

export async function buildPaymentMandate(cart: CartMandate): Promise<PaymentMandate> {
  return { type: "payment_mandate", testMode: true, cartHash: await hashOf(cart), agentPresent: true, sent: false };
}
