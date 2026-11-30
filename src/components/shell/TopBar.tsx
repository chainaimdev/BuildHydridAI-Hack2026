"use client";

import { Cloud, History, Loader2, LogOut, PanelRight, PanelRightClose, Wifi, WifiOff } from "lucide-react";
import { useHybrid } from "@/state/hybrid-store";
import { appConfig } from "@/lib/config";
import { Button } from "@/components/ui/button";
import { Badge, Dot, Segmented } from "@/components/ui/primitives";
import { ThemeSwitch } from "@/components/shell/ThemeSwitch";
import { engineView } from "./engine";
import { howItWorksModule } from "@/modules/how-it-works";
import { cn } from "@/lib/utils";
import type { CloudConsent } from "@/lib/hybrid/types";

/** App name -> brand mark; a multi-word name gets its last word in the accent colour ("Wishwoven" is one word). */
function BrandMark() {
  const name = appConfig.appName.trim();
  const cut = name.lastIndexOf(" ");
  const head = cut > 0 ? name.slice(0, cut) : name;
  const tail = cut > 0 ? name.slice(cut + 1) : "";
  return (
    <span className="font-display text-[25px] font-semibold tracking-[-0.6px] text-foreground">
      {head}
      {tail && <span className="text-accent"> {tail}</span>}
    </span>
  );
}

/**
 * Two rows.
 *
 * Row 1 is identity and panels — brand, palette, the History and Inspector
 * toggles, sign-out. Row 2 is the live state of the next request: which engine
 * would run it, whether the cloud is allowed at all, and whether there is a
 * network. The reference design has no row 2; these controls are the privacy
 * argument of the entry and every one of them is wired to the store, so they
 * are kept and compacted rather than dropped.
 */
export function TopBar({ historyOpen, onToggleHistory }: { historyOpen: boolean; onToggleHistory: () => void }) {
  const h = useHybrid();
  const engine = engineView(h.liveDecision, h.rc.values.ai_cloud_model);
  const queued = h.runs.filter((r) => r.sync === "queued").length;

  return (
    <header>
      <div className="flex h-[74px] items-center justify-between gap-4 border-b border-border">
        <div className="flex min-w-0 items-center gap-3">
          <BrandMark />
          {h.backend === "mock" && (
            <Badge tone="idle" className="hidden md:inline-flex">
              Mock backend
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 gap-y-1.5">
          <ThemeSwitch className="hidden sm:flex" />

          <Button variant={historyOpen ? "subtle" : "outline"} size="sm" onClick={onToggleHistory} aria-pressed={historyOpen}>
            <History />
            <span className="hidden lg:inline">History</span>
            {queued > 0 && (
              <Badge tone="cloud" className="ml-0.5 px-1.5 py-0">
                {queued}
              </Badge>
            )}
          </Button>

          <Button
            variant={h.inspectorOpen ? "subtle" : "outline"}
            size="sm"
            onClick={() => h.setInspectorOpen(!h.inspectorOpen)}
            aria-pressed={h.inspectorOpen}
          >
            {h.inspectorOpen ? <PanelRightClose /> : <PanelRight />}
            <span className="hidden lg:inline">Inspector</span>
          </Button>

          {/* The design's "Help". A real control, not decoration: it opens the
              explainer tab, which is this app's help. */}
          <Button
            variant="ghost"
            size="sm"
            title="How it works — what runs where, and what leaves this device"
            onClick={() => h.setModuleId(howItWorksModule.id)}
          >
            Help
          </Button>

          <div className="mx-0.5 h-5 w-px bg-border" />

          <span
            aria-hidden
            className="grid size-[34px] shrink-0 place-items-center rounded-full bg-accent/20 font-display text-[15px] font-bold text-primary"
          >
            {(h.user?.displayName ?? "?").slice(0, 1).toUpperCase()}
          </span>
          <Button variant="ghost" size="icon" title={`Signed in as ${h.user?.displayName} — sign out`} onClick={() => h.signOut()}>
            <LogOut />
          </Button>
        </div>
      </div>

      <div className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-2 border-b border-border py-2">
        {/* Where the NEXT request would run. Reads the live routing decision. */}
        <div
          key={engine.label + engine.detail}
          aria-live="polite"
          title={h.liveDecision.summary}
          className={cn(
            "flex h-8 animate-pill-in items-center gap-2 rounded-full border px-3 text-[12px] font-medium",
            engine.tone === "local" && "border-local-border bg-local-soft text-local-ink",
            engine.tone === "cloud" && "border-cloud-border bg-cloud-soft text-cloud-ink",
            engine.tone === "danger" && "border-danger-border bg-danger-soft text-danger",
          )}
        >
          {h.running ? <Loader2 className="size-3.5 animate-spin" /> : <Dot tone={engine.tone} />}
          <span className="font-semibold">{engine.label}</span>
          {engine.detail && <span className="opacity-80">· {engine.detail}</span>}
        </div>

        <div className="flex items-center gap-2" title="Cloud permission: nothing leaves this device unless you allow it">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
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
          className="ml-auto flex h-8 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-[12px] font-medium text-muted-foreground"
          aria-live="polite"
        >
          {h.online ? <Wifi className="size-3.5 text-local" /> : <WifiOff className="size-3.5 text-danger" />}
          <span className={h.online ? "text-foreground" : "text-danger"}>{h.online ? "Online" : "Offline"}</span>
        </div>
      </div>
    </header>
  );
}

export function OfflineBanner() {
  const { online, nano } = useHybrid();
  if (online) return null;
  return (
    <div role="status" className="flex items-center gap-2 border-b border-cloud-border bg-cloud-soft px-4 py-2 text-[12.5px] text-cloud-ink">
      <WifiOff className="size-3.5 shrink-0" />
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
