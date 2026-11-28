/**
 * Call B — index a catalogue video (Design V3.1 §7).
 *   ask() parts: instruction text, MP4 video
 *   dataClass: public_video → router: ONLY_IN_CLOUD → HTTPS to Firebase AI Logic with App Check
 *   schema: INDEX (generationConfig.responseSchema in the cloud)
 *
 * Builds parts, interprets the reply and turns items into catalogue entries.
 * Palette measurement on the frame at bestSec happens in the browser (vision/frames).
 */
import type { CatalogueEntry, ContentPart, PaletteColour } from "../hybrid/types.ts";
import { BORDER_TYPES, COLOUR_NAMES, COLOUR_ROLES, FABRICS, MOTIFS, ZARI } from "./vocabulary.ts";
import { parseIndexText, type IndexItem, type IndexValidation } from "./index-schema.ts";

export const INDEX_INSTRUCTION = [
  "This is a seller's video showing sarees for sale.",
  "List every distinct saree shown. For each: the second it starts (startSec), the second it is last shown (endSec),",
  "and the second with the clearest full view of it (bestSec), with startSec <= bestSec <= endSec.",
  "Describe each saree using ONLY these choices:",
  `colour roles: ${COLOUR_ROLES.join(", ")}`,
  `colour names: ${COLOUR_NAMES.join(", ")}`,
  `fabric: ${FABRICS.join(", ")}`,
  `borderType: ${BORDER_TYPES.join(", ")}`,
  `motifs (up to 3): ${MOTIFS.join(", ")}`,
  `zari: ${ZARI.join(", ")}`,
  "Give up to 3 colours per saree, each with a role. Use 'unsure' when you cannot tell.",
  'Answer with JSON only, in the form {"items": [...]}.',
].join("\n");

export const INDEX_MIME = "video/mp4" as const;

export function indexParts(video: { base64: string; bytes: number }): ContentPart[] {
  return [
    { kind: "text", text: INDEX_INSTRUCTION },
    { kind: "video", mimeType: INDEX_MIME, base64: video.base64, bytes: video.bytes },
  ];
}

export function interpretIndexReply(text: string, durationSec?: number): IndexValidation {
  return parseIndexText(text, durationSec);
}

/** Lowercase slug for ids and clip file names. */
export function slug(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "item"
  );
}

/** Turns validated items into catalogue entries (palette filled in later from the frame at bestSec). */
export function itemsToEntries(
  items: IndexItem[],
  meta: { sellerName: string; priceInr: number; clipPath: string; clipId: string },
): CatalogueEntry[] {
  return items.map((it, i) => ({
    id: `${slug(meta.sellerName)}-${meta.clipId}-${i + 1}`,
    sellerName: meta.sellerName,
    clipPath: meta.clipPath,
    priceInr: meta.priceInr,
    startSec: it.startSec,
    endSec: it.endSec,
    bestSec: it.bestSec,
    colours: it.colours,
    fabric: it.fabric,
    borderType: it.borderType,
    motifs: it.motifs,
    zari: it.zari,
    palette: [] as PaletteColour[],
    source: "cloud" as const,
  }));
}
