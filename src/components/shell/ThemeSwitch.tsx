"use client";

import { useSyncExternalStore } from "react";
import {
  applyTheme,
  currentTheme,
  defaultTheme,
  enabledThemes,
  subscribeTheme,
  THEME_LABEL,
} from "@/lib/theme";
import { cn } from "@/lib/utils";

/**
 * The five-swatch palette picker in the top bar.
 *
 * The theme lives on the DOM and in storage, so it is read through
 * useSyncExternalStore (the pattern src/lib/hooks.ts already uses), with the
 * configured default as the server snapshot. The visible colours never flash:
 * the boot script in app/layout.tsx has already set data-theme, and this
 * component only catches up the pressed state.
 */
export function ThemeSwitch({ className }: { className?: string }) {
  const theme = useSyncExternalStore(subscribeTheme, currentTheme, () => defaultTheme);

  // One palette offered means nothing to pick.
  if (enabledThemes.length < 2) return null;

  return (
    <div
      role="group"
      aria-label="Choose a visual theme"
      className={cn("flex items-center gap-[7px] rounded-full border border-border bg-surface/75 px-2 py-[5px]", className)}
    >
      {enabledThemes.map((id) => (
        <button
          key={id}
          type="button"
          // .theme-dot carries the swatch gradient (app/globals.css); it is the
          // one place a literal colour is right, since a swatch cannot be
          // painted in the theme currently in force.
          className={cn(
            "theme-dot size-[18px] shrink-0 rounded-full border-2 border-white/85 p-0 shadow-[0_0_0_1px_var(--color-overlay)] transition-transform",
            "aria-pressed:scale-[1.16] aria-pressed:shadow-[0_0_0_2px_var(--color-foreground)]",
          )}
          data-theme={id}
          title={THEME_LABEL[id]}
          aria-label={`${THEME_LABEL[id]} theme`}
          aria-pressed={theme === id}
          onClick={() => applyTheme(id)}
        />
      ))}
    </div>
  );
}
