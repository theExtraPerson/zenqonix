"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidateMemberData } from "@/lib/data";
import { friendlyError, type ActionResult } from "@/lib/money";

function reval() {
  revalidateMemberData();
  revalidatePath("/admin");
  revalidatePath("/admin/deposits");
  revalidatePath("/admin/withdrawals");
  revalidatePath("/admin/plans");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/members");
  revalidatePath("/admin/admins");
  revalidatePath("/admin/audit");
}

async function recordGatewayEvent(id: string, kind: "deposit" | "withdrawal", raw: any) {
  const { parseCallback } = await import("@/lib/gateway/marzpay");
  const event = parseCallback(raw);
  if (!event || event.entityId !== id || event.kind !== kind) {
    throw new Error("GATEWAY_UNAVAILABLE: MarzPay returned an unrecognized transaction.");
  }
  const admin = createAdminClient();
  const { error } = await admin.rpc("qm_hook_marzpay", {
    p_entity_id: event.entityId,
    p_kind: event.kind,
    p_status: event.status,
    p_tid: event.tid,
    p_net: event.net,
    p_charge: event.charge,
    p_payload: event.payload,
  });
  if (error) throw new Error(error.message);
  return event;
}

export async function confirmDeposit(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("qm_admin_confirm_deposit", { p_deposit_id: fd.get("id") });
  if (error) return { ok: false, error: friendlyError(error.message) };
  reval();
  return { ok: true };
}

export async function rejectDeposit(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("qm_admin_reject_deposit", {
    p_deposit_id: fd.get("id"),
    p_reason: String(fd.get("reason") ?? "rejected"),
  });
  if (error) return { ok: false, error: friendlyError(error.message) };
  reval();
  return { ok: true };
}

export async function payWithdrawal(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("qm_admin_pay_withdrawal", { p_withdrawal_id: fd.get("id") });
  if (error) return { ok: false, error: friendlyError(error.message) };
  reval();
  return { ok: true };
}

/** Pay via MarzPay (/send-money). Deterministic ref WD-<id> prevents double-pay. */
export async function disburseWithdrawal(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const id = String(fd.get("id"));
  // RLS only lets members read THEIR OWN withdrawals, so the desk must read
  // through the service client — the user-session client returns no rows here
  // and the payout would wrongly fail with "Withdrawal not found".
  const admin = createAdminClient();
  const { data: wd } = await admin
    .from("withdrawals")
    .select("amount,net_amount,phone,network,status")
    .eq("id", id)
    .single();
  if (!wd) return { ok: false, error: "Withdrawal not found." };
  if (wd.status !== "pending") return { ok: false, error: "This withdrawal has already been submitted." };
  try {
    const { disburse } = await import("@/lib/gateway/marzpay");
    const res = await disburse({ id, amount: Number(wd.net_amount), phone: wd.phone, network: wd.network });
    if (res.simulated) {
      const supabase = await createClient();
      const { error } = await supabase.rpc("qm_admin_pay_withdrawal", { p_withdrawal_id: id });
      if (error) return { ok: false, error: friendlyError(error.message) };
    } else {
      // A create response is never proof of payment. The final callback or the
      // desk's status enquiry settles the withdrawal through the shared RPC.
      const { error } = await admin
        .from("withdrawals")
        .update({ tid: res.tid, gateway_state: res.state, status: "processing" })
        .eq("id", id)
        .eq("status", "pending");
      if (error) return { ok: false, error: friendlyError(error.message) };
    }
  } catch (e: any) {
    return { ok: false, error: friendlyError(e?.message ?? "GATEWAY_UNAVAILABLE: Could not reach the gateway.") };
  }
  reval();
  return { ok: true };
}

export async function failWithdrawal(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("qm_admin_fail_withdrawal", {
    p_withdrawal_id: fd.get("id"),
    p_reason: String(fd.get("reason") ?? "rejected by admin"),
  });
  if (error) return { ok: false, error: friendlyError(error.message) };
  reval();
  return { ok: true };
}

