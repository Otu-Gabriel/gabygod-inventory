import { NextRequest, NextResponse } from "next/server";
import { resolveBranchScope } from "@/lib/branch";
import { prisma } from "@/lib/prisma";
import { requireTenantSession, TenantAccessError } from "@/lib/tenant";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/auth";
import { dashboardSaleWhere } from "@/lib/dashboard-sales-filter";
import { roundMoney } from "@/lib/utils";
import { getDayGrossProfit } from "@/lib/report-live-queries";
import { getDrawerCashSummary } from "@/lib/cash-drawer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireTenantSession({ request });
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
    const canViewInstallments = hasPermission(
      ctx.session.user.permissions,
      Permission.VIEW_INSTALLMENTS
    );

    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(now);
    todayEnd.setHours(23, 59, 59, 999);

    const branchScope = await resolveBranchScope({
      organizationId: orgId,
      userId: ctx.userId,
      role: ctx.userRole,
      permissions: ctx.userPermissions,
      request,
      allowConsolidated: true,
    });
    const reportBranchId =
      branchScope.mode === "branch" ? branchScope.branchId : null;

    const todayWhere = dashboardSaleWhere(
      orgId,
      { gte: todayStart, lte: todayEnd },
      reportBranchId
    );

    const saleSummarySelect = {
      id: true,
      saleNumber: true,
      customerName: true,
      totalAmount: true,
      saleDate: true,
    } as const;

    const [todayAgg, firstSale, lastSale, drawerCash, todayProfit, statusGroups] =
      await Promise.all([
        prisma.sale.aggregate({
          where: todayWhere,
          _sum: { totalAmount: true },
          _count: { _all: true },
        }),
        prisma.sale.findFirst({
          where: todayWhere,
          orderBy: [{ saleDate: "asc" }, { id: "asc" }],
          select: saleSummarySelect,
        }),
        prisma.sale.findFirst({
          where: todayWhere,
          orderBy: [{ saleDate: "desc" }, { id: "desc" }],
          select: saleSummarySelect,
        }),
        getDrawerCashSummary(
          orgId,
          { start: todayStart, end: todayEnd },
          canViewInstallments,
          false,
          reportBranchId
        ),
        canSeeProfit
          ? getDayGrossProfit(orgId, todayStart, todayEnd, reportBranchId)
          : Promise.resolve(0),
        prisma.sale.groupBy({
          by: ["status"],
          where: todayWhere,
          _count: { id: true },
        }),
      ]);

    const countFor = (status: string) =>
      statusGroups.find((row) => row.status === status)?._count.id ?? 0;

    const toSaleSummary = (sale: typeof firstSale) =>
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
      branchScope,
      branchId: reportBranchId ?? "all",
      today: {
        total: todayAgg._sum.totalAmount ?? 0,
        count: todayAgg._count._all,
        fullPaymentOrders: countFor("completed"),
        installmentOrders: countFor("installment"),
      },
      drawerCash,
      firstSale: toSaleSummary(firstSale),
      lastSale: toSaleSummary(lastSale),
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
