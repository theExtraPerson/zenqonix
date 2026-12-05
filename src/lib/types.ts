import type { MoneyRules } from "@/lib/supabase/config";

/** A product row as stored in `plans`. */
export type PlanRow = {
  slug: string;
  name: string;
  amount: number;
  daily_return: number;
  duration_days: number;
  badge: string;
  weekend_cashback: number;
  is_active: boolean;
  sort_order: number;
};

/** An activated cycle (investment) with progress. */
export type InvestmentRow = {
  id: string;
  plan_slug: string;
  plan_name: string;
  amount: number;
  daily_return: number;
  duration_days: number;
  total_return: number;
  days_paid: number;
  last_paid_at: string | null;
  status: "active" | "completed";
  started_at: string;
  ends_at: string;
  created_at: string;
};

/** A ledger (transactions) row. */
export type TxnRow = {
  id: string;
  type: string;
  direction: "in" | "out";
  amount: number;
  status: "pending" | "completed" | "rejected";
  label: string;
  detail: string;
  reference: string;
  created_at: string;
};

export type DepositRow = {
  id: string;
  amount: number;
  phone: string;
  network: string;
  status: string;
  reference: string;
  created_at: string;
  settled_at: string | null;
};

export type WithdrawalRow = {
  id: string;
  amount: number;
  fee: number;
  net_amount: number;
  phone: string;
  status: string;
  created_at: string;
  settled_at: string | null;
};

export type TeamMemberRow = {
  user_id: string;
  name: string;
  referral_code: string;
  level: 1 | 2;
  joined_at: string;
  invested_amount: number;
  commission: number;
  status: "awaiting" | "active";
};

export type ProfileSummary = {
  user_id: string;
  name: string;
  username: string;
  referral_code: string;
  created_at: string;
  recharge_balance: number; // cash to invest / activate products
  available_balance: number; // cash to withdraw (earnings land here)
  on_hold: number; // held by a pending withdrawal
  total_invested: number;
  total_earned: number;
  referral_earned: number;
  deposited_total: number;
  withdrawn_total: number;
  active_cycles: number;
  daily_return: number; // sum of daily_return across active cycles
  team_members: number;
  team_volume: number;
  can_withdraw: boolean;
};

/** The whole authenticated payload from one qm_dashboard() round-trip. */
export type Dashboard = {
  profile: ProfileSummary;
  investments: InvestmentRow[];
  transactions: TxnRow[];
  deposits: DepositRow[];
  withdrawals: WithdrawalRow[];
  team: TeamMemberRow[];
  rules: MoneyRules;
  checkin: { claimed_today: boolean; streak: number; bonus: number };
};
