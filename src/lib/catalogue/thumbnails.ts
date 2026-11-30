"use client";

import { useEffect, useState } from "react";
import type { CatalogueEntry } from "@/lib/hybrid/types";
import { clipUrl } from "@/lib/pudavai/catalogue-store";
import { grabFrame, loadVideo } from "@/lib/vision/frames";

/**
 * Thumbnails for catalogue entries, cut from the real clip at the entry's own
 * bestSec.
 *
 * The reference design shipped base64 stills pasted into the page. These are
 * taken from the actual MP4 in public/catalogue/clips (or the copy held in this
 * browser for a session entry), so a thumbnail is evidence of the clip analysis
 * rather than an illustration of it: if bestSec is wrong, the picture is wrong,
 * and you can see that.
 *
 * Decoding a video per entry is expensive, so both the video elements and the
 * finished object URLs are cached for the life of the page. They are
 * deliberately not revoked — a revoked URL would blank an <img> that is still
 * mounted, and the set is bounded by the size of the catalogue.
 */
const THUMB_WIDTH = 320;
const JPEG_QUALITY = 0.82;

const videos = new Map<string, Promise<HTMLVideoElement | null>>();
const thumbs = new Map<string, Promise<string | null>>();

function videoFor(clipPath: string): Promise<HTMLVideoElement | null> {
  let pending = videos.get(clipPath);
  if (!pending) {
    pending = (async () => {
      try {
        const url = await clipUrl(clipPath);
        return url ? await loadVideo(url) : null;
      } catch {
        // A missing or undecodable clip is not an error worth surfacing here;
        // the caller falls back to the measured palette instead.
        return null;
      }
    })();
    videos.set(clipPath, pending);
  }
  return pending;
}

/** Object URL of the frame at `entry.bestSec`, or null if the clip is unavailable. */
export function entryThumbnail(entry: CatalogueEntry): Promise<string | null> {
  let pending = thumbs.get(entry.id);
  if (!pending) {
    pending = (async () => {
      const el = await videoFor(entry.clipPath);
      if (!el) return null;
      try {
        const canvas = await grabFrame(el, entry.bestSec, THUMB_WIDTH);
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
        return blob ? URL.createObjectURL(blob) : null;
      } catch {
        return null;
      }
    })();
    thumbs.set(entry.id, pending);
  }
  return pending;
}

/**
 * id -> thumbnail URL, filled in as frames decode.
 *
 * Pass a memoised array: the effect re-runs on identity change, and while that
 * is cheap (everything is cached) a fresh array every render is wasteful.
 */
export function useEntryThumbnails(entries: CatalogueEntry[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    for (const entry of entries) {
      void entryThumbnail(entry).then((url) => {
        if (cancelled || !url) return;
        setUrls((prev) => (prev[entry.id] === url ? prev : { ...prev, [entry.id]: url }));
      });
    }
    return () => {
      cancelled = true;
    };
  }, [entries]);

  return urls;
}
