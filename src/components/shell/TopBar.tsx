"use client";

import { LogOut, PanelRight, PanelRightClose, Wifi, WifiOff, Loader2, Cloud } from "lucide-react";
import { useHybrid } from "@/state/hybrid-store";
import { appConfig } from "@/lib/config";
import { Button } from "@/components/ui/button";
import { Badge, Dot, Segmented } from "@/components/ui/primitives";
import { engineView } from "./engine";
import { cn } from "@/lib/utils";
import type { CloudConsent } from "@/lib/hybrid/types";

export function TopBar() {
  const h = useHybrid();
  const engine = engineView(h.liveDecision, h.rc.values.ai_cloud_model);

  return (
    <header className="flex h-14 shrink-0 items-center gap-4 border-b border-border bg-surface px-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="grid size-7 place-items-center rounded-md bg-primary text-[13px] font-semibold text-primary-foreground">
          {appConfig.appName.slice(0, 1)}
        </div>
        <span className="truncate text-[15px] font-semibold tracking-tight">{appConfig.appName}</span>
        {h.backend === "mock" && (
          <Badge tone="idle" className="ml-1 hidden md:inline-flex">
            Mock backend
          </Badge>
        )}
      </div>

      <div className="ml-auto flex items-center gap-2.5">
        {/* Engine pill — where the next request would run */}
        <div
          key={engine.label + engine.detail}
          aria-live="polite"
          title={h.liveDecision.summary}
          className={cn(
            "animate-pill-in flex h-8 items-center gap-2 rounded-full border px-3 text-[13px] font-medium",
            engine.tone === "local" && "border-[#cfe3d5] bg-local-soft text-[#1f5e3a]",
            engine.tone === "cloud" && "border-[#ecdcb8] bg-cloud-soft text-[#7f5410]",
            engine.tone === "danger" && "border-[#f1cdc6] bg-danger-soft text-danger",
          )}
        >
          {h.running ? <Loader2 className="size-3.5 animate-spin" /> : <Dot tone={engine.tone} />}
          <span className="font-semibold">{engine.label}</span>
          {engine.detail && <span className="opacity-80">· {engine.detail}</span>}
        </div>

        {/* Cloud permission */}
        <div className="flex items-center gap-2" title="Cloud permission: nothing leaves this device unless you allow it">
          <span className="flex items-center gap-1 text-[12.5px] font-medium text-muted-foreground">
            <Cloud className="size-3.5" /> Cloud
          </span>
          <Segmented<CloudConsent>
            ariaLabel="Cloud permission"
            size="sm"
            value={h.consent}
            onChange={h.setConsent}
            options={[
              { value: "none", label: "Off", hint: "Everything stays on this device" },
              { value: "once", label: "This request", hint: "Allow the next cloud request only" },
              { value: "always", label: "Always", hint: "Allow cloud when needed (still redacted)" },
            ]}
          />
        </div>

        <div
          className="flex h-8 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-[13px] font-medium text-muted-foreground"
          aria-live="polite"
        >
          {h.online ? <Wifi className="size-3.5 text-local" /> : <WifiOff className="size-3.5 text-danger" />}
          <span className={h.online ? "text-foreground" : "text-danger"}>{h.online ? "Online" : "Offline"}</span>
        </div>

        <div className="mx-1 h-5 w-px bg-border" />

        <Button
          variant={h.inspectorOpen ? "subtle" : "outline"}
          size="sm"
          onClick={() => h.setInspectorOpen(!h.inspectorOpen)}
          aria-pressed={h.inspectorOpen}
        >
          {h.inspectorOpen ? <PanelRightClose /> : <PanelRight />}
          Inspector
        </Button>

        <Button
          variant="ghost"
          size="icon"
          title={`Signed in as ${h.user?.displayName} — sign out`}
          onClick={() => h.signOut()}
        >
          <LogOut />
        </Button>
      </div>
    </header>
  );
}

export function OfflineBanner() {
  const { online, nano } = useHybrid();
  if (online) return null;
  return (
    <div
      role="status"
      className="flex shrink-0 items-center gap-2 border-b border-[#ecdcb8] bg-cloud-soft px-4 py-2 text-[13px] text-[#6a4610]"
    >
      <WifiOff className="size-3.5" />
      {nano === "ready" ? (
        <span>
          <strong className="font-semibold">Offline</strong> — your wish, matching and the loaded catalogue keep working on this device.
          Indexing new seller videos needs a connection.
        </span>
      ) : (
        <span>
          <strong className="font-semibold">Offline</strong> — Gemini Nano isn&apos;t ready: pick your wish chips yourself. Matching the loaded
          catalogue still works.
        </span>
      )}
    </div>
  );
}
