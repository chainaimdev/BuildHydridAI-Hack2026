"use client";

import type { CatalogueEntry } from "@/lib/hybrid/types";
import { useHybrid } from "@/state/hybrid-store";
import { SEARCH_MODULE_ID } from "@/lib/pudavai/gate";
import { Card, CardBody } from "@/components/ui/primitives";

/**
 * Three counts, all real.
 *
 * "Cloud calls used" comes from the session call log, not a click counter: the
 * reference design incremented a number whenever the Index button was pressed,
 * which would have reported calls that never happened. Anything not from the
 * buyer's search module is an operator-side call (see TraceReadout for why the
 * split is by that id).
 */
export function SellerKpis({ entries }: { entries: CatalogueEntry[] }) {
  const h = useHybrid();
  const clips = new Set(entries.map((e) => e.clipPath)).size;
  const cloudCalls = h.callLog.filter((c) => c.moduleId !== SEARCH_MODULE_ID).length;

  return (
    <div className="mb-4 grid grid-cols-3 gap-3">
      <Kpi label="Catalogue entries" value={entries.length} />
      <Kpi label="Source clips" value={clips} />
      <Kpi label="Cloud calls this session" value={cloudCalls} />
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardBody className="py-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{label}</p>
        <strong className="mt-1 block font-display text-[24px] font-semibold tabular-nums">{value}</strong>
      </CardBody>
    </Card>
  );
}
