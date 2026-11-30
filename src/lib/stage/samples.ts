"use client";

/**
 * Sample inputs for the Web experience tab, so a judge without a saree photo
 * can still try it. Both go through exactly the same handler as a real drop:
 * they become a File and nothing downstream knows the difference.
 *
 * - Her sample photo is a real phone photo of a blue silk saree with a gold zari
 *   border (from the user's own saree image set), served from public/samples.
 * - His sample still is cut at runtime from a clip already in the published
 *   catalogue, at that entry's own bestSec — not a picture pasted into the page.
 */
import { appConfig } from "@/lib/config";
import { clipUrl } from "@/lib/pudavai/catalogue-store";
import { centrePixels, grabFrame, loadVideo } from "@/lib/vision/frames";
import { measurePalette } from "@/lib/vision/colour";
import { cropToJpeg, type CroppedImage } from "@/lib/vision/crop";
import type { CatalogueEntry, PaletteColour } from "@/lib/hybrid/types";

/** Override with NEXT_PUBLIC_SAMPLE_PHOTO to point at another file in /public. */
export const BUYER_SAMPLE_PHOTO = process.env.NEXT_PUBLIC_SAMPLE_PHOTO || "/samples/buyer-reference.jpg";

export async function fileFromUrl(url: string, name: string): Promise<File> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const blob = await res.blob();
  return new File([blob], name, { type: blob.type || "image/jpeg" });
}

/** A JPEG still of `entry`'s clip at its bestSec, as a File. */
export async function stillFromEntry(entry: CatalogueEntry): Promise<File> {
  const url = await clipUrl(entry.clipPath);
  if (!url) throw new Error(`No clip for ${entry.id}`);
  const video = await loadVideo(url);
  const canvas = await grabFrame(video, entry.bestSec, appConfig.pudavai.cropMaxPx);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  if (!blob) throw new Error("Could not encode the still.");
  const base = entry.clipPath.split("/").pop()?.replace(/\.\w+$/, "") ?? entry.id;
  return new File([blob], `${base}-${entry.bestSec}s.jpg`, { type: "image/jpeg" });
}

/**
 * Decodes a dropped image file and re-encodes it the same way the Buyer tab's
 * framer does (cropToJpeg, longest side NEXT_PUBLIC_CROP_MAX_PX), but framed
 * whole: the panel takes the photo as dropped. Read entirely in this browser.
 */
export async function readImageFile(file: File, maxPx = appConfig.pudavai.cropMaxPx): Promise<CroppedImage> {
  if (!file.type.startsWith("image/")) throw new Error(`${file.name} is not an image.`);
  const bitmap = await createImageBitmap(file);
  try {
    return await cropToJpeg(bitmap, bitmap.width, bitmap.height, { x: 0, y: 0, w: bitmap.width, h: bitmap.height }, maxPx);
  } finally {
    bitmap.close();
  }
}

/**
 * Palette of the CENTRE of a dropped image, so the floor, wall or table around a
 * saree does not decide its colour. Uses the same centre fraction the Admin tab
 * measures seller video frames with (appConfig.pudavai.paletteCropFraction,
 * NEXT_PUBLIC_PALETTE_CROP) and the same centrePixels(), so her photo, his
 * stills and the published catalogue are all measured one way.
 * The whole image is still what Gemini Nano sees; only the measurement is centred.
 */
export function centrePalette(crop: CroppedImage, fraction = appConfig.pudavai.paletteCropFraction): PaletteColour[] {
  const canvas = document.createElement("canvas");
  canvas.width = crop.width;
  canvas.height = crop.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D is not available.");
  ctx.putImageData(new ImageData(new Uint8ClampedArray(crop.pixels), crop.width, crop.height), 0, 0);
  return measurePalette(centrePixels(canvas, fraction));
}
