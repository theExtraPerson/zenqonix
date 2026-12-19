import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Server-only MarzPay mobile-money client.
 * Docs: https://wallet.wearemarz.com/documentation
 *
 * Collections use the deposit UUID as their unique UUID-v4 reference. Payouts
 * keep the deterministic WD-<uuid> reference so a replay cannot double-pay.
 * Creation only starts a transaction; a signed callback or a status enquiry
 * confirms the final state before any wallet is settled.
 */

const BASE = (process.env.MARZPAY_API_BASE ?? "https://wallet.wearemarz.com/api/v1").replace(/\/$/, "");
const COUNTRY = (process.env.MARZPAY_COUNTRY ?? "UG").toUpperCase();
const CURRENCY = (process.env.MARZPAY_CURRENCY ?? "").toUpperCase();
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

export type GatewayState = "PENDING" | "COMPLETED" | "FAILED" | "CANCELLED";
export type GatewayKind = "collection" | "disbursement";

export type GatewayResult = {
  tid: string;
  reference: string;
  state: GatewayState;
  raw: any;
  simulated?: boolean;
};

export type MarzPayEvent = {
  entityId: string;
  kind: "deposit" | "withdrawal";
  status: "success" | "failed" | "pending";
  tid: string;
  providerTransactionId: string | null;
  net: number | null;
  charge: number | null;
  payload: any;
};

export function isGatewayConfigured() {
  return Boolean(process.env.MARZPAY_API_KEY && process.env.MARZPAY_API_SECRET);
}

function authHeader() {
  const key = process.env.MARZPAY_API_KEY ?? "";
  const secret = process.env.MARZPAY_API_SECRET ?? "";
  return `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}`;
}

async function requestJSON(path: string, method: "GET" | "POST" = "GET", body?: Record<string, unknown>) {
  if (!isGatewayConfigured()) throw new Error("GATEWAY_CONFIG: MarzPay API credentials are not configured.");
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      authorization: authHeader(),
      accept: "application/json",
      "content-type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok || json?.status === "error") {
    const rawCode = String(json?.error_code ?? json?.code ?? `GATEWAY_UNAVAILABLE_${res.status}`);
    const code = rawCode === "INSUFFICIENT_BALANCE" ? "MARZPAY_INSUFFICIENT_BALANCE" : rawCode;
    throw new Error(`${code}: ${json?.message ?? "MarzPay could not complete the request."}`);
  }
  return json;
}

function callbackUrl() {
  const value = process.env.MARZPAY_CALLBACK_URL?.trim();
  if (!value) throw new Error("GATEWAY_CONFIG: Set MARZPAY_CALLBACK_URL to the public HTTPS callback URL.");
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("GATEWAY_CONFIG: MARZPAY_CALLBACK_URL must be an absolute HTTPS URL.");
  }
  if (url.protocol !== "https:") {
    throw new Error("GATEWAY_CONFIG: MARZPAY_CALLBACK_URL must use HTTPS.");
  }
  return url.toString();
}

function marketFields() {
  return {
    country: COUNTRY,
    ...(COUNTRY === "CD" && CURRENCY ? { currency: CURRENCY } : {}),
  };
}

/** MarzPay expects E.164. The existing member forms accept Ugandan local forms. */
export function normalizeMsisdn(phone: string): string {
  let digits = (phone || "").replace(/\D/g, "");
  if (COUNTRY === "UG") {
    if (digits.startsWith("0")) digits = `256${digits.slice(1)}`;
    else if (!digits.startsWith("256") && digits.length === 9) digits = `256${digits}`;
    if (!/^256\d{9}$/.test(digits)) {
      throw new Error("INVALID_PHONE_NUMBER: Enter a valid MTN or Airtel Uganda number.");
    }
  } else if (!/^\d{8,15}$/.test(digits)) {
    throw new Error("INVALID_PHONE_NUMBER: Enter a valid international mobile money number.");
  }
  return `+${digits}`;
}

function normalizeState(value: unknown): GatewayState {
  const state = String(value ?? "").toUpperCase();
  if (["COMPLETED", "SUCCESS", "SUCCESSFUL"].includes(state)) return "COMPLETED";
  if (state.includes("FAIL") || state.includes("REVERSE")) return "FAILED";
  if (state.includes("CANCEL")) return "CANCELLED";
  return "PENDING";
}

function moneyRaw(...values: any[]): number | null {
  for (const value of values) {
    const raw = value && typeof value === "object" ? value.raw : value;
    if (raw !== null && raw !== "" && Number.isFinite(Number(raw))) return Number(raw);
  }
  return null;
}

function toResult(json: any, kind: GatewayKind, fallbackReference: string): GatewayResult {
  const payload = json?.data?.transaction ? json.data : json;
  const transaction = payload?.transaction ?? {};
  const reference = String(
    (kind === "disbursement" ? transaction.provider_reference : transaction.reference) ??
      transaction.reference ??
      fallbackReference,
  );
  return {
    tid: String(transaction.uuid ?? payload?.uuid ?? reference),
    reference,
    state: normalizeState(transaction.status ?? payload?.status),
    raw: json,
  };
}

export type CollectionInput = {
  id: string;
  amount: number;
  phone: string;
  network?: string;
};

