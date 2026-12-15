"use client";

import { useActionState } from "react";
import type { ActionResult } from "@/lib/money";

/**
 * "Check status" for the desk: runs the gateway enquiry server action and
 * prints the returned message (or error) inline. Read-only.
 */
export function CheckStatus({
  action,
  id,
  label = "Check status",
}: {
  action: (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;
  id: string;
  label?: string;
}) {
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(action, null);

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <form action={formAction}>
        <input type="hidden" name="id" value={id} />
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-muted-foreground disabled:opacity-60"
        >
          {pending ? "Checking…" : label}
        </button>
      </form>
      {state && !state.ok && <span className="text-[11px] text-danger">{state.error}</span>}
      {state?.ok && state.data ? (
        <span className="text-[11px] text-success">{(state.data as { message: string }).message}</span>
      ) : null}
    </div>
  );
}
