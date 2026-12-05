"use client";

import { useEffect, useState } from "react";

/** Header theme toggle. Persists to localStorage and flips [data-theme] on <html>. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const current = (document.documentElement.getAttribute("data-theme") as "dark" | "light") || "dark";
    setTheme(current);
  }, []);

  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("zeqonix_theme", next);
    } catch {}
  }

  return (
    <button
      type="button"
      onClick={toggle}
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
