/**
 * Intent mandate (test mode): the wish, the time and her key id, signed by her
 * test key. The wish is enum-only, so the signed record carries no free text.
 */
import type { Wish } from "../hybrid/types.ts";
import { keyIdOf, signValue, verifyValue, type Signature, type TestKey } from "./sign.ts";

export interface IntentPayload {
  type: "intent_mandate";
  testMode: true;
  wish: Wish;
  createdAt: string;
  buyerKeyId: string;
}

export interface IntentMandate {
  payload: IntentPayload;
  buyerPublicKey: JsonWebKey;
  buyerSignature: Signature;
}

export async function buildIntentMandate(wish: Wish, buyer: TestKey, now = new Date()): Promise<IntentMandate> {
  const payload: IntentPayload = {
    type: "intent_mandate",
    testMode: true,
    wish,
    createdAt: now.toISOString(),
    buyerKeyId: buyer.keyId,
  };
  return { payload, buyerPublicKey: buyer.publicKeyJwk, buyerSignature: await signValue(buyer, payload) };
}

export async function verifyIntentMandate(m: IntentMandate): Promise<boolean> {
  if (m.payload.type !== "intent_mandate" || m.payload.testMode !== true) return false;
  if (m.buyerSignature.keyId !== m.payload.buyerKeyId) return false;
  if ((await keyIdOf(m.buyerPublicKey)) !== m.payload.buyerKeyId) return false;
  return verifyValue(m.buyerPublicKey, m.payload, m.buyerSignature);
}
