import { NextResponse } from "next/server";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { buildTenantSubscriptionSummary } from "@/lib/subscription-lifecycle";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const ctx = await requireTenantSession({
      allowExpiredSubscription: true,
    });

    const summary = await buildTenantSubscriptionSummary(ctx.organizationId);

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
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Billing status error:", error);
    return NextResponse.json(
      { error: "Failed to load billing status" },
      { status: 500 }
    );
  }
}
