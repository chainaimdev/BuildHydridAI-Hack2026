/**
 * REAL Firestore run-history store.
 *
 * Layout: users/{uid}/{runsCollection}/{autoId} — one document per run.
 *
 * Redaction is NOT performed here. src/state/hybrid-store.tsx redacts before
 * it calls save() and never passes her photo or her words (a private run stores
 * only the purpose line). This adapter must not introduce any path that
 * bypasses that call site.
 *
 * REPORTING FAILURES (the reason this file is shaped the way it is):
 * Firestore's defaults hide an unreachable backend. getDocs() falls back to the
 * local cache and resolves SUCCESSFULLY with whatever is cached, and a write's
 * promise simply never settles. An adapter built on those two calls alone can
 * never tell "synced" from "the server has never heard of us". So:
 *   - reads use getDocsFromServer() while the browser reports online, which
 *     rejects with the real reason instead of silently serving the cache, and
 *     fall back to getDocsFromCache() so offline still works;
 *   - writes record their rejection in lastError() instead of only warning;
 *   - lastError() distinguishes a PERMANENT rejection (rules, auth) from a
 *     transient one (offline), because "queued" is a lie for the first kind.
 *
 * Offline writes: a write's promise settles only on server acknowledgement, so
 * it is not awaited unconditionally — offline it would never settle. The run is
 * reported "queued" until waitForPendingWrites() resolves in flushQueue().
 *
 * ignoreUndefinedProperties is required, not cosmetic: RunResult has seven
 * optional fields and the store passes `valid: req.validate ? ... : undefined`,
 * which Firestore would otherwise reject with "Unsupported field value".
 *
 * Verified against the installed @firebase/firestore (dist/index.d.ts):
 * initializeFirestore(app, settings) with localCache, ignoreUndefinedProperties
 * and experimentalForceLongPolling; persistentLocalCache(settings?);
 * persistentSingleTabManager(settings | undefined); persistentMultipleTabManager();
 * memoryLocalCache(); doc / setDoc / getDocs / getDocsFromServer /
 * getDocsFromCache / deleteDoc / query / orderBy / limit / waitForPendingWrites.
 * Note experimentalAutoDetectLongPolling has defaulted to TRUE since v9.22.0,
 * so it is deliberately not set here; only the force variant is a real lever,
 * and the two cannot be combined.
 */
import type { Firestore, QueryDocumentSnapshot, QuerySnapshot } from "firebase/firestore";
import type { SavedRun } from "@/lib/hybrid/types";
import { appConfig } from "@/lib/config";
import type { RunStore, SyncError } from "./firestore";
import { getFirebaseRuntime } from "./app";

let dbPromise: Promise<Firestore> | null = null;

function getDb(): Promise<Firestore> {
  dbPromise ??= (async () => {
    const { app } = await getFirebaseRuntime();
    const {
      initializeFirestore,
      persistentLocalCache,
      persistentSingleTabManager,
      persistentMultipleTabManager,
      memoryLocalCache,
    } = await import("firebase/firestore");
    const localCache = appConfig.firestore.persistence
      ? persistentLocalCache({
          tabManager: appConfig.firestore.multiTab
            ? persistentMultipleTabManager()
            : persistentSingleTabManager(undefined),
        })
      : memoryLocalCache();
    return initializeFirestore(app, {
      localCache,
      ignoreUndefinedProperties: true,
      // Last resort when WebChannel streaming is blocked by a proxy, VPN or
      // antivirus TLS inspection. Off by default; auto-detection is already on.
      ...(appConfig.firestore.forceLongPolling ? { experimentalForceLongPolling: true } : {}),
    });
  })().catch((e) => {
    dbPromise = null;
    throw e;
  });
  return dbPromise;
}

/** users/{uid}/{runsCollection} */
const runsPath = (uid: string) => ["users", uid, appConfig.firestore.runsCollection] as const;

/** Rejections that will never resolve by waiting: the write is lost, not queued. */
const PERMANENT_CODES = new Set([
  "permission-denied",
  "unauthenticated",
  "invalid-argument",
  "failed-precondition",
  "not-found",
]);

function toSyncError(e: unknown): SyncError {
  const code = typeof e === "object" && e !== null && "code" in e ? String((e as { code: unknown }).code) : "unknown";
  const message = e instanceof Error ? e.message : String(e);
  return { code, message, permanent: PERMANENT_CODES.has(code.replace(/^firestore\//, "")) };
}

let lastError: SyncError | null = null;

function fail(where: string, e: unknown): SyncError {
  lastError = toSyncError(e);
  console.warn(`[Heirloom] Firestore ${where} failed (${lastError.code}): ${lastError.message}`);
  return lastError;
}

function toSavedRun(d: QueryDocumentSnapshot): SavedRun {
  const data = d.data() as Omit<SavedRun, "id" | "sync">;
  return { ...data, id: d.id, sync: d.metadata.hasPendingWrites ? "queued" : "synced" };
}

/** Resolves true if the write was acknowledged within the budget, false otherwise. */
function ackedWithin(write: Promise<unknown>, ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), ms);
    write.then(
      () => {
        clearTimeout(timer);
        resolve(true);
      },
      () => {
        clearTimeout(timer);
        resolve(false);
      },
    );
  });
}

export const firebaseRunStore: RunStore = {
  /** Why the last server sync failed, or null if the last one succeeded. */
  lastError() {
    return lastError;
  },

  async list(uid) {
    const db = await getDb();
    const { collection, getDocsFromServer, getDocsFromCache, query, orderBy, limit } = await import("firebase/firestore");
    const q = query(
      collection(db, ...runsPath(uid)),
      orderBy("createdAt", "desc"),
      limit(appConfig.firestore.historyLimit),
    );

    const online = typeof navigator === "undefined" || navigator.onLine;
    let snap: QuerySnapshot;
    if (online) {
      try {
        // Deliberately NOT getDocs(): that would fall back to the cache and
        // report success even when the backend was never reached.
        snap = await getDocsFromServer(q);
        lastError = null;
      } catch (e) {
        fail("read", e);
        snap = await getDocsFromCache(q);
      }
    } else {
      snap = await getDocsFromCache(q);
    }
    return snap.docs.map(toSavedRun);
  },

  async save(run, { online }) {
    const db = await getDb();
    const { collection, doc, setDoc } = await import("firebase/firestore");
    // doc() with no id generates the id client-side, so a run queued offline
    // already has its final document id and remove() works on it.
    const ref = doc(collection(db, ...runsPath(run.uid)));
    const write = setDoc(ref, run);
    write.then(
      () => {
        lastError = null;
      },
      (e) => fail("write", e),
    );
    const acked = online ? await ackedWithin(write, appConfig.firestore.ackTimeoutMs) : false;
    return { ...run, id: ref.id, sync: acked ? "synced" : "queued" };
  },

  /** Called only when the browser reports it is online (see hybrid-store). */
  async flushQueue(uid) {
    const db = await getDb();
    const { waitForPendingWrites } = await import("firebase/firestore");
    try {
      await waitForPendingWrites(db);
      lastError = null;
    } catch (e) {
      fail("flush", e);
    }
    return firebaseRunStore.list(uid);
  },

  async remove(uid, id) {
    const db = await getDb();
    const { doc, deleteDoc } = await import("firebase/firestore");
    try {
      await deleteDoc(doc(db, ...runsPath(uid), id));
    } catch (e) {
      throw new Error(fail("delete", e).message);
    }
  },
};
