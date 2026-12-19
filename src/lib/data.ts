import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { Dashboard, PlanRow } from "@/lib/types";
import { rulesFromEnv, type MoneyRules } from "@/lib/supabase/config";

const MEMBER_DATA_PATHS = [
  "/",
  "/deposit",
  "/withdraw",
  "/records",
  "/me",
  "/orders",
  "/mine",
  "/products",
  "/transfer",
  "/team",
  "/invite",
] as const;

/** Invalidate every screen that reads qm_dashboard after any money mutation. */
export function revalidateMemberData() {
  for (const path of MEMBER_DATA_PATHS) revalidatePath(path);
}

/** The signed-in member, or null. */
export async function getCurrentUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

/**
 * The whole authenticated payload in one round-trip (qm_dashboard()).
 * Falls back to an env-mirrored rules set if the RPC is unavailable.
 */
export async function getDashboard(): Promise<Dashboard | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("qm_dashboard");
  if (error || !data) return null;
  // qm_dashboard returns '{}' for "no session" and for auth users that have no
  // profile row; pages assume profile exists, so treat both as signed out.
  const dash = data as Partial<Dashboard>;
  if (!dash.profile) return null;
  return dash as Dashboard;
}

/** The active product catalogue. */
export async function getPlans(): Promise<PlanRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("plans")
    .select("slug,name,amount,daily_return,duration_days,badge,weekend_cashback,is_active,sort_order")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });
  if (error || !data) return [];
  return data as PlanRow[];
}

/** Live rules from the DB (qm_rules()), else the env mirror. */
export async function getRules(): Promise<MoneyRules> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("qm_rules");
  if (error || !data) return rulesFromEnv();
  return data as unknown as MoneyRules;
}

/** Whether the current session is an admin (qm_is_admin()). */
export async function isAdmin(): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("qm_is_admin");
  if (error) return false;
  return Boolean(data);
}
