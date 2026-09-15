import {
  PlanInterval,
  RegistrationMode,
  SubscriptionStatus,
  type Plan,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { TenantAccessError } from "@/lib/tenant";

export const PAST_DUE_GRACE_DAYS = 7;

export type SubscriptionDateInput = Date | string | null | undefined;

export type SubscriptionOrgSnapshot = {
  subscriptionStatus: SubscriptionStatus;
  trialEndsAt: SubscriptionDateInput;
  subscriptionEndsAt: SubscriptionDateInput;
  onboardingModeAtSignup?: RegistrationMode;
  planId?: string | null;
  plan?: Pick<Plan, "interval"> | null;
};

/** JWT/session values may be ISO strings; normalize before comparisons. */
export function coerceSubscriptionDate(
  value: SubscriptionDateInput
): Date | null {
  if (value == null) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function computeSubscriptionPeriodEnd(
  from: Date,
  interval: PlanInterval
): Date {
  const end = new Date(from);
  if (interval === PlanInterval.YEARLY) {
    end.setFullYear(end.getFullYear() + 1);
  } else {
    end.setMonth(end.getMonth() + 1);
  }
  return end;
}

export function addGraceDays(from: Date, days = PAST_DUE_GRACE_DAYS): Date {
  const end = new Date(from);
  end.setDate(end.getDate() + days);
  return end;
}

/**
 * The date tenants should see as when access / the current period ends.
 */
export function resolveSubscriptionEndDate(
  org: SubscriptionOrgSnapshot,
  lastPaidAt?: SubscriptionDateInput
): Date | null {
  const trialEndsAt = coerceSubscriptionDate(org.trialEndsAt);
  const subscriptionEndsAt = coerceSubscriptionDate(org.subscriptionEndsAt);
  const paidAt = coerceSubscriptionDate(lastPaidAt);

  if (
    org.subscriptionStatus === SubscriptionStatus.TRIALING &&
    trialEndsAt
  ) {
    return trialEndsAt;
  }

  if (
    org.subscriptionStatus === SubscriptionStatus.ACTIVE &&
    paidAt &&
    org.plan?.interval
  ) {
    const paidPeriodEnd = computeSubscriptionPeriodEnd(paidAt, org.plan.interval);
    if (
      !subscriptionEndsAt ||
      paidPeriodEnd.getTime() > subscriptionEndsAt.getTime()
    ) {
      return paidPeriodEnd;
    }
  }

  if (subscriptionEndsAt) {
    return subscriptionEndsAt;
  }

  return null;
}

export function isSubscriptionPeriodEnded(
  org: SubscriptionOrgSnapshot,
  now: Date = new Date(),
  lastPaidAt?: Date | null
): boolean {
  const end = resolveSubscriptionEndDate(org, lastPaidAt);
  if (!end) return false;
  return now.getTime() > end.getTime();
}

export function subscriptionNeedsBillingRedirect(
  org: SubscriptionOrgSnapshot,
  now: Date = new Date(),
  lastPaidAt?: Date | null
): boolean {
  if (org.subscriptionStatus === SubscriptionStatus.PENDING_PAYMENT) {
    return true;
  }

  if (
    org.subscriptionStatus === SubscriptionStatus.EXPIRED ||
    org.subscriptionStatus === SubscriptionStatus.CANCELLED ||
    org.subscriptionStatus === SubscriptionStatus.PAST_DUE
  ) {
    return true;
  }

  if (org.subscriptionStatus === SubscriptionStatus.TRIALING) {
    return isSubscriptionPeriodEnded(org, now, lastPaidAt);
  }

  if (org.subscriptionStatus === SubscriptionStatus.ACTIVE) {
    return isSubscriptionPeriodEnded(org, now, lastPaidAt);
  }

  return false;
}

export function subscriptionNeedsPayment(
  org: SubscriptionOrgSnapshot,
  now: Date = new Date(),
  lastPaidAt?: Date | null
): boolean {
  if (subscriptionNeedsBillingRedirect(org, now, lastPaidAt)) {
    return true;
  }

  return (
    org.subscriptionStatus === SubscriptionStatus.TRIALING ||
    org.subscriptionStatus === SubscriptionStatus.EXPIRED
  );
}

export function assertSubscriptionAccess(
  org: SubscriptionOrgSnapshot,
  now: Date = new Date(),
  lastPaidAt?: Date | null
): void {
  if (org.subscriptionStatus === SubscriptionStatus.PENDING_PAYMENT) {
    throw new TenantAccessError("Payment required before access", 402);
  }

  if (org.subscriptionStatus === SubscriptionStatus.PAST_DUE) {
    throw new TenantAccessError(
      "Subscription payment is overdue. Please renew to continue.",
      402
    );
  }

  if (
    org.subscriptionStatus === SubscriptionStatus.EXPIRED ||
    org.subscriptionStatus === SubscriptionStatus.CANCELLED
  ) {
    throw new TenantAccessError(
      "Subscription expired. Please renew to continue.",
      402
    );
  }

  if (
    org.subscriptionStatus === SubscriptionStatus.TRIALING &&
    isSubscriptionPeriodEnded(org, now, lastPaidAt)
  ) {
    throw new TenantAccessError(
      "Trial expired. Please subscribe to continue.",
      402
    );
  }

  if (
    org.subscriptionStatus === SubscriptionStatus.ACTIVE &&
    isSubscriptionPeriodEnded(org, now, lastPaidAt)
  ) {
    throw new TenantAccessError(
      "Subscription expired. Please renew to continue.",
      402
    );
  }
}

export function formatSubscriptionEndLabel(
  status: SubscriptionStatus,
  onboardingMode?: RegistrationMode
): string {
  if (status === SubscriptionStatus.TRIALING) return "Trial ends";
  if (
    status === SubscriptionStatus.PAST_DUE ||
    status === SubscriptionStatus.EXPIRED ||
    status === SubscriptionStatus.CANCELLED
  ) {
    return "Access ended";
  }
  if (
    status === SubscriptionStatus.ACTIVE &&
    onboardingMode === RegistrationMode.FREE_TIER
  ) {
    return "Plan";
  }
  return "Renews";
}

export function daysUntilDate(date: Date | null, now: Date = new Date()): number | null {
  if (!date) return null;
  const ms = date.getTime() - now.getTime();
  return Math.ceil(ms / (24 * 60 * 60 * 1000));
}

const LAST_PAID_CACHE_MS = 60_000;
const lastSuccessfulPaymentCache = new Map<
  string,
  { value: Date | null; expiresAt: number }
>();

export function lastSuccessfulPaymentNeededForAccessCheck(
  org: SubscriptionOrgSnapshot,
  now: Date = new Date()
): boolean {
  if (org.subscriptionStatus === SubscriptionStatus.PENDING_PAYMENT) {
    return false;
  }
  if (
    org.subscriptionStatus === SubscriptionStatus.EXPIRED ||
    org.subscriptionStatus === SubscriptionStatus.CANCELLED ||
    org.subscriptionStatus === SubscriptionStatus.PAST_DUE
  ) {
    return false;
  }
  if (org.subscriptionStatus === SubscriptionStatus.TRIALING) {
    return false;
  }
  if (org.subscriptionStatus === SubscriptionStatus.ACTIVE) {
    const ends = coerceSubscriptionDate(org.subscriptionEndsAt);
    return !(ends && ends.getTime() > now.getTime());
  }
  return true;
}

export async function getLastSuccessfulPaymentDate(
  organizationId: string
): Promise<Date | null> {
  const cached = lastSuccessfulPaymentCache.get(organizationId);
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const payment = await prisma.subscriptionPayment.findFirst({
    where: { organizationId, status: "success" },
    orderBy: { paidAt: "desc" },
    select: { paidAt: true },
  });
  const value = payment?.paidAt ?? null;
  lastSuccessfulPaymentCache.set(organizationId, {
    value,
    expiresAt: now + LAST_PAID_CACHE_MS,
  });
  return value;
}

export async function backfillSubscriptionEndsAt(
  organizationId: string
): Promise<Date | null> {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: { plan: { select: { interval: true } } },
  });
  if (!org?.plan?.interval || org.subscriptionEndsAt) {
    return org?.subscriptionEndsAt ?? null;
  }

  const lastPaidAt = await getLastSuccessfulPaymentDate(organizationId);
  if (!lastPaidAt) return null;

  const subscriptionEndsAt = computeSubscriptionPeriodEnd(
    lastPaidAt,
    org.plan.interval
  );

  await prisma.organization.update({
    where: { id: organizationId },
    data: { subscriptionEndsAt },
  });

  return subscriptionEndsAt;
}

