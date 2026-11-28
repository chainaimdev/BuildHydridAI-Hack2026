"use client";

import { Cloud, Cpu, Timer, Upload } from "lucide-react";
import type { RunResult } from "@/lib/hybrid/types";
import { Badge } from "@/components/ui/primitives";
import { formatBytes } from "@/lib/pudavai/gate";

/**
 * The stamp shows where the work actually ran — from the SDK's reported
 * inferenceSource on the response, never from the mode that was requested
 * (Design V3.1 privacy rule 4).
 */
export function Stamp({ result, className }: { result: RunResult; className?: string }) {
  const local = result.source === "on_device";
  return (
    <div className={className} data-testid="stamp" data-source={result.source}>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone={local ? "local" : "cloud"} dot>
          {local ? <Cpu className="size-3" /> : <Cloud className="size-3" />}
          {local ? "Made on this device" : "Made in the cloud"}
        </Badge>
        <Badge tone="idle">
          <Timer className="size-3" />
          <span className="font-mono">{result.latencyMs} ms</span>
        </Badge>
        <Badge tone={result.bytesOut ? "cloud" : "local"}>
          <Upload className="size-3" />
          <span className="font-mono">{formatBytes(result.bytesOut ?? 0)}</span> sent
        </Badge>
        {result.valid === false && <Badge tone="danger">Output did not fit the lists</Badge>}
        {result.mock && <Badge tone="idle">Mock output</Badge>}
      </div>
      {!result.mock && (
        <p className="mt-1 text-[11.5px] text-muted-foreground">
          SDK reported <span className="font-mono">inferenceSource = {result.source}</span>
        </p>
      )}
    </div>
  );
}
