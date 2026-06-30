import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPaystackWebhookSignature } from "@/lib/paystack";
import {
  OrganizationStatus,
  SubscriptionStatus,
} from "@prisma/client";
import { limitsFromPlan } from "@/lib/organization-limits";

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-paystack-signature");

  if (!verifyPaystackWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const event = JSON.parse(rawBody) as {
    event: string;
    data: {
      reference?: string;
      status?: string;
      customer?: { customer_code?: string };
    };
  };

  if (
    event.event === "charge.success" &&
    event.data.reference &&
    event.data.status === "success"
  ) {
    const payment = await prisma.subscriptionPayment.findUnique({
      where: { paystackReference: event.data.reference },
      include: { organization: { include: { plan: true } } },
    });

    if (payment && payment.status !== "success") {
      const plan = payment.organization.plan;
      const limits = plan ? limitsFromPlan(plan) : payment.organization.limits;

      await prisma.$transaction([
        prisma.subscriptionPayment.update({
          where: { id: payment.id },
          data: { status: "success", paidAt: new Date() },
        }),
        prisma.organization.update({
          where: { id: payment.organizationId },
          data: {
            subscriptionStatus: SubscriptionStatus.ACTIVE,
            status: OrganizationStatus.ACTIVE,
            paystackCustomerCode:
              event.data.customer?.customer_code ?? undefined,
            limits: limits as object,
          },
        }),
      ]);
    }
  }

  return NextResponse.json({ received: true });
}