export async function markOrganizationPastDue(organizationId: string) {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { subscriptionEndsAt: true },
  });
  if (!org) return;

  const now = new Date();
  const graceEnd = addGraceDays(
    org.subscriptionEndsAt && org.subscriptionEndsAt > now
      ? org.subscriptionEndsAt
      : now
  );

  await prisma.organization.update({
    where: { id: organizationId },
    data: {
      subscriptionStatus: SubscriptionStatus.PAST_DUE,
      subscriptionEndsAt: graceEnd,
    },
  });
}

export async function markOrganizationExpired(organizationId: string) {
  await prisma.organization.update({
    where: { id: organizationId },
    data: { subscriptionStatus: SubscriptionStatus.EXPIRED },
  });
}

export async function markOrganizationCancelled(organizationId: string) {
  await prisma.organization.update({
    where: { id: organizationId },
    data: { subscriptionStatus: SubscriptionStatus.CANCELLED },
  });
}

export async function expireEndedTrials(now: Date = new Date()) {
  const result = await prisma.organization.updateMany({
    where: {
      subscriptionStatus: SubscriptionStatus.TRIALING,
      trialEndsAt: { lt: now },
    },
    data: { subscriptionStatus: SubscriptionStatus.EXPIRED },
  });
  return result.count;
}

