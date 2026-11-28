"use client";

import { SearchX } from "lucide-react";
import type { Ranking } from "@/lib/pudavai/matcher";
import { NO_GOOD_MATCH_BELOW } from "@/lib/pudavai/matcher";
import { labToHex } from "@/lib/vision/colour";
import { Badge, Card, CardBody } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { ClipPlayer } from "./ClipPlayer";

const FIELD_LABEL = { colours: "Colour", fabric: "Fabric", borderType: "Border", motifs: "Motifs", zari: "Zari" } as const;

/** Step 4: ranked sarees, each clip opening at its best second, with per-field scores. */
export function MatchList({ ranking, onChoose }: { ranking: Ranking; onChoose: (id: string) => void }) {
  if (ranking.results.length === 0)
    return (
      <Card data-testid="no-match">
        <CardBody className="flex items-center gap-3 text-[13.5px] text-muted-foreground">
          <SearchX className="size-5" /> The catalogue is empty. Index seller videos in the “Add a catalogue” tab, or publish an index.json.
        </CardBody>
      </Card>
    );

  return (
    <div className="space-y-3" data-testid="match-list">
      {ranking.noGoodMatch && (
        <p className="rounded-md border border-[#ecdcb8] bg-cloud-soft px-3 py-2 text-[13px] text-[#6a4610]" data-testid="no-good-match">
          No good match: the best score is below {Math.round(NO_GOOD_MATCH_BELOW * 100)}%. These are the closest sarees in the catalogue.
        </p>
      )}
      {ranking.results.map((r, i) => (
        <Card key={r.entry.id} data-testid="match">
          <CardBody className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <ClipPlayer clipPath={r.entry.clipPath} bestSec={r.bestSec} startSec={r.entry.startSec} endSec={r.entry.endSec} />
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[14px] font-semibold">
                    #{i + 1} · {r.entry.sellerName}
                  </p>
                  <p className="text-[12.5px] text-muted-foreground">
                    {r.entry.fabric} · {r.entry.borderType} border · zari {r.entry.zari}
                    {r.entry.motifs.length ? ` · ${r.entry.motifs.join(", ")}` : ""}
                  </p>
                </div>
                <Badge tone={r.score >= NO_GOOD_MATCH_BELOW ? "local" : "idle"}>
                  <span className="font-mono">{Math.round(r.score * 100)}%</span> match
                </Badge>
              </div>
              <div className="flex flex-wrap gap-1">
                {r.entry.palette.slice(0, 5).map((p, j) => (
                  <span key={j} title={`${Math.round(p.share * 100)}% of the frame`} className="h-4 rounded-sm border border-border" style={{ background: labToHex(p.lab), width: `${Math.max(10, p.share * 120)}px` }} />
                ))}
              </div>
              <ul className="space-y-1">
                {r.fields.map((f) => (
                  <li key={f.field} className="grid grid-cols-[64px_1fr_40px] items-center gap-2 text-[12.5px]" title={f.detail}>
                    <span className="text-muted-foreground">{FIELD_LABEL[f.field]}</span>
                    <span className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full bg-primary" style={{ width: `${f.score * 100}%` }} />
                    </span>
                    <span className="text-right font-mono">{Math.round(f.score * 100)}%</span>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between pt-1">
                <span className="font-mono text-[15px] font-semibold">₹{r.entry.priceInr.toLocaleString("en-IN")}</span>
                <Button size="sm" onClick={() => onChoose(r.entry.id)} data-testid="choose">
                  Choose this saree
                </Button>
              </div>
            </div>
          </CardBody>
        </Card>
      ))}
    </div>
  );
}
