"use client";

import type { ReactNode } from "react";
import { CloudUpload, Loader2, Package, History, Trash2 } from "lucide-react";
import { useHybrid } from "@/state/hybrid-store";
import { Badge, Dot } from "@/components/ui/primitives";
import { SyncBadge } from "@/components/shop/OrderTimeline";
import { ORDER_STATUS_LABEL } from "@/lib/shop/orders";
import { inr } from "@/lib/shop/catalog";
import { formatTime, cn } from "@/lib/utils";

export function HistorySidebar() {
  const h = useHybrid();
  const queued = h.orders.filter((o) => o.sync === "queued").length + h.runs.filter((r) => r.sync === "queued").length;

  return (
    <aside className="flex w-72 shrink-0 flex-col border-r border-border bg-surface">
      {(queued > 0 || h.syncing) && (
        <div className="flex items-center gap-2 border-b border-border bg-cloud-soft px-4 py-2 text-[12.5px] text-[#6a4610]">
          {h.syncing ? <Loader2 className="size-3.5 animate-spin" /> : <CloudUpload className="size-3.5" />}
          {h.syncing ? "Syncing queued items…" : `${queued} item${queued > 1 ? "s" : ""} waiting to sync`}
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {/* Pudavai has no orders; the shell's section only shows if old orders exist in this browser. */}
        {h.orders.length > 0 && <SectionHead icon={<Package className="size-4" />} title="My Orders" count={h.orders.length} />}
        {h.orders.length === 0 ? null : (
          <ul className="divide-y divide-border border-b border-border">
            {h.orders.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  onClick={() => h.openOrder(o.id)}
                  className={cn(
                    "w-full px-4 py-3 text-left transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none",
                    h.shop.orderId === o.id && h.moduleId === "shop" && h.shop.step === 4 && "bg-muted",
                  )}
                >
                  <span className="block truncate text-[13.5px] font-medium">{o.productName}</span>
                  <div className="mt-1 flex items-center gap-2 text-[12px] text-muted-foreground">
                    <span className="font-mono text-foreground">{inr(o.price.total)}</span>
                    <span aria-hidden>·</span>
                    <span>{ORDER_STATUS_LABEL[o.status]}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <SyncBadge order={o} />
                    <span className="text-[11.5px] text-muted-foreground">{formatTime(o.createdAt)}</span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}

        <SectionHead icon={<History className="size-4" />} title="Recent requests" count={h.runs.length} note="redacted" />
        {h.runs.length === 0 ? (
          <p className="px-4 pb-4 text-[13px] leading-relaxed text-muted-foreground">AI requests appear here, with personal details removed.</p>
        ) : (
          <ul className="divide-y divide-border">
            {h.runs.slice(0, 12).map((r) => (
              <li key={r.id} className="group relative">
                <button
                  type="button"
                  onClick={() => h.openRun(r)}
                  className="w-full px-4 py-2.5 text-left transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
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
                      <Badge tone="cloud" className="px-1.5 py-0 text-[11px]">
                        Queued
                      </Badge>
                    )}
                  </div>
                </button>
                <button
                  type="button"
                  aria-label="Delete request"
                  onClick={() => h.deleteRun(r.id)}
                  className="absolute right-3 top-2.5 rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-surface hover:text-danger focus-visible:opacity-100 group-hover:opacity-100"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-border px-4 py-3 text-[12px] text-muted-foreground">
        Signed in as <span className="font-medium text-foreground">{h.user?.displayName}</span>
        <span className="block truncate font-mono text-[11px]">{h.user?.uid}</span>
      </div>
    </aside>
  );
}

function SectionHead({ icon, title, count, note }: { icon: ReactNode; title: string; count: number; note?: string }) {
  return (
    <div className="flex items-center gap-2 px-4 pb-2 pt-4">
      <span className="text-muted-foreground">{icon}</span>
      <span className="text-[13.5px] font-semibold">{title}</span>
      <span className="text-[12px] text-muted-foreground">{count}</span>
      {note && <span className="ml-auto text-[11.5px] text-muted-foreground">{note}</span>}
    </div>
  );
}
