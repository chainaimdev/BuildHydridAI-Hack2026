"use client";

/** How it works — what runs where, the live call log, and what leaves the device (Design V3.1 §9). */
import { Cloud, Cpu, Info } from "lucide-react";
import type { WorkspaceModule } from "./types";
import { useHybrid, useModuleState } from "@/state/hybrid-store";
import { TraceStage } from "@/components/howitworks/TraceStage";
import { TraceReadout } from "@/components/howitworks/TraceReadout";
import { TRACE_STEPS } from "@/components/howitworks/trace-steps";
import { appConfig } from "@/lib/config";
import { SDK_MODE_LABEL } from "@/lib/firebase";
import { formatBytes } from "@/lib/pudavai/gate";
import { Badge, Card, CardBody, CardHeader, CardTitle } from "@/components/ui/primitives";

const CALLS = [
  {
    name: "Call A · compile the wish",
    icon: Cpu,
    where: "Her Chrome, on her laptop",
    input: "Instruction + her words + cropped JPEG",
    dataClass: "private_image",
    mode: "ONLY_ON_DEVICE (consent cannot change it)",
    output: "Wish — enum fields only (responseConstraint)",
    network: "None",
    noModel: "Router blocks (nano_unavailable); manual chips, nothing sent",
    offline: "Works",
  },
  {
    name: "Call B · index a seller video",
    icon: Cloud,
    where: "Operator's Chrome → Firebase AI Logic → cloud Gemini",
    input: "Instruction + public MP4 video",
    dataClass: "public_video",
    mode: "ONLY_IN_CLOUD",
    output: "Catalogue entries with seconds (responseSchema)",
    network: "HTTPS with App Check token",
    noModel: "Not affected",
    offline: "Router blocks (cloud_offline); existing index still works",
  },
];

const RULES: [string, string][] = [
  ["A private image only reaches a model created with ONLY_ON_DEVICE — every toggle, consent, Nano status and network combination", "tests/router.test.ts"],
  ["The gate refuses any cloud-capable request with an image, and anything but text from the search tab", "tests/gate.test.ts"],
  ["The wish schema has no free-text field; the validator rejects unknown keys and values", "tests/wish-schema.test.ts"],
  ["The stamp shows inferenceSource from the response, not the requested mode", "src/components/common/Stamp.tsx"],
  ["With no local model the search completes with manual chips and no image bytes leave", "tests/e2e/no-image-leaves.spec.ts"],
  ["CIEDE2000 matches the 34 published reference pairs (Sharma et al. 2005)", "tests/colour.test.ts"],
  ["Mandates sign and verify; a changed cart fails", "tests/mandate.test.ts"],
];

