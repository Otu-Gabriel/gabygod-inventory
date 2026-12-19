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
import { applySuccessfulSubscriptionPayment } from "@/lib/subscription-payment";
import {
  applyCouponDiscount,
  billingCouponMetadata,
  CouponValidationError,
  lookupBillingCoupon,
} from "@/lib/coupon";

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
    const couponCode =
      typeof body.couponCode === "string" ? body.couponCode : undefined;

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

    let coupon = null;
    try {
      coupon = await lookupBillingCoupon(ctx.organizationId, couponCode);
    } catch (error) {
      if (error instanceof CouponValidationError) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      throw error;
    }

    const originalAmount = targetPlan.amount;
    const amount = applyCouponDiscount(originalAmount, coupon);
    const isPlanChange = targetPlan.id !== org.planId;
    const paymentType = isPlanChange ? "plan_change" : "subscription";
    const reference = generatePaymentReference("sub");
    const verifyToken = generateSubscriptionVerifyToken();
    const callbackUrl = `${getAppBaseUrl()}/billing/complete?reference=${encodeURIComponent(reference)}&token=${encodeURIComponent(verifyToken)}`;
    const metadata = coupon
      ? billingCouponMetadata(coupon, {
          previousPlanId: org.planId,
          type: paymentType,
          originalAmount,
          discountedAmount: amount,
        })
      : {
          previousPlanId: org.planId,
          type: paymentType,
        };

    await prisma.subscriptionPayment.updateMany({
      where: { organizationId: org.id, status: "pending" },
      data: { status: "cancelled" },
    });

    const payment = await prisma.subscriptionPayment.create({
      data: {
        organizationId: org.id,
        paystackReference: reference,
        verifyToken,
        amount,
        currency: targetPlan.currency,
        planId: targetPlan.id,
        metadata,
      },
    });

    if (amount <= 0) {
      const withOrg = await prisma.subscriptionPayment.findUnique({
        where: { id: payment.id },
        include: { organization: true },
      });
      if (withOrg) {
        await applySuccessfulSubscriptionPayment(withOrg, {
          paidAt: new Date(),
        });
      }
      return NextResponse.json({
        paid: true,
        reference,
        token: verifyToken,
        planId: targetPlan.id,
        isPlanChange,
        amount,
      });
    }

    try {
      const paystack = await initializeTransaction({
        email: ctx.session.user.email,
        amount,
        reference,
        callbackUrl,
        plan: coupon ? undefined : (targetPlan.paystackPlanCode ?? undefined),
        metadata: {
          organizationId: org.id,
          planId: targetPlan.id,
          type: paymentType,
          ...(coupon ? { couponId: coupon.id, couponCode: coupon.code } : {}),
        },
      });

      await prisma.subscriptionPayment.update({
        where: { id: payment.id },
        data: { paystackAccessCode: paystack.access_code },
      });

      return NextResponse.json({
        authorizationUrl: paystack.authorization_url,
        reference,
        planId: targetPlan.id,
        isPlanChange,
        amount,
      });
    } catch (error) {
      await prisma.subscriptionPayment.update({
        where: { id: payment.id },
        data: { status: "failed" },
      });
      throw error;
    }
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
    const activeBranchCount = await prisma.branch.count({
      where: { organizationId: ctx.organizationId, isActive: true },
    });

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
      activeBranchCount,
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
