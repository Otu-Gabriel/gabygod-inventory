import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPaystackWebhookSignature } from "@/lib/paystack";
import { applySuccessfulSubscriptionPayment } from "@/lib/subscription-payment";
import {
  markOrganizationCancelled,
  markOrganizationPastDue,
} from "@/lib/subscription-lifecycle";

type PaystackWebhookData = {
  reference?: string;
  status?: string;
  customer?: { customer_code?: string };
  paid_at?: string;
  metadata?: { organizationId?: string; type?: string };
  subscription_code?: string;
  subscription?: { subscription_code?: string };
};

async function findOrgFromPaystackEvent(data: PaystackWebhookData) {
  if (data.metadata?.organizationId) {
    return prisma.organization.findUnique({
      where: { id: data.metadata.organizationId },
      select: { id: true },
    });
  }

  const subscriptionCode =
    data.subscription_code ?? data.subscription?.subscription_code;
  if (subscriptionCode) {
    return prisma.organization.findFirst({
      where: { paystackSubscriptionCode: subscriptionCode },
      select: { id: true },
    });
  }

  const customerCode = data.customer?.customer_code;
  if (customerCode) {
    return prisma.organization.findFirst({
      where: { paystackCustomerCode: customerCode },
      select: { id: true },
    });
  }

  return null;
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-paystack-signature");

  if (!verifyPaystackWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const event = JSON.parse(rawBody) as {
    event: string;
    data: PaystackWebhookData;
  };

  if (
    event.event === "charge.success" &&
    event.data.reference &&
    event.data.status === "success"
  ) {
    const payment = await prisma.subscriptionPayment.findUnique({
      where: { paystackReference: event.data.reference },
      include: { organization: true },
    });

    if (payment && payment.status !== "success") {
      await applySuccessfulSubscriptionPayment(payment, {
        paystackCustomerCode: event.data.customer?.customer_code,
        paidAt: event.data.paid_at ? new Date(event.data.paid_at) : new Date(),
      });
    }
  }

  if (
    event.event === "subscription.disable" ||
    event.event === "subscription.not_renew"
  ) {
    const org = await findOrgFromPaystackEvent(event.data);
    if (org) {
      await markOrganizationCancelled(org.id);
    }
  }

  if (
    event.event === "invoice.payment_failed" ||
    event.event === "charge.failed"
  ) {
    const org = await findOrgFromPaystackEvent(event.data);
    if (org) {
      await markOrganizationPastDue(org.id);
    }
  }

  return NextResponse.json({ received: true });
}
