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
import type { SavedRun } from "@/lib/hybrid/types";
import { safeStorage } from "@/lib/storage";

const KEY = (uid: string) => `hybrid-shell.runs.${uid}`;

/** Why the last attempt to reach the server failed. */
export interface SyncError {
  /** Firebase error code when there is one (e.g. "permission-denied"), else "unknown". */
  code: string;
  message: string;
  /** True when waiting cannot help: the write is lost, not queued. */
  permanent: boolean;
}

export interface RunStore {
  list(uid: string): Promise<SavedRun[]>;
  save(run: Omit<SavedRun, "id" | "sync">, opts: { online: boolean }): Promise<SavedRun>;
  /** Push queued writes. Returns the updated list. */
  flushQueue(uid: string): Promise<SavedRun[]>;
  remove(uid: string, id: string): Promise<void>;
  /** Last server-sync failure, if the implementation tracks one. The mock never fails. */
  lastError?(): SyncError | null;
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
