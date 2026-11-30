"use client";

import {
  Check,
  X,
  Info,
  AlertTriangle,
  Download,
  ShieldCheck,
  ShieldAlert,
  Cpu,
  Cloud,
  Settings2,
  FlaskConical,
  Route,
  Loader2,
  Lock,
  EyeOff,
} from "lucide-react";
import type { ReactNode } from "react";
import { useHybrid, demoControlsEnabled } from "@/state/hybrid-store";
import { Badge, Dot, Progress, Switch } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { SDK_MODE_LABEL, CONSENT_LABEL } from "@/lib/firebase";
import { REDACTION_LABEL } from "@/modules/private-redact";
import { ON_DEVICE_MODEL_LABEL } from "@/lib/firebase/ai";
import { ENGINE_CLOUD, ENGINE_LOCAL } from "./engine";
import type { RouteStep } from "@/lib/hybrid/types";
import { timeAgo, cn } from "@/lib/utils";

function Section({ icon, title, right, children }: { icon: ReactNode; title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-b border-border px-5 py-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="text-muted-foreground [&_svg]:size-4">{icon}</span>
        <h3 className="font-display text-[15px] font-semibold">{title}</h3>
        <div className="ml-auto">{right}</div>
      </div>
      {children}
    </section>
  );
}

const stepIcon: Record<RouteStep["state"], ReactNode> = {
  pass: <Check className="size-3.5 text-local" />,
  fail: <X className="size-3.5 text-danger" />,
  warn: <AlertTriangle className="size-3.5 text-cloud" />,
  info: <Info className="size-3.5 text-idle" />,
};

