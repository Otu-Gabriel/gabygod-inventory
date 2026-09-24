import { NextResponse } from "next/server";
import { Permission } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { hasPermission } from "@/lib/auth";
import { roundMoney } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_EXPENSES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(now);
    todayEnd.setHours(23, 59, 59, 999);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);

    const orgFilter = { organizationId: ctx.organizationId };
    const todayFilter = {
      ...orgFilter,
      date: { gte: todayStart, lte: todayEnd },
    };
    const monthFilter = {
      ...orgFilter,
      date: { gte: monthStart, lte: todayEnd },
    };

    const [todayAgg, monthAgg, monthByCategory] = await Promise.all([
      prisma.expense.aggregate({
        where: todayFilter,
        _sum: { amount: true },
        _count: { _all: true },
      }),
      prisma.expense.aggregate({
        where: monthFilter,
        _sum: { amount: true },
        _count: { _all: true },
      }),
      prisma.expense.groupBy({
        by: ["category"],
        where: monthFilter,
        _sum: { amount: true },
        orderBy: { _sum: { amount: "desc" } },
        take: 1,
      }),
    ]);

    const topCategory = monthByCategory[0];

    return NextResponse.json({
      todayTotal: roundMoney(todayAgg._sum.amount ?? 0),
      todayCount: todayAgg._count._all,
      monthTotal: roundMoney(monthAgg._sum.amount ?? 0),
      monthCount: monthAgg._count._all,
      topCategory: topCategory
        ? {
            category: topCategory.category,
            amount: roundMoney(topCategory._sum.amount ?? 0),
          }
        : null,
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching expense statistics:", error);
    return NextResponse.json(
      { error: "Failed to fetch expense statistics" },
      { status: 500 }
    );
  }
}
