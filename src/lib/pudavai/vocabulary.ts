/**
 * The fixed lists every model must choose from (Design V3.1 §8).
 *
 * The wish and every catalogue entry are built ONLY from these values, so a
 * name, place or story cannot appear in them by construction.
 *
 * Values are starting suggestions to review with someone who knows sarees.
 * Colour reference values (sRGB hex) are this build's own starting choices,
 * used to turn a colour NAME into a Lab point when nothing was measured.
 *
 * Pure module: no imports with runtime effect, so it loads in node:test.
 */

export const COLOUR_ROLES = ["body", "border", "pallu"] as const;
export type ColourRole = (typeof COLOUR_ROLES)[number];

/** Colour name → representative sRGB (hex). Starting values; tune on real clips. */
export const COLOUR_HEX = {
  red: "#c4161c",
  maroon: "#6d0f1e",
  "dark red": "#8b0a0a",
  pink: "#f08fb0",
  "rani pink": "#d6136f",
  magenta: "#b5179e",
  peach: "#f6b38b",
  orange: "#e86a12",
  mustard: "#d2a10f",
  yellow: "#f2cf1d",
  gold: "#c9a227",
  cream: "#f3e6c4",
  "off-white": "#efe9dc",
  white: "#f8f8f6",
  beige: "#d8c3a0",
  brown: "#6b4226",
  green: "#2e8b3a",
  "parrot green": "#6cc21f",
  "bottle green": "#0b4d2c",
  olive: "#6b6b1f",
  teal: "#0f7c7c",
  "peacock blue": "#0b5f8a",
  blue: "#1f4fbf",
  "royal blue": "#2340a8",
  navy: "#14213d",
  purple: "#5b2a86",
  lavender: "#b7a0d8",
  grey: "#8a8a8a",
  silver: "#c0c0c4",
  black: "#151515",
} as const;

export type ColourName = keyof typeof COLOUR_HEX;
export const COLOUR_NAMES = Object.keys(COLOUR_HEX) as ColourName[];

export const FABRICS = ["silk", "cotton", "silk-cotton", "synthetic", "unsure"] as const;
export type Fabric = (typeof FABRICS)[number];

export const BORDER_TYPES = ["none", "plain", "zari", "contrast", "temple", "floral", "unsure"] as const;
export type BorderType = (typeof BORDER_TYPES)[number];

export const MOTIFS = ["mango", "peacock", "floral", "checks", "stripes", "temple", "geometric", "plain"] as const;
export type Motif = (typeof MOTIFS)[number];

export const ZARI = ["yes", "no", "unsure"] as const;
export type Zari = (typeof ZARI)[number];

export const OCCASIONS = ["wedding", "festival", "daily", "office", "unsure"] as const;
export type Occasion = (typeof OCCASIONS)[number];

export const PROVENANCE = ["measured", "on_device_model", "user"] as const;
export type Provenance = (typeof PROVENANCE)[number];

export const ENTRY_SOURCES = ["cloud", "on_device_provisional", "operator"] as const;
export type EntrySource = (typeof ENTRY_SOURCES)[number];

export const MAX_WISH_COLOURS = 3;
export const MAX_MOTIFS = 3;

export function isOneOf<T extends string>(list: readonly T[], v: unknown): v is T {
  return typeof v === "string" && (list as readonly string[]).includes(v);
}
