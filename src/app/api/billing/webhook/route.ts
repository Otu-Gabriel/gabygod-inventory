import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPaystackWebhookSignature } from "@/lib/paystack";
import { applySuccessfulSubscriptionPayment } from "@/lib/subscription-payment";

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
      paid_at?: string;
    };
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

  return NextResponse.json({ received: true });
}
