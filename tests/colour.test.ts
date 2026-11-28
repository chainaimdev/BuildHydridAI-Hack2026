// Colour distance is correct: CIEDE2000 against the published reference data of
// G. Sharma, W. Wu, E. N. Dalal (2005), fetched from
// https://hajim.rochester.edu/ece/sites/gsharma/ciede2000/dataNprograms/ciede2000testdata.txt
// and stored unmodified in tests/fixtures/ciede2000testdata.txt.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ciede2000, srgbToLab, hexToLab, labToHex, measurePalette, nearestColourName } from "../src/lib/vision/colour.ts";
import { fitWithin, clampRect } from "../src/lib/vision/crop.ts";
import { frameTimes } from "../src/lib/vision/frames.ts";

const rows = readFileSync(new URL("./fixtures/ciede2000testdata.txt", import.meta.url), "utf8")
  .trim()
  .split(/\r?\n/)
  .map((l) => l.trim().split(/\s+/).map(Number));

test("fixture has the 34 published pairs", () => {
  assert.equal(rows.length, 34);
  assert.ok(rows.every((r) => r.length === 7 && r.every(Number.isFinite)));
});

test("CIEDE2000 matches all 34 published pairs to their 4 decimal places", () => {
  rows.forEach((r, i) => {
    const d = ciede2000([r[0], r[1], r[2]], [r[3], r[4], r[5]]);
    assert.ok(Math.abs(d - r[6]) < 5e-5, `pair ${i + 1}: got ${d.toFixed(6)}, published ${r[6]}`);
  });
});

test("CIEDE2000 is symmetric and zero for identical colours", () => {
  for (const r of rows) {
    const a: [number, number, number] = [r[0], r[1], r[2]];
    const b: [number, number, number] = [r[3], r[4], r[5]];
    assert.ok(Math.abs(ciede2000(a, b) - ciede2000(b, a)) < 1e-9);
    assert.equal(ciede2000(a, a), 0);
  }
});

test("sRGB → Lab: white, black, mid grey and pure red", () => {
  const w = srgbToLab(255, 255, 255);
  assert.ok(Math.abs(w[0] - 100) < 1e-3 && Math.abs(w[1]) < 1e-3 && Math.abs(w[2]) < 1e-3);
  assert.deepEqual(srgbToLab(0, 0, 0), [0, 0, 0]);
  const g = srgbToLab(128, 128, 128);
  assert.ok(Math.abs(g[1]) < 1e-3 && Math.abs(g[2]) < 1e-3);
  const red = srgbToLab(255, 0, 0);
  // Standard sRGB D65 value for pure red: L* 53.2408, a* 80.0925, b* 67.2032
  assert.ok(Math.abs(red[0] - 53.2408) < 1e-3 && Math.abs(red[1] - 80.0925) < 1e-3 && Math.abs(red[2] - 67.2032) < 1e-3);
});

test("labToHex round-trips sRGB colours", () => {
  for (const hex of ["#6d0f1e", "#f8f8f6", "#0b5f8a", "#c9a227", "#151515"]) assert.equal(labToHex(hexToLab(hex)), hex);
});

/** RGBA buffer filled with colours in the given proportions. */
function pixels(parts: [string, number][], total = 10000): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(total * 4);
  let p = 0;
  for (const [hex, share] of parts) {
    const n = Math.round(total * share);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    for (let k = 0; k < n && p < total; k++, p++) buf.set([r, g, b, 255], p * 4);
  }
  return buf;
}

test("palette: measures colours and their coverage", () => {
  const pal = measurePalette(pixels([["#6d0f1e", 0.7], ["#c9a227", 0.3]]));
  assert.equal(pal.length, 2);
  assert.ok(Math.abs(pal[0].share - 0.7) < 0.02);
  assert.ok(ciede2000(pal[0].lab, hexToLab("#6d0f1e")) < 1);
  assert.equal(nearestColourName(pal[0].lab).name, "maroon");
  assert.equal(nearestColourName(pal[1].lab).name, "gold");
});

test("palette: transparent pixels are ignored; tiny clusters dropped; deterministic", () => {
  const buf = pixels([["#0b5f8a", 0.99], ["#ffffff", 0.01]]);
  for (let i = 0; i < 100; i++) buf[i * 4 + 3] = 0;
  const a = measurePalette(buf);
  const b = measurePalette(buf);
  assert.deepEqual(a, b);
  assert.equal(a.length, 1);
  assert.equal(nearestColourName(a[0].lab).name, "peacock blue");
  assert.deepEqual(measurePalette(new Uint8ClampedArray(0)), []);
});

test("crop sizing: longest side capped, never upscaled; rectangles clamped and normalised", () => {
  assert.deepEqual(fitWithin(2000, 1000, 768), { w: 768, h: 384, scale: 0.384 });
  assert.deepEqual(fitWithin(400, 300, 768), { w: 400, h: 300, scale: 1 });
  assert.deepEqual(clampRect({ x: 100, y: 100, w: -50, h: -50 }, 640, 480), { x: 50, y: 50, w: 50, h: 50 });
  assert.deepEqual(clampRect({ x: 600, y: 400, w: 500, h: 500 }, 640, 480), { x: 600, y: 400, w: 40, h: 80 });
  assert.deepEqual(clampRect({ x: 10, y: 10, w: 1, h: 1 }, 640, 480), { x: 10, y: 10, w: 8, h: 8 });
});

test("frame sampling times", () => {
  assert.deepEqual(frameTimes(3.5, 1), [0, 1, 2, 3]);
  assert.deepEqual(frameTimes(10, 1, 3), [0, 3, 6]);
  assert.deepEqual(frameTimes(0, 1), []);
});
