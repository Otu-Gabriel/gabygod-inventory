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
  if (store.size <= 5000) return;
  for (const key of Array.from(store.keys())) {
    const entry = store.get(key);
    if (entry && now >= entry.resetAt) {
      store.delete(key);
    }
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

export function enforceRateLimit(
  request: NextRequest,
  bucket: string,
  config: RateLimitConfig,
  suffix?: string
): NextResponse | null {
  const ip = getClientIp(request);
  const key = suffix ? `${bucket}:${ip}:${suffix}` : `${bucket}:${ip}`;
  const result = checkRateLimit(key, config);
  if (!result.allowed) {
    return rateLimitResponse(result.retryAfterSeconds ?? 60);
  }
  return null;
}
