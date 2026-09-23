import { NextRequest, NextResponse } from "next/server";

type RateLimitEntry = {
  count: number;
  resetAt: number;
};

const store = new Map<string, RateLimitEntry>();

export interface RateLimitConfig {
  windowMs: number;
  max: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds?: number;
}

export const RATE_LIMITS = {
  login: { windowMs: 15 * 60 * 1000, max: 10 },
  forgotPassword: { windowMs: 60 * 60 * 1000, max: 5 },
  verifyEmail: { windowMs: 60 * 60 * 1000, max: 5 },
  resetPassword: { windowMs: 60 * 60 * 1000, max: 10 },
  register: { windowMs: 60 * 60 * 1000, max: 5 },
  couponCheck: { windowMs: 15 * 60 * 1000, max: 30 },
  billingVerify: { windowMs: 60 * 60 * 1000, max: 20 },
} as const satisfies Record<string, RateLimitConfig>;

function pruneStore(now: number) {
  for (const key of Array.from(store.keys())) {
    const entry = store.get(key);
    if (entry && now >= entry.resetAt) {
      store.delete(key);
    }
  }
  if (store.size > 5000) {
    const extras = Array.from(store.keys()).slice(0, store.size - 5000);
    for (const key of extras) store.delete(key);
  }
}

export function checkRateLimit(
  key: string,
  config: RateLimitConfig
): RateLimitResult {
  const now = Date.now();
  pruneStore(now);

  let entry = store.get(key);
  if (!entry || now >= entry.resetAt) {
    entry = { count: 0, resetAt: now + config.windowMs };
    store.set(key, entry);
  }

  entry.count += 1;

  if (entry.count > config.max) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }

  return { allowed: true };
}

function upstashConfigured() {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
      process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  );
}

async function checkUpstashRateLimit(
  key: string,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  const base = process.env.UPSTASH_REDIS_REST_URL!.replace(/\/$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN!;
  const redisKey = `rl:${key}`;
  const windowSec = Math.max(1, Math.ceil(config.windowMs / 1000));

  const response = await fetch(`${base}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([
      ["INCR", redisKey],
      ["EXPIRE", redisKey, windowSec, "NX"],
    ]),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Upstash rate limit HTTP ${response.status}`);
  }

  const payload = (await response.json()) as Array<{ result?: unknown }> | {
    result?: Array<{ result?: unknown }>;
  };
  const rows = Array.isArray(payload) ? payload : payload.result;
  const count = Number(rows?.[0]?.result ?? 0);

  if (!Number.isFinite(count) || count <= 0) {
    throw new Error("Upstash rate limit returned an invalid count");
  }

  if (count > config.max) {
    return {
      allowed: false,
      retryAfterSeconds: windowSec,
    };
  }

  return { allowed: true };
}

export async function checkRateLimitAsync(
  key: string,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  if (upstashConfigured()) {
    try {
      return await checkUpstashRateLimit(key, config);
    } catch {
      console.error("Upstash rate limit unavailable; using in-memory fallback");
    }
  }

  return checkRateLimit(key, config);
}

export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return "unknown";
}

export function rateLimitResponse(retryAfterSeconds: number) {
  return NextResponse.json(
    { error: "Too many requests. Please try again later." },
    {
      status: 429,
      headers: { "Retry-After": String(retryAfterSeconds) },
    }
  );
}

export async function enforceRateLimit(
  request: NextRequest,
  bucket: string,
  config: RateLimitConfig,
  suffix?: string
): Promise<NextResponse | null> {
  const ip = getClientIp(request);
  const key = suffix ? `${bucket}:${ip}:${suffix}` : `${bucket}:${ip}`;
  const result = await checkRateLimitAsync(key, config);
  if (!result.allowed) {
    return rateLimitResponse(result.retryAfterSeconds ?? 60);
  }
  return null;
}
