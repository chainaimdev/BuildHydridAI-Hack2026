"use client";

import { FileVideo, Loader2 } from "lucide-react";
import { useState } from "react";
import { appConfig } from "@/lib/config";
import { formatBytes } from "@/lib/pudavai/gate";
import { loadVideo } from "@/lib/vision/frames";
import { FieldLabel, inputClass } from "@/components/ui/primitives";

export interface DroppedVideo {
  file: File;
  url: string;
  durationSec: number;
  width: number;
  height: number;
}

/** Operator drops a seller's MP4. Checks type and the inline size limit before anything is sent. */
export function VideoDrop({
  video,
  onVideo,
  sellerName,
  priceInr,
  onMeta,
}: {
  video: DroppedVideo | null;
  onVideo: (v: DroppedVideo | null) => void;
  sellerName: string;
  priceInr: string;
  onMeta: (m: { sellerName?: string; priceInr?: string }) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const limit = appConfig.pudavai.maxVideoBytes;

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setErr(null);
    if (file.type !== "video/mp4") return setErr(`Please choose an MP4 video (this is ${file.type || "an unknown type"}).`);
    if (file.size > limit)
      return setErr(`This video is ${formatBytes(file.size)}; the limit for sending it inline is ${formatBytes(limit)} (Firebase's total request limit is 20 MB). Compress or shorten it.`);
    setBusy(true);
    try {
      const url = URL.createObjectURL(file);
      const el = await loadVideo(url);
      if (video) URL.revokeObjectURL(video.url);
      onVideo({ file, url, durationSec: el.duration, width: el.videoWidth, height: el.videoHeight });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "This video could not be opened.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <label className="flex cursor-pointer items-center gap-3 rounded-card border border-dashed border-border bg-surface px-4 py-4 text-[13.5px] hover:bg-muted">
        <FileVideo className="size-5 text-muted-foreground" />
        <span>
          <span className="font-medium">{video ? video.file.name : "Drop a seller video (MP4)"}</span>
          <span className="block text-[12.5px] text-muted-foreground">
            {video
              ? `${formatBytes(video.file.size)} · ${video.durationSec.toFixed(1)} s · ${video.width}×${video.height}`
              : `Public seller video, up to ${formatBytes(limit)}. It is sent to cloud Gemini for indexing.`}
          </span>
        </span>
        <input type="file" accept="video/mp4" className="sr-only" data-testid="video-input" onChange={(e) => onFile(e.target.files?.[0])} />
        {busy && <Loader2 className="ml-auto size-4 animate-spin" />}
      </label>
      {err && <p className="text-[13px] text-danger">{err}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <FieldLabel htmlFor="seller">Seller name</FieldLabel>
          <input id="seller" className={inputClass} value={sellerName} onChange={(e) => onMeta({ sellerName: e.target.value })} placeholder="e.g. Kanchi Weavers Co-op" />
        </div>
        <div className="space-y-1.5">
          <FieldLabel htmlFor="price">Price per saree (₹)</FieldLabel>
          <input id="price" type="number" min={0} className={inputClass} value={priceInr} onChange={(e) => onMeta({ priceInr: e.target.value })} placeholder="e.g. 8500" />
        </div>
      </div>
    </div>
  );
}
