// scripts/rectify-db.cjs — bring the LIVE database in line with the Dec 2026
// money rules (the repo's migration_001_dec2026.sql was never applied here).
//   1. platform_settings: earnings_mature_at -> 21:00, registration_bonus -> 0
//      (pins min_deposit/min_withdrawal/deposit_bonus too).
//   2. Reverses the retro signup-bonus credits: deletes registration_bonus
//      ledger rows (REG-*) and debits those amounts back from
//      available_balance / total_earned — exactly migration_001 section 4.
// DRY RUN by default. Apply with: node scripts/rectify-db.cjs --apply
const fs = require("fs");

for (const l of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = l.match(/^\s*([A-Z_0-9]+)\s*=\s*(.*)$/);
  if (m && !l.trim().startsWith("#")) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
}
const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const APPLY = process.argv.includes("--apply");
if (!BASE || !KEY) { console.error("Missing Supabase env"); process.exit(1); }

const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "content-type": "application/json" };

async function get(table, params) {
  const r = await fetch(`${BASE}/rest/v1/${table}?${params}`, { headers: H });
  if (!r.ok) throw new Error(`${table}: ${r.status} ${await r.text()}`);
  return r.json();
}
async function patch(table, match, body) {
  const r = await fetch(`${BASE}/rest/v1/${table}?${match}`, {
    method: "PATCH", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${table} patch: ${r.status} ${await r.text()}`);
}
async function del(table, match) {
  const r = await fetch(`${BASE}/rest/v1/${table}?${match}`, {
    method: "DELETE", headers: { ...H, Prefer: "return=minimal" },
  });
  if (!r.ok) throw new Error(`${table} delete: ${r.status} ${await r.text()}`);
}
async function upsert(table, rows) {
  const r = await fetch(`${BASE}/rest/v1/${table}`, {
    method: "POST", headers: { ...H, Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(rows),
  });
  if (!r.ok) throw new Error(`${table} upsert: ${r.status} ${await r.text()}`);
}

(async () => {
  console.log(APPLY ? "### APPLYING ###" : "### DRY RUN — pass --apply to write ###\n");

  // 1) Settings
  const wanted = [
    { key: "min_deposit", value: "5000" },
    { key: "min_withdrawal", value: "5000" },
    { key: "earnings_mature_at", value: "21:00" },
    { key: "registration_bonus", value: "0" },
    { key: "deposit_bonus", value: "500" },
  ];
  const current = await get("platform_settings", "select=key,value");
  const curMap = Object.fromEntries(current.map((s) => [s.key, s.value]));
  const changes = wanted.filter((w) => curMap[w.key] !== w.value);
  for (const w of wanted)
    console.log(`settings ${w.key}: ${curMap[w.key] ?? "(missing)"} -> ${w.value}${curMap[w.key] === w.value ? "  (ok)" : ""}`);
  if (APPLY && changes.length) await upsert("platform_settings", changes.map((c) => ({ ...c, updated_at: new Date().toISOString() })));

  // 2) Reverse registration_bonus ledger rows (REG-*)
  const regTxns = await get("transactions", "select=id,user_id,amount,reference&type=eq.registration_bonus");
  console.log(`\nregistration_bonus ledger rows to reverse: ${regTxns.length} (total ${regTxns.reduce((a, t) => a + Number(t.amount), 0)} UGX)`);
  const byUser = {};
  for (const t of regTxns) byUser[t.user_id] = (byUser[t.user_id] || 0) + Number(t.amount);

  for (const [uid, credited] of Object.entries(byUser)) {
    const [p] = await get("profiles", `select=username,name,available_balance,total_earned&user_id=eq.${uid}`);
    if (!p) { console.log(`  ${uid}: profile missing, deleting rows only`); continue; }
    const newAvail = Math.max(0, Number(p.available_balance) - credited);
    const newEarn = Math.max(0, Number(p.total_earned) - credited);
    console.log(`  ${p.username ?? p.name}: available ${p.available_balance} -> ${newAvail}, total_earned ${p.total_earned} -> ${newEarn}`);
    if (Number(p.available_balance) < credited)
      console.log(`  ! WARNING: ${p.username} has spent part of the bonus; flooring at 0`);
    if (APPLY) {
      await patch("profiles", `user_id=eq.${uid}`, { available_balance: newAvail, total_earned: newEarn, updated_at: new Date().toISOString() });
      await del("transactions", `user_id=eq.${uid}&type=eq.registration_bonus`);
    }
  }

  console.log(APPLY ? "\nDone. Re-run scripts/diagnose.cjs to verify." : "\nNo writes performed.");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
