import { getAdminData } from "@/lib/admin";
import { SettingField } from "@/components/admin/SettingField";

export default async function AdminSettings() {
  const d = await getAdminData();
  const s = d?.settings ?? {};
  const v = (k: string, def = "") => s[k] ?? def;

  return (
    <div>
      <h2 className="mb-1 text-lg font-bold">Money rules</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        These live in <code>platform_settings</code> and are read by every RPC. Changes take effect without a
        deploy. Only withdrawals are window-gated — deposits, investing and transfers stay open around the clock.
      </p>

      <div className="space-y-3">
        <SettingField settingKey="min_deposit" label="Minimum deposit" value={v("min_deposit", "5000")} />
        <SettingField settingKey="max_deposit" label="Maximum deposit" value={v("max_deposit", "10000000")} />
        <SettingField settingKey="min_withdrawal" label="Minimum withdrawal" value={v("min_withdrawal", "5000")} />
        <SettingField
          settingKey="withdrawal_fee_percent"
          label="Withdrawal fee %"
          value={v("withdrawal_fee_percent", "15")}
        />
        <SettingField
          settingKey="withdrawal_opens_at"
          label="Withdrawal opens at"
          value={v("withdrawal_opens_at", "08:00")}
          hint="HH:MM, Africa/Kampala"
        />
        <SettingField
          settingKey="withdrawal_closes_at"
          label="Withdrawal closes at"
          value={v("withdrawal_closes_at", "09:00")}
          hint="HH:MM, Africa/Kampala"
        />
        <SettingField
          settingKey="earnings_mature_at"
          label="Daily credit time"
          value={v("earnings_mature_at", "21:00")}
          hint="The daily return is credited at this local hour (9PM / 21:00 EAT)."
        />
        <SettingField settingKey="registration_bonus" label="Registration bonus" value={v("registration_bonus", "0")} hint="0 disables — the 500 UGX bonus is the DEPOSIT bonus, not signup" />
        <SettingField settingKey="deposit_bonus" label="Deposit bonus" value={v("deposit_bonus", "500")} hint="Credited to available on each settled top-up" />
        <SettingField settingKey="checkin_bonus" label="Daily check-in reward" value={v("checkin_bonus", "0")} hint="0 disables" />
        <SettingField settingKey="referral_rate_l1" label="Referral rate L1 %" value={v("referral_rate_l1", "10")} />
        <SettingField settingKey="referral_rate_l2" label="Referral rate L2 %" value={v("referral_rate_l2", "0.5")} />
        <SettingField
          settingKey="weekend_cashback_percent"
          label="Weekend cashback %"
          value={v("weekend_cashback_percent", "0")}
        />
        <SettingField
          settingKey="weekend_cashback_min_amount"
          label="Weekend cashback min amount"
          value={v("weekend_cashback_min_amount", "100000")}
        />
        <SettingField
          settingKey="platform_frozen"
          label="Platform freeze"
          value={v("platform_frozen", "false")}
          hint="true pauses deposits, claims and withdrawals"
        />
        <SettingField settingKey="freeze_message" label="Freeze message" value={v("freeze_message", "")} />
        <SettingField settingKey="telegram_support" label="Telegram support" value={v("telegram_support", "")} />
        <SettingField settingKey="telegram_channel" label="Telegram channel" value={v("telegram_channel", "")} />
        <SettingField settingKey="telegram_handle" label="Telegram handle" value={v("telegram_handle", "")} />
      </div>
    </div>
  );
}