/** Start a collection. The returned processing state never credits a wallet. */
export async function requestToPay(input: CollectionInput): Promise<GatewayResult> {
  if (!isGatewayConfigured()) {
    return { tid: input.id, reference: input.id, state: "PENDING", raw: null, simulated: true };
  }
  if (!new RegExp(`^${UUID}$`, "i").test(input.id)) {
    throw new Error("GATEWAY_CONFIG: A deposit UUID v4 is required as the MarzPay reference.");
  }
  const json = await requestJSON("/collect-money", "POST", {
    amount: input.amount,
    phone_number: normalizeMsisdn(input.phone),
    reference: input.id,
    ...marketFields(),
    description: "Zenqonix wallet deposit",
    callback_url: callbackUrl(),
    metadata: [{ depositId: input.id }],
  });
  return toResult(json, "collection", input.id);
}

async function availableBalance(): Promise<number> {
  const query = new URLSearchParams({ country: COUNTRY });
  if (COUNTRY === "CD" && CURRENCY) query.set("currency", CURRENCY);
  const json = await requestJSON(`/balance?${query.toString()}`);
  const balance = moneyRaw(json?.data?.account?.available_balance, json?.data?.account?.balance);
  if (balance === null) throw new Error("GATEWAY_UNAVAILABLE: MarzPay did not return an available balance.");
  return balance;
}

/** Check the main wallet, then start a payout with a replay-safe reference. */
export async function disburse(input: {
  id: string;
  amount: number;
  phone: string;
  network?: string;
  remarks?: string;
}): Promise<GatewayResult> {
  const reference = `WD-${input.id}`;
  if (!isGatewayConfigured()) {
    return { tid: reference, reference, state: "COMPLETED", raw: null, simulated: true };
  }
  if ((await availableBalance()) < input.amount) {
    throw new Error("MARZPAY_INSUFFICIENT_BALANCE: The MarzPay wallet does not cover this payout.");
  }
  const json = await requestJSON("/send-money", "POST", {
    amount: input.amount,
    phone_number: normalizeMsisdn(input.phone),
    reference,
    ...marketFields(),
    description: input.remarks ?? "Zenqonix Bots payout",
    callback_url: callbackUrl(),
    metadata: [{ withdrawalId: input.id }],
  });
  return toResult(json, "disbursement", reference);
}

/** Pull a collection or payout by its MarzPay transaction UUID. */
export async function enquiry(refOrTid: string, kind: GatewayKind): Promise<GatewayResult | { simulated: true }> {
  if (!isGatewayConfigured()) return { simulated: true };
  const path = kind === "collection" ? "/collect-money" : "/send-money";
  const json = await requestJSON(`${path}/${encodeURIComponent(refOrTid)}`);
  return toResult(json, kind, refOrTid);
}

function entityIdFor(reference: string, kind: "deposit" | "withdrawal") {
  const pattern = kind === "deposit" ? `^(?:DEP-)?(${UUID})$` : `^WD-(${UUID})$`;
  return reference.match(new RegExp(pattern, "i"))?.[1] ?? null;
}

/** Normalize direct callbacks, dashboard wrappers, and status-enquiry bodies. */
export function parseCallback(body: any): MarzPayEvent | null {
  const payload = body?.data?.transaction ? body.data : body;
  const eventType = String(payload?.event_type ?? body?.event_type ?? "").toLowerCase();
  const kind = payload?.collection || eventType.startsWith("collection.")
    ? "deposit"
    : payload?.disbursement || eventType.startsWith("disbursement.")
      ? "withdrawal"
      : null;
  if (!kind) return null;

  const transaction = payload?.transaction ?? {};
  const reference = String(
    (kind === "withdrawal" ? transaction.provider_reference : transaction.reference) ?? "",
  );
  const entityId = entityIdFor(reference, kind);
  if (!entityId) return null;

  const state = normalizeState(transaction.status || eventType.split(".")[1]);
  const product = kind === "deposit" ? payload.collection : payload.disbursement;
  return {
    entityId,
    kind,
    status: state === "COMPLETED" ? "success" : state === "PENDING" ? "pending" : "failed",
    tid: String(transaction.uuid ?? product?.provider_transaction_id ?? reference),
    providerTransactionId: product?.provider_transaction_id
      ? String(product.provider_transaction_id)
      : null,
    net: moneyRaw(transaction.net_amount, product?.net_amount),
    charge: moneyRaw(transaction.charge, product?.charge),
    payload: body,
  };
}

/** Verify X-MarzPay-Signature over `${timestamp}.${rawBody}` with a 5-minute window. */
export function verifySignature(
  rawBody: string,
  timestampHeader: string | null,
  signatureHeader: string | null,
): boolean {
  const secret = process.env.MARZPAY_WEBHOOK_SECRET ?? "";
  if (!secret || !timestampHeader || !signatureHeader) return false;
  const timestamp = Number(timestampHeader);
  if (!Number.isInteger(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > 300) return false;

  const parts = Object.fromEntries(signatureHeader.split(",").map((part) => part.split("=", 2)));
  if (parts.t !== timestampHeader || !parts.v1) return false;
  const expected = createHmac("sha256", secret).update(`${timestampHeader}.${rawBody}`, "utf8").digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(parts.v1, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}
