import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  generatePaymentReference,
  initializeTransaction,
} from "@/lib/paystack";
import { Role } from "@prisma/client";
import { resolveTargetPlan } from "@/lib/subscription-payment";
import { generateSubscriptionVerifyToken } from "@/lib/subscription-verify-token";
import { buildTenantSubscriptionSummary } from "@/lib/subscription-lifecycle";

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.organizationId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const requestedPlanId =
      typeof body.planId === "string" ? body.planId : undefined;

    const org = await prisma.organization.findUnique({
      where: { id: session.user.organizationId },
      include: { plan: true },
    });

    if (!org) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 });
    }

    let targetPlan = org.plan;

    if (requestedPlanId) {
      if (session.user.role !== Role.ADMIN) {
        return NextResponse.json(
          { error: "Only organization admins can change the subscription plan" },
          { status: 403 }
        );
      }

      const selected = await resolveTargetPlan(requestedPlanId);
      if (!selected) {
        return NextResponse.json({ error: "Invalid or inactive plan" }, { status: 400 });
      }
      targetPlan = selected;
    }

    if (!targetPlan) {
      return NextResponse.json(
        { error: "Please select a subscription plan" },
        { status: 400 }
      );
    }

    const isPlanChange = targetPlan.id !== org.planId;
    const reference = generatePaymentReference("sub");
    const verifyToken = generateSubscriptionVerifyToken();
    const callbackUrl = `${process.env.NEXTAUTH_URL}/billing/complete?reference=${encodeURIComponent(reference)}&token=${encodeURIComponent(verifyToken)}`;

    const paystack = await initializeTransaction({
      email: session.user.email,
      amount: targetPlan.amount,
      reference,
      callbackUrl,
      plan: targetPlan.paystackPlanCode ?? undefined,
      metadata: {
        organizationId: org.id,
        planId: targetPlan.id,
        type: isPlanChange ? "plan_change" : "subscription",
      },
    });

    await prisma.subscriptionPayment.create({
      data: {
        organizationId: org.id,
        paystackReference: reference,
        paystackAccessCode: paystack.access_code,
        verifyToken,
        amount: targetPlan.amount,
        currency: targetPlan.currency,
        planId: targetPlan.id,
        metadata: {
          previousPlanId: org.planId,
          type: isPlanChange ? "plan_change" : "subscription",
        },
      },
    });

    return NextResponse.json({
      authorizationUrl: paystack.authorization_url,
      reference,
      planId: targetPlan.id,
      isPlanChange,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Billing error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const org = await prisma.organization.findUnique({
    where: { id: session.user.organizationId },
    include: { plan: true },
  });

  if (!org) {
    return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  }

  const plans = await prisma.plan.findMany({
    where: { isActive: true },
    orderBy: { amount: "asc" },
    select: {
      id: true,
      name: true,
      description: true,
      amount: true,
      currency: true,
      interval: true,
      isDefault: true,
      maxUsers: true,
      maxProducts: true,
      maxEmployees: true,
      allowExports: true,
      allowReports: true,
      allowInstallments: true,
      allowAuditLogs: true,
    },
  });

  const summary = await buildTenantSubscriptionSummary(session.user.organizationId);
  if (!summary) {
    return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  }

  const canChangePlan = session.user.role === Role.ADMIN;
  const needsPayment =
    summary.needsBilling ||
    summary.subscriptionStatus === "TRIALING";

  return NextResponse.json({
    subscriptionStatus: summary.subscriptionStatus,
    trialEndsAt: summary.trialEndsAt,
    subscriptionEndsAt: summary.subscriptionEndsAt,
    endLabel: summary.endLabel,
    daysRemaining: summary.daysRemaining,
    plan: summary.plan,
    limits: org.limits,
    onboardingModeAtSignup: summary.onboardingModeAtSignup,
    plans,
    canChangePlan,
    needsPayment,
    isFreeTier: summary.isFreeTier,
    organizationName: session.user.organizationName,
  });
}
