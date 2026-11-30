/**
 * Server-safe half of the theme: constants and the inline <head> script that applies the saved
 * choice before first paint. The client half (useTheme, setTheme) is in theme.tsx; keep the
 * logic of the two in sync.
 */

export const THEME_STORAGE_KEY = "tillset-theme";
export const THEME_MEDIA = "(prefers-color-scheme: dark)";

export const themeScript = `(function(){try{var t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});var d=t==="dark"||(t!=="light"&&window.matchMedia(${JSON.stringify(THEME_MEDIA)}).matches);var r=document.documentElement;r.classList.toggle("dark",d);r.style.colorScheme=d?"dark":"light"}catch(e){}})();`;
