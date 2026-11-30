"use client";

import { AlertTriangle, Check } from "lucide-react";
import { useHybrid } from "@/state/hybrid-store";
import { formatBytes, SEARCH_MODULE_ID } from "@/lib/pudavai/gate";
import { Card, CardBody } from "@/components/ui/primitives";
import { RECORDED_LABEL, TRACE_STEPS } from "./trace-steps";
import { cn } from "@/lib/utils";

const ms = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)} s` : `${n} ms`);

/**
 * The measured half of the trace.
 *
 * Every figure prefers THIS SESSION: if the call log holds the matching call,
 * its SDK-reported source, byte count and latency are shown and labelled "this
 * session". Otherwise the recorded figure from eval/results.md is shown and
 * labelled with its date. Nothing is estimated and nothing is averaged here —
 * CLAUDE.md rule 8.
 */
export function TraceReadout({ step }: { step: number }) {
  const h = useHybrid();
  const s = TRACE_STEPS[step] ?? TRACE_STEPS[0];

  // Newest matching call this session, if there is one.
  const live = s.liveCall ? h.callLog.find((c) => c.call === s.liveCall) : undefined;

  const bytes = live ? formatBytes(live.bytesOut ?? 0) : s.bytes;
  const latency = live ? ms(live.latencyMs) : s.latency;
  const source = live ? live.source : s.source;
  const provenance = live ? "this session" : s.liveCall ? RECORDED_LABEL : null;

  // Meters are always this session's own totals: what has actually left, here.
  // Split by the buyer's module id rather than importing the catalogue module's
  // — modules already import the store and the store imports the registry, so
  // pulling a module into a component would add an edge to that cycle for the
  // sake of one constant. Anything not the buyer's search is the operator side.
  const buyer = h.callLog.filter((c) => c.moduleId === SEARCH_MODULE_ID);
  const sellerCalls = h.callLog.filter((c) => c.moduleId !== SEARCH_MODULE_ID);
  const buyerSent = buyer.reduce((n, c) => n + (c.bytesOut ?? 0), 0);
  const sellerSent = sellerCalls.reduce((n, c) => n + (c.bytesOut ?? 0), 0);

  return (
    <div className="grid gap-3 xl:sticky xl:top-4">
      <Card>
        <CardBody className="py-[18px]">
          <p className="text-[10px] font-bold uppercase tracking-[1.8px] text-accent">Step {String(step + 1).padStart(2, "0")}</p>
          <h3 className="mt-0.5 font-display text-[17px] font-semibold">{s.title}</h3>
          <p className="mt-2 min-h-[72px] text-[12px] leading-[1.6] text-muted-foreground">{s.caption}</p>

          <dl className="mt-3.5 grid gap-[7px] border-t border-border pt-3">
            <Row label="dataClass" value={s.dataClass} tone={s.dataClass === "private_image" ? "danger" : s.dataClass === "public_video" ? "cloud" : "idle"} />
            <Row label="SDK inference mode" value={s.sdkMode} tone={s.sdkMode.includes("DEVICE") ? "local" : s.sdkMode.includes("CLOUD") ? "cloud" : "idle"} />
            <Row label="inferenceSource" value={source} tone={source.startsWith("on_device") ? "local" : source === "in_cloud" ? "cloud" : "idle"} />
            <Row label="request bytes" value={bytes} tone={bytes === "0 B" ? "local" : "cloud"} />
            <Row label="latency" value={latency} tone="idle" />
          </dl>

          {provenance && (
            <p className={cn("mt-2.5 text-[10.5px]", live ? "text-local-ink" : "text-muted-foreground")}>
              {live ? (
                <>Measured <span className="font-semibold">this session</span> — SDK-reported, not a stored figure.</>
              ) : (
                <>
                  <span className="font-semibold">{RECORDED_LABEL}</span> · from <span className="font-mono">eval/results.md</span>. Make the
                  call and this reads your own run.
                </>
              )}
            </p>
          )}
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-2.5">
        <Meter tone="local" caption="photo, words, wish" label="Left her device" value={formatBytes(buyerSent)} />
        <Meter
          tone="cloud"
          caption={sellerCalls.length > 0 ? `public clip · ${sellerCalls.length} call${sellerCalls.length > 1 ? "s" : ""}` : "public clip only"}
          label="Left the shop"
          value={sellerCalls.length > 0 ? formatBytes(sellerSent) : "0 B"}
        />
      </div>

      <Card>
        <CardBody className="space-y-2.5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">What is real today</p>
          <ul className="space-y-1.5 text-[11.5px] leading-[1.45] text-muted-foreground">
            <Fact>
              On-device verified: the SDK returned <code className="font-mono text-[10.5px]">inferenceSource: on_device</code> and{" "}
              <span className="font-mono">0 B</span> sent on every recorded run.
            </Fact>
            <Fact>Cloud fallback verified, with an App Check token.</Fact>
            <Fact>
              CIEDE2000 matches all 34 published reference pairs (Sharma et al. 2005); the unit suite passes in full.
            </Fact>
          </ul>
          <Flag>
            The on-device wish takes <span className="font-semibold">42.3–69.2 s</span> on the dev machine, median 46.4 s over five runs.
            Measured and shown, not tuned away.
          </Flag>
          <Flag>
            App Check is not enforced yet, and <span className="font-mono">firestore.rules</span> is written but not deployed.
          </Flag>
        </CardBody>
      </Card>
    </div>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone: "local" | "cloud" | "danger" | "idle" }) {
  return (
    <div className="flex items-center justify-between gap-2.5 text-[11px]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "rounded-md px-2 py-[3px] font-mono text-[10.5px] font-semibold",
          tone === "local" && "bg-local-soft text-local-ink",
          tone === "cloud" && "bg-cloud-soft text-cloud-ink",
          tone === "danger" && "bg-danger-soft text-danger",
          tone === "idle" && "bg-muted text-muted-foreground",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function Meter({ tone, label, value, caption }: { tone: "local" | "cloud"; label: string; value: string; caption: string }) {
  return (
    <div
      className={cn(
        "rounded-[14px] border p-3.5",
        tone === "local" ? "border-local-border bg-local-soft" : "border-cloud-border bg-cloud-soft",
      )}
    >
      <p className="text-[9.5px] font-bold uppercase tracking-[0.8px] text-muted-foreground">{label}</p>
      <strong className={cn("mt-1 block font-display text-[24px] font-semibold", tone === "local" ? "text-local-ink" : "text-cloud-ink")}>
        {value}
      </strong>
      <p className="mt-0.5 text-[10.5px] text-muted-foreground">{caption}</p>
    </div>
  );
}

function Fact({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-2">
      <Check className="mt-0.5 size-3.5 shrink-0 text-local" />
      <span>{children}</span>
    </li>
  );
}

function Flag({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex gap-2 rounded-[10px] bg-cloud-soft px-3 py-2.5 text-[11.5px] leading-[1.45] text-cloud-ink">
      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