function HowItWorksPanel() {
  const h = useHybrid();
  // Kept in the store so the step survives a tab switch, like the other tabs' flows.
  const [trace, setTrace] = useModuleState<{ step: number }>("trace", { step: 0 });
  const step = Math.min(Math.max(trace.step, 0), TRACE_STEPS.length - 1);

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <span className="rounded-full border border-border bg-surface px-3.5 py-2.5 text-[12px] text-muted-foreground">
          Live trace · {TRACE_STEPS.length} steps
        </span>
      </div>

      <div className="grid items-start gap-[18px] xl:grid-cols-[minmax(0,1.62fr)_minmax(280px,0.95fr)]">
        <TraceStage step={step} onStep={(n) => setTrace({ step: n })} />
        <TraceReadout step={step} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {CALLS.map((c) => (
          <Card key={c.name}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <c.icon className="size-4" /> {c.name}
              </CardTitle>
            </CardHeader>
            <CardBody>
              <dl className="grid grid-cols-[110px_1fr] gap-y-1.5 text-[13px]">
                {(
                  [
                    ["Runs in", c.where],
                    ["ask() input", c.input],
                    ["Data class", c.dataClass],
                    ["SDK mode", c.mode],
                    ["Output", c.output],
                    ["Network", c.network],
                    ["No local model", c.noModel],
                    ["Offline", c.offline],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </CardBody>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Live call log</CardTitle>
          <span className="text-[12px] text-muted-foreground">this session · source from the SDK&apos;s inferenceSource</span>
        </CardHeader>
        <CardBody className="overflow-x-auto p-0">
          {h.callLog.length === 0 ? (
            <p className="px-5 py-4 text-[13px] text-muted-foreground">No AI calls yet. Make a wish or index a video and each call appears here.</p>
          ) : (
            <table className="w-full text-[12.5px]" data-testid="call-log">
              <thead className="border-b border-border text-left text-muted-foreground">
                <tr>
                  {["Time", "Call", "Mode asked", "Source used", "Latency", "Bytes sent", "Valid", ""].map((t) => (
                    <th key={t} className="px-3 py-2 font-medium">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {h.callLog.map((c) => (
                  <tr key={c.id} className="border-b border-border last:border-0">
                    <td className="px-3 py-2 font-mono">{new Date(c.at).toLocaleTimeString()}</td>
                    <td className="px-3 py-2">{c.call}</td>
                    <td className="px-3 py-2 font-mono">{SDK_MODE_LABEL[c.sdkMode]}</td>
                    <td className="px-3 py-2">
                      <Badge tone={c.source === "on_device" ? "local" : "cloud"} dot>
                        {c.source}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 font-mono">{c.latencyMs} ms</td>
                    <td className="px-3 py-2 font-mono">{formatBytes(c.bytesOut ?? 0)}</td>
                    <td className="px-3 py-2">{c.valid === undefined ? "—" : c.valid ? "yes" : "no"}</td>
                    <td className="px-3 py-2">{c.mock && <Badge tone="idle">Mock</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Privacy rules and the test behind each</CardTitle>
        </CardHeader>
        <CardBody>
          <ul className="space-y-2 text-[13px]">
            {RULES.map(([rule, where]) => (
              <li key={rule} className="flex gap-2">
                <Info className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                <span>
                  {rule} <span className="font-mono text-[11.5px] text-muted-foreground">— {where}</span>
                </span>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Flags in force</CardTitle>
          <span className="text-[12px] text-muted-foreground">backend: {h.backend}</span>
        </CardHeader>
        <CardBody>
          <table className="w-full text-[12.5px]">
            <tbody>
              {[
                ["NEXT_PUBLIC_MAX_FRAMES_TO_NANO", appConfig.pudavai.maxFramesToNano],
                ["NEXT_PUBLIC_CROP_MAX_PX", appConfig.pudavai.cropMaxPx],
                ["NEXT_PUBLIC_FRAME_STEP_SEC", appConfig.pudavai.frameStepSec],
                ["NEXT_PUBLIC_TEST_MODE_MANDATE", appConfig.pudavai.testModeMandate],
                ["NEXT_PUBLIC_MAX_VIDEO_MB", formatBytes(appConfig.pudavai.maxVideoBytes)],
                ["ai_cloud_model (RC)", h.rc.values.ai_cloud_model],
                ["pudavai_colour_tau (RC)", h.rc.values.pudavai_colour_tau],
                ["pudavai_top_k (RC)", h.rc.values.pudavai_top_k],
                ["pudavai_allow_cloud_words (RC)", h.rc.values.pudavai_allow_cloud_words],
              ].map(([k, v]) => (
                <tr key={String(k)} className="border-b border-border last:border-0">
                  <td className="py-1.5 pr-2 font-mono text-[11.5px] text-muted-foreground">{k}</td>
                  <td className="py-1.5 text-right font-mono">{String(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>
    </div>
  );
}

export const howItWorksModule: WorkspaceModule = {
  id: "how-it-works",
  label: "How it works",
  kicker: "HYBRID AI",
  icon: Info,
  eyebrow: "Firebase AI Logic · hybrid inference",
  headline: "Two AI calls.\nOnly one of them leaves.",
  description:
    "The buyer's photo is pinned to her own laptop by the data class, before consent is even asked. The seller's public clip is the only thing that ever reaches the cloud. Watch it happen, step by step.",
  systemInstruction: "",
  Panel: HowItWorksPanel,
};
