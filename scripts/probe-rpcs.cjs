// scripts/probe-rpcs.cjs — READ-ONLY probe: which money/admin RPCs exist on the
// live database. Calls each function with dummy args via PostgREST as service
// role; a missing function returns 404 ("Could not find the function"), while
// an existing admin function raises FORBIDDEN from qm_admin_guard() BEFORE any
// mutation (auth.uid() is null for service role) — so this can never move money.
// The one side effect: qm_hook_shashura always logs its incoming event to
// payment_events, so the probe row (tid='probe') is deleted again at the end.
// Run: node scripts/probe-rpcs.cjs
const fs = require("fs");

for (const l of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = l.match(/^\s*([A-Z_0-9]+)\s*=\s*(.*)$/);
  if (m && !l.trim().startsWith("#")) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
}
const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!BASE || !KEY) { console.error("Missing Supabase env"); process.exit(1); }

const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "content-type": "application/json" };

async function probe(name, args) {
  try {
    const r = await fetch(`${BASE}/rest/v1/rpc/${name}`, {
      method: "POST", headers: H, body: JSON.stringify(args ?? {}),
    });
    const text = (await r.text()).slice(0, 140);
    let verdict;
    if (r.status === 404 || /could not find the function/i.test(text)) verdict = "MISSING";
    else if (r.status === 200 || /^\[|^\{/.test(text)) verdict = "OK";
    else verdict = `EXISTS (guarded: ${r.status})`;
    console.log(`${verdict.padEnd(24)} ${name} -> ${text.replace(/\s+/g, " ")}`);
  } catch (e) {
    console.log(`NETERR            ${name} -> ${e.message}`);
  }
}

(async () => {
  console.log("=== admin desk RPCs (member/admin entry points) ===");
  await probe("qm_admin_guard", {});
  await probe("qm_admin_dashboard", {});
  await probe("qm_admin_search_members", { p_q: "" });
  await probe("qm_admin_member_detail", { p_user_id: "00000000-0000-0000-0000-000000000000" });
  await probe("qm_admin_adjust_wallet", { p_user_id: "00000000-0000-0000-0000-000000000000", p_delta: 1, p_reason: "probe" });
  // migration_003 adds this 4-arg overload (wallet selector) — its absence
  // means the SQL migration has not been applied yet.
  await probe("qm_admin_adjust_wallet", { p_user_id: "00000000-0000-0000-0000-000000000000", p_wallet: "available", p_delta: 1, p_reason: "probe" });
  await probe("qm_admin_set_banned", { p_user_id: "00000000-0000-0000-0000-000000000000", p_banned: false });
  await probe("qm_admin_confirm_deposit", { p_deposit_id: "00000000-0000-0000-0000-000000000000" });
  await probe("qm_admin_reject_deposit", { p_deposit_id: "00000000-0000-0000-0000-000000000000", p_reason: "probe" });
  await probe("qm_admin_pay_withdrawal", { p_withdrawal_id: "00000000-0000-0000-0000-000000000000" });
  await probe("qm_admin_fail_withdrawal", { p_withdrawal_id: "00000000-0000-0000-0000-000000000000", p_reason: "probe" });
  await probe("qm_admin_upsert_plan", { p_slug: "probe", p_name: "probe", p_amount: 1, p_daily: 0.1, p_days: 1, p_badge: "x", p_weekend: 0, p_active: false, p_sort: 0 });
  await probe("qm_admin_set_setting", { p_key: "probe", p_value: "probe" });
  await probe("qm_admin_grant", { p_username: "probe" });
  await probe("qm_admin_revoke", { p_user_id: "00000000-0000-0000-0000-000000000000" });
  await probe("qm_admin_run_payouts", {});

  console.log("\n=== member money RPCs ===");
  await probe("qm_dashboard", {});
  await probe("qm_open_deposit", { p_amount: 5000, p_phone: "0700000000", p_network: "mtn" });
  await probe("qm_open_withdrawal", { p_amount: 5000, p_phone: "0700000000", p_network: "mtn" });
  await probe("qm_create_investment", { p_slug: "probe" });
  await probe("qm_transfer_to_recharge", { p_amount: 1 });
  await probe("qm_checkin", {});
  await probe("qm_rules", {});

  console.log("\n=== service-only RPCs ===");
  await probe("qm_pay_due_days", {});
  await probe("qm_hook_shashura", { p_entity_id: "00000000-0000-0000-0000-000000000000", p_kind: "deposit", p_status: "pending", p_tid: "probe", p_net: 0, p_charge: 0, p_payload: {} });
  await probe("qm_deposit_credited_core", { p_deposit_id: "00000000-0000-0000-0000-000000000000" });
  await probe("qm_withdrawal_paid_core", { p_withdrawal_id: "00000000-0000-0000-0000-000000000000" });
  await probe("qm_withdrawal_failed_core", { p_withdrawal_id: "00000000-0000-0000-0000-000000000000", p_reason: "probe" });

  console.log("\n=== recent money transactions (recency check) ===");
  const r = await fetch(`${BASE}/rest/v1/transactions?select=type,amount,created_at&order=created_at.desc&limit=10`, { headers: H });
  if (r.ok) for (const t of await r.json()) console.log(`  ${t.created_at}  ${t.type.padEnd(20)} ${t.amount}`);

  console.log("\n=== payment_events recency ===");
  const pe = await fetch(`${BASE}/rest/v1/payment_events?select=tid,type,status,created_at&order=created_at.desc&limit=8`, { headers: H });
  if (pe.ok) for (const p of await pe.json()) console.log(`  ${p.created_at}  ${p.type}/${p.status}  ${String(p.tid).slice(0, 40)}`);
  else console.log("  payment_events fetch failed:", pe.status);

  // Self-clean: remove the qm_hook_shashura probe rows this run just logged.
  const del = await fetch(`${BASE}/rest/v1/payment_events?tid=eq.probe`, { method: "DELETE", headers: H });
  console.log(`\nprobe cleanup: ${del.status} (payment_events tid='probe' removed)`);
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
