import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import {
  generatePaymentReference,
  initializeTransaction,
} from "@/lib/paystack";
import { resolveTargetPlan } from "@/lib/subscription-payment";
import { generateSubscriptionVerifyToken } from "@/lib/subscription-verify-token";
import { buildTenantSubscriptionSummary } from "@/lib/subscription-lifecycle";
import { getAppBaseUrl } from "@/lib/app-url";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({
      allowExpiredSubscription: true,
    });

    const body = await request.json().catch(() => ({}));
    const requestedPlanId =
      typeof body.planId === "string" ? body.planId : undefined;

    const org = await prisma.organization.findUnique({
      where: { id: ctx.organizationId },
      include: { plan: true },
    });

    if (!org) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 });
    }

    let targetPlan = org.plan;

    if (requestedPlanId) {
      if (ctx.userRole !== Role.ADMIN) {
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
    const callbackUrl = `${getAppBaseUrl()}/billing/complete?reference=${encodeURIComponent(reference)}&token=${encodeURIComponent(verifyToken)}`;

    const paystack = await initializeTransaction({
      email: ctx.session.user.email,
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
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Billing initialize error:", error);
    return NextResponse.json(
      { error: "Unable to start billing. Please try again." },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const ctx = await requireTenantSession({
      allowExpiredSubscription: true,
    });

    const org = await prisma.organization.findUnique({
      where: { id: ctx.organizationId },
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

    const summary = await buildTenantSubscriptionSummary(ctx.organizationId);
    if (!summary) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 });
    }

    const canChangePlan = ctx.userRole === Role.ADMIN;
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
      organizationName: ctx.session.user.organizationName,
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Billing status error:", error);
    return NextResponse.json(
      { error: "Failed to load billing" },
      { status: 500 }
    );
  }
}
