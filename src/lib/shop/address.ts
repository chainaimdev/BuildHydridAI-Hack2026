/**
 * Delivery address, kept on this device only. It is never written to the
 * order document, never part of an AI prompt, and never synced.
 */
import { safeStorage } from "@/lib/storage";

const KEY = "hybridcart.address.v1";

export const LocalAddress = {
  get(): string {
    return safeStorage.get(KEY) ?? "";
  },
  set(v: string) {
    safeStorage.set(KEY, v);
  },
};
