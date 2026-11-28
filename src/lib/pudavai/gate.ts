/**
 * The gate (Design V3.1 §7, privacy rule 2). Runs in the store on every request,
 * after routing and before the AI adapter is called. Defence in depth: the router
 * already pins private images to ONLY_ON_DEVICE; the gate refuses the request
 * outright if anything ever builds a cloud-capable request that carries one.
 *
 * Rules for a request whose SDK mode CAN reach the cloud (anything but ONLY_ON_DEVICE):
 *   1. No image part, ever.
 *   2. Nothing but text from the search module.
 *   3. A video part only with dataClass "public_video".
 *   4. dataClass "private_image" is refused (it must never get a cloud-capable mode).
 *
 * Also builds the "what would leave" preview and counts request bytes.
 * Pure module so it runs in node:test.
 */
import type { ContentPart, DataClass, SdkInferenceMode } from "../hybrid/types.ts";
import { modeCanUseCloud } from "../firebase/router.ts";

/** Module id of Meena's search tab. Requests from it may only ever send text to the cloud. */
export const SEARCH_MODULE_ID = "saree-search";

export interface GateInput {
  sdkMode: SdkInferenceMode;
  parts: ContentPart[];
  moduleId: string;
  dataClass: DataClass;
}

export type GateResult =
  | { allowed: true; cloudCapable: boolean; preview: string; requestBytes: number }
  | { allowed: false; reason: string };

export function checkGate({ sdkMode, parts, moduleId, dataClass }: GateInput): GateResult {
  const cloudCapable = modeCanUseCloud(sdkMode);
  if (cloudCapable) {
    if (dataClass === "private_image")
      return { allowed: false, reason: "A private image request can only run on this device; refused a cloud-capable mode." };
    if (parts.some((p) => p.kind === "image"))
      return { allowed: false, reason: "Images never go to the cloud; refused a cloud-capable request with an image." };
    if (moduleId === SEARCH_MODULE_ID && parts.some((p) => p.kind !== "text"))
      return { allowed: false, reason: "The search tab may only send text to the cloud." };
    if (parts.some((p) => p.kind === "video") && dataClass !== "public_video")
      return { allowed: false, reason: "Only a public seller video may be sent to the cloud." };
  }
  return { allowed: true, cloudCapable, preview: previewParts(parts), requestBytes: requestBytes(parts) };
}

/** Human-readable view of exactly what the parts contain (media shown by type and size, not content). */
export function previewParts(parts: ContentPart[]): string {
  return parts
    .map((p) => (p.kind === "text" ? p.text : `[${p.mimeType}, ${formatBytes(p.bytes)}]`))
    .join("\n\n");
}

/** Shape the Firebase SDK sends for these parts (Content.parts). */
export function toSdkParts(parts: ContentPart[]): ({ text: string } | { inlineData: { mimeType: string; data: string } })[] {
  return parts.map((p) => (p.kind === "text" ? { text: p.text } : { inlineData: { mimeType: p.mimeType, data: p.base64 } }));
}

/**
 * UTF-8 size of the request contents the SDK would send for these parts
 * (`{"contents":[{"role":"user","parts":[...]}]}`), excluding HTTP headers and
 * generationConfig. Media is counted as base64 text, as it travels.
 */
export function requestBytes(parts: ContentPart[]): number {
  const body = JSON.stringify({ contents: [{ role: "user", parts: toSdkParts(parts) }] });
  return new TextEncoder().encode(body).length;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}
