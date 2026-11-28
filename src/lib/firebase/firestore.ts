/**
 * Run history store (Firestore).
 *
 * MOCK implementation (localStorage) that reproduces Firestore's offline
 * behaviour: writes made offline are kept locally as "Queued offline" and
 * flip to "Synced" when the connection returns.
 *
 * Real swap: firebase/firestore with
 *   initializeFirestore(app, { localCache: persistentLocalCache() })
 *   addDoc(collection(db, "users", uid, "runs"), run)
 *   onSnapshot(query(...), { includeMetadataChanges: true }, snap =>
 *     sync = doc.metadata.hasPendingWrites ? "queued" : "synced")
 * Keep the RunStore interface and the UI does not change.
 */
import type { Order, SavedRun } from "@/lib/hybrid/types";
import { advanceOrder } from "@/lib/shop/orders";
import { safeStorage } from "@/lib/storage";

const KEY = (uid: string) => `hybrid-shell.runs.${uid}`;

export interface RunStore {
  list(uid: string): Promise<SavedRun[]>;
  save(run: Omit<SavedRun, "id" | "sync">, opts: { online: boolean }): Promise<SavedRun>;
  /** Push queued writes. Returns the updated list. */
  flushQueue(uid: string): Promise<SavedRun[]>;
  remove(uid: string, id: string): Promise<void>;
}

function read(uid: string): SavedRun[] {
  try {
    const raw = safeStorage.get(KEY(uid));
    return raw ? (JSON.parse(raw) as SavedRun[]) : [];
  } catch {
    return [];
  }
}

function write(uid: string, runs: SavedRun[]) {
  safeStorage.set(KEY(uid), JSON.stringify(runs.slice(0, 100)));
}

export const mockRunStore: RunStore = {
  async list(uid) {
    return read(uid).sort((a, b) => b.createdAt - a.createdAt);
  },
  async save(run, { online }) {
    const saved: SavedRun = {
      ...run,
      id: "run_" + Math.random().toString(36).slice(2, 10),
      sync: online ? "synced" : "queued",
    };
    if (online) await new Promise((r) => setTimeout(r, 180));
    write(run.uid, [saved, ...read(run.uid)]);
    return saved;
  },
  async flushQueue(uid) {
    const runs = read(uid);
    if (!runs.some((r) => r.sync === "queued")) return runs;
    await new Promise((r) => setTimeout(r, 600));
    const synced = runs.map((r) => ({ ...r, sync: "synced" as const }));
    write(uid, synced);
    return synced;
  },
  async remove(uid, id) {
    write(
      uid,
      read(uid).filter((r) => r.id !== id),
    );
  },
};

/* ------------------------------------------------------------------ */
/* Orders (HybridCart AI)                                              */
/* ------------------------------------------------------------------ */
/**
 * Order store with the same offline behaviour as RunStore: an order placed or
 * advanced while offline is "queued" and syncs on reconnect.
 *
 * The document holds product, seller, quantity, price and status only. The
 * delivery address and the shopping profile are never part of it.
 *
 * Real swap: users/{uid}/orders/{id} with persistentLocalCache and
 * metadata.hasPendingWrites → sync.
 */

const ORDERS_KEY = (uid: string) => `hybridcart.orders.${uid}`;

export interface OrderStore {
  list(uid: string): Promise<Order[]>;
  place(order: Omit<Order, "id" | "sync" | "history" | "status">, opts: { online: boolean }): Promise<Order>;
  /** Demo: move the order to the next status (seller-side events are simulated). */
  advance(uid: string, id: string, opts: { online: boolean }): Promise<Order[]>;
  flushQueue(uid: string): Promise<Order[]>;
}

function readOrders(uid: string): Order[] {
  try {
    const raw = safeStorage.get(ORDERS_KEY(uid));
    return raw ? (JSON.parse(raw) as Order[]) : [];
  } catch {
    return [];
  }
}

function writeOrders(uid: string, orders: Order[]) {
  safeStorage.set(ORDERS_KEY(uid), JSON.stringify(orders.slice(0, 100)));
}

const byNewest = (a: Order, b: Order) => b.createdAt - a.createdAt;

export const mockOrderStore: OrderStore = {
  async list(uid) {
    return readOrders(uid).sort(byNewest);
  },
  async place(o, { online }) {
    const order: Order = {
      ...o,
      id: "ord_" + Math.random().toString(36).slice(2, 10),
      status: "placed",
      history: [{ status: "placed", at: o.createdAt }],
      sync: online ? "synced" : "queued",
    };
    if (online) await new Promise((r) => setTimeout(r, 220));
    writeOrders(o.uid, [order, ...readOrders(o.uid)]);
    return order;
  },
  async advance(uid, id, { online }) {
    const next = readOrders(uid).map((o) =>
      o.id === id ? { ...advanceOrder(o, Date.now()), sync: online ? ("synced" as const) : ("queued" as const) } : o,
    );
    writeOrders(uid, next);
    return next.sort(byNewest);
  },
  async flushQueue(uid) {
    const orders = readOrders(uid);
    if (!orders.some((o) => o.sync === "queued")) return orders.sort(byNewest);
    await new Promise((r) => setTimeout(r, 700));
    const synced = orders.map((o) => ({ ...o, sync: "synced" as const }));
    writeOrders(uid, synced);
    return synced.sort(byNewest);
  },
};
