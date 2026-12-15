"use client";

import { useActionState } from "react";
import type { ActionResult } from "@/lib/money";

/**
 * A tiny server-action form button with hidden fields + inline result.
 * Used across the admin desk for one-tap mutations (confirm/pay/reject/etc.).
 * Pass `confirmText` to require an explicit confirmation before money moves.
 */
export function ActionButton({
  action,
  fields,
  label,
  tone = "primary",
  confirmText,
}: {
  action: (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;
  fields: Record<string, string>;
  label: string;
  tone?: "primary" | "danger" | "success" | "muted";
  confirmText?: string;
}) {
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(action, null);
  const toneClass =
    tone === "danger"
      ? "bg-danger text-white"
      : tone === "success"
        ? "bg-success text-white"
        : tone === "muted"
          ? "border border-border text-muted-foreground"
          : "bg-primary text-primary-foreground";

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <form
        action={formAction}
        onSubmit={(e) => {
          if (confirmText && !window.confirm(confirmText)) e.preventDefault();
        }}
      >
        {Object.entries(fields).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <button
          type="submit"
          disabled={pending}
          className={"rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-60 " + toneClass}
        >
          {pending ? "…" : label}
        </button>
      </form>
      {state && !state.ok && <span className="text-[11px] text-danger">{state.error}</span>}
      {state?.ok && <span className="text-[11px] text-success">Done</span>}
    </div>
  );
}
