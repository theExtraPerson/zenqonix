/**
 * src/lib/supabase/config.ts
 * Env-mirrored money rules. These exist ONLY so forms can state the numbers
 * before a round-trip. The authority is always the `platform_settings` row read
 * by the RPCs (qm_setting_*). The fallbacks here MUST equal the RPC fallbacks
 * in supabase/rpc.sql so the two never disagree.
 */

export type MoneyRules = {
  min_deposit: number;
  max_deposit: number;
  min_withdrawal: number;
  withdrawal_fee_percent: number;
  withdrawal_opens_at: string; // HH:MM local
  withdrawal_closes_at: string; // HH:MM local
  earnings_mature_at: string; // HH:MM local (the daily credit hour)
  registration_bonus: number;
  deposit_bonus: number;
  checkin_bonus: number;
  referral_rate_l1: number;
  referral_rate_l2: number;
  weekend_cashback_percent: number;
  weekend_cashback_min_amount: number;
  platform_frozen: boolean;
  freeze_message: string;
};

const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
const bool = (v: string | undefined, d: boolean) =>
  v === undefined ? d : v === "1" || v === "true";

export const RULE_FALLBACK: MoneyRules = {
  min_deposit: 5000,
  max_deposit: 10000000,
  min_withdrawal: 5000,
  withdrawal_fee_percent: 15,
  withdrawal_opens_at: "08:00",
  withdrawal_closes_at: "09:00",
  earnings_mature_at: "09:00",
  registration_bonus: 0,
  deposit_bonus: 500,
  checkin_bonus: 0,
  referral_rate_l1: 10,
  referral_rate_l2: 0.5,
  weekend_cashback_percent: 0,
  weekend_cashback_min_amount: 100000,
  platform_frozen: false,
  freeze_message:
    "Money movement is temporarily paused while we close the books. Please try again shortly.",
};

/** Read the code/env mirror (pre-round-trip display only). */
export function rulesFromEnv(): MoneyRules {
  const e = process.env;
  return {
    min_deposit: num(e.NEXT_PUBLIC_MIN_DEPOSIT, RULE_FALLBACK.min_deposit),
    max_deposit: num(e.NEXT_PUBLIC_MAX_DEPOSIT, RULE_FALLBACK.max_deposit),
    min_withdrawal: num(e.NEXT_PUBLIC_MIN_WITHDRAWAL, RULE_FALLBACK.min_withdrawal),
    withdrawal_fee_percent: num(
      e.NEXT_PUBLIC_WITHDRAWAL_FEE_PERCENT,
      RULE_FALLBACK.withdrawal_fee_percent,
    ),
    withdrawal_opens_at: e.NEXT_PUBLIC_WITHDRAWAL_OPENS_AT ?? RULE_FALLBACK.withdrawal_opens_at,
    withdrawal_closes_at:
      e.NEXT_PUBLIC_WITHDRAWAL_CLOSES_AT ?? RULE_FALLBACK.withdrawal_closes_at,
    earnings_mature_at: e.NEXT_PUBLIC_EARNINGS_MATURE_AT ?? RULE_FALLBACK.earnings_mature_at,
    registration_bonus: num(e.NEXT_PUBLIC_REGISTRATION_BONUS, RULE_FALLBACK.registration_bonus),
    deposit_bonus: num(e.NEXT_PUBLIC_DEPOSIT_BONUS, RULE_FALLBACK.deposit_bonus),
    checkin_bonus: num(e.NEXT_PUBLIC_CHECKIN_BONUS, RULE_FALLBACK.checkin_bonus),
    referral_rate_l1: num(e.NEXT_PUBLIC_REFERRAL_RATE_L1, RULE_FALLBACK.referral_rate_l1),
    referral_rate_l2: num(e.NEXT_PUBLIC_REFERRAL_RATE_L2, RULE_FALLBACK.referral_rate_l2),
    weekend_cashback_percent: num(
      e.NEXT_PUBLIC_WEEKEND_CASHBACK_PERCENT,
      RULE_FALLBACK.weekend_cashback_percent,
    ),
    weekend_cashback_min_amount: num(
      e.NEXT_PUBLIC_WEEKEND_CASHBACK_MIN_AMOUNT,
      RULE_FALLBACK.weekend_cashback_min_amount,
    ),
    platform_frozen: bool(e.NEXT_PUBLIC_PLATFORM_FROZEN, RULE_FALLBACK.platform_frozen),
    freeze_message: e.NEXT_PUBLIC_FREEZE_MESSAGE ?? RULE_FALLBACK.freeze_message,
  };
}

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
