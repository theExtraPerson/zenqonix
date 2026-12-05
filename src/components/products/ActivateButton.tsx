"use client";

import { useActionState } from "react";
import { activateProduct } from "@/app/actions/money";
import type { ActionResult } from "@/lib/money";

/** Inline activation CTA — debits recharge, opens a cycle, pays referrals. */
export function ActivateButton({ slug, label = "Activate now" }: { slug: string; label?: string }) {
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(activateProduct, null);

  return (
    <div>
      <form action={formAction}>
        <input type="hidden" name="slug" value={slug} />
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
        >
          {pending ? "Activating…" : label}
        </button>
      </form>
      {state && !state.ok && <p className="mt-2 text-xs text-danger">{state.error}</p>}
      {state?.ok && <p className="mt-2 text-xs text-success">Product activated.</p>}
    </div>
  );
}
