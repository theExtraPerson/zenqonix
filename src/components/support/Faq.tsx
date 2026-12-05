"use client";

import { useState } from "react";

export function Faq({ items }: { items: { q: string; a: string }[] }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <ul className="card divide-y divide-border">
      {items.map((it, i) => (
        <li key={i}>
          <button
            onClick={() => setOpen(open === i ? null : i)}
            className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold"
          >
            {it.q}
            <span className="text-muted-foreground">{open === i ? "−" : "+"}</span>
          </button>
          {open === i && <p className="px-4 pb-3 text-sm text-muted-foreground">{it.a}</p>}
        </li>
      ))}
    </ul>
  );
}
