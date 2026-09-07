import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { buildTenantSubscriptionSummary } from "@/lib/subscription-lifecycle";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const summary = await buildTenantSubscriptionSummary(
    session.user.organizationId
  );

  if (!summary) {
    return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  }

  return NextResponse.json({
    subscriptionStatus: summary.subscriptionStatus,
    trialEndsAt: summary.trialEndsAt,
    subscriptionEndsAt: summary.subscriptionEndsAt,
    endLabel: summary.endLabel,
    daysRemaining: summary.daysRemaining,
    planName: summary.plan?.name ?? null,
    isFreeTier: summary.isFreeTier,
    needsBilling: summary.needsBilling,
  });
}
