import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  generatePaymentReference,
  initializeTransaction,
} from "@/lib/paystack";
import { OrganizationStatus, SubscriptionStatus } from "@prisma/client";

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.organizationId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const org = await prisma.organization.findUnique({
      where: { id: session.user.organizationId },
      include: { plan: true },
    });

    if (!org?.plan) {
      return NextResponse.json({ error: "No plan selected" }, { status: 400 });
    }

    const reference = generatePaymentReference("sub");
    const callbackUrl = `${process.env.NEXTAUTH_URL}/billing/complete?reference=${reference}`;

    const paystack = await initializeTransaction({
      email: session.user.email,
      amount: org.plan.amount,
      reference,
      callbackUrl,
      plan: org.plan.paystackPlanCode ?? undefined,
      metadata: {
        organizationId: org.id,
        planId: org.plan.id,
        type: "subscription",
      },
    });

    await prisma.subscriptionPayment.create({
      data: {
        organizationId: org.id,
        paystackReference: reference,
        paystackAccessCode: paystack.access_code,
        amount: org.plan.amount,
        currency: org.plan.currency,
        planId: org.plan.id,
      },
    });

    return NextResponse.json({
      authorizationUrl: paystack.authorization_url,
      reference,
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

  return NextResponse.json({
    subscriptionStatus: org.subscriptionStatus,
    trialEndsAt: org.trialEndsAt,
    plan: org.plan,
    limits: org.limits,
  });
}