export function InspectorDrawer() {
  const h = useHybrid();
  if (!h.inspectorOpen) return null;
  const last = h.lastRequest;
  const d = last?.decision ?? h.liveDecision;
  const r = last?.result;

  return (
    <>
      {/*
        No backdrop on purpose. This panel is open by DEFAULT (inspectorOpen
        starts true in the store), so a modal scrim would dim the app and
        swallow clicks for anyone below xl before they had touched anything.
        It is a panel, not a dialog: it floats over the right edge with a close
        button, and docks as a column from xl up.
      */}
      <aside
        aria-label="Privacy and Routing Inspector"
        className="fixed inset-y-0 right-0 z-50 flex w-[380px] max-w-[90vw] flex-col overflow-y-auto border-l border-border bg-surface shadow-card xl:sticky xl:top-0 xl:z-auto xl:h-dvh xl:max-w-none xl:shrink-0 xl:shadow-none"
      >
      <div className="flex items-center gap-2 border-b border-border px-5 py-3">
        <span className="font-display text-[17px] font-semibold">Privacy &amp; Routing</span>
        <span className="ml-auto text-[11.5px] text-muted-foreground">{last ? "Last request" : "Next request"}</span>
        <Button variant="ghost" size="icon" aria-label="Close inspector" onClick={() => h.setInspectorOpen(false)}>
          <X />
        </Button>
      </div>

      {/* 0. Privacy of the last request */}
      <Section icon={<Lock />} title={last ? `Last request · ${last.purpose}` : "No request yet"}>
        {!last ? (
          <p className="text-[12.5px] text-muted-foreground">
            Make a wish or index a video to see the engine, data class, permission and bytes sent here.
          </p>
        ) : (
          <dl className="grid grid-cols-[112px_1fr] gap-y-2 text-[13px]">
            <dt className="text-muted-foreground">Engine</dt>
            <dd className="flex items-center gap-1.5 font-medium">
              {r ? (
                <>
                  <Dot tone={r.source === "on_device" ? "local" : "cloud"} />
                  {r.source === "on_device" ? ENGINE_LOCAL : ENGINE_CLOUD}
                  {r.isFallback && <span className="text-muted-foreground"> (fallback)</span>}
                </>
              ) : (
                <span className="text-danger">{last.blocked ?? "Running…"}</span>
              )}
            </dd>
            <dt className="text-muted-foreground">Model</dt>
            <dd className="font-mono text-[12px]">{r ? r.model : d.source === "on_device" ? ON_DEVICE_MODEL_LABEL : h.rc.values.ai_cloud_model}</dd>
            <dt className="text-muted-foreground">Permission</dt>
            <dd>{CONSENT_LABEL[r?.consent ?? h.consent]}</dd>
            <dt className="text-muted-foreground">Redacted</dt>
            <dd>
              {r?.source === "in_cloud" || (r && d.sdkMode !== "only_on_device") ? (
                r.redaction?.total ? (
                  <span className="flex flex-wrap gap-1">
                    {r.redaction.fields.map((f) => (
                      <Badge key={f.tag} tone="local">
                        <EyeOff className="size-3" /> {REDACTION_LABEL[f.tag]} ×{f.count}
                      </Badge>
                    ))}
                  </span>
                ) : (
                  "Nothing personal found"
                )
              ) : (
                <span className="text-muted-foreground">Not needed — stayed on device</span>
              )}
            </dd>
            <dt className="text-muted-foreground">Bytes sent</dt>
            <dd className="font-mono text-[12.5px]">{r ? `${r.bytesOut ?? 0} B` : "—"}</dd>
            <dt className="text-muted-foreground">Latency</dt>
            <dd className="font-mono text-[12.5px]">{r ? `${r.latencyMs} ms` : "—"}</dd>
          </dl>
        )}
      </Section>

      {/* 1. Routing decision */}
      <Section icon={<Route />} title="Routing decision">
        <p className="mb-3 text-[13px] leading-relaxed text-foreground">{d.summary}</p>
        <ul className="space-y-1.5">
          {d.steps.map((s) => (
            <li key={s.label} className="flex items-center gap-2 text-[13px]">
              {stepIcon[s.state]}
              <span className="w-28 shrink-0 text-muted-foreground">{s.label}</span>
              <span className={cn("font-medium", s.label === "SDK mode" && "font-mono text-[12px]")}>{s.value}</span>
            </li>
          ))}
        </ul>
        {r && !r.mock && (
          <p className="mt-3 text-[12px] text-muted-foreground">
            SDK reported <span className="font-mono">inferenceSource = {r.source}</span>
          </p>
        )}
      </Section>

      {/* 2. Gemini Nano */}
      <Section
        icon={<Cpu />}
        title="On-Device Gemini Nano"
        right={
          <Badge
            tone={h.nano === "ready" ? "local" : h.nano === "unavailable" ? "danger" : "cloud"}
            dot
          >
            {{ ready: "Ready", downloading: "Downloading", downloadable: "Not downloaded", unavailable: "Unavailable" }[h.nano]}
          </Badge>
        }
      >
        {h.nano === "downloading" && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-[12.5px] text-muted-foreground">
              <span>Downloading model in background</span>
              <span className="font-mono">{Math.round((h.downloadProgress ?? 0) * 100)}%</span>
            </div>
            <Progress value={Math.round((h.downloadProgress ?? 0) * 100)} />
            <p className="text-[12px] text-muted-foreground">
              You can keep working. Requests wait for it unless you allow the cloud.
            </p>
          </div>
        )}
        {h.nano === "downloadable" && (
          <div className="space-y-2">
            <p className="text-[12.5px] text-muted-foreground">
              The model isn&apos;t on this device yet. Downloading can take several minutes.
            </p>
            <Button size="sm" variant="outline" onClick={h.downloadModel}>
              <Download /> Download model
            </Button>
          </div>
        )}
        {h.nano === "ready" && (
          <p className="text-[12.5px] text-muted-foreground">
            Runs offline. Prompts and your profile never leave this device.
          </p>
        )}
        {h.nano === "unavailable" && (
          <p className="text-[12.5px] text-muted-foreground">
            Needs desktop Chrome 139+ with the Prompt API flag enabled. AI steps then need your cloud permission.
          </p>
        )}
      </Section>

      {/* 3. Cloud */}
      <Section
        icon={<Cloud />}
        title="Cloud Gemini · Firebase AI Logic"
        right={
          h.appCheck === "verified" ? (
            <Badge tone="local">
              <ShieldCheck className="size-3" /> App Check verified
            </Badge>
          ) : h.appCheck === "pending" ? (
            <Badge tone="idle">
              <Loader2 className="size-3 animate-spin" /> Checking
            </Badge>
          ) : (
            <Badge tone="danger">
              <ShieldAlert className="size-3" /> App Check {h.appCheck === "failed" ? "failed" : "not set"}
            </Badge>
          )
        }
      >
        <dl className="grid grid-cols-[96px_1fr] gap-y-1.5 text-[13px]">
          <dt className="text-muted-foreground">Model</dt>
          <dd className="font-mono text-[12.5px]">{h.rc.values.ai_cloud_model}</dd>
          <dt className="text-muted-foreground">Backend</dt>
          <dd>Gemini Developer API</dd>
          <dt className="text-muted-foreground">Reachable</dt>
          <dd className="flex items-center gap-1.5">
            <Dot tone={h.online ? "local" : "danger"} /> {h.online ? "Yes" : "No — offline"}
          </dd>
        </dl>
      </Section>

      {/* 4. Remote Config */}
      <Section
        icon={<Settings2 />}
        title="Remote Config"
        right={
          <span className="text-[11.5px] text-muted-foreground">
            {h.rc.fetchedAt ? `${h.rc.source} · ${timeAgo(h.rc.fetchedAt)}` : "defaults"}
          </span>
        }
      >
        <table className="w-full text-[12.5px]">
          <tbody>
            {Object.entries(h.rc.values).map(([k, v]) => (
              <tr key={k} className="border-b border-border last:border-0">
                <td className="py-1.5 pr-2 font-mono text-[11.5px] text-muted-foreground">{k}</td>
                <td className="py-1.5 text-right font-mono text-[12px]">
                  {k.endsWith("_mode") ? SDK_MODE_LABEL[v as keyof typeof SDK_MODE_LABEL] : String(v)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      {/* 5. Demo controls */}
      {demoControlsEnabled && <DemoControls />}
      </aside>
    </>
  );
}

function DemoControls() {
  const h = useHybrid();
  const live = h.backend !== "mock";
  return (
    <section className="m-4 rounded-[9px] border border-dashed border-border bg-background px-4 py-3">
      <div className="mb-3 flex items-center gap-2 text-[12.5px] font-semibold text-muted-foreground">
        <FlaskConical className="size-3.5" /> Demo controls
      </div>
      {live ? (
        <p className="text-[12px] text-muted-foreground">
          Live SDK in use. Simulate offline with DevTools → Network → Offline; model state comes from Chrome.
        </p>
      ) : (
        <div className="space-y-3 text-[13px]">
          <label className="flex items-center justify-between gap-3">
            <span>Simulate offline</span>
            <Switch checked={h.simOffline} onCheckedChange={h.demo.setOffline} />
          </label>
          <label className="flex items-center justify-between gap-3">
            <span>Cloud requires permission (RC)</span>
            <Switch
              checked={h.rc.values.cloud_requires_consent}
              onCheckedChange={(v) => h.demo.setRc({ cloud_requires_consent: v })}
            />
          </label>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button size="sm" variant="outline" onClick={h.demo.simulateDownload} disabled={h.nano === "downloading"}>
              Simulate model download
            </Button>
            <Button size="sm" variant="outline" onClick={h.demo.simulateUnavailable} disabled={h.nano === "downloading"}>
              Local model unavailable
            </Button>
            <Button size="sm" variant="ghost" onClick={h.demo.resetModel} disabled={h.nano === "downloading"}>
              Reset
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
