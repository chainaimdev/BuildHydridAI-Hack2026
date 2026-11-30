"use client";

import { Trash2 } from "lucide-react";
import type { CatalogueEntry } from "@/lib/hybrid/types";
import { BORDER_TYPES, COLOUR_NAMES, COLOUR_ROLES, FABRICS, MAX_MOTIFS, MOTIFS, ZARI, type ColourName, type ColourRole } from "@/lib/pudavai/vocabulary";
import { labToHex } from "@/lib/vision/colour";
import { Badge, Card, CardBody, Chip, FieldLabel } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";

const sel = "h-8 rounded-[9px] border border-border bg-surface px-2 text-[13px]";

/** Check and fix labels before saving. Every value is chosen from the same lists as the wish. */
export function IndexPreview({
  entries,
  onChange,
  frames,
}: {
  entries: CatalogueEntry[];
  onChange: (entries: CatalogueEntry[]) => void;
  /** Thumbnail (object URL) of the frame at bestSec, per entry id. */
  frames: Record<string, string>;
}) {
  const patch = (i: number, p: Partial<CatalogueEntry>) =>
    onChange(entries.map((e, j) => (j === i ? { ...e, ...p, source: e.source === "cloud" && Object.keys(p).some((k) => k !== "priceInr") ? "operator" : e.source } : e)));

  return (
    <div className="space-y-3" data-testid="index-preview">
      {entries.map((e, i) => (
        <Card key={e.id}>
          <CardBody className="grid gap-4 md:grid-cols-[200px_1fr]">
            <div className="space-y-2">
              {frames[e.id] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={frames[e.id]} alt={`Frame at ${e.bestSec}s`} className="w-full rounded-[9px] border border-border" />
              ) : (
                <div className="aspect-video w-full rounded-[9px] bg-muted" />
              )}
              <div className="flex flex-wrap gap-1">
                {e.palette.map((p, j) => (
                  <span key={j} title={`${Math.round(p.share * 100)}%`} className="h-3.5 rounded-sm border border-border" style={{ background: labToHex(p.lab), width: `${Math.max(8, p.share * 100)}px` }} />
                ))}
              </div>
              <p className="text-[11.5px] text-muted-foreground">Palette measured by code on the frame at bestSec (centre 60%).</p>
            </div>
            <div className="space-y-3 text-[13px]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[12px]">{e.id}</span>
                <Badge tone={e.source === "cloud" ? "cloud" : "primary"}>{e.source === "cloud" ? "from cloud Gemini" : "checked by operator"}</Badge>
                <Button size="icon" variant="ghost" className="ml-auto" aria-label="Remove saree" onClick={() => onChange(entries.filter((_, j) => j !== i))}>
                  <Trash2 />
                </Button>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                {(["startSec", "bestSec", "endSec"] as const).map((k) => (
                  <label key={k} className="space-y-1">
                    <FieldLabel>{k}</FieldLabel>
                    <input
                      type="number"
                      step={0.1}
                      min={0}
                      value={e[k]}
                      onChange={(ev) => patch(i, { [k]: Math.max(0, Number(ev.target.value)) } as Partial<CatalogueEntry>)}
                      className={sel + " w-24 font-mono"}
                    />
                  </label>
                ))}
                <label className="space-y-1">
                  <FieldLabel>Price ₹</FieldLabel>
                  <input type="number" min={0} value={e.priceInr} onChange={(ev) => patch(i, { priceInr: Math.max(0, Number(ev.target.value)) })} className={sel + " w-28 font-mono"} />
                </label>
              </div>
              {!(e.startSec <= e.bestSec && e.bestSec <= e.endSec) && <p className="text-[12.5px] text-danger">startSec ≤ bestSec ≤ endSec is required.</p>}
              <div className="flex flex-wrap gap-3">
                {(
                  [
                    ["fabric", FABRICS],
                    ["borderType", BORDER_TYPES],
                    ["zari", ZARI],
                  ] as const
                ).map(([k, list]) => (
                  <label key={k} className="space-y-1">
                    <FieldLabel>{k}</FieldLabel>
                    <select value={e[k]} onChange={(ev) => patch(i, { [k]: ev.target.value } as Partial<CatalogueEntry>)} className={sel}>
                      {list.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <div className="space-y-1">
                <FieldLabel>Colours</FieldLabel>
                <div className="flex flex-wrap gap-2">
                  {e.colours.map((c, j) => (
                    <span key={j} className="flex items-center gap-1">
                      <select
                        value={c.role}
                        aria-label="Colour role"
                        className={sel}
                        onChange={(ev) => patch(i, { colours: e.colours.map((x, y) => (y === j ? { ...x, role: ev.target.value as ColourRole } : x)) })}
                      >
                        {COLOUR_ROLES.map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                      <select
                        value={c.name}
                        aria-label="Colour name"
                        className={sel}
                        onChange={(ev) => patch(i, { colours: e.colours.map((x, y) => (y === j ? { ...x, name: ev.target.value as ColourName } : x)) })}
                      >
                        {COLOUR_NAMES.map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                      <Button size="icon" variant="ghost" aria-label="Remove colour" onClick={() => patch(i, { colours: e.colours.filter((_, y) => y !== j) })}>
                        <Trash2 />
                      </Button>
                    </span>
                  ))}
                  {e.colours.length < 3 && (
                    <Button size="sm" variant="outline" onClick={() => patch(i, { colours: [...e.colours, { role: "body", name: "red" }] })}>
                      Add colour
                    </Button>
                  )}
                </div>
              </div>
              <div className="space-y-1">
                <FieldLabel>Motifs (up to {MAX_MOTIFS})</FieldLabel>
                <div className="flex flex-wrap gap-1.5">
                  {MOTIFS.map((m) => {
                    const on = e.motifs.includes(m);
                    return (
                      <Chip
                        key={m}
                        active={on}
                        onClick={() => patch(i, { motifs: on ? e.motifs.filter((x) => x !== m) : e.motifs.length < MAX_MOTIFS ? [...e.motifs, m] : e.motifs })}
                      >
                        {m}
                      </Chip>
                    );
                  })}
                </div>
              </div>
            </div>
          </CardBody>
        </Card>
      ))}
    </div>
  );
}
