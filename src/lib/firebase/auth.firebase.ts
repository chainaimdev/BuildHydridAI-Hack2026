/**
 * REAL anonymous Auth adapter (firebase/auth).
 *
 * Interface constraints this file must respect — see src/lib/hooks.ts:
 *   useSyncExternalStore(auth.subscribe, auth.currentUser, () => null)
 * passes both members as BARE function references, so neither may use `this`,
 * and currentUser() must be synchronous and return a stable object identity
 * while the signed-in user is unchanged (otherwise React re-renders forever).
 *
 * Firebase auth is async, so the snapshot lives in module state and is filled
 * by onAuthStateChanged; the listener starts lazily on first use and is never
 * torn down, because a teardown on the last unsubscribe would leave a stale
 * snapshot behind for the next subscriber.
 *
 * The listener also restores a previous anonymous session after a reload
 * (Firebase's default persistence is indexedDB), so currentUser() returns null
 * for the first few frames and then flips to the restored user.
 */
import type { User } from "firebase/auth";
import type { DemoUser } from "@/lib/hybrid/types";
import type { AuthService } from "./auth";
import { getFirebaseRuntime } from "./app";

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

let snapshot: DemoUser | null = null;
let listenerStarted = false;

/**
 * Anonymous users have no displayName. The sidebar footer prints displayName
 * and uid on separate lines, so returning the uid here showed it twice.
 */
function toDemoUser(u: User): DemoUser {
  return { uid: u.uid, displayName: u.displayName ?? "Anonymous", isAnonymous: u.isAnonymous };
}

function same(a: DemoUser | null, b: DemoUser | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.uid === b.uid && a.displayName === b.displayName && a.isAnonymous === b.isAnonymous;
}

/** Replace the snapshot only on a real change, to keep its identity stable. */
function setSnapshot(next: DemoUser | null) {
  if (same(snapshot, next)) return;
  snapshot = next;
  notify();
}

async function authInstance() {
  const { app } = await getFirebaseRuntime();
  const { getAuth } = await import("firebase/auth");
  return getAuth(app);
}

function startListener() {
  if (listenerStarted) return;
  listenerStarted = true;
  void (async () => {
    const auth = await authInstance();
    const { onAuthStateChanged } = await import("firebase/auth");
    onAuthStateChanged(auth, (u) => setSnapshot(u ? toDemoUser(u) : null));
  })().catch((e) => {
    // Allow a later call to retry (e.g. config fixed, network back).
    listenerStarted = false;
    console.error("[Heirloom] Auth state listener failed to start:", e);
  });
}

export const firebaseAuth: AuthService = {
  currentUser() {
    if (typeof window === "undefined") return null;
    startListener();
    return snapshot;
  },
  subscribe(cb) {
    listeners.add(cb);
    startListener();
    return () => {
      listeners.delete(cb);
    };
  },
  async signInAsDemoUser() {
    const auth = await authInstance();
    const { signInAnonymously } = await import("firebase/auth");
    startListener();
    const cred = await signInAnonymously(auth);
    const user = toDemoUser(cred.user);
    setSnapshot(user);
    return user;
  },
  async signOut() {
    const auth = await authInstance();
    const { signOut } = await import("firebase/auth");
    await signOut(auth);
    setSnapshot(null);
  },
};
