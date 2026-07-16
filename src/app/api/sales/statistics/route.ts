import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_SALES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;

    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);

    const weekStart = new Date(now);
    weekStart.setDate(weekStart.getDate() - 7);
    weekStart.setHours(0, 0, 0, 0);

    const monthStart = new Date(now);
    monthStart.setMonth(monthStart.getMonth() - 1);
    monthStart.setHours(0, 0, 0, 0);

    const completed = { status: "completed" as const, organizationId: orgId };

    const [todayAgg, weekAgg, monthAgg, itemsByProduct] = await Promise.all([
      prisma.sale.aggregate({
        where: { ...completed, saleDate: { gte: todayStart } },
        _sum: { totalAmount: true },
        _count: { _all: true },
      }),
      prisma.sale.aggregate({
        where: { ...completed, saleDate: { gte: weekStart } },
        _sum: { totalAmount: true },
        _count: { _all: true },
      }),
      prisma.sale.aggregate({
        where: { ...completed, saleDate: { gte: monthStart } },
        _sum: { totalAmount: true },
        _count: { _all: true },
      }),
      prisma.saleItem.groupBy({
        by: ["productId"],
        where: {
          sale: { status: "completed", organizationId: orgId },
        },
        _sum: {
          quantity: true,
          subtotal: true,
        },
      }),
    ]);

    const todayTotal = todayAgg._sum.totalAmount ?? 0;
    const weekTotal = weekAgg._sum.totalAmount ?? 0;
    const monthTotal = monthAgg._sum.totalAmount ?? 0;

    let bestSellingProduct = { name: "N/A", quantity: 0, revenue: 0 };
    if (itemsByProduct.length > 0) {
      const sorted = [...itemsByProduct].sort(
        (a, b) => (b._sum.quantity ?? 0) - (a._sum.quantity ?? 0)
      );
      const top = sorted[0];
      const product = await prisma.product.findFirst({ where: { id: top.productId, organizationId: orgId },
        select: { name: true },
      });
      bestSellingProduct = {
        name: product?.name ?? "N/A",
        quantity: top._sum.quantity ?? 0,
        revenue: top._sum.subtotal ?? 0,
      };
    }

    return NextResponse.json({
      today: {
        total: todayTotal,
        count: todayAgg._count._all,
      },
      week: {
        total: weekTotal,
        count: weekAgg._count._all,
      },
      month: {
        total: monthTotal,
        count: monthAgg._count._all,
      },
      bestSellingProduct,
    });
  } catch (error) {
    if (error instanceof TenantAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error fetching sales statistics:", error);
    return NextResponse.json(
      { error: "Failed to fetch statistics" },
      { status: 500 }
    );
  }
}

