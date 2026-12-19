"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidateMemberData } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { friendlyError, type ActionResult } from "@/lib/money";
import { requestToPay } from "@/lib/gateway/marzpay";

function toNumber(v: FormDataEntryValue | null): number {
  const n = Number(String(v ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/** Activate a product (debits recharge, opens a cycle, pays referrals). */
export async function activateProduct(prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const slug = String(formData.get("slug") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.rpc("qm_create_investment", { p_slug: slug });
  if (error) return { ok: false, error: friendlyError(error.message) };
  revalidateMemberData();
  return { ok: true };
}

/**
 * Open a deposit and fire the mobile-money prompt. Deposits are automatic and
 * are NEVER gated by the withdrawal window — they stay open around the clock.
 */
export async function createDeposit(prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const amount = toNumber(formData.get("amount"));
  const phone = String(formData.get("phone") ?? "").trim();
  const network = String(formData.get("network") ?? "mtn");

  const supabase = await createClient();
  const { data: depositId, error } = await supabase.rpc("qm_open_deposit", {
    p_amount: amount,
    p_phone: phone,
    p_network: network,
  });
  if (error) return { ok: false, error: friendlyError(error.message) };

  // Fire the collection prompt; the signed callback settles the row. RLS lets
  // nobody write money tables directly, so the gateway bookkeeping goes
  // through the service-role client.
  const admin = createAdminClient();
  let simulated = false;
  try {
    // MarzPay collection references must be UUID v4. The deposit id already is
    // one, and using it also lets the callback resolve the row without metadata.
    const { error: referenceError } = await admin
      .from("deposits")
      .update({ reference: String(depositId) })
      .eq("id", depositId);
    if (referenceError) throw new Error(`GATEWAY_CONFIG: ${referenceError.message}`);

    const res = await requestToPay({ id: String(depositId), amount, phone, network });
    simulated = Boolean(res.simulated);
    await admin
      .from("deposits")
      .update({ tid: res.tid, gateway_state: res.state })
      .eq("id", depositId);
  } catch (e: any) {
    // Don't leave a silently stuck pending row: record why the prompt failed
    // so the desk sees a failed deposit instead of a ghost.
    await admin
      .from("deposits")
      .update({
        status: "failed",
        failure_reason: String(e?.message ?? "GATEWAY_UNAVAILABLE"),
      })
      .eq("id", depositId);
    return { ok: false, error: friendlyError(e?.message ?? "GATEWAY_UNAVAILABLE: Could not reach the payment gateway.") };
  }

  revalidateMemberData();
  return { ok: true, data: { depositId, simulated } };
}

/** Request a withdrawal. Rules (window/min/fee/eligibility) run inside the RPC. */
export async function createWithdrawal(prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const amount = toNumber(formData.get("amount"));
  const phone = String(formData.get("phone") ?? "").trim();
  const network = String(formData.get("network") ?? "mtn");

  const supabase = await createClient();
  const { error } = await supabase.rpc("qm_open_withdrawal", {
    p_amount: amount,
    p_phone: phone,
    p_network: network,
  });
  if (error) return { ok: false, error: friendlyError(error.message) };

  revalidateMemberData();
  return { ok: true };
}

/** Move earnings (available) into the recharge wallet. */
export async function transferToRecharge(prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const amount = toNumber(formData.get("amount"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("qm_transfer_to_recharge", { p_amount: amount });
  if (error) return { ok: false, error: friendlyError(error.message) };
  revalidateMemberData();
  return { ok: true };
}

/** Daily check-in reward (replay-safe per platform day). */
export async function claimCheckin(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("qm_checkin");
  if (error) return { ok: false, error: friendlyError(error.message) };
  revalidateMemberData();
  return { ok: true };
}
