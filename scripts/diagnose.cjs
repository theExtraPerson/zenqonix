// Read-only sanity diagnostics against the live Supabase project.
// No writes. Run: node scripts/diagnose.cjs
const fs = require("fs");

// load .env.local
for (const l of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = l.match(/^\s*([A-Z_0-9]+)\s*=\s*(.*)$/);
  if (m && !l.trim().startsWith("#")) {
    process.env[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
  }
}

const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_BASE || !KEY) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

async function rest(table, params = "") {
  const res = await fetch(`${URL_BASE}/rest/v1/${table}${params}`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
  });
  if (!res.ok) throw new Error(`${table}: HTTP ${res.status} ${await res.text()}`);
  return res.json();
}

async function count(table, params = "") {
  const res = await fetch(`${URL_BASE}/rest/v1/${table}?select=*${params}`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Range: "0-0", "Prefer": "count=exact" },
  });
  const cr = res.headers.get("content-range"); // e.g. 0-0/123
  return cr ? Number(cr.split("/")[1]) : NaN;
}

(async () => {
  console.log("=== platform_settings ===");
  const settings = await rest("platform_settings", "?select=*");
  for (const s of settings) console.log(`  ${s.key} = ${s.value}`);

  console.log("\n=== deposits by status ===");
  const allDep = await rest("deposits", "?select=id,user_id,amount,status,reference,tid,created_at,settled_at&order=created_at.desc&limit=200");
  const depBy = {};
  for (const d of allDep) depBy[d.status] = (depBy[d.status] || 0) + 1;
  console.log("  counts (latest 200):", depBy);
  console.log("  sample pending/awaiting rows:");
  for (const d of allDep.filter((x) => x.status !== "completed" && x.status !== "failed").slice(0, 10))
    console.log(`   ${d.id} ${d.status} ref=${d.reference} tid=${d.tid ?? "-"} amount=${d.amount} ${d.created_at}`);

  console.log("\n=== transactions by type ===");
  const allTxn = await rest("transactions", "?select=type,user_id,amount&limit=2000");
  const txnBy = {};
  for (const t of allTxn) txnBy[t.type] = (txnBy[t.type] || 0) + 1;
  console.log("  type counts (latest 2000):", txnBy);

  console.log("\n=== referral_commissions ===");
  const coms = await rest("referral_commissions", "?select=id,level,amount,created_at&limit=100");
  console.log(`  total rows (capped 100): ${coms.length}`);

  console.log("\n=== profiles ===");
  const profiles = await rest("profiles", "?select=user_id,name,username,referral_code,referred_by,recharge_balance,available_balance,deposited_total,referral_earned,total_earned,created_at&limit=500");
  console.log(`  profiles: ${profiles.length}`);
  const noRef = profiles.filter((p) => !p.referred_by).length;
  console.log(`  with no referrer: ${noRef}`);

  // ledger-vs-balance reconciliation per user
  console.log("\n=== ledger reconciliation (wallet balances vs transactions) ===");
  const txnsAll = await rest("transactions", "?select=user_id,type,direction,wallet,amount,status&limit=5000");
  const expect = {};
  for (const t of txnsAll) {
    if (t.status !== "completed") continue;
    const e = (expect[t.user_id] ||= { recharge: 0, available: 0 });
    const sign = t.direction === "in" ? 1 : -1;
    e[t.wallet] += sign * Number(t.amount);
  }
  let drift = 0;
  for (const p of profiles) {
    const e = expect[p.user_id] || { recharge: 0, available: 0 };
    const dR = Number(p.recharge_balance) - e.recharge;
    const dA = Number(p.available_balance) - e.available;
    if (Math.abs(dR) > 0.01 || Math.abs(dA) > 0.01) {
      drift++;
      console.log(`  DRIFT ${p.username ?? p.name}: recharge ${(dR).toFixed(2)} available ${(dA).toFixed(2)} (profile: ${p.recharge_balance}/${p.available_balance} vs ledger: ${e.recharge.toFixed(2)}/${e.available.toFixed(2)})`);
    }
  }
  if (txnsAll.length >= 5000) console.log("  (caveat: hit 5000 txn fetch cap)");
  if (drift === 0) console.log("  no drift detected between ledger and wallet balances");

  // aggregate sanity: deposited_total vs ledger deposits
  console.log("\n=== deposited_total vs ledger deposits ===");
  for (const p of profiles) {
    const depSum = txnsAll.filter((t) => t.user_id === p.user_id && t.type === "deposit").reduce((a, t) => a + Number(t.amount), 0);
    if (Math.abs(Number(p.deposited_total) - depSum) > 0.01) {
      console.log(`  ${p.username ?? p.name}: deposited_total=${p.deposited_total} but ledger deposit sum=${depSum}`);
    }
  }

  // referral attribution vs auth metadata
  console.log("\n=== auth users with referral_code metadata but no profile.referred_by ===");
  const au = await fetch(`${URL_BASE}/auth/v1/admin/users?page=1&per_page=500`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
  }).then((r) => r.json());
  const users = au.users ?? au ?? [];
  const byId = Object.fromEntries(profiles.map((p) => [p.user_id, p]));
  let missed = 0;
  for (const u of users) {
    const code = u.user_metadata?.referral_code;
    const p = byId[u.id];
    if (code && p && !p.referred_by) {
      missed++;
      console.log(`  ${u.id} entered code ${code} but referrer not set (code existed? check profiles)`);
    }
    if (!p && u.id) console.log(`  auth user ${u.email ?? u.id} has NO profile row`);
  }
  if (!missed) console.log("  none found");

  console.log("\n=== investments ===");
  const inv = await rest("investments", "?select=id,user_id,plan_slug,amount,status,days_paid,duration_days,started_at,last_paid_at&limit=200");
  console.log(`  rows (capped 200): ${inv.length}`);
  const overdue = inv.filter((i) => i.status === "active" && i.days_paid < i.duration_days);
  console.log(`  active cycles: ${overdue.length}`);
  for (const i of overdue.slice(0, 10))
    console.log(`   ${i.plan_slug} paid ${i.days_paid}/${i.duration_days} last_paid=${i.last_paid_at ?? "-"} started=${i.started_at}`);

  console.log("\n=== withdrawals by status ===");
  const wd = await rest("withdrawals", "?select=status&limit=1000");
  const wdBy = {};
  for (const w of wd) wdBy[w.status] = (wdBy[w.status] || 0) + 1;
  console.log("  ", wdBy);
})().catch((e) => { console.error("DIAG FAILED:", e.message); process.exit(1); });
