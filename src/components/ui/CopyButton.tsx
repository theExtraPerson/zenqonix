"use client";

import { useState } from "react";

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch {}
  }
  return (
    <button
      onClick={copy}
      className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted"
    >
      {done ? "Copied" : label}
    </button>
  );
}

export function ShareButton({
  value,
  title,
  text,
}: {
  value: string;
  title?: string;
  text?: string;
}) {
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title, text, url: value });
      else await navigator.clipboard.writeText(text ? `${text} ${value}` : value);
    } catch {}
  }
  return (
    <button
      onClick={share}
      className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
    >
      Share
    </button>
  );
}
