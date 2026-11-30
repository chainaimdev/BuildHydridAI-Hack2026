/**
 * Call A — compile the wish (Design V3.1 §7).
 *   ask() parts: instruction text, her words, cropped JPEG
 *   dataClass: private_image → router: ONLY_ON_DEVICE → no network
 *   schema: WISH (responseConstraint on device)
 *
 * This file builds the parts and interprets the reply; the module calls ask().
 * Pure module so the interpretation is tested in node:test.
 */
import type { ContentPart, Lab, PaletteColour, Wish, WishField } from "../hybrid/types.ts";
import {
  BORDER_TYPES,
  COLOUR_NAMES,
  COLOUR_ROLES,
  FABRICS,
  MOTIFS,
  OCCASIONS,
  ZARI,
  type Provenance,
} from "./vocabulary.ts";
import { isEmptyWish, mapTextToWish, parseWishText, type WishCore } from "./wish-schema.ts";
import { ciede2000, nameToLab, nearestColourName } from "../vision/colour.ts";

export const WISH_INSTRUCTION = [
  "You describe a saree for a shop search.",
  "Look at the saree in the image and read the text, which is what the buyer remembers.",
  "Describe the saree using ONLY these choices:",
  `colour roles: ${COLOUR_ROLES.join(", ")}`,
  `colour names: ${COLOUR_NAMES.join(", ")}`,
  `fabric: ${FABRICS.join(", ")}`,
  `borderType: ${BORDER_TYPES.join(", ")}`,
  `motifs (up to 3): ${MOTIFS.join(", ")}`,
  `zari: ${ZARI.join(", ")}`,
  `occasion: ${OCCASIONS.join(", ")}`,
  "Give up to 3 colours, each with a role. Use 'unsure' when you cannot tell.",
  "Prefer 'unsure' to a guess. Only describe what you can actually see in the picture.",
  "Do not name a border or pallu colour that is not visible in the picture.",
  "A zari border has a base colour AND metallic gold or silver thread: set zari to yes, give the border's base colour, and do not call it plain.",
  "Ignore people, places, dates and names. Answer with JSON only.",
].join("\n");

export function wishParts(image: { base64: string; bytes: number }, words: string): ContentPart[] {
  const parts: ContentPart[] = [{ kind: "text", text: WISH_INSTRUCTION }];
  const w = words.trim();
  if (w) parts.push({ kind: "text", text: `What the buyer remembers: ${w}` });
  parts.push({ kind: "image", mimeType: "image/jpeg", base64: image.base64, bytes: image.bytes });
  return parts;
}

export type WishMethod = "json" | "mapped_text";

export interface InterpretedWish {
  core: WishCore | null;
  method: WishMethod | null;
  errors: string[];
}

/**
 * Valid JSON → use it. Otherwise (Design V3.1 I0 fallback) map the plain-text reply
 * to the lists by keyword; if that finds nothing, return null so the UI falls back
 * to manual chips.
 */
export function interpretWishReply(text: string): InterpretedWish {
  const parsed = parseWishText(text);
  if (parsed.ok) return { core: parsed.value, method: "json", errors: [] };
  const mapped = mapTextToWish(text);
  if (!isEmptyWish(mapped)) return { core: mapped, method: "mapped_text", errors: parsed.errors };
  return { core: null, method: null, errors: parsed.errors };
}

/** Max ΔE00 between a named colour and a measured palette colour for the lab to be attached. */
export const ATTACH_LAB_MAX_DELTA_E = 20;

const ALL_FIELDS: WishField[] = ["colours", "fabric", "borderType", "motifs", "zari", "occasion"];

/**
 * Withdraws a border type the model contradicted itself on.
 *
 * A wish that says `zari: yes` and `borderType: plain` cannot be right: a zari
 * border is not plain. Scoring a self-contradictory field costs a full miss on
 * half the label weight, while "unsure" is skipped and costs nothing — so the
 * honest answer is to admit the model does not know, not to pick a side.
 *
 * This only ever WITHDRAWS a value. It never invents one, and it never touches
 * a field the model was consistent about.
 */
export function reconcileWish(core: WishCore): WishCore {
  if (core.zari === "yes" && (core.borderType === "plain" || core.borderType === "none")) {
    return { ...core, borderType: "unsure" };
  }
  if (core.zari === "no" && core.borderType === "zari") {
    return { ...core, borderType: "unsure" };
  }
  return core;
}

/**
 * Builds the full wish: attaches a measured Lab to each named colour when the crop's
 * palette has a close match, and records provenance per field.
 */
export function finaliseWish(input: WishCore, palette: PaletteColour[], by: Provenance): Wish {
  const core = reconcileWish(input);
  let measuredAny = false;
  const colours = core.colours.map((c) => {
    const ref = nameToLab(c.name);
    let best: { lab: Lab; d: number } | null = null;
    for (const p of palette) {
      const d = ciede2000(ref, p.lab);
      if (d <= ATTACH_LAB_MAX_DELTA_E && (!best || d < best.d)) best = { lab: p.lab, d };
    }
    if (best) measuredAny = true;
    return best ? { ...c, lab: best.lab } : { ...c };
  });
  const provenance: Wish["provenance"] = {};
  for (const f of ALL_FIELDS) provenance[f] = by;
  if (measuredAny) provenance.colours = "measured";
  return { ...core, colours, provenance };
}

/**
 * Manual mode (no local model): no AI call. Colours are measured by code from the
 * crop (dominant palette colour → body), and her words are mapped to the lists by
 * code on this device. She then confirms or changes every chip.
 */
export function manualWish(palette: PaletteColour[], words: string): Wish {
  const fromWords = mapTextToWish(words);
  const colours: WishCore["colours"] = [...fromWords.colours];
  const measured = palette[0];
  let measuredBody: Lab | undefined;
  if (measured && !colours.some((c) => c.role === "body")) {
    colours.unshift({ role: "body", name: nearestColourName(measured.lab).name });
    measuredBody = measured.lab;
  }
  const wish = finaliseWish({ ...fromWords, colours: colours.slice(0, 3) }, palette, "user");
  if (measuredBody) {
    wish.colours = wish.colours.map((c) => (c.role === "body" ? { ...c, lab: measuredBody } : c));
    wish.provenance.colours = "measured";
  }
  return wish;
}

/** Applies a user edit and marks that field's provenance as "user". */
export function editWish<K extends keyof WishCore>(wish: Wish, field: K, value: WishCore[K]): Wish {
  const next: Wish = { ...wish, [field]: value, provenance: { ...wish.provenance, [field]: "user" } };
  if (field === "colours") {
    // Keep a measured lab only for colours whose name did not change.
    next.colours = (value as WishCore["colours"]).map((c) => {
      const prev = wish.colours.find((p) => p.role === c.role && p.name === c.name);
      return prev?.lab ? { ...c, lab: prev.lab } : { ...c };
    });
  }
  return next;
}
