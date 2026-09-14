import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { dashboardSaleWhere } from "@/lib/dashboard-sales-filter";
import { formatPaymentMethodLabel } from "@/lib/sale-payments";
import { roundMoney } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const ctx = await requireTenantSession();
    if (
      !hasPermission(ctx.session.user.permissions, Permission.VIEW_SALES)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orgId = ctx.organizationId;
    const canSeeProfit = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_PRODUCT_COST
    );

    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(now);
    todayEnd.setHours(23, 59, 59, 999);

    const todayWhere = dashboardSaleWhere(orgId, {
      gte: todayStart,
      lte: todayEnd,
    });

    const [todayAgg, todaySales] = await Promise.all([
      prisma.sale.aggregate({
        where: todayWhere,
        _sum: { totalAmount: true },
        _count: { _all: true },
      }),
      prisma.sale.findMany({
        where: todayWhere,
        orderBy: { saleDate: "asc" },
        select: {
          id: true,
          saleNumber: true,
          customerName: true,
          totalAmount: true,
          saleDate: true,
          paymentMethod: true,
          payments: {
            select: { method: true, amount: true },
            orderBy: { sortOrder: "asc" },
          },
          ...(canSeeProfit
            ? {
                items: {
                  select: { subtotal: true, lineCOGS: true },
                },
              }
            : {}),
        },
      }),
    ]);

    const methodTotals = new Map<string, number>();
    let todayProfit = 0;

    for (const sale of todaySales) {
      const lines = sale.payments?.filter((payment) => payment.amount > 0) ?? [];
      if (lines.length > 0) {
        for (const payment of lines) {
          methodTotals.set(
            payment.method,
            roundMoney((methodTotals.get(payment.method) || 0) + payment.amount)
          );
        }
      } else if (sale.paymentMethod && sale.paymentMethod !== "split") {
        methodTotals.set(
          sale.paymentMethod,
          roundMoney(
            (methodTotals.get(sale.paymentMethod) || 0) + sale.totalAmount
          )
        );
      }

      if (canSeeProfit && "items" in sale && Array.isArray(sale.items)) {
        for (const item of sale.items) {
          todayProfit += item.subtotal - (item.lineCOGS || 0);
        }
      }
    }

    const paymentMethods = Array.from(methodTotals.entries())
      .map(([method, amount]) => ({
        method,
        label: formatPaymentMethodLabel(method),
        amount,
      }))
      .filter((row) => row.amount > 0)
      .sort((a, b) => b.amount - a.amount);

    const toSaleSummary = (sale: (typeof todaySales)[number] | undefined) =>
      sale
        ? {
            id: sale.id,
            saleNumber: sale.saleNumber,
            customerName: sale.customerName,
            totalAmount: sale.totalAmount,
            saleDate: sale.saleDate,
          }
        : null;

    return NextResponse.json({
      today: {
        total: todayAgg._sum.totalAmount ?? 0,
        count: todayAgg._count._all,
      },
      paymentMethods,
      firstSale: toSaleSummary(todaySales[0]),
      lastSale: toSaleSummary(todaySales[todaySales.length - 1]),
      canSeeProfit,
      ...(canSeeProfit ? { todayProfit: roundMoney(todayProfit) } : {}),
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
