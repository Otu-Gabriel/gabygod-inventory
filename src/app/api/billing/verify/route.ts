import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyTransaction } from "@/lib/paystack";
import { applySuccessfulSubscriptionPayment } from "@/lib/subscription-payment";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { timingSafeEqual } from "crypto";
import { enforceRateLimit, RATE_LIMITS } from "@/lib/rate-limit";

function tokensMatch(provided: string, expected: string): boolean {
  try {
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

async function assertCanVerifyPayment(
  paymentOrganizationId: string,
  verifyToken: string | null,
  requestToken: string | null
) {
  const session = await getServerSession(authOptions);

  if (session?.user?.organizationId) {
    if (session.user.organizationId !== paymentOrganizationId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return null;
  }

  if (verifyToken && requestToken && tokensMatch(requestToken, verifyToken)) {
    return null;
  }

  return NextResponse.json(
    { error: "Unauthorized verification request" },
    { status: 401 }
  );
}

export async function GET(request: NextRequest) {
  const limited = enforceRateLimit(
    request,
    "billing:verify",
    RATE_LIMITS.billingVerify
  );
  if (limited) return limited;

  const reference = request.nextUrl.searchParams.get("reference");
  const token = request.nextUrl.searchParams.get("token");

  if (!reference) {
    return NextResponse.json({ error: "Reference required" }, { status: 400 });
  }

  try {
    const payment = await prisma.subscriptionPayment.findUnique({
      where: { paystackReference: reference },
      include: { organization: true },
    });

    if (!payment) {
      return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    }

    const authError = await assertCanVerifyPayment(
      payment.organizationId,
      payment.verifyToken,
      token
    );
    if (authError) return authError;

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

    await applySuccessfulSubscriptionPayment(payment, {
      paystackCustomerCode: verified.customer?.customer_code,
      paidAt: verified.paid_at ? new Date(verified.paid_at) : new Date(),
    });

    return NextResponse.json({ success: true, status: "success" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Verification failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
