"use client";

import { Check, CloudUpload, Loader2, Plus, Truck } from "lucide-react";
import type { Order } from "@/lib/hybrid/types";
import { useHybrid } from "@/state/hybrid-store";
import { Badge, Card, CardBody, CardHeader, CardTitle } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { ORDER_FLOW, ORDER_STATUS_LABEL, nextStatus, statusIndex } from "@/lib/shop/orders";
import { inr } from "@/lib/shop/catalog";
import { formatTime, cn } from "@/lib/utils";

export function SyncBadge({ order }: { order: Order }) {
  const h = useHybrid();
  if (order.sync === "synced")
    return (
      <Badge tone="local">
        <Check className="size-3" /> Synced
      </Badge>
    );
  return (
    <Badge tone="cloud">
      {h.syncing ? <Loader2 className="size-3 animate-spin" /> : <CloudUpload className="size-3" />}
      {h.syncing ? "Syncing…" : "Queued offline"}
    </Badge>
  );
}

export function OrderTimeline({ order, onNew }: { order: Order; onNew: () => void }) {
  const h = useHybrid();
  const idx = statusIndex(order.status);
  const next = nextStatus(order.status);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <CardTitle>Order tracking</CardTitle>
          <span className="font-mono text-[12px] text-muted-foreground">{order.id}</span>
        </div>
        <div className="flex items-center gap-2">
          <SyncBadge order={order} />
          <Button variant="outline" size="sm" onClick={onNew}>
            <Plus /> New request
          </Button>
        </div>
      </CardHeader>
      <CardBody className="space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-[15px] font-semibold">{order.productName}</h3>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              {order.quantity}
              {order.unit === "metre" ? " m" : order.quantity > 1 ? " pieces" : " piece"}
              {order.size ? ` · size ${order.size}` : ""}
              {order.color ? ` · ${order.color}` : ""} · {order.sellerName}
            </p>
          </div>
          <div className="text-right">
            <p className="font-mono text-[15px] font-semibold">{inr(order.price.total)}</p>
            <p className="text-[12px] text-muted-foreground">Pay on delivery (demo)</p>
          </div>
        </div>

        <ol className="relative grid grid-cols-5 gap-2">
          {ORDER_FLOW.map((s, i) => {
            const done = i <= idx;
            const at = order.history.find((x) => x.status === s)?.at;
            return (
              <li key={s} className="flex flex-col items-center text-center">
                <div className="flex w-full items-center">
                  <div className={cn("h-0.5 flex-1", i === 0 ? "bg-transparent" : i <= idx ? "bg-local" : "bg-border")} />
                  <div
                    className={cn(
                      "grid size-7 shrink-0 place-items-center rounded-full border text-[12px] font-semibold",
                      done ? "border-local bg-local text-white" : "border-border bg-surface text-muted-foreground",
                      i === idx && "ring-4 ring-local-soft",
                    )}
                  >
                    {done ? <Check className="size-3.5" /> : i + 1}
                  </div>
                  <div className={cn("h-0.5 flex-1", i === ORDER_FLOW.length - 1 ? "bg-transparent" : i < idx ? "bg-local" : "bg-border")} />
                </div>
                <p className={cn("mt-2 text-[12.5px] font-medium", !done && "text-muted-foreground")}>{ORDER_STATUS_LABEL[s]}</p>
                <p className="text-[11.5px] text-muted-foreground">{at ? formatTime(at) : "—"}</p>
              </li>
            );
          })}
        </ol>

        <div className="flex items-center justify-between rounded-md border border-dashed border-border bg-background px-4 py-3">
          <p className="text-[12.5px] text-muted-foreground">
            Seller updates are simulated in this demo. Status changes made offline are queued and sync later.
          </p>
          <Button size="sm" variant="outline" disabled={!next} onClick={() => h.advanceOrder(order.id)}>
            <Truck /> {next ? `Simulate: ${ORDER_STATUS_LABEL[next]}` : "Delivered"}
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
