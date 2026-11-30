"use client";

import type { ReactNode } from "react";
import { CloudUpload, History, Loader2, Trash2, X } from "lucide-react";
import { useHybrid } from "@/state/hybrid-store";
import { Badge, Dot } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { formatTime } from "@/lib/utils";
import { cn } from "@/lib/utils";

/**
 * Recent AI requests, as a slide-over from the right.
 *
 * It was a permanent left column; the design's centred layout has no room for
 * two standing columns beside the content, and this list is reference material
 * rather than something to watch, so it opens on demand from the top bar.
 * Everything it shows and does is unchanged: the queue banner, the sync error,
 * openRun and deleteRun all still come from the store.
 *
 * Opening a run switches tab, so the panel closes with it — otherwise it would
 * sit over the view the click just navigated to.
 */
export function HistorySidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const h = useHybrid();
  const queued = h.runs.filter((r) => r.sync === "queued").length;

  return (
    <>
      {open && <div className="fixed inset-0 z-40 bg-overlay" onClick={onClose} aria-hidden />}
      <aside
        aria-label="Recent requests"
        aria-hidden={!open}
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex w-80 max-w-[90vw] flex-col border-l border-border bg-surface shadow-card transition-transform duration-200",
          open ? "translate-x-0" : "pointer-events-none translate-x-full",
        )}
      >
        <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-4">
          <span className="flex items-center gap-2 font-display text-[17px] font-semibold">
            <History className="size-4 text-muted-foreground" /> Recent requests
            <span className="text-[12px] font-normal text-muted-foreground">{h.runs.length}</span>
          </span>
          <Button variant="ghost" size="icon" aria-label="Close history" onClick={onClose}>
            <X />
          </Button>
        </div>

        {(queued > 0 || h.syncing) && (
          <div className="flex items-center gap-2 border-b border-cloud-border bg-cloud-soft px-5 py-2 text-[12px] text-cloud-ink">
            {h.syncing ? <Loader2 className="size-3.5 animate-spin" /> : <CloudUpload className="size-3.5" />}
            {h.syncing ? "Syncing queued items…" : `${queued} item${queued > 1 ? "s" : ""} waiting to sync`}
          </div>
        )}

        <div className="flex-1 overflow-y-auto">
          <p className="px-5 pb-2 pt-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Personal details removed
          </p>
          {h.syncError && (
            <p role="alert" className="mx-5 mb-3 rounded-[9px] bg-danger-soft px-3 py-2 text-[12px] leading-relaxed text-danger">
              <span className="font-semibold">History is not syncing.</span> {h.syncError}
            </p>
          )}
          {h.runs.length === 0 ? (
            <p className="px-5 pb-4 text-[13px] leading-relaxed text-muted-foreground">
              AI requests appear here, with personal details removed.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {h.runs.slice(0, 12).map((r) => (
                <li key={r.id} className="group relative">
                  <button
                    type="button"
                    onClick={() => {
                      h.openRun(r);
                      onClose();
                    }}
                    className="w-full px-5 py-2.5 pr-10 text-left transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                  >
                    <div className="flex items-center gap-2">
                      <Dot tone={r.result.source === "on_device" ? "local" : "cloud"} />
                      <span className="truncate text-[13px] text-foreground">{r.input}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 pl-4 text-[11.5px] text-muted-foreground">
                      <span>{formatTime(r.createdAt)}</span>
                      <span aria-hidden>·</span>
                      <span>{r.result.source === "on_device" ? "Local" : "Cloud"}</span>
                      {r.sync === "queued" && (
                        <Badge tone="cloud" className="px-1.5 py-0 text-[10.5px]">
                          Queued
                        </Badge>
                      )}
                    </div>
                  </button>
                  <button
                    type="button"
                    aria-label="Delete request"
                    onClick={() => h.deleteRun(r.id)}
                    className="absolute right-3 top-2.5 rounded-[9px] p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-danger focus-visible:opacity-100 group-hover:opacity-100"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <Footer>
          Signed in as <span className="font-semibold text-foreground">{h.user?.displayName}</span>
          <span className="block truncate font-mono text-[11px]">{h.user?.uid}</span>
        </Footer>
      </aside>
    </>
  );
}

function Footer({ children }: { children: ReactNode }) {
  return <div className="border-t border-border px-5 py-3 text-[12px] text-muted-foreground">{children}</div>;
}
