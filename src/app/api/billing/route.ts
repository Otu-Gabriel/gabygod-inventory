import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  generatePaymentReference,
  initializeTransaction,
} from "@/lib/paystack";
import { Role, SubscriptionStatus } from "@prisma/client";
import { resolveTargetPlan } from "@/lib/subscription-payment";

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
    const callbackUrl = `${process.env.NEXTAUTH_URL}/billing/complete?reference=${reference}`;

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

  const canChangePlan = session.user.role === Role.ADMIN;
  const needsPayment =
    org.subscriptionStatus === SubscriptionStatus.PENDING_PAYMENT ||
    org.subscriptionStatus === SubscriptionStatus.EXPIRED ||
    org.subscriptionStatus === SubscriptionStatus.TRIALING;

  return NextResponse.json({
    subscriptionStatus: org.subscriptionStatus,
    trialEndsAt: org.trialEndsAt,
    plan: org.plan,
    limits: org.limits,
    onboardingModeAtSignup: org.onboardingModeAtSignup,
    plans,
    canChangePlan,
    needsPayment,
    organizationName: session.user.organizationName,
  });
}
