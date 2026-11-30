"use client";

import { useEffect, useRef, useState } from "react";
import { clipUrl } from "@/lib/pudavai/catalogue-store";

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Seller clip that opens at the saree's best second. Clips are public catalogue files (or kept in this browser). */
export function ClipPlayer({ clipPath, bestSec, startSec, endSec }: { clipPath: string; bestSec: number; startSec: number; endSec: number }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let revoke: string | null = null;
    let cancelled = false;
    clipUrl(clipPath).then((u) => {
      if (cancelled) return;
      if (!u) setMissing(true);
      else {
        if (u.startsWith("blob:")) revoke = u;
        setSrc(u);
      }
    });
    return () => {
      cancelled = true;
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [clipPath]);

  if (missing) return <p className="text-[12.5px] text-danger">This clip is not available in this browser.</p>;
  if (!src) return <div className="aspect-video w-full animate-pulse rounded-[9px] bg-muted" />;
  return (
    <div className="space-y-1">
      <video
        ref={ref}
        src={src}
        controls
        muted
        playsInline
        preload="metadata"
        className="aspect-video w-full rounded-[9px] bg-black object-contain"
        onLoadedMetadata={(e) => {
          e.currentTarget.currentTime = bestSec;
        }}
      />
      <p className="text-[11.5px] text-muted-foreground">
        Opens at <span className="font-mono">{mmss(bestSec)}</span> (clearest view) · shown {mmss(startSec)}–{mmss(endSec)}
      </p>
    </div>
  );
}
