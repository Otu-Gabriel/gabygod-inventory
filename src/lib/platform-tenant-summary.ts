import {
  PlanInterval,
  RegistrationMode,
  SubscriptionStatus,
  type Plan,
} from "@prisma/client";

export interface PlatformTenantOwner {
  name: string;
  email: string;
  emailVerified: boolean;
}

export interface PlatformTenantSummaryInput {
  id: string;
  name: string;
  slug: string;
  status: string;
  subscriptionStatus: SubscriptionStatus;
  onboardingModeAtSignup: RegistrationMode;
  trialEndsAt: Date | null;
  subscriptionEndsAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
  plan: Pick<Plan, "id" | "name" | "amount" | "currency" | "interval"> | null;
  _count: { users: number; products: number; sales: number };
  owner: PlatformTenantOwner | null;
  lastActiveAt: Date | null;
  lastPaidAt: Date | null;
}

export interface PlatformTenantSummary extends PlatformTenantSummaryInput {
  planLabel: string;
  signupTypeLabel: string;
  expiresAt: Date | null;
  expiresLabel: string;
}

const SIGNUP_TYPE_LABELS: Record<RegistrationMode, string> = {
  FREE_TIER: "Free tier",
  FREE_TRIAL: "Free trial",
  PAY_BEFORE_ACCESS: "Paid signup",
};

export function formatSignupType(mode: RegistrationMode): string {
  return SIGNUP_TYPE_LABELS[mode] ?? mode;
}

export function formatPlanLabel(
  plan: PlatformTenantSummaryInput["plan"],
  onboardingMode: RegistrationMode,
  subscriptionStatus: SubscriptionStatus
): string {
  if (plan?.name) return plan.name;
  if (subscriptionStatus === SubscriptionStatus.TRIALING) return "Trial";
  if (onboardingMode === RegistrationMode.FREE_TIER) return "Free tier";
  return "—";
}

export function computeTenantExpiresAt(input: {
  subscriptionStatus: SubscriptionStatus;
  trialEndsAt: Date | null;
  subscriptionEndsAt?: Date | null;
  planInterval: PlanInterval | null | undefined;
  lastPaidAt: Date | null;
}): Date | null {
  if (input.subscriptionEndsAt) {
    return input.subscriptionEndsAt;
  }

  if (
    input.subscriptionStatus === SubscriptionStatus.TRIALING &&
    input.trialEndsAt
  ) {
    return input.trialEndsAt;
  }

  if (
    input.subscriptionStatus === SubscriptionStatus.ACTIVE &&
    input.lastPaidAt &&
    input.planInterval
  ) {
    const expires = new Date(input.lastPaidAt);
    if (input.planInterval === PlanInterval.YEARLY) {
      expires.setFullYear(expires.getFullYear() + 1);
    } else {
      expires.setMonth(expires.getMonth() + 1);
    }
    return expires;
  }

  return null;
}

export function formatExpiresLabel(
  subscriptionStatus: SubscriptionStatus,
  expiresAt: Date | null,
  plan: PlatformTenantSummaryInput["plan"]
): string {
  if (!expiresAt) {
    if (subscriptionStatus === SubscriptionStatus.ACTIVE && !plan) {
      return "No expiry";
    }
    if (subscriptionStatus === SubscriptionStatus.PENDING_PAYMENT) {
      return "Awaiting payment";
    }
    return "—";
  }

  if (subscriptionStatus === SubscriptionStatus.TRIALING) {
    return "Trial ends";
  }

  return "Renews";
}

export function mergeLastActiveAt(
  ...candidates: Array<Date | null | undefined>
): Date | null {
  let latest: Date | null = null;

  for (const candidate of candidates) {
    if (!candidate) continue;
    const date = candidate instanceof Date ? candidate : new Date(candidate);
    if (Number.isNaN(date.getTime())) continue;
    if (!latest || date > latest) latest = date;
  }

  return latest;
}

export function buildPlatformTenantSummary(
  input: PlatformTenantSummaryInput
): PlatformTenantSummary {
  const expiresAt = computeTenantExpiresAt({
    subscriptionStatus: input.subscriptionStatus,
    trialEndsAt: input.trialEndsAt,
    subscriptionEndsAt: input.subscriptionEndsAt,
    planInterval: input.plan?.interval,
    lastPaidAt: input.lastPaidAt,
  });

  return {
    ...input,
    planLabel: formatPlanLabel(
      input.plan,
      input.onboardingModeAtSignup,
      input.subscriptionStatus
    ),
    signupTypeLabel: formatSignupType(input.onboardingModeAtSignup),
    expiresAt,
    expiresLabel: formatExpiresLabel(
      input.subscriptionStatus,
      expiresAt,
      input.plan
    ),
  };
}

export function formatRelativeTime(
  date: Date | string | null | undefined
): string {
  if (!date) return "Never";

  const then = new Date(date).getTime();
  if (Number.isNaN(then)) return "—";

  const diffSec = Math.floor((Date.now() - then) / 1000);
  if (diffSec < 60) return "Just now";

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;

  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;

  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;

  const diffMonth = Math.floor(diffDay / 30);
  if (diffMonth < 12) return `${diffMonth}mo ago`;

  return `${Math.floor(diffMonth / 12)}y ago`;
}

export function formatSubscriptionStatus(status: string): string {
  return status
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
