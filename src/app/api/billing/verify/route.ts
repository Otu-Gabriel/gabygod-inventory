import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyTransaction } from "@/lib/paystack";
import { applySuccessfulSubscriptionPayment } from "@/lib/subscription-payment";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { timingSafeStringEqual } from "@/lib/timing-safe";
import { enforceRateLimit, RATE_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function tokensMatch(provided: string, expected: string): boolean {
  return timingSafeStringEqual(provided, expected);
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

async function verifyPayment(reference: string, token: string | null) {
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
}

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(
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
    return await verifyPayment(reference, token);
  } catch (error) {
    console.error("Billing verification error:", error);
    return NextResponse.json(
      { error: "Verification failed" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(
    request,
    "billing:verify",
    RATE_LIMITS.billingVerify
  );
  if (limited) return limited;

  try {
    const body = (await request.json().catch(() => null)) as {
      reference?: unknown;
      token?: unknown;
    } | null;
    const reference =
      typeof body?.reference === "string" ? body.reference.trim() : "";
    const token =
      typeof body?.token === "string" && body.token.trim()
        ? body.token.trim()
        : null;

    if (!reference) {
      return NextResponse.json({ error: "Reference required" }, { status: 400 });
    }

    return await verifyPayment(reference, token);
  } catch (error) {
    console.error("Billing verification error:", error);
    return NextResponse.json(
      { error: "Verification failed" },
      { status: 500 }
    );
  }
}