export async function adjustWallet(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("qm_admin_adjust_wallet", {
    p_user_id: fd.get("user_id"),
    p_wallet: String(fd.get("wallet") ?? "available"),
    p_delta: Number(fd.get("delta")),
    p_reason: String(fd.get("reason") ?? ""),
  });
  if (error) return { ok: false, error: friendlyError(error.message) };
  reval();
  return { ok: true };
}

/** Pull the live gateway state for a queued withdrawal (desk enquiry). */
export async function checkWithdrawalStatus(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const id = String(fd.get("id"));
  const admin = createAdminClient();
  const { data: wd } = await admin.from("withdrawals").select("reference,tid,status").eq("id", id).single();
  if (!wd) return { ok: false, error: "Withdrawal not found." };
  try {
    const { enquiry } = await import("@/lib/gateway/marzpay");
    const res = await enquiry(wd.tid || wd.reference, "disbursement");
    if (!("state" in res)) return { ok: false, error: "Gateway is not configured — nothing to check." };
    const event = await recordGatewayEvent(id, "withdrawal", res.raw);
    reval();
    return {
      ok: true,
      data: { message: `Gateway state: ${event.status.toUpperCase()} (${res.tid.slice(0, 14)}…)` },
    };
  } catch (e: any) {
    return { ok: false, error: friendlyError(e?.message ?? "GATEWAY_UNAVAILABLE: Could not check the payment status.") };
  }
}

/** Pull the live gateway state for a pending deposit (desk enquiry). */
export async function checkDepositStatus(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const id = String(fd.get("id"));
  const admin = createAdminClient();
  const { data: dep } = await admin.from("deposits").select("reference,tid,status").eq("id", id).single();
  if (!dep) return { ok: false, error: "Deposit not found." };
  try {
    const { enquiry } = await import("@/lib/gateway/marzpay");
    const res = await enquiry(dep.tid || dep.reference, "collection");
    if (!("state" in res)) return { ok: false, error: "Gateway is not configured — nothing to check." };
    const event = await recordGatewayEvent(id, "deposit", res.raw);
    reval();
    return {
      ok: true,
      data: { message: `Gateway state: ${event.status.toUpperCase()} (${res.tid.slice(0, 14)}…)` },
    };
  } catch (e: any) {
    return { ok: false, error: friendlyError(e?.message ?? "GATEWAY_UNAVAILABLE: Could not check the payment status.") };
  }
}

export async function setBanned(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("qm_admin_set_banned", {
    p_user_id: fd.get("user_id"),
    p_banned: fd.get("banned") === "true",
  });
  if (error) return { ok: false, error: friendlyError(error.message) };
  reval();
  return { ok: true };
}

export async function upsertPlan(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("qm_admin_upsert_plan", {
    p_slug: String(fd.get("slug")),
    p_name: String(fd.get("name")),
    p_amount: Number(fd.get("amount")),
    p_daily: Number(fd.get("daily")),
    p_days: Number(fd.get("days")),
    p_badge: String(fd.get("badge") || "TRADE"),
    p_weekend: Number(fd.get("weekend") || 0),
    p_active: fd.get("active") !== "false",
    p_sort: Number(fd.get("sort") || 0),
  });
  if (error) return { ok: false, error: friendlyError(error.message) };
  reval();
  return { ok: true };
}

export async function setSetting(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("qm_admin_set_setting", {
    p_key: String(fd.get("key")),
    p_value: String(fd.get("value")),
  });
  if (error) return { ok: false, error: friendlyError(error.message) };
  reval();
  return { ok: true };
}

export async function grantAdmin(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("qm_admin_grant", { p_username: String(fd.get("username")) });
  if (error) return { ok: false, error: friendlyError(error.message) };
  reval();
  return { ok: true };
}

export async function revokeAdmin(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("qm_admin_revoke", { p_user_id: fd.get("user_id") });
  if (error) return { ok: false, error: friendlyError(error.message) };
  reval();
  return { ok: true };
}

/** Manual trigger of the daily credit loop (admin-guarded RPC). */
export async function runPayouts(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("qm_admin_run_payouts");
  if (error) return { ok: false, error: friendlyError(error.message) };
  reval();
  return { ok: true };
}
