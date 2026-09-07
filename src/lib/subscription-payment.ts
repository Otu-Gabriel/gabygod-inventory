import {
  OrganizationStatus,
  SubscriptionStatus,
  type Plan,
  type SubscriptionPayment,
} from "@prisma/client";
import { prisma } from "./prisma";
import {
  limitsFromPlan,
  parseOrganizationLimits,
  unlimitedLimits,
} from "./organization-limits";
import { computeSubscriptionPeriodEnd } from "./subscription-lifecycle";

export async function resolveTargetPlan(
  planId: string | null | undefined
): Promise<Plan | null> {
  if (!planId) return null;
  return prisma.plan.findFirst({
    where: { id: planId, isActive: true },
  });
}

export function limitsForPayment(
  targetPlan: Plan | null,
  organizationLimits: unknown
) {
  if (targetPlan) {
    return limitsFromPlan(targetPlan);
  }
  return parseOrganizationLimits(organizationLimits) ?? unlimitedLimits();
}

export async function applySuccessfulSubscriptionPayment(
  payment: SubscriptionPayment & {
    organization: { id: string; limits: unknown; planId: string | null };
  },
  options?: { paystackCustomerCode?: string; paidAt?: Date }
): Promise<boolean> {
  if (payment.status === "success") {
    return true;
  }

  const targetPlan = await resolveTargetPlan(payment.planId);
  const limits = limitsForPayment(targetPlan, payment.organization.limits);
  const paidAt = options?.paidAt ?? new Date();
  const subscriptionEndsAt = targetPlan
    ? computeSubscriptionPeriodEnd(paidAt, targetPlan.interval)
    : undefined;

  await prisma.$transaction([
    prisma.subscriptionPayment.update({
      where: { id: payment.id },
      data: {
        status: "success",
        paidAt,
      },
    }),
    prisma.organization.update({
      where: { id: payment.organizationId },
      data: {
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        status: OrganizationStatus.ACTIVE,
        planId: targetPlan?.id ?? payment.organization.planId,
        paystackCustomerCode: options?.paystackCustomerCode ?? undefined,
        limits: limits as object,
        subscriptionEndsAt,
      },
    }),
  ]);

  return true;
}
