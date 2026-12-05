import { createClient } from "@/lib/supabase/server";

export type AdminMetrics = {
  members_total: number;
  members_today: number;
  active_cycles: number;
  deposits_received: number;
  withdrawals_paid: number;
  fees_collected: number;
  returns_paid: number;
  commission_paid: number;
  wallet_liability: number;
};

export type AdminData = {
  metrics: AdminMetrics;
  deposits: any[];
  withdrawals: any[];
  plans: any[];
  settings: Record<string, string>;
  admins: any[];
  audit: any[];
};

/** One round-trip for the ops desk (qm_admin_dashboard()). */
export async function getAdminData(): Promise<AdminData | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("qm_admin_dashboard");
  if (error || !data) return null;
  return data as AdminData;
}

export async function searchMembers(q: string): Promise<any[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("qm_admin_search_members", { p_q: q });
  if (error) return [];
  return (data as any[]) ?? [];
}

export async function memberDetail(userId: string): Promise<any | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("qm_admin_member_detail", { p_user_id: userId });
  if (error) return null;
  return data;
}
