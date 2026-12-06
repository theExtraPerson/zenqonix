"use client";

import { useActionState, useState } from "react";
import { upsertPlan } from "@/app/admin/actions";
import type { ActionResult } from "@/lib/money";

type P = {
  slug?: string;
  name?: string;
  amount?: number;
  daily_return?: number;
  duration_days?: number;
  badge?: string;
  weekend_cashback?: number;
  is_active?: boolean;
  sort_order?: number;
};

export function PlanForm({ plan = {} }: { plan?: P }) {
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(upsertPlan, null);
  const [open, setOpen] = useState(false);

  return (
    <div className="card p-4">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between text-left">
        <span className="font-semibold">{plan.name ?? "New product"}</span>
        <span className="text-xs text-muted-foreground">{open ? "Close" : "Edit"}</span>
      </button>

      {open && (
        <form action={formAction} className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs">
              <span className="eyebrow">Slug</span>
              <input name="slug" defaultValue={plan.slug} required className="input" readOnly={!!plan.slug} />
            </label>
            <label className="text-xs">
              <span className="eyebrow">Name</span>
              <input name="name" defaultValue={plan.name} required className="input" />
            </label>
            <label className="text-xs">
              <span className="eyebrow">Price</span>
              <input name="amount" type="number" defaultValue={plan.amount} required className="input" />
            </label>
            <label className="text-xs">
              <span className="eyebrow">Daily return</span>
              <input name="daily" type="number" defaultValue={plan.daily_return} required className="input" />
            </label>
            <label className="text-xs">
              <span className="eyebrow">Duration (days)</span>
              <input name="days" type="number" defaultValue={plan.duration_days} required className="input" />
            </label>
            <label className="text-xs">
              <span className="eyebrow">Badge</span>
              <select name="badge" defaultValue={plan.badge ?? "TRADE"} className="input">
                <option>TRADE</option>
                <option>AUTO</option>
                <option>VIP</option>
              </select>
            </label>
            <label className="text-xs">
              <span className="eyebrow">Weekend cashback</span>
              <input name="weekend" type="number" defaultValue={plan.weekend_cashback ?? 0} className="input" />
            </label>
            <label className="text-xs">
              <span className="eyebrow">Sort</span>
              <input name="sort" type="number" defaultValue={plan.sort_order ?? 0} className="input" />
            </label>
            <label className="text-xs">
              <span className="eyebrow">Active</span>
              <select name="active" defaultValue={String(plan.is_active ?? true)} className="input">
                <option value="true">Active</option>
                <option value="false">Retired</option>
              </select>
            </label>
          </div>

          {state && !state.ok && <p className="text-xs text-danger">{state.error}</p>}
          {state?.ok && <p className="text-xs text-success">Saved.</p>}

          <button
            disabled={pending}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {pending ? "Saving…" : "Save product"}
          </button>
        </form>
      )}
    </div>
  );
}
