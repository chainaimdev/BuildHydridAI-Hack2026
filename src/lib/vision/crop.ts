/**
 * Framed rectangle → JPEG (Design V3.1 §6). Runs in her browser; the JPEG it
 * makes is only ever handed to the on-device model.
 *
 * fitWithin / clampRect are pure and tested; cropToJpeg needs a DOM canvas.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Scale (w, h) so the longest side is at most maxPx (never upscales). */
export function fitWithin(w: number, h: number, maxPx: number): { w: number; h: number; scale: number } {
  const longest = Math.max(w, h);
  const scale = longest > maxPx ? maxPx / longest : 1;
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)), scale };
}

/** Clamp a rectangle to the image and give it a minimum size; normalises negative width/height. */
export function clampRect(r: Rect, imgW: number, imgH: number, minSize = 8): Rect {
  let x = r.w < 0 ? r.x + r.w : r.x;
  let y = r.h < 0 ? r.y + r.h : r.y;
  let w = Math.abs(r.w);
  let h = Math.abs(r.h);
  x = Math.max(0, Math.min(x, imgW - 1));
  y = Math.max(0, Math.min(y, imgH - 1));
  w = Math.max(Math.min(minSize, imgW - x), Math.min(w, imgW - x));
  h = Math.max(Math.min(minSize, imgH - y), Math.min(h, imgH - y));
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}

export interface CroppedImage {
  mimeType: "image/jpeg";
  base64: string;
  bytes: number;
  width: number;
  height: number;
  /** Object URL for showing the crop on screen (revoke when done). */
  url: string;
  /** Pixels of the crop, for measuring the palette locally. */
  pixels: Uint8ClampedArray;
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < buf.length; i += CHUNK) bin += String.fromCharCode(...buf.subarray(i, i + CHUNK));
  return btoa(bin);
}

/** Re-encodes an existing crop at a smaller size (used once when the on-device model reports too many tokens). */
export async function shrinkJpeg(crop: CroppedImage, factor = 0.5): Promise<CroppedImage> {
  const img = new Image();
  img.src = crop.url;
  await img.decode();
  const maxPx = Math.max(64, Math.round(Math.max(crop.width, crop.height) * factor));
  return cropToJpeg(img, img.naturalWidth, img.naturalHeight, { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight }, maxPx);
}

/** Draws `rect` of `source` onto a canvas no larger than maxPx and encodes it as JPEG. */
export async function cropToJpeg(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  rect: Rect,
  maxPx: number,
  quality = 0.9,
): Promise<CroppedImage> {
  const r = clampRect(rect, srcW, srcH);
  const size = fitWithin(r.w, r.h, maxPx);
  const canvas = document.createElement("canvas");
  canvas.width = size.w;
  canvas.height = size.h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D is not available.");
  ctx.drawImage(source, r.x, r.y, r.w, r.h, 0, 0, size.w, size.h);
  const pixels = ctx.getImageData(0, 0, size.w, size.h).data;
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("JPEG encoding failed."))), "image/jpeg", quality),
  );
  return {
    mimeType: "image/jpeg",
    base64: await blobToBase64(blob),
    bytes: blob.size,
    width: size.w,
    height: size.h,
    url: URL.createObjectURL(blob),
    pixels,
  };
}
