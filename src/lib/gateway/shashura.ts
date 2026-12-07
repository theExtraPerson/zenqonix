import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * src/lib/gateway/shashura.ts — the single server-only mobile-money client.
 * Docs: https://shashura.com/developers
 *   POST /auth            -> Bearer token (client_id + client_secret + the env
 *                            headers, valid 1h; no X-Target-Environment = INVALID_APP)
 *   POST /requestToPay    -> collections (deposits). 202 + data.tid, awaits PIN
 *   POST /disburse        -> payouts (withdrawals). Airtel=TS instant, MTN=PENDING
 *   POST /refund          -> reverse a settled collection (principal only, fee kept)
 *   GET  /enquiry/{ref|tid} -> status pull. state PENDING | TS | TF
 *   transaction.finalized webhook -> HMAC-SHA256 over RAW body (X-Shashura-Signature)
 *
 * One base URL serves sandbox AND production; X-Target-Environment picks which.
 * Every call needs 4 headers: Authorization, X-CLIENT-ID, X-Target-Environment,
 * X-COUNTRY. The network is inferred from the msisdn (no network field in bodies).
 *
 * Secrets are env-only and NEVER NEXT_PUBLIC_:
 *   SHASHURA_BASE_URL (default https://shashura.com/api/v1),
 *   SHASHURA_CLIENT_ID, SHASHURA_CLIENT_SECRET,
 *   SHASHURA_TARGET_ENV (sandbox|production), SHASHURA_COUNTRY (UG),
 *   SHASHURA_WEBHOOK_SECRET
 */

const BASE = process.env.SHASHURA_BASE_URL ?? "https://shashura.com/api/v1";
const CLIENT_ID = process.env.SHASHURA_CLIENT_ID ?? "";
const CLIENT_SECRET = process.env.SHASHURA_CLIENT_SECRET ?? "";
const TARGET_ENV = process.env.SHASHURA_TARGET_ENV ?? "sandbox";
const COUNTRY = process.env.SHASHURA_COUNTRY ?? "UG";

export function isGatewayConfigured() {
  return Boolean(CLIENT_ID && CLIENT_SECRET);
}

let tokenCache: { token: string; exp: number } | null = null;

async function getToken(): Promise<string> {
  if (tokenCache && tokenCache.exp > Date.now() + 30_000) return tokenCache.token;
  const res = await fetch(`${BASE}/auth`, {
    method: "POST",
    // /auth MUST carry the env headers too: without X-Target-Environment the
    // gateway answers HTTP 200 + {code:"INVALID_APP","Application not found
    // for  mode"} and no token.
    headers: {
      "content-type": "application/json",
      "X-CLIENT-ID": CLIENT_ID,
      "X-Target-Environment": TARGET_ENV,
      "X-COUNTRY": COUNTRY,
    },
    body: JSON.stringify({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET }),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`GATEWAY_AUTH: Could not sign in to the payment gateway (${json?.code ?? res.status}).`);
  }
  const token = json?.data?.access_token ?? json?.access_token ?? json?.accessToken;
  if (!token) {
    // Shashura returns 200 + {status:401, code, message} for auth failures —
    // surface its real code/message instead of the generic "no access_token".
    const code = json?.code ?? "GATEWAY_AUTH";
    const message = json?.message ?? "Payment gateway rejected the credentials.";
    throw new Error(`${code}: ${message}`);
  }
  const expiresIn = Number(json?.data?.expires_in ?? 3600) * 1000;
  tokenCache = { token, exp: Date.now() + expiresIn };
  return token;
}

function headers(token: string): Record<string, string> {
  return {
    authorization: `Bearer ${token}`,
    "x-client-id": CLIENT_ID,
    "content-type": "application/json",
    "X-Target-Environment": TARGET_ENV,
    "X-COUNTRY": COUNTRY,
  };
}

/** Shashura wants a plain 256XXXXXXXXX msisdn; normalize local/0 forms. */
export function normalizeMsisdn(phone: string): string {
  let d = (phone || "").replace(/\D/g, "");
  if (d.startsWith("0")) d = `256${d.slice(1)}`;
  else if (!d.startsWith("256")) d = `256${d}`;
  return d;
}

export type GatewayState = "PENDING" | "TS" | "TF";

export type GatewayResult = {
  tid: string;
  state: GatewayState;
  raw: any;
  simulated?: boolean;
};

/** POST a flat JSON body; throw "CODE: message" (friendlyError-compatible) on error. */
async function postJSON(path: string, body: Record<string, unknown>): Promise<any> {
  const token = await getToken();
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: headers(token),
    body: JSON.stringify(body),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = json?.code ?? (res.status === 409 ? "DUPLICATE_REFERENCE" : `GATEWAY_UNAVAILABLE ${res.status}`);
    throw new Error(`${code}: ${json?.message ?? "Could not reach the payment gateway."}`);
  }
  return json;
}

