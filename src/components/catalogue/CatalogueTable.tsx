"use client";

import type { CatalogueEntry } from "@/lib/hybrid/types";
import { labToHex } from "@/lib/vision/colour";
import { useEntryThumbnails } from "@/lib/catalogue/thumbnails";
import { Badge } from "@/components/ui/primitives";

const clipName = (path: string) => path.split("/").pop() ?? path;

/**
 * The seller's catalogue: every entry a shopper's device can match against.
 *
 * Read-only on purpose. The design put an "Edit" button on each row, but there
 * is no edit path for an entry once it is saved — labels are corrected in the
 * indexing flow (IndexPreview) before saving, and removing a session entry is
 * PublishBar's job. A button that did nothing would be worse than no button, so
 * the slot shows where the entry came from instead.
 */
export function CatalogueTable({ entries }: { entries: CatalogueEntry[] }) {
  const thumbs = useEntryThumbnails(entries);

  if (entries.length === 0) {
    return (
      <p className="px-5 py-8 text-center text-[13px] text-muted-foreground">
        No entries yet. Index a clip and its sarees appear here, ready for every shopper&apos;s device to match against.
      </p>
    );
  }

  return (
    <div className="px-5">
      {entries.map((e) => (
        <div
          key={e.id}
          className="grid grid-cols-[52px_minmax(130px,1.5fr)_0.7fr_60px] items-center gap-3 border-b border-border py-3 text-[11px] last:border-0 sm:grid-cols-[52px_minmax(130px,1.5fr)_0.8fr_0.8fr_0.7fr_72px]"
        >
          <span className="h-[60px] w-[52px] overflow-hidden rounded-[9px] bg-muted">
            {thumbs[e.id] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={thumbs[e.id]} alt={`${e.colours.map((c) => c.name).join(", ")} ${e.fabric} saree at ${e.bestSec}s`} className="block size-full object-cover" />
            ) : (
              // Until the frame decodes (or if the clip is missing), the measured
              // palette stands in — it is the same evidence, without the picture.
              <span className="flex size-full flex-col" aria-hidden>
                {e.palette.slice(0, 4).map((p, i) => (
                  <span key={i} className="flex-1" style={{ background: labToHex(p.lab) }} />
                ))}
              </span>
            )}
          </span>

          <div className="min-w-0">
            <b className="block text-[12px] font-semibold">{e.colours.map((c) => c.name).join(" · ")}</b>
            <span className="text-muted-foreground">
              {e.fabric} · {e.borderType} border{e.motifs.length ? ` · ${e.motifs.join(", ")}` : ""}
            </span>
          </div>

          <span className="font-mono text-muted-foreground">₹{e.priceInr.toLocaleString("en-IN")}</span>

          <span className="hidden font-mono text-muted-foreground sm:inline">
            {clipName(e.clipPath)} · {e.startSec}–{e.endSec}s
          </span>

          <span className="hidden sm:inline">
            <span className="whitespace-nowrap rounded-full bg-local-soft px-2 py-1 text-[9px] font-semibold text-local-ink">
              best at {e.bestSec}s
            </span>
          </span>

          <Badge tone={e.source === "cloud" ? "cloud" : "primary"} className="justify-self-end text-[9.5px]">
            {e.source === "cloud" ? "cloud" : e.source === "operator" ? "checked" : "on-device"}
          </Badge>
        </div>
      ))}
    </div>
  );
}
