import crypto from "crypto";
import { timingSafeStringEqual } from "@/lib/timing-safe";

const PAYSTACK_BASE = "https://api.paystack.co";

function getSecretKey(): string {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) {
    throw new Error("PAYSTACK_SECRET_KEY is not configured");
  }
  return key;
}

export function getPaystackPublicKey(): string {
  return process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY ?? "";
}

async function paystackRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${PAYSTACK_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${getSecretKey()}`,
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
  });

  const body = (await res.json()) as { status?: boolean; message?: string; data?: T };
  if (!res.ok || body.status === false) {
    throw new Error(body.message ?? `Paystack request failed (${res.status})`);
  }
  return body.data as T;
}

export interface PaystackInitializeResult {
  authorization_url: string;
  access_code: string;
  reference: string;
}

export async function initializeTransaction(params: {
  email: string;
  amount: number;
  reference: string;
  callbackUrl: string;
  plan?: string;
  metadata?: Record<string, unknown>;
}): Promise<PaystackInitializeResult> {
  return paystackRequest<PaystackInitializeResult>("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email: params.email,
      amount: params.amount,
      reference: params.reference,
      callback_url: params.callbackUrl,
      plan: params.plan,
      metadata: params.metadata,
    }),
  });
}

export interface PaystackVerifyResult {
  status: string;
  reference: string;
  amount: number;
  currency: string;
  paid_at?: string;
  customer?: { customer_code?: string };
  plan?: string;
  metadata?: Record<string, unknown>;
}

export async function verifyTransaction(
  reference: string
): Promise<PaystackVerifyResult> {
  return paystackRequest<PaystackVerifyResult>(
    `/transaction/verify/${encodeURIComponent(reference)}`
  );
}

export interface PaystackPlanResult {
  plan_code: string;
  name: string;
  amount: number;
  interval: string;
}

export async function createPaystackPlan(params: {
  name: string;
  amount: number;
  interval: "monthly" | "annually";
  currency?: string;
}): Promise<PaystackPlanResult> {
  return paystackRequest<PaystackPlanResult>("/plan", {
    method: "POST",
    body: JSON.stringify({
      name: params.name,
      amount: params.amount,
      interval: params.interval,
      currency: params.currency ?? "GHS",
    }),
  });
}

export function verifyPaystackWebhookSignature(
  rawBody: string,
  signature: string | null
): boolean {
  const secret = getSecretKey();
  if (!signature) return false;
  const hash = crypto.createHmac("sha512", secret).update(rawBody).digest("hex");
  return timingSafeStringEqual(hash, signature);
}

export function generatePaymentReference(prefix = "gabygod"): string {
  return `${prefix}_${crypto.randomBytes(12).toString("hex")}`;
}
