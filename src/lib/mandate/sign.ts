/**
 * Browser signing with TEST keys (Design V3.1 §8, "Mandates (test mode)").
 *
 * WebCrypto ECDSA P-256 / SHA-256 over canonical JSON. Keys are generated in
 * this browser session and never stored or sent anywhere; they exist only to
 * show that the intent and cart records are signed and that a changed record
 * fails verification. No money moves in this build.
 *
 * Uses globalThis.crypto.subtle, present in browsers and in Node ≥ 19, so the
 * same code runs in node:test.
 */

export interface TestKey {
  /** Short id: first 16 hex chars of SHA-256 over the raw public key. */
  keyId: string;
  /** Who this key stands for, e.g. "buyer (test)". */
  label: string;
  publicKeyJwk: JsonWebKey;
  privateKey: CryptoKey;
}

export interface Signature {
  keyId: string;
  alg: "ES256";
  /** base64url of the IEEE P1363 (r||s) signature. */
  value: string;
}

const subtle = () => {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error("WebCrypto is not available in this environment.");
  return s;
};

const ALG = { name: "ECDSA", namedCurve: "P-256" } as const;
const SIGN_ALG = { name: "ECDSA", hash: "SHA-256" } as const;

/** Deterministic JSON: object keys sorted at every level; rejects values JSON cannot carry. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("canonicalJson: non-finite number");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
  }
  throw new Error(`canonicalJson: unsupported type ${typeof value}`);
}

const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

function toBase64Url(buf: ArrayBuffer): string {
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const utf8 = (s: string) => new TextEncoder().encode(s);

export async function sha256Hex(text: string): Promise<string> {
  return toHex(await subtle().digest("SHA-256", utf8(text)));
}

/** SHA-256 of the canonical JSON of a value. */
export async function hashOf(value: unknown): Promise<string> {
  return sha256Hex(canonicalJson(value));
}

export async function generateTestKey(label: string): Promise<TestKey> {
  const pair = (await subtle().generateKey(ALG, true, ["sign", "verify"])) as CryptoKeyPair;
  const raw = await subtle().exportKey("raw", pair.publicKey);
  const publicKeyJwk = await subtle().exportKey("jwk", pair.publicKey);
  return { keyId: toHex(await subtle().digest("SHA-256", raw)).slice(0, 16), label, publicKeyJwk, privateKey: pair.privateKey };
}

export async function signValue(key: TestKey, value: unknown): Promise<Signature> {
  const sig = await subtle().sign(SIGN_ALG, key.privateKey, utf8(canonicalJson(value)));
  return { keyId: key.keyId, alg: "ES256", value: toBase64Url(sig) };
}

export async function verifyValue(publicKeyJwk: JsonWebKey, value: unknown, signature: Signature): Promise<boolean> {
  try {
    const key = await subtle().importKey("jwk", publicKeyJwk, ALG, false, ["verify"]);
    return await subtle().verify(SIGN_ALG, key, fromBase64Url(signature.value), utf8(canonicalJson(value)));
  } catch {
    return false;
  }
}

/** keyId that a JWK public key would have (to check a signature names the right key). */
export async function keyIdOf(publicKeyJwk: JsonWebKey): Promise<string> {
  const key = await subtle().importKey("jwk", publicKeyJwk, ALG, true, ["verify"]);
  return toHex(await subtle().digest("SHA-256", await subtle().exportKey("raw", key))).slice(0, 16);
}
