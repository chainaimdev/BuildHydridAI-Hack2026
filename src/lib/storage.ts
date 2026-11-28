/**
 * Memory-first key/value store with best-effort localStorage persistence.
 *
 * Sandboxed or embedded frames (and some privacy modes) may block
 * localStorage, throw on access, or accept writes without keeping them. The
 * app must keep working in all three cases, so the in-memory copy is the
 * source of truth for this page session; localStorage is read once per key and
 * written through when it is available.
 */
const mem = new Map<string, string | null>();

function ls(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export const safeStorage = {
  get(key: string): string | null {
    if (mem.has(key)) return mem.get(key) ?? null;
    let v: string | null = null;
    try {
      v = ls()?.getItem(key) ?? null;
    } catch {
      v = null;
    }
    mem.set(key, v);
    return v;
  },
  set(key: string, value: string) {
    mem.set(key, value);
    try {
      ls()?.setItem(key, value);
    } catch {
      /* not persisted; memory copy still serves this session */
    }
  },
  remove(key: string) {
    mem.set(key, null);
    try {
      ls()?.removeItem(key);
    } catch {
      /* ignore */
    }
  },
};
