/**
 * Visual themes.
 *
 * A theme is one block of CSS variables in app/globals.css, selected by the
 * data-theme attribute on <html>. This module owns the list of ids and the
 * remembered choice; nothing here touches app behaviour, routing or data.
 *
 * Why an attribute and not a class: the attribute is set by a tiny script in
 * <head> before first paint (themeBootScript below), so a remembered theme
 * never flashes the default first. React does not render the attribute, so
 * there is nothing for hydration to disagree about.
 *
 * Persistence goes through safeStorage, which already survives blocked or
 * throwing localStorage (sandboxed frames, private modes) by keeping an
 * in-memory copy for the page session.
 */
import { appConfig } from "@/lib/config";
import { safeStorage } from "@/lib/storage";

/** Every palette app/globals.css defines, in picker order (thirteen). */
export const THEMES = [
  "rose",
  "jade",
  "indigo",
  "terracotta",
  "midnight",
  "marigold",
  "rani",
  "vermillion",
  "aubergine",
  "peacock",
  "parrot",
  "bottlegreen",
  "nilam",
] as const;
export type ThemeId = (typeof THEMES)[number];

export const THEME_LABEL: Record<ThemeId, string> = {
  rose: "Silk Rose",
  jade: "Jade",
  indigo: "Indigo",
  terracotta: "Terracotta",
  midnight: "Midnight",
  marigold: "Marigold mandapam",
  rani: "Rani pink & gold",
  vermillion: "Vermillion festival",
  aubergine: "Aubergine & zari",
  peacock: "Peacock & gold",
  parrot: "Kanchi parrot",
  bottlegreen: "Bottle green & rani",
  nilam: "Nilam & gold",
};

export const THEME_STORAGE_KEY = "heirloom.theme";

export function isThemeId(v: unknown): v is ThemeId {
  return typeof v === "string" && (THEMES as readonly string[]).includes(v);
}

/** NEXT_PUBLIC_DEFAULT_THEME, or the first palette if it names an unknown one. */
export const defaultTheme: ThemeId = isThemeId(appConfig.ui.defaultTheme) ? appConfig.ui.defaultTheme : THEMES[0];

/**
 * The palettes this build offers. NEXT_PUBLIC_THEMES narrows the picker (useful
 * for a judge-facing build); unknown ids are dropped, an empty list means all of
 * them, and the default is always reachable even if the flag leaves it out.
 */
export const enabledThemes: ThemeId[] = (() => {
  const wanted = appConfig.ui.themes.filter(isThemeId);
  const list = wanted.length > 0 ? wanted : [...THEMES];
  return list.includes(defaultTheme) ? list : [defaultTheme, ...list];
})();

/** The remembered choice, if it is still one this build offers. */
export function readStoredTheme(): ThemeId | null {
  const v = safeStorage.get(THEME_STORAGE_KEY);
  return isThemeId(v) && enabledThemes.includes(v) ? v : null;
}

/** The theme in force: the visitor's choice, else the configured default. */
export function currentTheme(): ThemeId {
  return readStoredTheme() ?? defaultTheme;
}

/**
 * Subscribers for useSyncExternalStore, so a component can read the theme
 * without a setState-in-effect (the same pattern as src/lib/hooks.ts). The
 * theme lives on the DOM and in storage, not in React state, which is exactly
 * what useSyncExternalStore is for.
 */
const listeners = new Set<() => void>();

export function subscribeTheme(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

/** Repaints the app, remembers the choice and tells subscribers. */
export function applyTheme(id: ThemeId): void {
  if (typeof document !== "undefined") document.documentElement.dataset.theme = id;
  safeStorage.set(THEME_STORAGE_KEY, id);
  for (const l of listeners) l();
}

/**
 * Inlined into <head> and run before first paint. Both interpolated values are
 * build-time constants from this module, never request or user input, and the
 * stored value is only ever compared against that fixed list — so nothing a
 * visitor can write reaches the DOM here.
 */
export function themeBootScript(): string {
  const key = JSON.stringify(THEME_STORAGE_KEY);
  const allowed = JSON.stringify(enabledThemes);
  const fallback = JSON.stringify(defaultTheme);
  return (
    `(function(){var d=document.documentElement;try{` +
    `var v=window.localStorage.getItem(${key});` +
    `d.dataset.theme=${allowed}.indexOf(v)>-1?v:${fallback};` +
    `}catch(e){d.dataset.theme=${fallback};}})();`
  );
}
