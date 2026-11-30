"use client";

import { Cpu, Download, Loader2 } from "lucide-react";
import { useHybrid } from "@/state/hybrid-store";
import { Badge, Progress } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";

/** Whether private mode (Gemini Nano) is ready, with the user-click download. */
export function ModelStatus() {
  const h = useHybrid();
  const label = { ready: "Ready", downloading: "Downloading", downloadable: "Not downloaded", unavailable: "Not available" }[h.nano];
  return (
    <div
      className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface px-4 py-3"
      data-testid="model-status"
      data-nano={h.nano}
    >
      <Cpu className="size-4 text-muted-foreground" />
      <span className="text-[13.5px] font-medium">Private mode · Gemini Nano on this device</span>
      <Badge tone={h.nano === "ready" ? "local" : h.nano === "unavailable" ? "danger" : "cloud"} dot>
        {label}
      </Badge>
      {h.nano === "downloadable" && (
        <Button size="sm" variant="outline" onClick={h.downloadModel}>
          <Download /> Download model
        </Button>
      )}
      {h.nano === "downloading" && (
        <div className="flex min-w-48 flex-1 items-center gap-2 text-[12.5px] text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" />
          <Progress value={Math.round((h.downloadProgress ?? 0) * 100)} className="flex-1" />
          <span className="font-mono">{Math.round((h.downloadProgress ?? 0) * 100)}%</span>
        </div>
      )}
      {h.nano === "unavailable" && (
        <span className="text-[12.5px] text-muted-foreground">
          This machine can&apos;t run it (desktop Chrome 139+ with the Prompt API flag). You can still search: pick the chips yourself — nothing
          is sent.
        </span>
      )}
    </div>
  );
}
