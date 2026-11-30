"use client";

import { AlertCircle, Cloud, Cpu, Loader2, Lock, ShieldCheck, Timer, X } from "lucide-react";
import { useHybrid } from "@/state/hybrid-store";
import { Badge, Card, CardBody } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import type { RunResult } from "@/lib/hybrid/types";
import { ENGINE_CLOUD, ENGINE_LOCAL } from "@/components/shell/engine";

/** Local / Cloud badge for a result, plus latency and privacy chips. */
export function EngineBadges({ r, compact = false }: { r: RunResult; compact?: boolean }) {
  const local = r.source === "on_device";
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Badge tone={local ? "local" : "cloud"} dot>
        {local ? <Cpu className="size-3" /> : <Cloud className="size-3" />}
        {local ? (compact ? "Local" : ENGINE_LOCAL) : compact ? "Cloud" : ENGINE_CLOUD}
        {r.isFallback && " · fallback"}
      </Badge>
      <Badge tone="idle">
        <Timer className="size-3" />
        <span className="font-mono">{r.latencyMs} ms</span>
      </Badge>
      {local ? (
        <Badge tone="primary">
          <Lock className="size-3" /> Stayed on device
        </Badge>
      ) : (
        <Badge tone="primary">
          <ShieldCheck className="size-3" />
          {r.redaction?.total ? `${r.redaction.total} field${r.redaction.total > 1 ? "s" : ""} redacted` : "Nothing personal sent"}
        </Badge>
      )}
      {r.mock && !compact && <Badge tone="idle">Mock output</Badge>}
    </div>
  );
}

/** Running / error state for one AI step (by purpose). */
export function RunNotice({ purpose }: { purpose: string }) {
  const h = useHybrid();
  if (h.running === purpose) {
    const d = h.lastRequest?.decision;
    return (
      <Card>
        <CardBody className="flex items-center gap-3 py-4 text-[13.5px] text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          {d?.waitsForDownload
            ? "Waiting for Gemini Nano to finish downloading…"
            : d?.source === "on_device"
              ? "Working on this device with Gemini Nano…"
              : "Asking Cloud Gemini via Firebase AI Logic (redacted request)…"}
        </CardBody>
      </Card>
    );
  }
  if (h.error && h.error.purpose === purpose) {
    const sug = h.error.suggestion;
    return (
      <Card className="border-danger-border">
        <CardBody className="flex items-start gap-3 py-3.5">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger" />
          <div className="flex-1 space-y-2">
            <p className="text-[13.5px] font-medium">{h.error.code === "needs_permission" ? "Stayed on device" : "Couldn't finish this step"}</p>
            <p className="text-[13px] text-muted-foreground">{h.error.message}</p>
            {sug && (
              <Button size="sm" variant="outline" onClick={() => h.setToggle(sug)}>
                Switch to {sug[0].toUpperCase() + sug.slice(1)}
              </Button>
            )}
          </div>
          <Button variant="ghost" size="icon" aria-label="Dismiss" onClick={h.clearError}>
            <X />
          </Button>
        </CardBody>
      </Card>
    );
  }
  return null;
}
