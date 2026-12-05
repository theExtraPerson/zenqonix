"use client";

import { useActionState } from "react";
import { setSetting } from "@/app/admin/actions";
import type { ActionResult } from "@/lib/money";

export function SettingField({
  settingKey,
  label,
  value,
  hint,
}: {
  settingKey: string;
  label: string;
  value: string;
  hint?: string;
}) {
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(setSetting, null);
  return (
    <form action={formAction} className="card flex items-end gap-3 p-4">
      <input type="hidden" name="key" value={settingKey} />
      <label className="flex-1">
        <span className="eyebrow">{label}</span>
        <input name="value" defaultValue={value} className="input" />
        {hint && <span className="mt-1 block text-[11px] text-muted-foreground">{hint}</span>}
      </label>
      <button
        disabled={pending}
        className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
      >
        {pending ? "…" : "Save"}
      </button>
      {state && !state.ok && <span className="text-xs text-danger">{state.error}</span>}
      {state?.ok && <span className="text-xs text-success">Saved</span>}
    </form>
  );
}
