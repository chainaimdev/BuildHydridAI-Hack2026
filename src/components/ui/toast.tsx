"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * One transient message at a time, bottom centre.
 *
 * Used for the moments that need saying out loud rather than reading off a
 * panel — "Refused: a private image can never take a cloud-capable route",
 * "Photo added. It will not be uploaded." It is an announcement only: nothing
 * in the app depends on a toast being seen, and no decision is taken here.
 */
export const TOAST_VISIBLE_MS = 2400;
const FADE_MS = 400;

const Ctx = createContext<(message: string) => void>(() => {});

/** notify(message). Safe to call when no provider is mounted — it does nothing. */
export function useToast() {
  return useContext(Ctx);
}

export function ToastProvider({ children, durationMs = TOAST_VISIBLE_MS }: { children: ReactNode; durationMs?: number }) {
  const [message, setMessage] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dropTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback(
    (next: string) => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      if (dropTimer.current) clearTimeout(dropTimer.current);
      setMessage(next);
      setVisible(true);
      hideTimer.current = setTimeout(() => setVisible(false), durationMs);
      // Kept mounted through the fade so the transition has something to fade.
      dropTimer.current = setTimeout(() => setMessage(null), durationMs + FADE_MS);
    },
    [durationMs],
  );

  useEffect(
    () => () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      if (dropTimer.current) clearTimeout(dropTimer.current);
    },
    [],
  );

  return (
    <Ctx.Provider value={notify}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-foreground px-4 py-2.5 text-[12px] text-background transition-all duration-[250ms]",
          visible ? "translate-y-0 opacity-100" : "translate-y-5 opacity-0",
        )}
      >
        {message}
      </div>
    </Ctx.Provider>
  );
}