export async function expireEndedSubscriptions(now: Date = new Date()) {
  const result = await prisma.organization.updateMany({
    where: {
      subscriptionStatus: {
        in: [
          SubscriptionStatus.ACTIVE,
          SubscriptionStatus.PAST_DUE,
        ],
      },
      subscriptionEndsAt: { lt: now },
      planId: { not: null },
    },
    data: { subscriptionStatus: SubscriptionStatus.EXPIRED },
  });
  return result.count;
}

export async function backfillMissingSubscriptionEndsAt() {
  const orgs = await prisma.organization.findMany({
    where: {
      subscriptionStatus: SubscriptionStatus.ACTIVE,
      subscriptionEndsAt: null,
      planId: { not: null },
    },
    select: { id: true },
  });

  let updated = 0;
  for (const org of orgs) {
    const end = await backfillSubscriptionEndsAt(org.id);
    if (end) updated += 1;
  }
  return updated;
}

export async function runSubscriptionLifecycleJob(now: Date = new Date()) {
  const backfilled = await backfillMissingSubscriptionEndsAt();
  const trialsExpired = await expireEndedTrials(now);
  const subscriptionsExpired = await expireEndedSubscriptions(now);

  return {
    backfilled,
    trialsExpired,
    subscriptionsExpired,
  };
}

export async function buildTenantSubscriptionSummary(organizationId: string) {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: {
      plan: {
        select: {
          id: true,
          name: true,
          amount: true,
          currency: true,
          interval: true,
        },
      },
    },
  });

  if (!org) return null;

  const lastPaidAt = await getLastSuccessfulPaymentDate(organizationId);
  const subscriptionEndsAt = resolveSubscriptionEndDate(
    {
      subscriptionStatus: org.subscriptionStatus,
      trialEndsAt: org.trialEndsAt,
      subscriptionEndsAt: org.subscriptionEndsAt,
      onboardingModeAtSignup: org.onboardingModeAtSignup,
      planId: org.planId,
      plan: org.plan,
    },
    lastPaidAt
  );

  return {
    subscriptionStatus: org.subscriptionStatus,
    trialEndsAt: org.trialEndsAt,
    subscriptionEndsAt,
    plan: org.plan,
    onboardingModeAtSignup: org.onboardingModeAtSignup,
    endLabel: formatSubscriptionEndLabel(
      org.subscriptionStatus,
      org.onboardingModeAtSignup
    ),
    daysRemaining: daysUntilDate(subscriptionEndsAt),
    needsBilling: subscriptionNeedsBillingRedirect(
      {
        subscriptionStatus: org.subscriptionStatus,
        trialEndsAt: org.trialEndsAt,
        subscriptionEndsAt: org.subscriptionEndsAt,
        onboardingModeAtSignup: org.onboardingModeAtSignup,
        planId: org.planId,
        plan: org.plan,
      },
      new Date(),
      lastPaidAt
    ),
    isFreeTier:
      org.onboardingModeAtSignup === RegistrationMode.FREE_TIER && !org.planId,
  };
}
