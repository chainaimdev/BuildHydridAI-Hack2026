/**
 * Video → still frames, in the browser (HTMLVideoElement + canvas).
 * Used to pick her frame from a short video, and to measure the palette of a
 * catalogue entry on the frame at bestSec.
 *
 * frameTimes is pure and tested; the rest needs a DOM.
 */

/** Sample times from 0 to duration every stepSec, at most maxFrames (evenly thinned). */
export function frameTimes(durationSec: number, stepSec: number, maxFrames = Infinity): number[] {
  if (!(durationSec > 0) || !(stepSec > 0)) return [];
  const all: number[] = [];
  for (let t = 0; t < durationSec; t += stepSec) all.push(Math.round(t * 1000) / 1000);
  if (all.length <= maxFrames) return all;
  const out: number[] = [];
  for (let i = 0; i < maxFrames; i++) out.push(all[Math.floor((i * all.length) / maxFrames)]);
  return out;
}

/** Loads a video (object URL or path) and resolves once its metadata and first frame are ready. */
export function loadVideo(src: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.preload = "auto";
    v.muted = true;
    v.playsInline = true;
    v.crossOrigin = "anonymous";
    const fail = () => reject(new Error("This video could not be opened in the browser."));
    v.addEventListener("loadeddata", () => resolve(v), { once: true });
    v.addEventListener("error", fail, { once: true });
    v.src = src;
    v.load();
  });
}

/** Seeks to `sec` (clamped) and resolves after the frame is decoded. */
export function seekTo(video: HTMLVideoElement, sec: number): Promise<void> {
  const target = Math.max(0, Math.min(sec, Math.max(0, (video.duration || 0) - 0.05)));
  if (Math.abs(video.currentTime - target) < 0.01 && video.readyState >= 2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const done = () => {
      video.removeEventListener("error", err);
      resolve();
    };
    const err = () => {
      video.removeEventListener("seeked", done);
      reject(new Error("Could not seek in this video."));
    };
    video.addEventListener("seeked", done, { once: true });
    video.addEventListener("error", err, { once: true });
    video.currentTime = target;
  });
}

/** Draws the frame at `sec` onto a new canvas (longest side ≤ maxPx when given). */
export async function grabFrame(video: HTMLVideoElement, sec: number, maxPx?: number): Promise<HTMLCanvasElement> {
  await seekTo(video, sec);
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h) throw new Error("The video has no picture to read.");
  const scale = maxPx && Math.max(w, h) > maxPx ? maxPx / Math.max(w, h) : 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D is not available.");
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** RGBA pixels of a canvas. */
export function canvasPixels(canvas: HTMLCanvasElement): Uint8ClampedArray {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D is not available.");
  return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
}

/** Centre region of a frame (the saree usually fills the middle of a seller clip). */
/**
 * Centre crop of a frame, to keep the background out of the measured palette.
 *
 * The fraction is a real trade-off and was measured on the three published
 * clips (eval/results.md §2c): too tight and the zari borders — which sit at
 * the edges of a saree laid flat — are cropped away entirely, so a gold border
 * cannot be matched at all; too loose and the cloth the saree is lying on
 * becomes a palette colour in its own right and can match a wish falsely.
 *
 * 0.8 was the best of 0.6 / 0.7 / 0.8 / 0.9 / 1.0: it is the first fraction
 * where gold clears the 4% border share threshold in MIN_SHARE, and widening
 * further buys nothing while adding background.
 */
export function centrePixels(canvas: HTMLCanvasElement, fraction = 0.8): Uint8ClampedArray {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D is not available.");
  const w = Math.max(1, Math.round(canvas.width * fraction));
  const h = Math.max(1, Math.round(canvas.height * fraction));
  return ctx.getImageData(Math.round((canvas.width - w) / 2), Math.round((canvas.height - h) / 2), w, h).data;
}
