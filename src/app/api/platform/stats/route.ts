import { NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/tenant";
import { hasPlatformPermission } from "@/lib/auth";
import { PlatformPermission } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const ctx = await requirePlatformAdmin();
    if (
      !hasPlatformPermission(
        ctx.session.user.platformPermissions,
        PlatformPermission.VIEW_PLATFORM_ANALYTICS
      )
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const [
      totalOrganizations,
      activeOrganizations,
      pendingPayment,
      trialing,
      totalUsers,
      recentOrganizations,
    ] = await Promise.all([
      prisma.organization.count(),
      prisma.organization.count({ where: { status: "ACTIVE" } }),
      prisma.organization.count({
        where: { subscriptionStatus: "PENDING_PAYMENT" },
      }),
      prisma.organization.count({ where: { subscriptionStatus: "TRIALING" } }),
      prisma.user.count({ where: { userKind: "TENANT_USER" } }),
      prisma.organization.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          name: true,
          slug: true,
          status: true,
          subscriptionStatus: true,
          onboardingModeAtSignup: true,
          createdAt: true,
          _count: { select: { users: true } },
        },
      }),
    ]);

    return NextResponse.json({
      totalOrganizations,
      activeOrganizations,
      pendingPayment,
      trialing,
      totalUsers,
      recentOrganizations,
    });
  } catch (error) {
    const status = error instanceof Error && "status" in error ? (error as { status: number }).status : 500;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error" },
      { status }
    );
  }
}
