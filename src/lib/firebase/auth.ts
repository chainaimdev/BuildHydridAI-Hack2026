/**
 * Auth service — 1-click demo login.
 *
 * MOCK implementation (localStorage). Real swap: firebase/auth
 *   const auth = getAuth(app); const cred = await signInAnonymously(auth);
 *   onAuthStateChanged(auth, ...) → map cred.user to DemoUser.
 * Keep the AuthService interface and the UI does not change.
 */
import type { DemoUser } from "@/lib/hybrid/types";
import { safeStorage } from "@/lib/storage";

const KEY = "hybrid-shell.user";

export interface AuthService {
  /** Must return the same object while the user is unchanged (useSyncExternalStore snapshot). */
  currentUser(): DemoUser | null;
  /** Notifies on sign-in / sign-out. Returns an unsubscribe function. */
  subscribe(cb: () => void): () => void;
  signInAsDemoUser(): Promise<DemoUser>;
  signOut(): Promise<void>;
}

const listeners = new Set<() => void>();
let cache: { raw: string | null; user: DemoUser | null } = { raw: null, user: null };
const notify = () => listeners.forEach((l) => l());

export const mockAuth: AuthService = {
  currentUser() {
    if (typeof window === "undefined") return null;
    const raw = safeStorage.get(KEY);
    if (raw !== cache.raw) {
      let user: DemoUser | null = null;
      try {
        user = raw ? (JSON.parse(raw) as DemoUser) : null;
      } catch {
        user = null;
      }
      cache = { raw, user };
    }
    return cache.user;
  },
  subscribe(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
  async signInAsDemoUser() {
    await new Promise((r) => setTimeout(r, 350));
    const user: DemoUser = {
      uid: "demo-" + Math.random().toString(36).slice(2, 10),
      displayName: "Demo User",
      isAnonymous: true,
    };
    const raw = JSON.stringify(user);
    safeStorage.set(KEY, raw);
    cache = { raw, user };
    notify();
    return user;
  },
  async signOut() {
    safeStorage.remove(KEY);
    cache = { raw: null, user: null };
    notify();
  },
};
