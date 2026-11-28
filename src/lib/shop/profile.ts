/**
 * Local-only shopping profile (sizes, brands, styles, colours, budget).
 *
 * Stored in this browser's localStorage and nowhere else. It is never part of
 * a cloud prompt: the store only passes toLocalContext() to on-device runs,
 * and cloud results are re-ranked with it on the device (match.ts).
 *
 * useSyncExternalStore-friendly: get() returns the same object until it changes.
 */
import type { ShoppingProfile } from "@/lib/hybrid/types";
import { safeStorage } from "@/lib/storage";

const KEY = "hybridcart.profile.v1";

export const EMPTY_PROFILE: ShoppingProfile = { brands: [], styles: [], colors: [], updatedAt: 0 };

const listeners = new Set<() => void>();
let cache: { raw: string | null; value: ShoppingProfile } = { raw: null, value: EMPTY_PROFILE };

function readRaw(): string | null {
  return safeStorage.get(KEY);
}

export const ProfileStore = {
  get(): ShoppingProfile {
    if (typeof window === "undefined") return EMPTY_PROFILE;
    const raw = readRaw();
    if (raw !== cache.raw) {
      let value = EMPTY_PROFILE;
      try {
        value = raw ? { ...EMPTY_PROFILE, ...(JSON.parse(raw) as Partial<ShoppingProfile>) } : EMPTY_PROFILE;
      } catch {
        value = EMPTY_PROFILE;
      }
      cache = { raw, value };
    }
    return cache.value;
  },
  getServer(): ShoppingProfile {
    return EMPTY_PROFILE;
  },
  set(patch: Partial<ShoppingProfile>) {
    const value = { ...ProfileStore.get(), ...patch, updatedAt: Date.now() };
    const raw = JSON.stringify(value);
    safeStorage.set(KEY, raw);
    cache = { raw, value };
    listeners.forEach((l) => l());
  },
  clear() {
    safeStorage.remove(KEY);
    cache = { raw: null, value: EMPTY_PROFILE };
    listeners.forEach((l) => l());
  },
  subscribe(cb: () => void) {
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  },
};

export function isProfileEmpty(p: ShoppingProfile): boolean {
  return !p.topSize && !p.bottomSize && !p.footwearSize && !p.brands.length && !p.styles.length && !p.colors.length && !p.budgetMin && !p.budgetMax;
}

/**
 * Short text summary for ON-DEVICE prompts only. The store never passes this
 * to a cloud request.
 */
export function toLocalContext(p: ShoppingProfile): string | null {
  if (isProfileEmpty(p)) return null;
  const parts: string[] = [];
  const sizes = [p.topSize && `top ${p.topSize}`, p.bottomSize && `bottom ${p.bottomSize}`, p.footwearSize && `footwear ${p.footwearSize}`].filter(Boolean);
  if (sizes.length) parts.push(`sizes: ${sizes.join(", ")}`);
  if (p.brands.length) parts.push(`liked brands: ${p.brands.join(", ")}`);
  if (p.styles.length) parts.push(`styles: ${p.styles.join(", ")}`);
  if (p.colors.length) parts.push(`colours: ${p.colors.join(", ")}`);
  if (p.budgetMin || p.budgetMax) parts.push(`usual budget: ${p.budgetMin ?? 0}–${p.budgetMax ?? "any"} INR`);
  return `Shopper profile (on-device only): ${parts.join("; ")}.`;
}
