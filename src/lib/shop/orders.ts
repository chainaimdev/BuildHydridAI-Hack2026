/**
 * Order status machine (simulated, labelled demo in the UI):
 *   Placed → Accepted by seller → Packed → Shipped → Delivered
 * Pure; the OrderStore persists the result.
 */
import type { Order, OrderStatus } from "@/lib/hybrid/types";

export const ORDER_FLOW: OrderStatus[] = ["placed", "accepted", "packed", "shipped", "delivered"];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  placed: "Placed",
  accepted: "Accepted by seller",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
};

export function nextStatus(s: OrderStatus): OrderStatus | null {
  const i = ORDER_FLOW.indexOf(s);
  return i >= 0 && i < ORDER_FLOW.length - 1 ? ORDER_FLOW[i + 1] : null;
}

/** Returns the advanced order, or the same order if it is already delivered. */
export function advanceOrder(o: Order, at: number): Order {
  const n = nextStatus(o.status);
  if (!n) return o;
  return { ...o, status: n, history: [...o.history, { status: n, at }] };
}

export function statusIndex(s: OrderStatus): number {
  return ORDER_FLOW.indexOf(s);
}
