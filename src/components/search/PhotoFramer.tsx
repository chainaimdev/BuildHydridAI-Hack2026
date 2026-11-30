"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Crop, Film, ImagePlus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { appConfig } from "@/lib/config";
import { clampRect, cropToJpeg, type CroppedImage, type Rect } from "@/lib/vision/crop";
import { grabFrame, loadVideo } from "@/lib/vision/frames";

type Source = { url: string; w: number; h: number; name: string; fromVideo: boolean };

/**
 * Step 1: she adds a photo (or picks one frame from a short video) and drags a
 * frame over the saree. Everything happens in this browser; the crop is handed
 * to the parent, which only ever gives it to the on-device model.
 *
 * `initialFile` (optional) opens a photo the parent already has: one dropped onto
 * the Web experience chat, or its sample photo. Without it, as in the Buyer tab,
 * the framer behaves exactly as before. Re-mount it (a new `key`) for a new file.
 */
export function PhotoFramer({
  onCropped,
  initialFile,
}: {
  onCropped: (crop: CroppedImage, name: string) => void;
  initialFile?: File;
}) {
  const [source, setSource] = useState<Source | null>(null);
  const [video, setVideo] = useState<{ el: HTMLVideoElement; url: string; sec: number; name: string } | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);

  // Revoke object URLs when they are replaced.
  useEffect(() => () => void (source && URL.revokeObjectURL(source.url)), [source]);
  useEffect(() => () => void (video && URL.revokeObjectURL(video.url)), [video]);

  const showImage = async (url: string, name: string, fromVideo: boolean) => {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    setSource({ url, w, h, name, fromVideo });
    // Default frame: the centre 60%.
    setRect({ x: Math.round(w * 0.2), y: Math.round(h * 0.2), w: Math.round(w * 0.6), h: Math.round(h * 0.6) });
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setErr(null);
    setBusy(true);
    try {
      const url = URL.createObjectURL(file);
      if (file.type.startsWith("video/")) {
        const el = await loadVideo(url);
        setSource(null);
        setVideo({ el, url, sec: 0, name: file.name });
      } else if (file.type === "image/jpeg" || file.type === "image/png" || file.type === "image/webp") {
        setVideo(null);
        await showImage(url, file.name, false);
      } else {
        URL.revokeObjectURL(url);
        setErr("Please choose a JPEG, PNG or WebP photo, or a short video.");
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "This file could not be opened.");
    } finally {
      setBusy(false);
    }
  };

  // Open the parent's file once, after mount. Deferred so no state is set
  // synchronously inside the effect; the parent re-keys the framer for a new file.
  useEffect(() => {
    if (!initialFile) return;
    const t = setTimeout(() => void onFile(initialFile), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFile]);

  const useFrame = async () => {
    if (!video) return;
    setBusy(true);
    try {
      const canvas = await grabFrame(video.el, video.sec);
      const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Frame encoding failed."))), "image/png"));
      await showImage(URL.createObjectURL(blob), `${video.name} @ ${video.sec.toFixed(1)}s`, true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not read that frame.");
    } finally {
      setBusy(false);
    }
  };

  /** Pointer position in natural image pixels. */
  const toImage = (e: ReactPointerEvent) => {
    const el = imgRef.current;
    if (!el || !source) return { x: 0, y: 0 };
    const b = el.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(source.w, ((e.clientX - b.left) / b.width) * source.w)),
      y: Math.max(0, Math.min(source.h, ((e.clientY - b.top) / b.height) * source.h)),
    };
  };

  const confirm = async () => {
    if (!source || !rect || !imgRef.current) return;
    setBusy(true);
    try {
      const crop = await cropToJpeg(imgRef.current, source.w, source.h, rect, appConfig.pudavai.cropMaxPx);
      onCropped(crop, source.name);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Cropping failed.");
    } finally {
      setBusy(false);
    }
  };

  const r = rect && source ? clampRect(rect, source.w, source.h) : null;

  return (
    <div className="space-y-3">
      <label className="flex cursor-pointer items-center gap-3 rounded-card border border-dashed border-border bg-surface px-4 py-4 text-[13.5px] hover:bg-muted">
        <ImagePlus className="size-5 text-muted-foreground" />
        <span>
          <span className="font-medium">Add a photo of the saree</span>
          <span className="block text-[12.5px] text-muted-foreground">or a short video to pick one frame from. It stays on this device.</span>
        </span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
          className="sr-only"
          data-testid="photo-input"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
        {busy && <Loader2 className="ml-auto size-4 animate-spin" />}
      </label>

      {err && <p className="text-[13px] text-danger">{err}</p>}

      {video && !source && (
        <div className="space-y-2 rounded-card border border-border bg-surface p-3">
          <video src={video.url} className="max-h-72 w-full rounded-[9px] bg-black object-contain" muted controls={false} ref={(el) => { if (el && Math.abs(el.currentTime - video.sec) > 0.05) el.currentTime = video.sec; }} />
          <div className="flex items-center gap-3">
            <Film className="size-4 text-muted-foreground" />
            <input
              type="range"
              min={0}
              max={Math.max(0, video.el.duration || 0)}
              step={0.1}
              value={video.sec}
              onChange={(e) => setVideo({ ...video, sec: Number(e.target.value) })}
              className="flex-1"
              aria-label="Frame time"
            />
            <span className="w-14 font-mono text-[12.5px]">{video.sec.toFixed(1)}s</span>
            <Button size="sm" variant="outline" onClick={useFrame} disabled={busy}>
              Use this frame
            </Button>
          </div>
        </div>
      )}

      {source && r && (
        <div className="space-y-2">
          <p className="text-[12.5px] text-muted-foreground">Drag a frame over the saree. Only the framed part is used.</p>
          <div
            className="relative inline-block max-w-full touch-none select-none"
            onPointerDown={(e) => {
              (e.target as Element).setPointerCapture?.(e.pointerId);
              const p = toImage(e);
              drag.current = p;
              setRect({ x: p.x, y: p.y, w: 1, h: 1 });
            }}
            onPointerMove={(e) => {
              if (!drag.current) return;
              const p = toImage(e);
              setRect({ x: drag.current.x, y: drag.current.y, w: p.x - drag.current.x, h: p.y - drag.current.y });
            }}
            onPointerUp={() => (drag.current = null)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img ref={imgRef} src={source.url} alt="Your saree photo" className="block max-h-[420px] max-w-full rounded-[9px]" draggable={false} data-testid="framer-image" />
            <div
              className="pointer-events-none absolute border-2 border-primary bg-primary/10 shadow-[0_0_0_9999px_rgba(31,27,22,0.35)]"
              style={{
                left: `${(r.x / source.w) * 100}%`,
                top: `${(r.y / source.h) * 100}%`,
                width: `${(r.w / source.w) * 100}%`,
                height: `${(r.h / source.h) * 100}%`,
              }}
            />
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={confirm} disabled={busy} data-testid="use-frame">
              <Crop /> Use framed area
            </Button>
            <span className="font-mono text-[12px] text-muted-foreground">
              {r.w}×{r.h}px → longest side ≤ {appConfig.pudavai.cropMaxPx}px
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
