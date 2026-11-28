"use client";

import { useEffect, useRef } from "react";
import { Cloud, Cpu, ShieldCheck } from "lucide-react";
import { useHybrid } from "@/state/hybrid-store";
import { Badge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { REDACTION_LABEL } from "@/modules/private-redact";
import type { RedactionTag } from "@/lib/hybrid/types";

/** Asks before anything leaves the device. Shows exactly what would be sent. */
export function ConsentDialog() {
  const h = useHybrid();
  const req = h.consentRequest;
  const keepRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!req) return;
    keepRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") h.resolveConsent("deny");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [req, h]);

  if (!req) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#1f1b16]/40 p-6">
      <div role="dialog" aria-modal="true" aria-labelledby="consent-title" className="w-full max-w-[560px] rounded-lg border border-border bg-surface shadow-[0_12px_40px_rgba(31,27,22,0.18)]">
        <div className="flex items-start gap-3 border-b border-border px-6 py-4">
          <div className="grid size-9 shrink-0 place-items-center rounded-md bg-cloud-soft text-cloud">
            <Cloud className="size-5" />
          </div>
          <div>
            <h2 id="consent-title" className="text-[16px] font-semibold">
              Use Cloud Gemini for “{req.purpose}”?
            </h2>
            <p className="mt-0.5 text-[13px] text-muted-foreground">{req.reason}</p>
          </div>
        </div>

        <div className="space-y-3 px-6 py-4">
          <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
            <span className="text-muted-foreground">Removed on this device before sending:</span>
            {req.redactedFields.length === 0 ? (
              <Badge tone="local">
                <ShieldCheck className="size-3" /> No personal details found
              </Badge>
            ) : (
              req.redactedFields.map((f) => (
                <Badge key={f.tag} tone="local">
                  {REDACTION_LABEL[f.tag as RedactionTag] ?? f.tag} ×{f.count}
                </Badge>
              ))
            )}
          </div>
          <div>
            <p className="mb-1 text-[12px] font-medium uppercase tracking-wide text-muted-foreground">Exactly what will be sent</p>
            <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-md border border-border bg-muted px-3 py-2.5 font-mono text-[12px] leading-relaxed">
              {req.preview}
            </pre>
          </div>
          <p className="text-[12.5px] text-muted-foreground">
            Photos never go to the cloud, and personal details are removed from text first. Results come back and are used on this device.
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border px-6 py-3.5">
          <Button ref={keepRef} variant="outline" onClick={() => h.resolveConsent("deny")}>
            <Cpu /> Keep on device
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => h.resolveConsent("always")}>
              Always allow
            </Button>
            <Button onClick={() => h.resolveConsent("once")}>
              <Cloud /> Allow this request
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
