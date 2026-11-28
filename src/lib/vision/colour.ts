/**
 * Colour maths: sRGB → CIELAB (D65, 2°), CIEDE2000, a measured palette, and the
 * nearest colour name from the fixed vocabulary.
 *
 * CIEDE2000 follows G. Sharma, W. Wu, E. N. Dalal, "The CIEDE2000 Color-Difference
 * Formula: Implementation Notes, Supplementary Test Data, and Mathematical
 * Observations", Color Res. Appl. 30(1), 2005 (kL = kC = kH = 1). It is tested
 * against the 34 published pairs in tests/colour.test.ts.
 *
 * Pure module so it runs in node:test.
 */
import type { Lab, PaletteColour } from "../hybrid/types.ts";
import { COLOUR_HEX, COLOUR_NAMES, type ColourName } from "../pudavai/vocabulary.ts";

/* ---------------- sRGB → Lab ---------------- */

const WHITE_D65 = { X: 0.95047, Y: 1.0, Z: 1.08883 };
const EPSILON = 216 / 24389;
const KAPPA = 24389 / 27;

function linearise(c8: number): number {
  const c = c8 / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function f(t: number): number {
  return t > EPSILON ? Math.cbrt(t) : (KAPPA * t + 16) / 116;
}

/** sRGB (0..255 per channel) → CIELAB, D65 reference white. */
export function srgbToLab(r: number, g: number, b: number): Lab {
  const R = linearise(r);
  const G = linearise(g);
  const B = linearise(b);
  const X = 0.4124564 * R + 0.3575761 * G + 0.1804375 * B;
  const Y = 0.2126729 * R + 0.7151522 * G + 0.072175 * B;
  const Z = 0.0193339 * R + 0.119192 * G + 0.9503041 * B;
  const fx = f(X / WHITE_D65.X);
  const fy = f(Y / WHITE_D65.Y);
  const fz = f(Z / WHITE_D65.Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`Not a #rrggbb colour: ${hex}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function hexToLab(hex: string): Lab {
  const [r, g, b] = hexToRgb(hex);
  return srgbToLab(r, g, b);
}

/* ---------------- CIEDE2000 ---------------- */

const deg = (rad: number) => (rad * 180) / Math.PI;
const rad = (d: number) => (d * Math.PI) / 180;
const POW25_7 = Math.pow(25, 7);

/** CIEDE2000 colour difference ΔE00 between two Lab colours (kL = kC = kH = 1). */
export function ciede2000(lab1: Lab, lab2: Lab): number {
  const [L1, a1, b1] = lab1;
  const [L2, a2, b2] = lab2;

  // Step 1
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cbar = (C1 + C2) / 2;
  const Cbar7 = Math.pow(Cbar, 7);
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + POW25_7)));
  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);
  const hp = (b: number, ap: number) => {
    if (b === 0 && ap === 0) return 0;
    const h = deg(Math.atan2(b, ap));
    return h < 0 ? h + 360 : h;
  };
  const h1p = hp(b1, a1p);
  const h2p = hp(b2, a2p);

  // Step 2
  const dLp = L2 - L1;
  const dCp = C2p - C1p;
  let dhp: number;
  if (C1p * C2p === 0) dhp = 0;
  else {
    dhp = h2p - h1p;
    if (dhp > 180) dhp -= 360;
    else if (dhp < -180) dhp += 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(rad(dhp / 2));

  // Step 3
  const Lbarp = (L1 + L2) / 2;
  const Cbarp = (C1p + C2p) / 2;
  let hbarp: number;
  if (C1p * C2p === 0) hbarp = h1p + h2p;
  else if (Math.abs(h1p - h2p) <= 180) hbarp = (h1p + h2p) / 2;
  else if (h1p + h2p < 360) hbarp = (h1p + h2p + 360) / 2;
  else hbarp = (h1p + h2p - 360) / 2;

  const T =
    1 -
    0.17 * Math.cos(rad(hbarp - 30)) +
    0.24 * Math.cos(rad(2 * hbarp)) +
    0.32 * Math.cos(rad(3 * hbarp + 6)) -
    0.2 * Math.cos(rad(4 * hbarp - 63));
  const dTheta = 30 * Math.exp(-Math.pow((hbarp - 275) / 25, 2));
  const Cbarp7 = Math.pow(Cbarp, 7);
  const RC = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + POW25_7));
  const Lm50sq = Math.pow(Lbarp - 50, 2);
  const SL = 1 + (0.015 * Lm50sq) / Math.sqrt(20 + Lm50sq);
  const SC = 1 + 0.045 * Cbarp;
  const SH = 1 + 0.015 * Cbarp * T;
  const RT = -Math.sin(rad(2 * dTheta)) * RC;

  const l = dLp / SL;
  const c = dCp / SC;
  const h = dHp / SH;
  return Math.sqrt(l * l + c * c + h * h + RT * c * h);
}

/* ---------------- Colour names ---------------- */

const NAME_LAB: Record<ColourName, Lab> = Object.fromEntries(
  COLOUR_NAMES.map((n) => [n, hexToLab(COLOUR_HEX[n])]),
) as Record<ColourName, Lab>;

export function nameToLab(name: ColourName): Lab {
  return NAME_LAB[name];
}

/** Nearest vocabulary colour name by CIEDE2000. */
export function nearestColourName(lab: Lab): { name: ColourName; deltaE: number } {
  let best: ColourName = COLOUR_NAMES[0];
  let bestD = Infinity;
  for (const n of COLOUR_NAMES) {
    const d = ciede2000(lab, NAME_LAB[n]);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return { name: best, deltaE: bestD };
}

/* ---------------- Palette ---------------- */

export interface PaletteOptions {
  /** Number of clusters (default 5). */
  k?: number;
  /** Maximum sampled pixels (default 6000). */
  maxSamples?: number;
  /** Clusters below this share are dropped (default 0.02). */
  minShare?: number;
  /** Clusters closer than this ΔE00 are merged (default 6). */
  mergeBelow?: number;
  iterations?: number;
}

const sqDist = (a: Lab, b: Lab) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/**
 * Measured palette of an RGBA pixel buffer (e.g. ImageData.data): k-means in Lab
 * with deterministic farthest-point initialisation, near-duplicates merged, sorted
 * by share. Transparent pixels (alpha < 128) are ignored.
 */
export function measurePalette(rgba: Uint8ClampedArray | Uint8Array, opts: PaletteOptions = {}): PaletteColour[] {
  const k = opts.k ?? 5;
  const maxSamples = opts.maxSamples ?? 6000;
  const minShare = opts.minShare ?? 0.02;
  const mergeBelow = opts.mergeBelow ?? 6;
  const iterations = opts.iterations ?? 12;

  const pixelCount = Math.floor(rgba.length / 4);
  const stride = Math.max(1, Math.floor(pixelCount / maxSamples));
  const samples: Lab[] = [];
  for (let p = 0; p < pixelCount; p += stride) {
    const i = p * 4;
    if (rgba[i + 3] < 128) continue;
    samples.push(srgbToLab(rgba[i], rgba[i + 1], rgba[i + 2]));
  }
  if (samples.length === 0) return [];

  // Farthest-point init from the sample closest to the mean (deterministic).
  const mean: Lab = [0, 0, 0];
  for (const s of samples) for (let d = 0; d < 3; d++) mean[d] += s[d] / samples.length;
  let first = 0;
  for (let i = 1; i < samples.length; i++) if (sqDist(samples[i], mean) < sqDist(samples[first], mean)) first = i;
  const centres: Lab[] = [[...samples[first]] as Lab];
  const nearest = samples.map((s) => sqDist(s, centres[0]));
  while (centres.length < Math.min(k, samples.length)) {
    let far = 0;
    for (let i = 1; i < samples.length; i++) if (nearest[i] > nearest[far]) far = i;
    if (nearest[far] === 0) break;
    centres.push([...samples[far]] as Lab);
    for (let i = 0; i < samples.length; i++) nearest[i] = Math.min(nearest[i], sqDist(samples[i], centres[centres.length - 1]));
  }

  const assign = new Array<number>(samples.length).fill(0);
  for (let it = 0; it < iterations; it++) {
    let moved = false;
    for (let i = 0; i < samples.length; i++) {
      let best = 0;
      for (let c = 1; c < centres.length; c++) if (sqDist(samples[i], centres[c]) < sqDist(samples[i], centres[best])) best = c;
      if (assign[i] !== best) {
        assign[i] = best;
        moved = true;
      }
    }
    const sums = centres.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < samples.length; i++) {
      const s = sums[assign[i]];
      s[0] += samples[i][0];
      s[1] += samples[i][1];
      s[2] += samples[i][2];
      s[3]++;
    }
    for (let c = 0; c < centres.length; c++) if (sums[c][3] > 0) centres[c] = [sums[c][0] / sums[c][3], sums[c][1] / sums[c][3], sums[c][2] / sums[c][3]];
    if (!moved && it > 0) break;
  }

  let clusters = centres.map((lab, c) => ({ lab, count: assign.filter((a) => a === c).length })).filter((c) => c.count > 0);
  // Merge perceptually identical clusters (weighted mean in Lab).
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < clusters.length; i++)
      for (let j = i + 1; j < clusters.length; j++)
        if (ciede2000(clusters[i].lab, clusters[j].lab) < mergeBelow) {
          const a = clusters[i];
          const b = clusters[j];
          const n = a.count + b.count;
          clusters[i] = { lab: [0, 1, 2].map((d) => (a.lab[d] * a.count + b.lab[d] * b.count) / n) as Lab, count: n };
          clusters = clusters.filter((_, x) => x !== j);
          merged = true;
          break outer;
        }
  }

  return clusters
    .map((c) => ({ lab: c.lab.map((v) => Math.round(v * 100) / 100) as Lab, share: c.count / samples.length }))
    .filter((c) => c.share >= minShare)
    .sort((a, b) => b.share - a.share)
    .map((c) => ({ ...c, share: Math.round(c.share * 1000) / 1000 }));
}

/** Lab → approximate sRGB hex, for swatches on screen. */
export function labToHex([L, a, b]: Lab): string {
  const fy = (L + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const inv = (t: number) => (t ** 3 > EPSILON ? t ** 3 : (116 * t - 16) / KAPPA);
  const X = inv(fx) * WHITE_D65.X;
  const Y = (L > KAPPA * EPSILON ? fy ** 3 : L / KAPPA) * WHITE_D65.Y;
  const Z = inv(fz) * WHITE_D65.Z;
  const lin = [
    3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z,
    -0.969266 * X + 1.8760108 * Y + 0.041556 * Z,
    0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z,
  ];
  const enc = (c: number) => {
    const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    return Math.max(0, Math.min(255, Math.round(v * 255)));
  };
  return "#" + lin.map((c) => enc(c).toString(16).padStart(2, "0")).join("");
}