function toResult(json: any, fallbackState: GatewayState): GatewayResult {
  const data = json?.data ?? {};
  const rawState = String(data.status ?? data.state ?? fallbackState).toUpperCase();
  const state: GatewayState = rawState === "TS" ? "TS" : rawState === "TF" ? "TF" : "PENDING";
  return { tid: String(data.tid ?? ""), state, raw: json };
}

export type CollectionInput = {
  id: string;
  amount: number;
  phone: string;
  network?: string; // kept for caller compatibility; Shashura infers it from the msisdn
};

/**
 * Fire a mobile-money collection prompt (202 = pushed, awaiting the customer's
 * USSD PIN). When the gateway is not configured (local dev), this is a no-op so
 * the deposit stays 'pending' for the admin desk's manual Confirm.
 */
export async function requestToPay(input: CollectionInput): Promise<GatewayResult> {
  const reference = `DEP-${input.id}`;
  if (!isGatewayConfigured()) {
    return { tid: reference, state: "PENDING", raw: null, simulated: true };
  }
  const json = await postJSON("/requestToPay", {
    msisdn: normalizeMsisdn(input.phone),
    amount: input.amount,
    reference,
  });
  return toResult(json, "PENDING");
}

/**
 * Disburse a payout. Deterministic ref `WD-<id>` so a replay hits
 * 409 DUPLICATE_REFERENCE instead of double-paying. Airtel returns TS
 * (settles on the spot); MTN stays PENDING until the webhook fires.
 */
export async function disburse(input: {
  id: string;
  amount: number;
  phone: string;
  network?: string;
  remarks?: string;
}): Promise<GatewayResult> {
  const reference = `WD-${input.id}`;
  if (!isGatewayConfigured()) {
    // Dev sim settles immediately so the desk flow stays testable end-to-end.
    return { tid: reference, state: "TS", raw: null, simulated: true };
  }
  const json = await postJSON("/disburse", {
    msisdn: normalizeMsisdn(input.phone),
    amount: input.amount,
    reference,
    remarks: input.remarks ?? "Zenqonix Bots payout",
  });
  return toResult(json, "PENDING");
}

/**
 * Reverse a settled collection back onto the merchant wallet. Only the
 * principal is reversed — the gateway fee is kept. amount 0/omitted refunds
 * whatever remains; pass a smaller amount for a partial refund.
 */
export async function refund(input: {
  tidOrRef: string;
  amount?: number;
  reason?: string;
  sendToCustomer?: boolean;
}): Promise<any> {
  if (!isGatewayConfigured()) return { simulated: true, tid: input.tidOrRef };
  return postJSON("/refund", {
    tid: input.tidOrRef,
    amount: input.amount ?? 0,
    reason: input.reason ?? "Refund",
    send_to_customer: Boolean(input.sendToCustomer),
  });
}

/** Pull status by reference or tid (used by the desk's "Check status"). */
export async function enquiry(refOrTid: string): Promise<GatewayResult | { simulated: true }> {
  if (!isGatewayConfigured()) return { simulated: true };
  const token = await getToken();
  const res = await fetch(`${BASE}/enquiry/${encodeURIComponent(refOrTid)}`, { headers: headers(token) });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`${json?.code ?? `GATEWAY_UNAVAILABLE ${res.status}`}: Could not check the payment status.`);
  }
  return toResult(json, "PENDING");
}

/**
 * Verify the `X-Shashura-Signature` header: HMAC-SHA256 (hex) over the RAW
 * body, keyed with the app's webhook secret (Settings -> Apps).
 * MUST run before parsing the payload.
 */
export function verifySignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = process.env.SHASHURA_WEBHOOK_SECRET ?? "";
  if (!secret || !signatureHeader) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signatureHeader.replace(/^sha256=/i, ""), "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
