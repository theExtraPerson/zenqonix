"use client";

import { useSyncExternalStore } from "react";

/**
 * Header theme toggle. Persists to localStorage and flips [data-theme] on <html>.
 * The theme lives in a tiny external store so the button always mirrors the
 * attribute set by the pre-paint bootstrap script in layout.tsx (no setState
 * in an effect, no hydration mismatch — SSR snapshot is the default "dark").
 */
type Theme = "dark" | "light";

let current: Theme = "dark";
const listeners = new Set<() => void>();

if (typeof document !== "undefined") {
  current = (document.documentElement.getAttribute("data-theme") as Theme) || "dark";
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function getSnapshot(): Theme {
  return current;
}

function getServerSnapshot(): Theme {
  return "dark";
}

function applyTheme(next: Theme) {
  current = next;
  document.documentElement.setAttribute("data-theme", next);
  try {
    localStorage.setItem("zenqonix_theme", next);
  } catch {}
  listeners.forEach((l) => l());
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  return (
    <button
      type="button"
      onClick={() => applyTheme(theme === "dark" ? "light" : "dark")}
      aria-label="Change theme"
      title="Change theme"
      className={
        "grid h-9 w-9 place-items-center rounded-full border border-border bg-card text-foreground " +
        className
      }
    >
      {theme === "dark" ? "☀" : "☾"}
    </button>
  );
}
