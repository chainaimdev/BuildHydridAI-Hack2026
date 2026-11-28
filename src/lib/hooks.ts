"use client";

import { useSyncExternalStore } from "react";
import { getServices } from "@/lib/firebase";

const noop = () => () => {};

/** False during SSR/hydration, true once running in the browser. */
export function useIsClient(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}

export function useCurrentUser() {
  const auth = getServices().auth;
  return useSyncExternalStore(auth.subscribe, auth.currentUser, () => null);
}
