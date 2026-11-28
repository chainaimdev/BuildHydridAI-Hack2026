"use client";

import { ArrowUpRight, HardDrive, ShieldCheck } from "lucide-react";
import { useHybrid } from "@/state/hybrid-store";
import { Card, CardBody, CardHeader, CardTitle, Badge } from "@/components/ui/primitives";
import { formatBytes, SEARCH_MODULE_ID } from "@/lib/pudavai/gate";

/**
 * Permanent panel on the Find tab: what stays on this device and what leaves.
 * "Leaves" is computed from the call log (bytesOut of every call this tab made,
 * from the SDK-reported source), not from what the code intends.
 */
export function WhatLeavesPanel({
  photoBytes,
  photoSize,
  wordsChars,
  mandateSigned,
}: {
  photoBytes: number | null;
  photoSize: string | null;
  wordsChars: number;
  mandateSigned: boolean;
}) {
  const h = useHybrid();
  const calls = h.callLog.filter((c) => c.moduleId === SEARCH_MODULE_ID);
  const sent = calls.reduce((n, c) => n + (c.bytesOut ?? 0), 0);
  const cloudCalls = calls.filter((c) => c.source === "in_cloud").length;

  return (
    <Card data-testid="what-leaves">
      <CardHeader>
        <CardTitle>What leaves this device</CardTitle>
        <Badge tone={sent === 0 ? "local" : "cloud"}>
          <ShieldCheck className="size-3" /> {formatBytes(sent)} sent
        </Badge>
      </CardHeader>
      <CardBody className="space-y-3 text-[13px]">
        <div>
          <p className="mb-1 flex items-center gap-1.5 font-medium">
            <HardDrive className="size-3.5 text-local" /> Stays here
          </p>
          <ul className="space-y-0.5 pl-5 text-muted-foreground">
            <li>
              Your photo:{" "}
              {photoBytes != null ? (
                <span className="font-mono text-foreground">
                  {photoSize} · {formatBytes(photoBytes)}
                </span>
              ) : (
                "none yet"
              )}
            </li>
            <li>
              Your words: <span className="font-mono text-foreground">{wordsChars} characters</span>
            </li>
            <li>The catalogue and the matching (done by code here)</li>
          </ul>
        </div>
        <div>
          <p className="mb-1 flex items-center gap-1.5 font-medium">
            <ArrowUpRight className="size-3.5 text-cloud" /> Goes out
          </p>
          <ul className="space-y-0.5 pl-5 text-muted-foreground">
            <li>
              During search: <span className="font-mono text-foreground">{formatBytes(sent)}</span> in {calls.length} AI call
              {calls.length === 1 ? "" : "s"} ({cloudCalls} in the cloud)
            </li>
            <li>
              At approval: {mandateSigned ? "the signed wish is shown below; in test mode it is not sent anywhere" : "nothing yet"}
            </li>
          </ul>
        </div>
      </CardBody>
    </Card>
  );
}
