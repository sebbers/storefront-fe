"use client";

import { useSyncExternalStore } from "react";

import { THEME_MEDIA as MEDIA, THEME_STORAGE_KEY } from "@/components/theme-script";

/**
 * Light / dark / system theme without a provider. The choice lives in localStorage
 * ("tillset-theme"); the `.dark` class on <html> is what the CSS reads (globals.css).
 * `themeScript` (theme-script.ts) in the root layout applies it before first paint (no flash).
 */

export type Theme = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export { THEME_STORAGE_KEY };

const listeners = new Set<() => void>();

function readTheme(): Theme {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

function systemTheme(): ResolvedTheme {
  return window.matchMedia(MEDIA).matches ? "dark" : "light";
}

function apply(theme: Theme): void {
  const resolved = theme === "system" ? systemTheme() : theme;
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.style.colorScheme = resolved;
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  const media = window.matchMedia(MEDIA);
  const onSystem = () => {
    if (readTheme() === "system") apply("system");
    callback();
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY) {
      apply(readTheme());
      callback();
    }
  };
  media.addEventListener("change", onSystem);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    media.removeEventListener("change", onSystem);
    window.removeEventListener("storage", onStorage);
  };
}

export function setTheme(theme: Theme): void {
  try {
    if (theme === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  apply(theme);
  listeners.forEach((listener) => listener());
}

/** The chosen theme and what it resolves to. On the server (and first render) it's "system"/"light". */
export function useTheme(): { theme: Theme; resolvedTheme: ResolvedTheme; setTheme: (theme: Theme) => void } {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "system" as Theme);
  const resolvedTheme = useSyncExternalStore(
    subscribe,
    () => (theme === "system" ? systemTheme() : theme),
    () => "light" as ResolvedTheme,
  );
  return { theme, resolvedTheme, setTheme };
}
