import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyTransaction } from "@/lib/paystack";
import {
  OrganizationStatus,
  SubscriptionStatus,
} from "@prisma/client";
import { limitsFromPlan } from "@/lib/organization-limits";

export async function GET(request: NextRequest) {
  const reference = request.nextUrl.searchParams.get("reference");
  if (!reference) {
    return NextResponse.json({ error: "Reference required" }, { status: 400 });
  }

  try {
    const payment = await prisma.subscriptionPayment.findUnique({
      where: { paystackReference: reference },
      include: { organization: { include: { plan: true } } },
    });

    if (!payment) {
      return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    }

    if (payment.status === "success") {
      return NextResponse.json({ success: true, status: "success" });
    }

    const verified = await verifyTransaction(reference);
    if (verified.status !== "success") {
      return NextResponse.json(
        { success: false, status: verified.status },
        { status: 400 }
      );
    }

    const plan = payment.organization.plan;
    const limits = plan ? limitsFromPlan(plan) : payment.organization.limits;

    await prisma.$transaction([
      prisma.subscriptionPayment.update({
        where: { id: payment.id },
        data: {
          status: "success",
          paidAt: verified.paid_at ? new Date(verified.paid_at) : new Date(),
        },
      }),
      prisma.organization.update({
        where: { id: payment.organizationId },
        data: {
          subscriptionStatus: SubscriptionStatus.ACTIVE,
          status: OrganizationStatus.ACTIVE,
          paystackCustomerCode: verified.customer?.customer_code ?? undefined,
          limits: limits as object,
        },
      }),
    ]);

    return NextResponse.json({ success: true, status: "success" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Verification failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
