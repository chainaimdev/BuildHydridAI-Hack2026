"use client";

import { useMemo } from "react";
import { SearchX } from "lucide-react";
import type { Ranking } from "@/lib/pudavai/matcher";
import { NO_GOOD_MATCH_BELOW } from "@/lib/pudavai/matcher";
import { labToHex } from "@/lib/vision/colour";
import { useEntryThumbnails } from "@/lib/catalogue/thumbnails";
import { ClipPlayer } from "./ClipPlayer";
import { cn } from "@/lib/utils";

const FIELD_LABEL = { colours: "Colour", fabric: "Fabric", borderType: "Border", motifs: "Motifs", zari: "Zari" } as const;

/**
 * Step 4: ranked sarees.
 *
 * Each row is one choose action, so the row itself is the button. The evidence —
 * per-field scores and the clip opening at its best second — sits in a details
 * element BESIDE the button rather than inside it: nesting interactive elements
 * inside a button is invalid, and the clip is worth keeping.
 *
 * The thumbnail is the frame at bestSec, cut from the real clip.
 */
export function MatchList({ ranking, onChoose }: { ranking: Ranking; onChoose: (id: string) => void }) {
  const entries = useMemo(() => ranking.results.map((r) => r.entry), [ranking]);
  const thumbs = useEntryThumbnails(entries);

  if (ranking.results.length === 0)
    return (
      <div data-testid="no-match" className="flex items-center gap-3 px-5 py-8 text-[13px] text-muted-foreground">
        <SearchX className="size-5 shrink-0" /> The catalogue is empty. Index a seller video in the Seller tab, or publish an index.json.
      </div>
    );

  return (
    <div data-testid="match-list">
      {ranking.noGoodMatch && (
        <p
          data-testid="no-good-match"
          className="mx-5 my-3 rounded-[9px] border border-cloud-border bg-cloud-soft px-3 py-2 text-[12.5px] text-cloud-ink"
        >
          No good match: the best score is below {Math.round(NO_GOOD_MATCH_BELOW * 100)}%. These are the closest sarees in the catalogue.
        </p>
      )}

      {ranking.results.map((r, i) => {
        const pct = Math.round(r.score * 100);
        return (
          <div key={r.entry.id} data-testid="match" className="border-b border-border last:border-0">
            <button
              type="button"
              data-testid="choose"
              onClick={() => onChoose(r.entry.id)}
              style={{ animationDelay: `${i * 70}ms` }}
              className="grid w-full animate-match-in grid-cols-[76px_1fr_auto] items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-accent-soft"
            >
              <span className="relative block h-[84px] w-[76px] overflow-hidden rounded-[10px] bg-muted">
                {thumbs[r.entry.id] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumbs[r.entry.id]} alt="" className="block size-full object-cover" />
                ) : (
                  <span className="flex size-full flex-col" aria-hidden>
                    {r.entry.palette.slice(0, 4).map((p, j) => (
                      <span key={j} className="flex-1" style={{ background: labToHex(p.lab) }} />
                    ))}
                  </span>
                )}
                <span className="absolute inset-x-[3px] bottom-[3px] rounded-[4px] bg-black/60 py-px text-center font-mono text-[8.5px] font-semibold text-white">
                  ▶ {r.entry.bestSec}s
                </span>
              </span>

              <span className="min-w-0">
                <span className="block font-display text-[12.5px] font-semibold">{r.entry.colours.map((c) => c.name).join(" · ")}</span>
                <span className="mb-1.5 mt-1 block text-[10px] text-muted-foreground">
                  {r.entry.sellerName} · <span className="font-mono">₹{r.entry.priceInr.toLocaleString("en-IN")}</span>
                </span>
                <span className="flex flex-wrap gap-1.5">
                  {[r.entry.fabric, `${r.entry.borderType} border`, ...r.entry.motifs].map((t) => (
                    <span key={t} className="rounded-full bg-muted px-2 py-1 text-[9px] text-muted-foreground">
                      {t}
                    </span>
                  ))}
                </span>
              </span>

              <span className="min-w-[60px] text-right">
                <strong className={cn("block font-display text-[23px] font-semibold leading-none", r.score >= NO_GOOD_MATCH_BELOW ? "text-primary" : "text-muted-foreground")}>
                  {pct}%
                </strong>
                <small className="text-[9px] text-muted-foreground">match</small>
                <span className="mt-1.5 block h-1 rounded-full bg-subtle-hover">
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                </span>
              </span>
            </button>

            <details className="px-4 pb-3.5">
              <summary className="cursor-pointer text-[10.5px] font-semibold text-muted-foreground hover:text-foreground">
                Why this score, and the clip at {r.entry.bestSec}s
              </summary>
              <div className="mt-2.5 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <ClipPlayer clipPath={r.entry.clipPath} bestSec={r.bestSec} startSec={r.entry.startSec} endSec={r.entry.endSec} />
                <div className="space-y-2">
                  <ul className="space-y-1">
                    {r.fields.map((f) => (
                      <li key={f.field} className="grid grid-cols-[64px_1fr_40px] items-center gap-2 text-[11.5px]" title={f.detail}>
                        <span className="text-muted-foreground">{FIELD_LABEL[f.field]}</span>
                        <span className="h-1.5 overflow-hidden rounded-full bg-subtle-hover">
                          <span className="block h-full bg-primary" style={{ width: `${f.score * 100}%` }} />
                        </span>
                        <span className="text-right font-mono">{Math.round(f.score * 100)}%</span>
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap gap-1">
                    {r.entry.palette.slice(0, 5).map((p, j) => (
                      <span
                        key={j}
                        title={`${Math.round(p.share * 100)}% of the frame`}
                        className="h-4 rounded-sm border border-border"
                        style={{ background: labToHex(p.lab), width: `${Math.max(10, p.share * 120)}px` }}
                      />
                    ))}
                  </div>
                  <p className="text-[10px] text-muted-foreground">Palette measured by code on the frame at {r.entry.bestSec}s.</p>
                </div>
              </div>
            </details>
          </div>
        );
      })}
    </div>
  );
}
